"use client";

import { defineComponent, useIsStreaming } from "@openuidev/react-lang";
import { Minus, Plus } from "lucide-react";
import React from "react";
import { z } from "zod/v4";

import { PickAnswerContext } from "@/components/picker/glyph-slot";

// A count of people or things (travelers, guests, rooms) as one number with − and + beside it,
// instead of a row per number. The answer reads beside the number ("2 travelers"), and Done (or
// Enter) answers with it.
const StepperProps = z.object({
  name: z.string(),
  min: z.number(),
  max: z.number(),
  initial: z.number().optional(),
  singular: z.string(),
  plural: z.string(),
});

function StepperView({ props }: { props: z.infer<typeof StepperProps> }) {
  const streaming = useIsStreaming();
  const { commit, current } = React.useContext(PickAnswerContext);
  const min = Math.round(Math.min(props.min, props.max));
  const max = Math.round(Math.max(props.min, props.max));
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  // Reopened, it starts at the number in the earlier answer.
  const [value, setValue] = React.useState(() => {
    const earlier = Number(current?.match(/\d+/)?.[0]);
    return clamp(Number.isFinite(earlier) ? earlier : (props.initial ?? min));
  });

  if (!props.singular || !props.plural || !(max > min)) return null;
  const answer = `${value} ${value === 1 ? props.singular : props.plural}`;

  return (
    <div
      className="stepper"
      role="spinbutton"
      tabIndex={0}
      aria-label={props.name}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={answer}
      onKeyDown={(e) => {
        if (streaming) return;
        if (e.key === "Enter") commit(answer);
        else if (e.key === "ArrowUp" || e.key === "ArrowRight")
          setValue((v) => clamp(v + 1));
        else if (e.key === "ArrowDown" || e.key === "ArrowLeft")
          setValue((v) => clamp(v - 1));
        else return;
        e.preventDefault();
      }}
    >
      <div className="stepper-row">
        <button
          type="button"
          className="stepper-button"
          aria-label="One fewer"
          disabled={streaming || value <= min}
          onClick={() => setValue((v) => clamp(v - 1))}
        >
          <Minus size={18} strokeWidth={2} />
        </button>
        <div className="stepper-answer" aria-hidden>
          <span className="stepper-number">{value}</span>
          <span className="stepper-unit">
            {value === 1 ? props.singular : props.plural}
          </span>
        </div>
        <button
          type="button"
          className="stepper-button"
          aria-label="One more"
          disabled={streaming || value >= max}
          onClick={() => setValue((v) => clamp(v + 1))}
        >
          <Plus size={18} strokeWidth={2} />
        </button>
      </div>
      <button
        type="button"
        className="olist-submit"
        disabled={streaming}
        onClick={() => commit(answer)}
      >
        Done
      </button>
    </div>
  );
}

export const Stepper = defineComponent({
  name: "Stepper",
  description:
    'A count of people or things as one number with − and + (travelers, guests, party size, rooms, bags). min, max: the smallest and largest given count; initial: the likeliest count. singular, plural: what is counted, lowercase ("traveler", "travelers"); the answer is "2 travelers".',
  props: StepperProps,
  component: StepperView,
});
