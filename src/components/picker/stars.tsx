"use client";

import { defineComponent, useIsStreaming } from "@openuidev/react-lang";
import { Star } from "lucide-react";
import React from "react";
import { z } from "zod/v4";

import { PickAnswerContext } from "@/components/picker/glyph-slot";

// A minimum rating as one row of five stars. Each option is a star count ("4+ stars" → 4,
// "4.5+" → 4.5); pointing along the row fills the stars up to the nearest option and names it
// under the row, and a tap answers with it. Arrow keys step through the options, Enter answers.
// `any` adds a quiet button after the stars for an option with no minimum ("Any rating").
const Level = z.object({
  value: z.string(),
  stars: z.number(),
});

const StarsProps = z.object({
  name: z.string(),
  items: z.array(Level),
  any: z.string().optional(),
});

const MAX = 5;

function StarsView({ props }: { props: z.infer<typeof StarsProps> }) {
  const streaming = useIsStreaming();
  const { commit, current } = React.useContext(PickAnswerContext);
  const levels = (props.items ?? [])
    .filter((i) => i?.value && i.stars > 0 && i.stars <= MAX)
    .sort((a, b) => a.stars - b.stars);
  const [chosen, setChosen] = React.useState<string | undefined>(current);
  const [hover, setHover] = React.useState<number>();
  const row = React.useRef<HTMLDivElement>(null);

  const chosenIndex = levels.findIndex((l) => l.value === chosen);
  const index = hover ?? (chosenIndex >= 0 ? chosenIndex : undefined);
  const shown = index === undefined ? undefined : levels[index];

  // The option nearest to where the pointer is along the row.
  const nearest = (clientX: number) => {
    const box = row.current?.getBoundingClientRect();
    if (!box || !levels.length) return undefined;
    const at = ((clientX - box.left) / box.width) * MAX;
    let best = 0;
    levels.forEach((l, i) => {
      if (Math.abs(l.stars - at) < Math.abs(levels[best].stars - at)) best = i;
    });
    return best;
  };
  const answer = (value: string) => {
    if (streaming) return;
    setChosen(value);
    commit(value);
  };

  if (!levels.length) return null;
  const fill = shown?.stars ?? 0;

  return (
    <div className="stars">
      <div className="stars-line">
        <div
          ref={row}
          className="stars-row"
          role="slider"
          tabIndex={0}
          aria-label={props.name}
          aria-valuemin={levels[0].stars}
          aria-valuemax={levels[levels.length - 1].stars}
          aria-valuenow={shown?.stars}
          aria-valuetext={shown?.value}
          aria-disabled={streaming}
          onPointerMove={(e) => setHover(nearest(e.clientX))}
          onPointerLeave={() => setHover(undefined)}
          onClick={(e) => {
            const i = nearest(e.clientX);
            if (i !== undefined) answer(levels[i].value);
          }}
          onKeyDown={(e) => {
            const at = index ?? -1;
            if (e.key === "ArrowRight" || e.key === "ArrowUp")
              setHover(Math.min(levels.length - 1, at + 1));
            else if (e.key === "ArrowLeft" || e.key === "ArrowDown")
              setHover(Math.max(0, at - 1));
            else if (e.key === "Enter" && shown) answer(shown.value);
            else return;
            e.preventDefault();
          }}
        >
          {Array.from({ length: MAX }, (_, i) => (
            <span key={i} className="stars-star">
              <Star size={30} strokeWidth={1.6} />
              {/* The filled part of this star: whole, half, or none. */}
              <span
                className="stars-fill"
                style={{
                  width: `${Math.max(0, Math.min(1, fill - i)) * 100}%`,
                }}
              >
                <Star size={30} strokeWidth={1.6} />
              </span>
            </span>
          ))}
        </div>
        {props.any && (
          <button
            type="button"
            className={`stars-any${chosen === props.any ? " is-on" : ""}`}
            disabled={streaming}
            onClick={() => answer(props.any!)}
          >
            {props.any}
          </button>
        )}
      </div>
      <div className="stars-label" aria-hidden>
        {shown?.value ?? " "}
      </div>
    </div>
  );
}

export const Stars = defineComponent({
  name: "Stars",
  description:
    'A rating, star class or quality level as one row of five stars; a tap answers with the nearest option. items: {value, stars} with stars the option\'s place on five stars ("4+ stars" → 4, "4.5 and up" → 4.5, "5-star" → 5, "luxury" → 5, "9+ wonderful" → 4.5). any: the given option with no minimum ("Any rating"), only when one is given.',
  props: StarsProps,
  component: StarsView,
});
