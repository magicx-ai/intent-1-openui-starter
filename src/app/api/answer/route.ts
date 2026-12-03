import { answerSystemPrompt } from "@/lib/answer-prompt";
import {
  ANSWER_MODEL,
  streamGeneratedUI,
  type ChatMessage,
} from "@/lib/generate-ui";
import { guard, readJson } from "@/lib/guard";
import { streamText } from "@/lib/stream-response";

export const runtime = "nodejs";

// POST { history, message }: answers a sent chat message with OpenUI Lang (OpenUI's stock
// chat library), streamed as plain text.
export async function POST(req: Request) {
  const refused = guard(req);
  if (refused) return refused;
  const body = (await readJson(req)) as {
    history?: unknown;
    message?: unknown;
  };
  if (typeof body.message !== "string" || !body.message.trim())
    return Response.json(
      { error: { message: "message is required" } },
      { status: 400 },
    );
  const history = Array.isArray(body.history)
    ? (body.history as ChatMessage[]).filter(
        (m) =>
          (m?.role === "user" || m?.role === "assistant") &&
          typeof m.content === "string",
      ).slice(-12)
    : [];

  return streamText(
    streamGeneratedUI({
      model: ANSWER_MODEL,
      userPrompt: (body.message as string).slice(0, 4000),
      history,
      systemPrompt: answerSystemPrompt(),
      reasoningEffort: "low",
      signal: req.signal,
    }),
    { "Cache-Control": "no-store", "X-Answer-Model": ANSWER_MODEL },
  );
}
