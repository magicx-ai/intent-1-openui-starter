"use client";

import { defineComponent, useIsStreaming } from "@openuidev/react-lang";
import React from "react";
import { z } from "zod/v4";

import { PickAnswerContext } from "@/components/picker/glyph-slot";

// A limit on one number (a price cap, a distance, a wait) as one handle on a track. The answer
// reads above the track as you drag ("Under $350 a night"), and Done (or Enter) answers with it. `format` is the answer's wording with {} where the number goes.
const SliderProps = z.object({
  name: z.string(),
  min: z.number(),
  max: z.number(),
  step: z.number().optional(),
  initial: z.number().optional(),
  format: z.string(),
});

// The answer as it goes into the sentence ("under $350 a night"); shown above the track with a
// capital letter.
const say = (format: string, n: number) =>
  format.includes("{}")
    ? format.replace("{}", n.toLocaleString("en-US"))
    : `${format} ${n.toLocaleString("en-US")}`;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const TIERS = ["Budget friendly", "Mid-range", "Premium", "Luxury"];

function SliderView({ props }: { props: z.infer<typeof SliderProps> }) {
  const streaming = useIsStreaming();
  const { commit, current } = React.useContext(PickAnswerContext);
  const min = Math.min(props.min, props.max);
  const max = Math.max(props.min, props.max);
  const step = props.step && props.step > 0 ? props.step : 1;
  const clamp = (n: number) =>
    Math.min(max, Math.max(min, Math.round((n - min) / step) * step + min));
  // Reopened, the handle starts at the number in the earlier answer.
  const [value, setValue] = React.useState(() => {
    const earlier = Number(
      current?.replace(/,/g, "").match(/\d+(\.\d+)?/)?.[0],
    );
    return clamp(
      Number.isFinite(earlier) ? earlier : (props.initial ?? (min + max) / 2),
    );
  });

  if (!props.format || !(max > min)) return null;
  const at = ((value - min) / (max - min)) * 100;
  // A price cap also says which part of the range it sits in (the reel's budget panel), with the
  // ends of the range under the track. Shown on a stage only (stage.css).
  const money = /\$|night|budget/i.test(props.format);
  const tier = TIERS[Math.min(TIERS.length - 1, Math.floor(at / 25))];

  return (
    <div className={`slider${money ? " slider--money" : ""}`}>
      <div className="slider-answer" aria-hidden>
        {capital(say(props.format, value))}
      </div>
      {money && (
        <div className="slider-tiers" aria-hidden>
          {TIERS.map((t) => (
            <span key={t} className={t === tier ? "is-on" : undefined}>
              {t}
            </span>
          ))}
        </div>
      )}
      <input
        type="range"
        className="slider-track"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={streaming}
        aria-label={props.name}
        aria-valuetext={say(props.format, value)}
        style={{ "--at": `${at}%` } as React.CSSProperties}
        onChange={(e) => setValue(Number(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(say(props.format, value));
        }}
      />
      {money && (
        <div className="slider-ends" aria-hidden>
          <span>${min.toLocaleString("en-US")}</span>
          <span>${max.toLocaleString("en-US")}</span>
        </div>
      )}
      <button
        type="button"
        className="olist-submit"
        disabled={streaming}
        onClick={() => commit(say(props.format, value))}
      >
        Done
      </button>
    </div>
  );
}

export const Slider = defineComponent({
  name: "Slider",
  description:
    'A limit on one number as one handle on a track (a price cap, a distance, a wait). min, max, step: the track, in the options\' unit; initial: the likeliest given limit. format: the answer with {} where the number goes ("under ${} a night", "within {} miles", "under {} min").',
  props: SliderProps,
  component: SliderView,
});
