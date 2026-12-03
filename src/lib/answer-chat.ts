"use client";

import React from "react";

import { errorText } from "./stream-response";


// One message in an answered chat. `content` is what the model sees (for a button press, OpenUI's
// stored form: the label plus the form's values); `display` is what the bubble shows.
export type ChatTurn = {
  id: number;
  role: "user" | "assistant";
  display: string;
  content: string;
  streaming?: boolean;
  error?: string;
};

// How much earlier chat goes with a message, in characters (under the server's 32 KB limit).
const HISTORY_CHARS = 20_000;

// A chat answered by /api/answer (OpenUI's stock chat library, the larger model).
export function useAnswerChat() {
  const [turns, setTurns] = React.useState<ChatTurn[]>([]);
  const nextId = React.useRef(0);
  const history = React.useRef<ChatTurn[]>([]);
  React.useEffect(() => {
    history.current = turns;
  });
  const abort = React.useRef<AbortController>(undefined);
  React.useEffect(() => () => abort.current?.abort(), []);

  const busy = turns.some((t) => t.streaming);
  const sent = turns.filter((t) => t.role === "user").length;

  const send = React.useCallback(
    async (content: string, display = content) => {
      // The newest turns that fit: the server reads the last 12 and refuses a body over 32 KB, so
      // older turns of a long chat are left out rather than the whole request failing.
      const before: { role: ChatTurn["role"]; content: string }[] = [];
      let size = content.length;
      for (const t of history.current
        .filter((t) => !t.streaming && !t.error && t.content)
        .slice(-12)
        .reverse()) {
        size += t.content.length;
        if (size > HISTORY_CHARS) break;
        before.unshift({ role: t.role, content: t.content });
      }
      const user: ChatTurn = {
        id: nextId.current++,
        role: "user",
        display,
        content,
      };
      const reply: ChatTurn = {
        id: nextId.current++,
        role: "assistant",
        display: "",
        content: "",
        streaming: true,
      };
      setTurns((prev) => [...prev, user, reply]);
      const patch = (p: Partial<ChatTurn>) =>
        setTurns((prev) =>
          prev.map((t) => (t.id === reply.id ? { ...t, ...p } : t)),
        );

      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;

      try {
        const res = await fetch("/api/answer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            history: before,
            message: content,
          }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body)
          throw new Error((await errorText(res)).slice(0, 300));
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let text = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          text += decoder.decode(value, { stream: true });
          patch({ content: text });
        }
        patch({ content: text, streaming: false });
      } catch (err) {
        if (controller.signal.aborted) return;
        patch({
          streaming: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [],
  );

  return { turns, busy, sent, send };
}
