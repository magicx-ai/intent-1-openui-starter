"use client";

import {
  defineComponent,
  useIsStreaming,
  useStateField,
} from "@openuidev/react-lang";
import { Check } from "lucide-react";
import React from "react";
import { z } from "zod/v4";

// Playful, interactive inputs that suit any product: a time scrubber, a strip of days, a level
// picker, mood tiles, a swipe deck and must-have/nice-to-have chips. Each stores its answer under
// `name`, like the built-in fields.

// ---------- TimeScrubber ----------

// "6:00 PM", "7 pm", "19:30", "8" → minutes after midnight (a bare hour reads as evening).
function minutesOf(text: string): number | undefined {
  const m = text.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!m) return undefined;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ampm = m[3]?.toLowerCase();
  if (ampm === "pm" && h < 12) h += 12;
  if (ampm === "am" && h === 12) h = 0;
  if (!ampm && h < 11) h += 12;
  return h * 60 + min;
}

const ScrubberProps = z.object({
  name: z.string(),
  times: z.array(z.string()),
});

function ScrubberView({ props }: { props: z.infer<typeof ScrubberProps> }) {
  const isStreaming = useIsStreaming();
  const field = useStateField<string>(props.name);
  const times = (props.times ?? []).filter((t) => typeof t === "string");
  // Positions along the track: by clock time when every option reads as one, else evenly.
  const mins = times.map(minutesOf);
  const timed = mins.every((m) => m !== undefined) && times.length > 1;
  const lo = timed ? Math.min(...(mins as number[])) - 30 : 0;
  const hi = timed ? Math.max(...(mins as number[])) + 30 : times.length - 1;
  const at = (i: number) =>
    times.length < 2
      ? 50
      : timed
        ? (((mins[i] as number) - lo) / (hi - lo)) * 100
        : 8 + (i / (times.length - 1)) * 84;
  const track = React.useRef<HTMLDivElement>(null);
  const [drag, setDragState] = React.useState<number>();
  // The latest position, for the release (state may not have re-rendered since the last move).
  const dragRef = React.useRef<number>(undefined);
  const setDrag = (i: number | undefined) => {
    dragRef.current = i;
    setDragState(i);
  };
  const chosen = times.indexOf(String(field.value ?? ""));
  const shown = drag ?? (chosen >= 0 ? chosen : undefined);

  const nearest = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    const pct = ((clientX - r.left) / r.width) * 100;
    let best = 0;
    times.forEach((_, i) => {
      if (Math.abs(at(i) - pct) < Math.abs(at(best) - pct)) best = i;
    });
    return best;
  };

  return (
    <div className="scrubber">
      <div className="scrubber-readout" key={shown ?? -1}>
        {shown !== undefined ? times[shown] : "Drag to pick a time"}
      </div>
      <div
        className={`scrubber-track${drag !== undefined ? " is-dragging" : ""}`}
        ref={track}
        onPointerDown={(e) => {
          if (isStreaming) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag(nearest(e.clientX));
        }}
        onPointerMove={(e) => {
          if (dragRef.current !== undefined) setDrag(nearest(e.clientX));
        }}
        onPointerUp={(e) => {
          if (dragRef.current === undefined) return;
          const i = nearest(e.clientX);
          setDrag(undefined);
          field.setValue(times[i]);
        }}
      >
        <div className="scrubber-rail" />
        {times.map((t, i) => (
          <span
            key={t}
            className={`scrubber-tick${i === shown ? " is-on" : ""}`}
            style={{ left: `${at(i)}%` }}
          >
            <i />
            <small>{t}</small>
          </span>
        ))}
        {shown !== undefined && (
          <span className="scrubber-thumb" style={{ left: `${at(shown)}%` }} />
        )}
      </div>
    </div>
  );
}

export const TimeScrubber = defineComponent({
  name: "TimeScrubber",
  description:
    'A draggable timeline for options that are times of day ("6:00 PM", "7:30 PM"): the user drags a handle that snaps to each time. times are the options\' values exactly, in order.',
  props: ScrubberProps,
  component: ScrubberView,
});

// ---------- DayStrip ----------

const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const StripProps = z.object({
  name: z.string(),
  presets: z.array(z.string()).optional(),
  days: z.number().optional(),
});

function StripView({ props }: { props: z.infer<typeof StripProps> }) {
  const isStreaming = useIsStreaming();
  const field = useStateField<string>(props.name);
  const days = React.useMemo(() => {
    const start = new Date();
    return Array.from(
      { length: Math.min(Math.max(props.days ?? 14, 3), 31) },
      (_, i) => {
        const d = new Date(
          start.getFullYear(),
          start.getMonth(),
          start.getDate() + i,
        );
        return d;
      },
    );
  }, [props.days]);
  const value = String(field.value ?? "");
  return (
    <div className="daystrip">
      {(props.presets ?? []).map((p) => (
        <button
          key={`p:${p}`}
          type="button"
          className={`daystrip-preset${value === p ? " is-on" : ""}`}
          disabled={isStreaming}
          onClick={() => field.setValue(p)}
        >
          {p}
        </button>
      ))}
      {days.map((d, i) => {
        const iso = isoOf(d);
        return (
          <button
            key={iso}
            type="button"
            className={`daystrip-day${value === iso ? " is-on" : ""}`}
            disabled={isStreaming}
            onClick={() => field.setValue(iso)}
          >
            <small>
              {i === 0
                ? "Today"
                : d.toLocaleDateString("en-US", { weekday: "short" })}
            </small>
            <b>{d.getDate()}</b>
            <small>{d.toLocaleDateString("en-US", { month: "short" })}</small>
          </button>
        );
      })}
    </div>
  );
}

