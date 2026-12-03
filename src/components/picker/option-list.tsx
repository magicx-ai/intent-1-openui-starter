"use client";

import { defineComponent, useIsStreaming } from "@openuidev/react-lang";
import { Check } from "lucide-react";
import React from "react";
import { z } from "zod/v4";

import {
  AllowedImagesContext,
  GlyphSlot,
  KnownIconContext,
  PickIconContext,
  PickAnswerContext,
} from "@/components/picker/glyph-slot";
import { useStage } from "@/lib/stage";

// The one picker every step uses: a vertical stack of rows, each one line. A tap on a row is the
// answer. With `multiple`, each row also has a small checkbox on its left: ticking boxes collects
// several answers and brings up one wide, dark submit button under the list (a tap on the row
// itself still answers with just that row). `other` adds a last row to type an answer of your own.
// Four rows show at a time; a longer list scrolls, fading out at the bottom while
// there is more below.
const Item = z.object({
  value: z.string(),
  label: z.string(),
  detail: z.string().optional(),
  icon: z.string().optional(),
  image: z.string().optional(),
  // Where the option is, when it is a real place: the globe shows it as a pin.
  lat: z.number().optional(),
  lng: z.number().optional(),
});

const ListProps = z.object({
  name: z.string(),
  items: z.array(Item),
  multiple: z.boolean().optional(),
  other: z.string().optional(),
});

