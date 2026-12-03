"use client";

import {
  defineComponent,
  useIsStreaming,
  useStateField,
} from "@openuidev/react-lang";
import {
  formatDate,
  formatDateRange,
} from "@magicx-eng/ai-autocomplete-vanilla";
import React from "react";
import { z } from "zod/v4";

import { PickAnswerContext } from "@/components/picker/glyph-slot";

// Replaces OpenUI's DatePicker (same name and leading props, so prompts are unchanged).
// The built-in one hides the calendar behind a dropdown and crashes once a range is picked
// (`from.toDateString is not a function`). Values are stored as plain text — "2026-11-08", or
// "2026-11-08 to 2026-11-13" for a range — so the submitted form reads cleanly to people and the model.
// One month, with nothing above it but its own title and the arrows. `presets`
// is still accepted, so pickers designed earlier keep working, but no longer drawn.
const RANGE_SEPARATOR = " to ";
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const DatePickerProps = z.object({
  name: z.string(),
  mode: z.enum(["single", "range"]).optional(),
  rules: z.object({ required: z.boolean().optional() }).optional(),
  presets: z.array(z.string()).optional(),
});

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s?: string) => (s ? new Date(`${s}T00:00:00`) : undefined);
function monthDays(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const days: (Date | null)[] = Array.from(
    { length: first.getDay() },
    () => null,
  );
  for (let d = 1; d <= new Date(year, month + 1, 0).getDate(); d++)
    days.push(new Date(year, month, d));
  return days;
}

function DatePickerView({ props }: { props: z.infer<typeof DatePickerProps> }) {
  const isStreaming = useIsStreaming();
  const field = useStateField<string>(props.name);
  // The answer goes straight to the page once it is whole (a preset, a full range, a single day),
  // the way the standard pickers answer.
  const { commit } = React.useContext(PickAnswerContext);
  const range = props.mode !== "single";
  const today = React.useMemo(() => iso(new Date()), []);
  const [cursor, setCursor] = React.useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [hover, setHover] = React.useState<string>();

  const value = typeof field.value === "string" ? field.value : "";
  const [from, to] = value
    .split(RANGE_SEPARATOR)
    .filter((d) => ISO_DAY.test(d));
  // While choosing the end date, preview the range under the pointer.
  const previewTo = range && from && !to && hover && hover > from ? hover : to;

  const pick = (day: string) => {
    if (isStreaming) return;
    if (!range || !from || to || day < from) {
      field.setValue(day);
      if (!range) commit(formatDate(parse(day)!));
      return;
    }
    if (day === from) return field.setValue("");
    field.setValue(`${from}${RANGE_SEPARATOR}${day}`);
    commit(formatDateRange({ start: from, end: day }));
  };

  const shift = (delta: number) =>
    setCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  const title = new Date(cursor.year, cursor.month, 1).toLocaleDateString(
    undefined,
    { month: "long", year: "numeric" },
  );

  return (
    <div className={`travel-cal${isStreaming ? " travel-cal--disabled" : ""}`}>
      <div className="travel-cal-head">
        <button
          type="button"
          className="travel-cal-step"
          aria-label="Previous month"
          onClick={() => shift(-1)}
        >
          ‹
        </button>
        <span className="travel-cal-title" aria-live="polite">
          {title}
        </span>
        <button
          type="button"
          className="travel-cal-step"
          aria-label="Next month"
          onClick={() => shift(1)}
        >
          ›
        </button>
      </div>
      <div className="travel-cal-grid" onMouseLeave={() => setHover(undefined)}>
        {WEEKDAYS.map((w, i) => (
          <span key={`${w}${i}`} className="travel-cal-weekday">
            {w}
          </span>
        ))}
        {monthDays(cursor.year, cursor.month).map((d, i) => {
          if (!d) return <span key={`blank-${i}`} />;
          const day = iso(d);
          const past = day < today;
          const isStart = day === from;
          const isEnd = day === previewTo;
          const inRange =
            !!from && !!previewTo && day > from && day < previewTo;
          const cls = [
            "travel-cal-day",
            past && "travel-cal-day--past",
            day === today && "travel-cal-day--today",
            inRange && "travel-cal-day--in",
            isStart && "travel-cal-day--start",
            isEnd && "travel-cal-day--end",
            isStart && previewTo && "travel-cal-day--has-end",
            isEnd && !to && "travel-cal-day--preview",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={day}
              type="button"
              className={cls}
              disabled={past}
              onClick={() => pick(day)}
              onMouseEnter={() => setHover(day)}
            >
              <span>{d.getDate()}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const DatePicker = defineComponent({
  name: "DatePicker",
  description:
    'Always-visible one-month calendar. mode "range" picks a start and end date; "single" picks one date.',
  props: DatePickerProps,
  component: DatePickerView,
});