export const DayStrip = defineComponent({
  name: "DayStrip",
  description:
    'A swipeable row of the coming days (weekday and date) for picking one day soon, with the options that are day phrases ("tonight", "this weekend") as presets up front. For a range of dates or dates far ahead use DatePicker.',
  props: StripProps,
  component: StripView,
});

// ---------- LevelPicker ----------

const LevelProps = z.object({
  name: z.string(),
  symbol: z.string(),
  items: z.array(
    z.object({ value: z.string(), label: z.string(), level: z.number() }),
  ),
});

function LevelView({ props }: { props: z.infer<typeof LevelProps> }) {
  const isStreaming = useIsStreaming();
  const field = useStateField<string>(props.name);
  const items = (props.items ?? []).filter(
    (i) => i && typeof i.value === "string",
  );
  const max = Math.min(Math.max(...items.map((i) => i.level ?? 1), 1), 6);
  const [hover, setHover] = React.useState<number>();
  const chosen = items.find((i) => i.value === field.value);
  const level = hover ?? chosen?.level ?? 0;
  const at = (n: number) => items.find((i) => Math.round(i.level) === n);
  const label = (hover !== undefined ? at(hover) : chosen)?.label;
  return (
    <div className="level" onPointerLeave={() => setHover(undefined)}>
      <div className="level-row" role="radiogroup">
        {Array.from({ length: max }, (_, i) => {
          const n = i + 1;
          const item = at(n);
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={chosen?.level === n}
              aria-label={item?.label ?? String(n)}
              className={`level-step${n <= level ? " is-on" : ""}`}
              disabled={isStreaming || !item}
              onPointerEnter={() => item && setHover(n)}
              onClick={() => item && field.setValue(item.value)}
            >
              {props.symbol}
            </button>
          );
        })}
      </div>
      <div className="level-label">{label ?? "Pick a level"}</div>
    </div>
  );
}

export const LevelPicker = defineComponent({
  name: "LevelPicker",
  description:
    'Options that are levels of one thing (price tiers $–$$$$, spice, noise, intensity, difficulty) as a row of a repeated symbol that fills up to the level: symbol is one short character or emoji ("$", "🌶", "●"); items: {value, label, level} with level 1 for the lowest.',
  props: LevelProps,
  component: LevelView,
});

// ---------- Surprise me ----------

// Picks a random option with a short shuffle across the tiles.
export function useSurprise(count: number, choose: (i: number) => void) {
  const [spin, setSpin] = React.useState<number>();
  const go = () => {
    if (!count || spin !== undefined) return;
    const target = Math.floor(Math.random() * count);
    let step = 0;
    const steps = count * 2 + target;
    const tick = () => {
      setSpin(step % count);
      if (step++ < steps) setTimeout(tick, 50 + step * 6);
      else {
        setSpin(undefined);
        choose(target);
      }
    };
    tick();
  };
  return { spin, go };
}

// ---------- PriorityChips ----------

const PriorityProps = z.object({
  name: z.string(),
  items: z.array(z.object({ value: z.string(), label: z.string() })),
});

function PriorityView({ props }: { props: z.infer<typeof PriorityProps> }) {
  const isStreaming = useIsStreaming();
  const field = useStateField<Record<string, string>>(props.name);
  const items = (props.items ?? []).filter(
    (i) => i && typeof i.value === "string",
  );
  const state = (
    field.value && typeof field.value === "object" ? field.value : {}
  ) as Record<string, string>;
  const cycle = (v: string) => {
    const next = { ...state };
    if (!next[v]) next[v] = "nice";
    else if (next[v] === "nice") next[v] = "must";
    else delete next[v];
    field.setValue(next);
  };
  return (
    <div className="priority">
      <div className="priority-chips">
        {items.map((item) => {
          const s = state[item.value];
          return (
            <button
              key={item.value}
              type="button"
              className={`priority-chip${s ? ` is-${s}` : ""}`}
              disabled={isStreaming}
              onClick={() => cycle(item.value)}
            >
              {s === "must" && <Check size={14} strokeWidth={2.6} />}
              {item.label}
            </button>
          );
        })}
      </div>
      <small className="priority-hint">
        Tap once for nice to have, twice for must have
      </small>
    </div>
  );
}

export const PriorityChips = defineComponent({
  name: "PriorityChips",
  description:
    'Several options the user may want with different importance (amenities, dietary needs, features): tap once for nice to have, twice for must have. items: {value, label} with value exactly the option\'s value. Needs answer, e.g. "{amenities}".',
  props: PriorityProps,
  component: PriorityView,
});
