"use client";

import { defineComponent, useIsStreaming } from "@openuidev/react-lang";
import React from "react";
import { z } from "zod/v4";

import { PickAnswerContext } from "@/components/picker/glyph-slot";

// The time picker, iOS style, as one piece: wheels (hour, minutes) that scroll and snap with the
// chosen row on top and only the later numbers below it, and AM/PM beside them with the other half
// always just below. Tap the hour or minutes in the top row and they become two
// boxes you type into, right where the wheels show them: the digits fill in as you go, the last two
// always the minutes once there are three or more ("130" → 1:30, "1930" → 7:30 PM), and the wheels
// turn to follow. Done (or Enter) answers with the time as text ("7:30 PM").
type Time = { h: number; m: number; pm: boolean }; // h 1–12

const ROW = 30;
const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const HALVES = ["AM", "PM"];

const pad = (n: number) => String(n).padStart(2, "0");
const text = (t: Time) => `${t.h}:${pad(t.m)} ${t.pm ? "PM" : "AM"}`;

function parse(s?: string): Time | undefined {
  const m = s?.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return undefined;
  let h = Number(m[1]);
  const pm = m[3] ? m[3].toLowerCase() === "pm" : h < 11 || h >= 12;
  if (h > 12) h -= 12;
  if (h === 0) h = 12;
  return { h, m: Math.min(Number(m[2] ?? 0), 59), pm };
}

// Typed digits → hour and minutes: up to two digits are the hour; from three on, the last two are
// the minutes and the rest the hour. A 24-hour hour (13–23) sets PM.
export function fromDigits(
  digits: string,
  pm: boolean,
): { hour: string; minutes: string; time?: Time } {
  const d = digits.replace(/\D/g, "").slice(-4);
  const hour = d.length >= 3 ? d.slice(0, -2) : d;
  const minutes = d.length >= 3 ? d.slice(-2) : "";
  const hNum = Number(hour);
  const mNum = minutes ? Number(minutes) : 0;
  if (!hour || hNum > 23 || mNum > 59) return { hour, minutes };
  const time: Time =
    hNum === 0
      ? { h: 12, m: mNum, pm: false }
      : hNum > 12
        ? { h: hNum - 12, m: mNum, pm: true }
        : { h: hNum, m: mNum, pm: hNum === 12 ? true : pm };
  return { hour, minutes, time };
}

