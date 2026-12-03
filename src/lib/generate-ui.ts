// The model behind the pickers and the answers: any OpenAI-compatible chat completions endpoint.
// By default Google's, called with GOOGLE_API_KEY. To use another provider (OpenAI, Groq, a local
// server), set MODEL_BASE_URL and MODEL_API_KEY, and name its models in PICKER_MODEL and
// ANSWER_MODEL.
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

// A fast model for pickers (one picker is about 150 output tokens) and a larger one for answers.
export const PICKER_MODEL = process.env.PICKER_MODEL || "gemini-3.1-flash-lite";
export const ANSWER_MODEL = process.env.ANSWER_MODEL || "gemini-3.8-flash";

export const hasModelKey = () =>
  Boolean(process.env.MODEL_API_KEY || process.env.GOOGLE_API_KEY);

function provider(effort?: string) {
  const apiKey = process.env.MODEL_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new Error("GOOGLE_API_KEY is not set");
  const base = (process.env.MODEL_BASE_URL || GEMINI_URL).replace(/\/+$/, "");
  // Thinking only adds latency to a picker. Gemini takes "minimal"; other providers name their
  // levels differently, so they get one only when MODEL_REASONING_EFFORT says which.
  const reasoning =
    process.env.MODEL_REASONING_EFFORT ||
    (base === GEMINI_URL ? (effort ?? "minimal") : undefined);
  return {
    url: `${base}/chat/completions`,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    reasoning: reasoning ? { reasoning_effort: reasoning } : {},
  };
}

// What a provider's error reply says: its own message when it has one, else the reply cut short.
const said = (body: string) =>
  body.match(/"message"\s*:\s*"((?:[^"\\]|\\.)+)"/)?.[1] ?? body.slice(0, 300);

// One chat message, for multi-turn calls (the answer chat sends its whole history).
export type ChatMessage = { role: "user" | "assistant"; content: string };

export type StreamEvent =
  | { type: "text"; text: string }
  | {
      type: "usage";
      promptTokens: number;
      completionTokens: number;
      // Input tokens the provider read from its prompt cache (billed at a fraction of the price).
      cachedTokens: number;
    };

// One streamed model call; yields OpenUI Lang text as it arrives.
export async function* streamGeneratedUI(opts: {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  // Earlier turns, sent before userPrompt.
  history?: ChatMessage[];
  reasoningEffort?: "minimal" | "low" | "medium" | "high";
  signal?: AbortSignal;
}): AsyncGenerator<StreamEvent> {
  const { url, headers, reasoning } = provider(opts.reasoningEffort);
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: opts.model,
      stream: true,
      stream_options: { include_usage: true },
      ...reasoning,
      messages: [
        { role: "system", content: opts.systemPrompt },
        ...(opts.history ?? []),
        { role: "user", content: opts.userPrompt },
      ],
    }),
    signal: opts.signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(`model ${res.status}: ${said(await res.text())}`);
  }

  const decoder = new TextDecoder();
  let buffer = "";
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    let newline;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      const json = JSON.parse(data);
      if (json.error)
        throw new Error(
          `model stream error ${json.error.code}: ${json.error.message}`,
        );
      const text = json.choices?.[0]?.delta?.content;
      if (text) yield { type: "text", text };
      if (json.usage) {
        yield {
          type: "usage",
          promptTokens: json.usage.prompt_tokens,
          completionTokens: json.usage.completion_tokens,
          cachedTokens: json.usage.prompt_tokens_details?.cached_tokens ?? 0,
        };
      }
    }
  }
}

// One non-streamed JSON answer from the picker model, for small structured asks.
export async function completeJSON(opts: {
  system: string;
  user: string;
  signal?: AbortSignal;
}): Promise<unknown> {
  const { url, headers, reasoning } = provider();
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: PICKER_MODEL,
      ...reasoning,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.user },
      ],
    }),
    signal: opts.signal,
  });
  if (!res.ok)
    throw new Error(`model ${res.status}: ${said(await res.text())}`);
  const json = await res.json();
  return JSON.parse(json.choices?.[0]?.message?.content ?? "{}");
}
