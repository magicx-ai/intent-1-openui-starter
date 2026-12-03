"use client";

import { defineComponent, useIsStreaming } from "@openuidev/react-lang";
import React from "react";
import { z } from "zod/v4";

import {
  GlyphSlot,
  KnownIconContext,
  PickAnswerContext,
  PickIconContext,
} from "@/components/picker/glyph-slot";

// Many short options as pills that wrap onto several lines. A tap answers; with `multiple`, taps
// tick pills on and off and one Done button under them answers with all the ticked ones.
const Chip = z.object({
  value: z.string(),
  label: z.string(),
  icon: z.string().optional(),
});

const ChipsProps = z.object({
  name: z.string(),
  items: z.array(Chip),
  multiple: z.boolean().optional(),
});

function ChipsView({ props }: { props: z.infer<typeof ChipsProps> }) {
  const streaming = useIsStreaming();
  const { commit, current } = React.useContext(PickAnswerContext);
  const items = (props.items ?? []).filter((i) => i?.value && i.label);
  // Same icon rule as OptionList: an unknown icon takes the parameter's own, and icons are all or
  // nothing.
  const known = React.useContext(KnownIconContext);
  const pickIcon = React.useContext(PickIconContext);
  const iconOf = (icon?: string) =>
    !icon
      ? undefined
      : known(icon)
        ? icon
        : known(pickIcon)
          ? pickIcon
          : undefined;
  const icons = items.every((i) => iconOf(i.icon));
  const [chosen, setChosen] = React.useState<string>();
  // Reopened, a multi-select starts with its earlier answer ticked.
  const [ticked, setTicked] = React.useState<string[]>(() =>
    props.multiple && current
      ? current.split(", ").filter((v) => items.some((i) => i.value === v))
      : [],
  );

  const tap = (value: string) => {
    if (streaming) return;
    if (!props.multiple) {
      setChosen(value);
      commit(value);
      return;
    }
    setTicked((t) =>
      t.includes(value) ? t.filter((v) => v !== value) : [...t, value],
    );
  };
  const tickedText = items
    .filter((i) => ticked.includes(i.value))
    .map((i) => i.value)
    .join(", ");

  return (
    <div className="chips">
      <div className="chips-wrap">
        {items.map((item) => {
          const on = props.multiple
            ? ticked.includes(item.value)
            : chosen === item.value || (!chosen && current === item.value);
          return (
            <button
              key={item.value}
              type="button"
              className={`chips-item${on ? " is-on" : ""}`}
              aria-pressed={on}
              disabled={streaming}
              onClick={() => tap(item.value)}
            >
              {icons && <GlyphSlot name={iconOf(item.icon)} size={16} />}
              <span className="chips-label">{item.label}</span>
            </button>
          );
        })}
      </div>
      {props.multiple && ticked.length > 0 && (
        <button
          type="button"
          className="olist-submit"
          onClick={() => commit(tickedText)}
        >
          Done
        </button>
      )}
    </div>
  );
}

export const Chips = defineComponent({
  name: "Chips",
  description:
    "Many short options (one or two words each) as pills that wrap onto several lines. A tap answers. items: {value, label, icon? (lucide)}. multiple: taps tick several pills and a Done button answers with all of them.",
  props: ChipsProps,
  component: ChipsView,
});
