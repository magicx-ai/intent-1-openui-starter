"use client";

import { ArrowUp } from "lucide-react";
import React from "react";

import { useEditable, type EditableOptions } from "./editable";
import { Swap } from "./motion";

// The ChatGPT-style composer. A contentEditable field run by the AI Autocomplete SDK shows what it
// understood as inline chips (with their parameter's icon); the parameter being chosen opens its
// picker above the box, plain, with no card of its own, and the box keeps its size.
export function Composer(props: {
  editable: EditableOptions;
  empty: boolean;
  placeholder: string;
  // The picker above the box, and the identity of what it shows: a new one dissolves in.
  panel?: React.ReactNode;
  panelId: string;
  loading: boolean;
  // Something to send; `complete`: every parameter is answered (one soft ring on the send button).
  ready: boolean;
  complete: boolean;
  disabled?: boolean;
  onSubmit: () => void;
  inputRef?: React.Ref<HTMLDivElement>;
}) {
  const { ref, props: fieldProps } = useEditable(props.editable);
  React.useImperativeHandle(
    props.inputRef,
    () => ref.current as HTMLDivElement,
  );

  return (
    <div className="dock-stack">
      {props.panel ? (
        <div className="composer-panel-wrap">
          <div className="composer-panel">
            <Swap id={props.panelId}>{props.panel}</Swap>
          </div>
        </div>
      ) : null}
      <div className={`composer${props.loading ? " is-loading" : ""}`}>
        <form
          className="composer-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!props.empty) props.onSubmit();
          }}
        >
          <GrowingBox>
            <div
              {...fieldProps}
              className="composer-input"
              aria-label={props.placeholder}
              aria-disabled={props.disabled}
              {...(props.disabled ? { contentEditable: false } : {})}
            />
          </GrowingBox>
          <button
            type="submit"
            className={`composer-send${props.ready ? " is-ready" : ""}${props.ready && props.complete ? " is-complete" : ""}`}
            disabled={props.empty || props.disabled}
            aria-label="Send"
          >
            <ArrowUp size={18} strokeWidth={2.4} />
          </button>
        </form>
      </div>
    </div>
  );
}

// The box once the first request is sent: plain text, no AI Autocomplete. What is typed goes to the
// agent as a follow-up question.
export function FollowUpComposer(props: {
  busy: boolean;
  disabled?: boolean;
  onSend: (message: string) => void;
}) {
  const [draft, setDraft] = React.useState("");
  const input = React.useRef<HTMLTextAreaElement>(null);
  const ready = !!draft.trim() && !props.busy && !props.disabled;
  const send = () => {
    if (!ready) return;
    props.onSend(draft.trim());
    setDraft("");
  };
  // It takes the place of the box the request was typed in, so it takes its focus too.
  React.useEffect(() => input.current?.focus(), []);
  // The box grows with what is typed, up to its max height.
  React.useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  return (
    <div className="dock-stack">
      <div className="composer">
        <form
          className="composer-row"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <textarea
            ref={input}
            className="composer-input composer-input--plain"
            rows={1}
            value={draft}
            placeholder="Ask a follow-up"
            aria-label="Ask a follow-up"
            disabled={props.disabled}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button
            type="submit"
            className={`composer-send${ready ? " is-ready" : ""}`}
            disabled={!ready}
            aria-label="Send"
          >
            <ArrowUp size={18} strokeWidth={2.4} />
          </button>
        </form>
      </div>
    </div>
  );
}

// The box's height follows its text over 340 ms with the text anchored to the bottom, so a new line
// slides in from the top and pushes the picker above it up with it.
function GrowingBox(props: { children: React.ReactElement }) {
  const box = React.useRef<HTMLDivElement>(null);
  const [height, setHeight] = React.useState<number>();
  React.useLayoutEffect(() => {
    const field = box.current?.firstElementChild as HTMLElement | null;
    if (!field) return;
    // Every resize, so a chip pushing a word onto a new line is caught too.
    const measure = () => setHeight(field.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(field);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      className="composer-grow"
      ref={box}
      style={height === undefined ? undefined : { height }}
    >
      {props.children}
    </div>
  );
}
