import type { StreamEvent } from "./generate-ui";

// Streams a model call back as plain text. It waits for the first piece before answering, so a
// call that fails at once (a wrong key, an unknown model, a quota) is a 502 carrying the
// provider's own message, not a stream that just drops.
export async function streamText(
  events: AsyncGenerator<StreamEvent>,
  headers: Record<string, string> = {},
  onUsage?: (usage: Extract<StreamEvent, { type: "usage" }>) => void,
): Promise<Response> {
  let first: IteratorResult<StreamEvent>;
  try {
    first = await events.next();
  } catch (err) {
    return Response.json(
      { error: { message: err instanceof Error ? err.message : String(err) } },
      { status: 502 },
    );
  }
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // Some providers repeat usage on every chunk; the last one is the total.
      let usage: Extract<StreamEvent, { type: "usage" }> | undefined;
      const take = (event: StreamEvent) => {
        if (event.type === "text") controller.enqueue(encoder.encode(event.text));
        else usage = event;
      };
      try {
        if (!first.done) take(first.value);
        for await (const event of events) take(event);
      } catch (err) {
        controller.error(err);
        return;
      }
      if (usage) onUsage?.(usage);
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", ...headers },
  });
}

// The message inside a route's error reply ({ error: { message } }), else the reply as it came.
export async function errorText(res: Response): Promise<string> {
  const body = await res.text();
  try {
    const message = JSON.parse(body)?.error?.message;
    if (typeof message === "string") return message;
  } catch {}
  return body || `HTTP ${res.status}`;
}