function Wheel(props: {
  items: string[];
  index: number;
  onIndex: (i: number) => void;
  label: string;
  // Tapping the row already chosen (the top row) starts typing there.
  onChosenTap?: () => void;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const settle = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  // Only a scroll the person makes picks a value; the wheel's own moves (following typing, the
  // panel sliding in) never write back.
  const touched = React.useRef(false);
  const release = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const touch = () => {
    touched.current = true;
    // A tap on the row already chosen makes no scroll; let the flag go on its own.
    clearTimeout(release.current);
    release.current = setTimeout(() => {
      touched.current = false;
    }, 1500);
  };
  // Follow the value when it changes from elsewhere (typing, the other wheels).
  React.useEffect(() => {
    const el = ref.current;
    if (!el || Math.round(el.scrollTop / ROW) === props.index) return;
    el.scrollTo({ top: props.index * ROW, behavior: "smooth" });
  }, [props.index]);
  // The first position is set without motion.
  const first = React.useRef(props.index);
  React.useLayoutEffect(() => {
    ref.current?.scrollTo({ top: first.current * ROW });
  }, []);
  return (
    <div
      ref={ref}
      className="twheel-col"
      role="listbox"
      aria-label={props.label}
      tabIndex={0}
      onPointerDown={touch}
      onWheel={touch}
      onTouchStart={touch}
      onKeyDown={touch}
      onScroll={(e) => {
        if (!touched.current) return;
        touch(); // a long fling keeps the person's scroll alive until it settles
        const el = e.currentTarget;
        clearTimeout(settle.current);
        settle.current = setTimeout(() => {
          const i = Math.max(
            0,
            Math.min(props.items.length - 1, Math.round(el.scrollTop / ROW)),
          );
          touched.current = false;
          if (i !== props.index) props.onIndex(i);
        }, 90);
      }}
    >
      {props.items.map((item, i) => (
        <button
          key={item}
          type="button"
          role="option"
          aria-selected={i === props.index}
          className={`twheel-item${i === props.index ? " is-on" : ""}`}
          onClick={() =>
            i === props.index ? props.onChosenTap?.() : props.onIndex(i)
          }
        >
          {item}
        </button>
      ))}
    </div>
  );
}

const WheelProps = z.object({
  name: z.string(),
  initial: z.string().optional(),
});

function WheelView({ props }: { props: z.infer<typeof WheelProps> }) {
  const streaming = useIsStreaming();
  const { commit, current } = React.useContext(PickAnswerContext);
  const [time, setTime] = React.useState<Time>(
    () => parse(current) ?? parse(props.initial) ?? { h: 7, m: 0, pm: true },
  );
  const [typing, setTyping] = React.useState(false);
  const [digits, setDigits] = React.useState("");
  const typed = fromDigits(digits, time.pm);
  const input = React.useRef<HTMLInputElement>(null);

  // The input is always there (invisible over the time) and takes focus in the same tap, so the
  // first digit typed is never lost.
  const startTyping = () => {
    if (streaming || typing) return;
    setDigits("");
    setTyping(true);
  };
  const onDigits = (raw: string) => {
    const next = raw.replace(/\D/g, "").slice(-4);
    setDigits(next);
    const t = fromDigits(next, time.pm).time;
    if (t) setTime(t);
  };
  const done = () => {
    if (!streaming) commit(text(time));
  };

  // The minute wheel snaps to fives; a typed minute in between keeps its own value.
  const minuteIndex = Math.round(time.m / 5) % 12;

  // A typed minute between the fives shows as itself on the minute wheel's top row.
  const minuteItems = MINUTES.map((m, i) =>
    i === minuteIndex ? pad(time.m) : pad(m),
  );
  const type = () => {
    if (streaming) return;
    input.current?.focus();
  };

  return (
    <div className="twheel">
      <form
        className="twheel-wheels"
        onSubmit={(e) => {
          e.preventDefault();
          input.current?.blur();
          done();
        }}
      >
        <span className="twheel-band" aria-hidden />
        <Wheel
          label="Hour"
          items={HOURS.map(String)}
          index={time.h - 1}
          onIndex={(i) => setTime((t) => ({ ...t, h: i + 1 }))}
          onChosenTap={type}
        />
        <Wheel
          label="Minutes"
          items={minuteItems}
          index={minuteIndex}
          onIndex={(i) => setTime((t) => ({ ...t, m: i * 5 }))}
          onChosenTap={type}
        />
        {/* AM / PM: the chosen half on the time's row, the other always just below it. */}
        <div
          className="twheel-col twheel-half"
          role="listbox"
          aria-label="AM or PM"
        >
          {(time.pm ? ["PM", "AM"] : HALVES).map((half, i) => (
            <button
              key={half}
              type="button"
              role="option"
              aria-selected={i === 0}
              className={`twheel-item${i === 0 ? " is-on" : ""}`}
              onClick={() => {
                if (i > 0) setTime((t) => ({ ...t, pm: half === "PM" }));
              }}
            >
              {half}
            </button>
          ))}
        </div>
        {/* Always mounted, so focus lands in the same tap and the first digit is kept. */}
        <input
          ref={input}
          className="twheel-input"
          inputMode="numeric"
          autoComplete="off"
          aria-label="Type a time"
          value={digits}
          disabled={streaming}
          onFocus={startTyping}
          onChange={(e) => onDigits(e.target.value)}
          onBlur={() => setTyping(false)}
        />
        {typing && (
          <div className="twheel-typing" aria-hidden>
            <span className={`twheel-box${typed.minutes ? "" : " is-active"}`}>
              {typed.hour || <i>{time.h}</i>}
            </span>
            <span className={`twheel-box${typed.minutes ? " is-active" : ""}`}>
              {typed.minutes || <i>{pad(time.m)}</i>}
            </span>
            <span />
          </div>
        )}
      </form>
      <button
        type="button"
        className="olist-submit"
        disabled={streaming}
        onClick={done}
      >
        Done
      </button>
    </div>
  );
}

export const TimeWheel = defineComponent({
  name: "TimeWheel",
  description:
    'The time picker: iOS-style hour, minute and AM/PM wheels, tap the top row hour or minutes to type the time there. initial: the suggested time ("7:00 PM").',
  props: WheelProps,
  component: WheelView,
});
