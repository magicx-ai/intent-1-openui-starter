import lucideNames from "@/generated/lucide-names.json";
import { completeJSON } from "@/lib/generate-ui";
import { guard, readJson } from "@/lib/guard";

export const runtime = "nodejs";

const LUCIDE = new Set<string>(lucideNames);

const SYSTEM = [
  "You name the parameters of a search box for display.",
  'Answer with JSON: {"labels": {"<parameter>": {"title": "...", "icon": "..."}}} with one entry per parameter given.',
  "title: the parameter's 1–3 word Title Case name as a person would say it (category → Stay Type for hotels, dates → Travel Dates).",
  "icon: the lucide icon name (kebab-case, e.g. calendar-days, map-pin, users, bed-double) that best pictures the parameter.",
].join("\n");

// POST { context, params: [{ parameter, text }] } → { labels: { [parameter]: { title, icon } } }
// Names and icons for parameters that have no generated picker, e.g. ones AIA inferred from what
// was typed. Icons outside lucide are dropped.
export async function POST(req: Request) {
  const refused = guard(req);
  if (refused) return refused;
  const { context, params } = (await readJson(req)) as {
    context?: unknown;
    params?: unknown;
  };
  if (!Array.isArray(params) || params.length === 0 || params.length > 20)
    return Response.json(
      { error: { message: "params must be a non-empty array (max 20)" } },
      { status: 400 },
    );
  const lines = params
    .filter(
      (p): p is { parameter: string; text?: string } =>
        !!p && typeof p.parameter === "string",
    )
    .map(
      (p) =>
        `- ${p.parameter}${typeof p.text === "string" ? ` (current value: "${p.text}")` : ""}`,
    );
  // Nothing to name: no model call.
  if (lines.length === 0) return Response.json({ labels: {} });
  const user = [
    typeof context === "string" ? `The search box is for ${context}.` : null,
    "Parameters:",
    ...lines,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const answer = (await completeJSON({
      system: SYSTEM,
      user,
      signal: req.signal,
    })) as { labels?: Record<string, { title?: unknown; icon?: unknown }> };
    const labels: Record<string, { title?: string; icon?: string }> = {};
    for (const [parameter, label] of Object.entries(answer.labels ?? {})) {
      labels[parameter] = {
        title: typeof label?.title === "string" ? label.title : undefined,
        icon:
          typeof label?.icon === "string" && LUCIDE.has(label.icon)
            ? label.icon
            : undefined,
      };
    }
    return Response.json({ labels });
  } catch (err) {
    return Response.json(
      { error: { message: err instanceof Error ? err.message : String(err) } },
      { status: 502 },
    );
  }
}
