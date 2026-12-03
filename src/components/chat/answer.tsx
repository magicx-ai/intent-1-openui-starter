"use client";

import {
  BuiltinActionType,
  buildMessage,
  Renderer,
  type ActionEvent,
} from "@openuidev/react-lang";
import { openuiChatLibrary } from "@openuidev/react-ui/genui-lib";
import { MessageSquare } from "lucide-react";
import React from "react";

import type { ChatTurn } from "@/lib/answer-chat";

import { AnswerLoading } from "./answer-loading";

// The stored user turn for a button press, as OpenUI's own chat writes it (OpenUIChat
// utils/actionMessage): the label, then "User clicked: …" with the form's values as context.
function actionMessage(event: ActionEvent): string {
  const context: unknown[] = [`User clicked: ${event.humanFriendlyMessage}`];
  const extra = event.params?.["context"];
  if (event.formState || extra !== undefined)
    context.push(event.formState ?? {});
  if (extra !== undefined) context.push(extra);
  const built = buildMessage({ content: event.humanFriendlyMessage, context });
  return event.humanFriendlyMessage
    ? built
    : built.slice(built.indexOf("\n") + 1);
}

// Answered turns: the user's messages as bubbles and the model's answers drawn by OpenUI from its
// stock chat library. A button in an answer sends the next turn, as in OpenUI's chat.
export function AnswerTurns(props: {
  turns: ChatTurn[];
  // Draws a user turn its own way (the AI Autocomplete side shows what it understood).
  renderUser?: (turn: ChatTurn) => React.ReactNode;
  onSend: (content: string, display: string) => void;
}) {
  const latest = props.turns.findLast((t) => t.role === "assistant")?.id;
  return (
    <>
      {props.turns.map((t) =>
        t.role === "user" ? (
          <React.Fragment key={t.id}>
            {props.renderUser?.(t) ?? (
              <div className="turn-user">
                <p className="bubble">{t.display}</p>
              </div>
            )}
          </React.Fragment>
        ) : (
          <div key={t.id} className="turn-assistant answer">
            {t.error ? (
              <p className="answer-error">Couldn’t answer — {t.error}</p>
            ) : !t.content ? (
              <AnswerLoading />
            ) : (
              <div
                className={`answer-render${t.id !== latest ? " is-past" : ""}`}
              >
                <Renderer
                  response={t.content}
                  library={openuiChatLibrary}
                  isStreaming={!!t.streaming}
                  onAction={(event) => {
                    if (event.type === BuiltinActionType.ContinueConversation)
                      props.onSend(
                        actionMessage(event),
                        event.humanFriendlyMessage || "Submitted",
                      );
                    else if (event.type === BuiltinActionType.OpenUrl) {
                      const url = event.params?.["url"];
                      // Only web links, opened with no handle back to this page: the URL is
                      // model output.
                      if (typeof url === "string" && /^https?:\/\//i.test(url))
                        window.open(url, "_blank", "noopener,noreferrer");
                    }
                  }}
                />
              </div>
            )}
          </div>
        ),
      )}
    </>
  );
}

// How many messages the chat took.
export function ChatStats(props: { sent: number }) {
  return (
    <span className="chat-stats" aria-live="off">
      <span>
        <MessageSquare size={13} strokeWidth={2} />
        {props.sent} {props.sent === 1 ? "message" : "messages"}
      </span>
    </span>
  );
}