function ListView({ props }: { props: z.infer<typeof ListProps> }) {
  const streaming = useIsStreaming();
  const { commit, current } = React.useContext(PickAnswerContext);
  const allowed = React.useContext(AllowedImagesContext);
  const items = (props.items ?? []).filter((i) => i?.value && i.label);
  // A row whose icon the app cannot draw (the model named one Lucide does not have, like "taco")
  // takes the parameter's own icon instead of a placeholder. Icons stay all or nothing: a list where
  // some rows still have none shows none.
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
  // Reopened, a multi-select starts with its earlier answer ("patio, quiet") ticked.
  const [ticked, setTicked] = React.useState<string[]>(() =>
    props.multiple && current
      ? current.split(", ").filter((v) => items.some((i) => i.value === v))
      : [],
  );
  const [typing, setTyping] = React.useState(false);
  const [typed, setTyped] = React.useState("");

  const answer = (value: string, text: string) => {
    if (streaming) return;
    setChosen(value);
    commit(text);
  };
  const toggle = (value: string) =>
    setTicked((t) =>
      t.includes(value) ? t.filter((v) => v !== value) : [...t, value],
    );
  const tickedText = items
    .filter((i) => ticked.includes(i.value))
    .map((i) => i.value)
    .join(", ");

  // Options that are real places also stand on the globe behind the box (lib/stage.ts) while the
  // list is up: a pin each, lit together with its row, and a tap on a pin answers like its row.
  const pins = items.flatMap((i) =>
    typeof i.lat === "number" &&
    typeof i.lng === "number" &&
    Math.abs(i.lat) <= 90 &&
    Math.abs(i.lng) <= 180
      ? [{ value: i.value, label: i.label, lat: i.lat, lng: i.lng }]
      : [],
  );
  const pinsKey = JSON.stringify(pins);
  const owner = React.useId();
  const answerRef = React.useRef(answer);
  React.useEffect(() => {
    answerRef.current = answer;
  });
  React.useEffect(() => {
    // Not while the list is still being written, and not for a lone pin among plain options.
    if (streaming || pins.length < 2) return;
    const stage = useStage.getState();
    stage.show(owner, pins, (value) => answerRef.current(value, value));
    return () => useStage.getState().clear(owner);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pinsKey is the pins
  }, [pinsKey, streaming, owner]);
  const hot = useStage((s) => (s.owner === owner ? s.hot : undefined));
  const light = (label?: string) => {
    if (pins.length >= 2) useStage.getState().setHot(label);
  };

  // Whether rows are hidden below the fold, and the chosen row in view when the list opens.
  const rows = React.useRef<HTMLDivElement>(null);
  const [more, setMore] = React.useState(false);
  const measure = React.useCallback(() => {
    const el = rows.current;
    if (el) setMore(el.scrollTop + el.clientHeight < el.scrollHeight - 1);
  }, []);
  React.useLayoutEffect(() => {
    const el = rows.current;
    if (!el) return;
    const on = el.querySelector<HTMLElement>(".olist-row.is-on");
    if (on && on.offsetTop + on.offsetHeight > el.clientHeight)
      el.scrollTop = on.offsetTop + on.offsetHeight - el.clientHeight;
    // Once, when the list opens: later picks never move it.
  }, []);
  React.useLayoutEffect(() => {
    measure();
    const el = rows.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    // Rows arrive while the picker streams in, and typing hides some.
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    for (const row of el.children) watch.observe(row);
    return () => watch.disconnect();
  }, [measure, items.length, typing]);

  return (
    <div className="olist" data-multiple={props.multiple ? "" : undefined}>
      <div
        ref={rows}
        className={`olist-rows${more ? " has-more" : ""}`}
        onScroll={measure}
      >
        {items.map((item) => {
          const on =
            chosen === item.value ||
            (!chosen && !ticked.length && current === item.value) ||
            ticked.includes(item.value);
          const image =
            item.image && allowed.has(item.image) ? item.image : undefined;
          return (
            <div
              key={item.value}
              className={`olist-row${on ? " is-on" : ""}${hot === item.label ? " is-hot" : ""}`}
              onMouseEnter={() => light(item.label)}
              onMouseLeave={() => light(undefined)}
            >
              {props.multiple && (
                <button
                  type="button"
                  className={`olist-check${ticked.includes(item.value) ? " is-ticked" : ""}`}
                  aria-label={`Add ${item.label}`}
                  aria-pressed={ticked.includes(item.value)}
                  disabled={streaming}
                  onClick={() => toggle(item.value)}
                >
                  <Check size={12} strokeWidth={3} />
                </button>
              )}
              <button
                type="button"
                className="olist-main"
                disabled={streaming}
                onClick={() => answer(item.value, item.value)}
              >
                {image ? (
                  <img className="olist-photo" src={image} alt="" />
                ) : icons ? (
                  <GlyphSlot name={iconOf(item.icon)} size={22} />
                ) : null}
                <span className="olist-label">{item.label}</span>
                {item.detail && (
                  <span className="olist-detail">{item.detail}</span>
                )}
              </button>
            </div>
          );
        })}
        {props.other &&
          (typing ? (
            <form
              className="olist-row olist-other is-typing"
              onSubmit={(e) => {
                e.preventDefault();
                const text = typed.trim();
                if (text) answer(text, text);
              }}
            >
              <input
                // biome-ignore lint/a11y/noAutofocus: the row was tapped to type into it
                autoFocus
                className="olist-input"
                value={typed}
                placeholder={props.other}
                onChange={(e) => setTyped(e.target.value)}
                onBlur={() => !typed.trim() && setTyping(false)}
              />
            </form>
          ) : (
            <div className="olist-row olist-other">
              <button
                type="button"
                className="olist-main"
                disabled={streaming}
                onClick={() => setTyping(true)}
              >
                <span className="olist-label">{props.other}</span>
              </button>
            </div>
          ))}
      </div>
      {props.multiple && ticked.length > 0 && (
        <button
          type="button"
          className="olist-submit"
          onClick={() => answer(tickedText, tickedText)}
        >
          Done
        </button>
      )}
    </div>
  );
}

export const OptionList = defineComponent({
  name: "OptionList",
  description:
    "The picker: a vertical list, one row per option, each on one line. A tap answers. items: {value, label, detail?, icon? (lucide), image? (only an image the options came with), lat? and lng? (only when the option is a real place: its real coordinates, so the app can pin it on its map)}. multiple: rows get small checkboxes and a submit button. other: placeholder for a last row where the user types their own answer.",
  props: ListProps,
  component: ListView,
});
