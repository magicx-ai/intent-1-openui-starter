// Basic protection for the server routes, each of which spends your model key. Enough for a demo
// on your own machine; before putting this on the internet, add sign-in and a real rate limiter
// (see README, "Security").
const MAX_BODY_BYTES = 32_000;
const PER_MINUTE = Number(process.env.RATE_LIMIT_PER_MINUTE) || 120;

// Requests in the last minute, by caller. In memory: resets on restart, not shared across servers.
const recent = new Map<string, number[]>();

// A refusal to send back, or null when the request may go on.
export function guard(req: Request): Response | null {
  // A page on another site may not use this server from its visitors' browsers.
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && hostOf(origin) !== host)
    return refuse(403, "cross-origin requests are not allowed");

  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES)
    return refuse(413, "request too large");

  const caller =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  const hits = (recent.get(caller) ?? []).filter((t) => now - t < 60_000);
  if (hits.length >= PER_MINUTE) return refuse(429, "too many requests");
  hits.push(now);
  recent.set(caller, hits);
  if (recent.size > 5_000) recent.clear();
  return null;
}

// The host inside an Origin header; "" for one that is no address ("null").
function hostOf(origin: string) {
  try {
    return new URL(origin).host;
  } catch {
    return "";
  }
}

const refuse = (status: number, message: string) =>
  Response.json({ error: { message } }, { status });
