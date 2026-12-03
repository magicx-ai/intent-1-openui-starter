import { hasModelKey } from "@/lib/generate-ui";

export const runtime = "nodejs";

// Server-side pass-through for the AI Autocomplete SDK, so the product key stays out of the
// browser. The SDK is pointed at /api/aia/suggest; this route adds the key and forwards the request
// body untouched.
//   AIA_API_KEY           your product's public key (pk_v1_...)
//   AIA_SUGGEST_ENDPOINT  default https://api.ai-autocomplete.com/api/suggest
//   AIA_ORIGIN            optional Origin header, for keys restricted to allowed origins
const ENDPOINT =
  process.env.AIA_SUGGEST_ENDPOINT ||
  "https://api.ai-autocomplete.com/api/suggest";

type Params = { params: Promise<{ path: string[] }> };

// GET /api/aia/status: which keys are set, so the page can say what is missing.
export async function GET(_req: Request, { params }: Params) {
  const { path } = await params;
  if (path.join("/") !== "status")
    return Response.json({ error: { message: "not found" } }, { status: 404 });
  return Response.json({
    aia: Boolean(process.env.AIA_API_KEY),
    model: hasModelKey(),
  });
}

export async function POST(req: Request, { params }: Params) {
  const route = (await params).path.join("/");
  // The SDK reports funnel telemetry next to /suggest; the demo keeps it local.
  if (route === "telemetry/events") return new Response(null, { status: 204 });
  if (route !== "suggest")
    return Response.json({ error: { message: "not found" } }, { status: 404 });

  const key = process.env.AIA_API_KEY;
  if (!key)
    return Response.json(
      { error: { message: "AIA_API_KEY is not set" } },
      { status: 503 },
    );

  const upstream = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
      ...(process.env.AIA_ORIGIN && { Origin: process.env.AIA_ORIGIN }),
    },
    body: await req.text(),
    signal: req.signal,
  });

  return new Response(await upstream.text(), {
    status: upstream.status,
    headers: {
      "Content-Type":
        upstream.headers.get("Content-Type") ?? "application/json",
    },
  });
}
