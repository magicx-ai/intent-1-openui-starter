import { buildChoicePrompt, fromSuggestion } from "@/lib/choice-prompt";
import {
  PICKER_MODEL,
  streamGeneratedUI,
  type StreamEvent,
} from "@/lib/generate-ui";
import { CHOICE_SYSTEM_PROMPT } from "@/lib/system-prompt";
import { guard } from "@/lib/guard";

export const runtime = "nodejs";

// POST { input } where input is a /suggest suggestion, a { query, context, suggestion }
// object, or a whole /suggest response. Streams back OpenUI Lang as plain text.
export async function POST(req: Request) {
  const refused = guard(req);
  if (refused) return refused;
  const { input } = (await req.json()) as { input?: unknown };
  const model = PICKER_MODEL;

  let userPrompt: string;
  try {
    const field = (name: string) => {
      const v =
        input && typeof input === "object"
          ? (input as Record<string, unknown>)[name]
          : undefined;
      return typeof v === "string" ? v : undefined;
    };
    userPrompt = buildChoicePrompt(
      fromSuggestion(input, field("query"), field("context")),
    );
  } catch (err) {
    return badRequest(err instanceof Error ? err.message : String(err));
  }
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // Some providers repeat usage on every chunk; the last one is the total.
      let usage: Extract<StreamEvent, { type: "usage" }> | undefined;
      try {
        for await (const event of streamGeneratedUI({
          model,
          userPrompt,
          systemPrompt: CHOICE_SYSTEM_PROMPT,
          signal: req.signal,
        })) {
          if (event.type === "text")
            controller.enqueue(encoder.encode(event.text));
          else usage = event;
        }
      } catch (err) {
        controller.error(err);
        return;
      }
      // Dev aid: how much of the prompt the provider served from its cache.
      if (usage && process.env.NODE_ENV !== "production")
        console.log(
          `[choice] ${model} in=${usage.promptTokens} cached=${usage.cachedTokens} out=${usage.completionTokens}`,
        );
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

function badRequest(message: string): Response {
  return Response.json({ error: { message } }, { status: 400 });
}
