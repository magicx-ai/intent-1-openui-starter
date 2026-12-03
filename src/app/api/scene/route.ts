import { PICKER_MODEL, streamGeneratedUI } from "@/lib/generate-ui";
import { buildScenePrompt, SCENE_SYSTEM_PROMPT } from "@/lib/scene-prompt";
import { guard } from "@/lib/guard";

export const runtime = "nodejs";

// POST { said, context?, userLocation? }: the globe's scene for what the user has said, as OpenUI
// Lang (one MapScene). A second, much smaller kind of model call beside the pickers: a few hundred
// tokens in, about a hundred out. Every field is cut short before it reaches the model.
export async function POST(req: Request) {
  const refused = guard(req);
  if (refused) return refused;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const short = (v: unknown, max: number) =>
    typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;
  const said = short(body.said, 300);
  if (!said)
    return Response.json(
      { error: { message: "said is required" } },
      { status: 400 },
    );
  let text = "";
  try {
    for await (const event of streamGeneratedUI({
      model: PICKER_MODEL,
      systemPrompt: SCENE_SYSTEM_PROMPT,
      userPrompt: buildScenePrompt({
        said,
        context: short(body.context, 200),
        userLocation: short(body.userLocation, 80),
      }),
      signal: req.signal,
    })) {
      if (event.type === "text") text += event.text;
    }
  } catch (err) {
    return Response.json(
      { error: { message: err instanceof Error ? err.message : String(err) } },
      { status: 502 },
    );
  }
  return new Response(text, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
