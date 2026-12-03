import { buildChoicePrompt, fromSuggestion } from "@/lib/choice-prompt";
import { PICKER_MODEL, streamGeneratedUI } from "@/lib/generate-ui";
import { streamText } from "@/lib/stream-response";
import { CHOICE_SYSTEM_PROMPT } from "@/lib/system-prompt";
import { guard } from "@/lib/guard";

export const runtime = "nodejs";

// POST { input } where input is a /suggest suggestion, a { query, context, suggestion }
// object, or a whole /suggest response. Streams back OpenUI Lang as plain text.
export async function POST(req: Request) {
  const refused = guard(req);
  if (refused) return refused;
  const { input } = (await req.json().catch(() => ({}))) as { input?: unknown };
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
  return streamText(
    streamGeneratedUI({
      model,
      userPrompt,
      systemPrompt: CHOICE_SYSTEM_PROMPT,
      signal: req.signal,
    }),
    {},
    // Dev aid: how much of the prompt the provider served from its cache.
    (usage) => {
      if (process.env.NODE_ENV !== "production")
        console.log(
          `[choice] ${model} in=${usage.promptTokens} cached=${usage.cachedTokens} out=${usage.completionTokens}`,
        );
    },
  );
}

function badRequest(message: string): Response {
  return Response.json({ error: { message } }, { status: 400 });
}
