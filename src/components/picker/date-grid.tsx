"use client";

import { defineComponent, useIsStreaming } from "@openuidev/react-lang";
import React from "react";
import { z } from "zod/v4";

import { PickAnswerContext } from "@/components/picker/glyph-slot";

// The date picker: the AI Autocomplete SDK's own month grid (its DateGrid, as the js SDK draws it
// in the dropdown: "‹ November 2026 ›", the weekday letters, a 7-column month with past days
// dimmed, today ringed and the answer filled). A tap answers with the day the way the SDK writes
// it into the text ("November 8").
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const spoken = (d: Date) =>
  d.toLocaleDateString("en-US", { month: "long", day: "numeric" });

const GridProps = z.object({ name: z.string() });

function GridView() {
  const streaming = useIsStreaming();
  const { commit, current } = React.useContext(PickAnswerContext);
  const today = React.useMemo(() => iso(new Date()), []);
  const [view, setView] = React.useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [chosen, setChosen] = React.useState<string>();
  const shift = (delta: number) =>
    setView((v) => new Date(v.getFullYear(), v.getMonth() + delta, 1));
  const days: (Date | null)[] = [
    ...Array.from({ length: view.getDay() }, () => null),
    ...Array.from(
      {
        length: new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate(),
      },
      (_, i) => new Date(view.getFullYear(), view.getMonth(), i + 1),
    ),
  ];
  return (
    <div className="dgrid" data-aia-datepicker="">
      <div className="dgrid-header">
        <button
          type="button"
          className="dgrid-nav"
          aria-label="Previous month"
          onClick={() => shift(-1)}
        >
          ‹
        </button>
        <span className="dgrid-month" aria-live="polite">
          {view.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
        </span>
        <button
          type="button"
          className="dgrid-nav"
          aria-label="Next month"
          onClick={() => shift(1)}
        >
          ›
        </button>
      </div>
      <div className="dgrid-weekdays" aria-hidden>
        {WEEKDAYS.map((w, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: weekday letters repeat (T, S)
          <span key={i} className="dgrid-weekday">
            {w}
          </span>
        ))}
      </div>
      <div className="dgrid-grid">
        {days.map((d, i) => {
          // biome-ignore lint/suspicious/noArrayIndexKey: blank cells before the 1st have no identity
          if (!d) return <span key={`pad-${i}`} className="dgrid-cell" />;
          const day = iso(d);
          const selected = chosen ? chosen === day : current === spoken(d);
          return (
            <button
              key={day}
              type="button"
              disabled={streaming}
              className={[
                "dgrid-cell",
                "dgrid-day",
                day < today && "is-past",
                day === today && "is-today",
                selected && "is-selected",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => {
                setChosen(day);
                commit(spoken(d));
              }}
            >
              <span className="dgrid-number">{d.getDate()}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const DateGrid = defineComponent({
  name: "DateGrid",
  description:
    "The date picker, for any one day: the AI Autocomplete SDK's month calendar. A tap answers.",
  props: GridProps,
  component: GridView,
});
