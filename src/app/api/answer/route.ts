import { answerSystemPrompt } from "@/lib/answer-prompt";
import {
  ANSWER_MODEL,
  streamGeneratedUI,
  type ChatMessage,
} from "@/lib/generate-ui";
import { guard } from "@/lib/guard";

export const runtime = "nodejs";

// POST { history, message }: answers a sent chat message with OpenUI Lang (OpenUI's stock
// chat library), streamed as plain text.
export async function POST(req: Request) {
  const refused = guard(req);
  if (refused) return refused;
  const body = (await req.json()) as {
    history?: unknown;
    message?: unknown;
  };
  if (typeof body.message !== "string" || !body.message.trim())
    return new Response("message is required", { status: 400 });
  const history = Array.isArray(body.history)
    ? (body.history as ChatMessage[]).filter(
        (m) =>
          (m?.role === "user" || m?.role === "assistant") &&
          typeof m.content === "string",
      ).slice(-12)
    : [];

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of streamGeneratedUI({
          model: ANSWER_MODEL,
          userPrompt: (body.message as string).slice(0, 4000),
          history,
          systemPrompt: answerSystemPrompt(),
          reasoningEffort: "low",
          signal: req.signal,
        })) {
          if (event.type === "text")
            controller.enqueue(encoder.encode(event.text));
        }
      } catch (err) {
        controller.error(err);
        return;
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Answer-Model": ANSWER_MODEL,
    },
  });
}
