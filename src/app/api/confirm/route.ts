import { completeJSON } from "@/lib/generate-ui";
import { guard } from "@/lib/guard";

export const runtime = "nodejs";

const SYSTEM = [
  "You write the assistant's one-line confirmation in a chat app, right after the user sends a request built from picks.",
  'Answer with JSON: {"text": "..."}.',
  "text: one short sentence (under 16 words) saying what is now being done, in the picks' own words, ending with a period.",
  'Examples: "You\'re booked at Delfina for 3 on November 18 at 7:00pm." / "Finding you a date spot in Mission." / "Looking for Thai delivery under $20 for 2."',
  "No greeting, no question, no emoji.",
].join("\n");

// POST { context, request, steps: string[] } → { text }
// The confirmation under a sent request's steps.
export async function POST(req: Request) {
  const refused = guard(req);
  if (refused) return refused;
  const { context, request, steps } = (await req.json().catch(() => ({}))) as {
    context?: unknown;
    request?: unknown;
    steps?: unknown;
  };
  if (typeof request !== "string" || !request.trim())
    return Response.json(
      { error: { message: "request is required" } },
      { status: 400 },
    );
  const user = [
    typeof context === "string" ? `The app is for ${context}.` : null,
    `The request: "${request}"`,
    Array.isArray(steps) && steps.length
      ? `Its picks, in order: ${steps.filter((s) => typeof s === "string").join(" / ")}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");
  try {
    const answer = (await completeJSON({
      system: SYSTEM,
      user,
      signal: req.signal,
    })) as { text?: unknown };
    if (typeof answer.text !== "string" || !answer.text.trim())
      throw new Error("no text");
    return Response.json({ text: answer.text.trim() });
  } catch (err) {
    return Response.json(
      { error: { message: err instanceof Error ? err.message : String(err) } },
      { status: 502 },
    );
  }
}
