"use client";

import { Renderer } from "@openuidev/react-lang";
import React from "react";

import type { ChoiceStep } from "@/lib/choice-prompt";
import {
  useGeneratedUI,
  type GenerationLimits,
  type JobState,
} from "@/lib/genui/engine";
import { readHeader, type GenHeader } from "@/lib/genui/header";
import {
  AllowedImagesContext,
  PickAnswerContext,
} from "@/components/picker/glyph-slot";
import { humanize } from "@/lib/humanize";
import { library } from "@/lib/picker-library";

// One parameter's picker, designed by the model from the AIA suggestion behind `step`, out of the
// picker library (lib/picker-library.ts). The design shows only once it is complete, so it
// dissolves in whole; until then the picker shows the parameter's name over loading rows. Reports
// the header the model wrote (title, joining word, icon) as soon as it streams in, and the user's
// pick the moment it is tapped.
export function GeneratedPicker(props: {
  step: ChoiceStep;
  limits: GenerationLimits;
  onPick: (text: string) => void;
  onHeader?: (header: GenHeader) => void;
  // Options still matching what the user has typed for this parameter (null: all of them).
  visible?: string[] | null;
  // The answer already in the box, when its chip is tapped to change it.
  current?: string;
  // Passes on the question; the header shows "skip" only when given.
  onSkip?: () => void;
}) {
  const { step } = props;
  const job = useGeneratedUI(step, props.limits, true);
  const done = job.status === "done";
  const picked = React.useRef(false);

  // The header is Pick's first line, so it can be lifted as soon as it streams in.
  const header = React.useMemo(() => readHeader(job.program), [job.program]);
  const headerKey = JSON.stringify(header ?? null);
  const onHeader = props.onHeader;
  React.useEffect(() => {
    if (header) onHeader?.(header);
    // Report only when the header's content changes, not when the callback is recreated.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headerKey]);

  // The pick lands at once: the page starts the picker's fade the moment it is tapped.
  const onPick = React.useRef(props.onPick);
  React.useEffect(() => {
    onPick.current = props.onPick;
  });
  const commit = React.useCallback((text: string) => {
    // One pick per tap: a double tap answers once. The latch lifts again shortly, so a pick the
    // page turned down does not leave the picker dead.
    if (picked.current) return;
    picked.current = true;
    setTimeout(() => (picked.current = false), 1500);
    onPick.current(text);
  }, []);
  const answer = React.useMemo(
    () => ({ commit, current: props.current, skip: props.onSkip }),
    [commit, props.current, props.onSkip],
  );

  const images = React.useMemo(
    () =>
      new Set(step.options.flatMap((o) => (o.imageUrl ? [o.imageUrl] : []))),
    [step],
  );

  // Typing filters the list the way it filters the SDK's dropdown: a row whose option no longer
  // matches is hidden. Rows that match no option are left alone.
  const rendered = React.useRef<HTMLDivElement>(null);
  const visibleKey = props.visible?.join("\u0000") ?? "";
  React.useLayoutEffect(() => {
    const root = rendered.current;
    if (!root) return;
    const kept = props.visible?.map(normalize) ?? null;
    const dropped = kept
      ? step.options
          .flatMap((o) => [o.text, o.value])
          .map(normalize)
          .filter((t) => t && !kept.includes(t))
      : [];
    for (const row of root.querySelectorAll<HTMLElement>(
      ".olist-row, .chips-item",
    )) {
      if (row.classList.contains("olist-other")) continue;
      const text = normalize(
        row.querySelector(".olist-label, .chips-label")?.textContent ?? "",
      );
      const is = (t: string) => text === t || text.startsWith(t);
      row.classList.toggle(
        "is-filtered-out",
        !!kept && dropped.some(is) && !kept.some(is),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.program, done, visibleKey, step]);

  // Until the design lands, the picker stands in its place under the parameter's own name (known
  // the moment AI Autocomplete answers), with a quiet row per option still to come.
  if (!done) {
    const rows = Math.min(4, Math.max(2, step.options.length || 3));
    return (
      <div className="gpicker is-designing" aria-busy>
        <div className="pick-root pick-loading">
          <div className="pick-head">
            <span className="pick-title">{humanize(step.parameter)}</span>
          </div>
          <div className="pick-loading-rows" aria-hidden>
            {Array.from({ length: rows }, (_, i) => (
              <span key={i} style={{ animationDelay: `${i * 70}ms` }} />
            ))}
          </div>
        </div>
      </div>
    );
  }
  // A built-in list standing in for a design the model failed to give, with the reason (a
  // missing key has its own note under the box).
  const fellBack =
    job.source === "template" && props.limits.generate && !step.valueType
      ? (job.reason ?? "no design came back")
      : undefined;
  return (
    <div className="gpicker">
      {fellBack && (
        <p className="composer-note composer-note--warn" role="status">
          Built-in list shown, because the model gave no usable design: {fellBack}
        </p>
      )}
      <div className="gpicker-render" key={job.key} ref={rendered}>
        <AllowedImagesContext.Provider value={images}>
          <PickAnswerContext.Provider value={answer}>
            <Renderer
              response={job.program}
              library={library}
              isStreaming={false}
            />
          </PickAnswerContext.Provider>
        </AllowedImagesContext.Provider>
      </div>
    </div>
  );
}

// Whether `step`'s picker is designed (shared with the GeneratedPicker drawing it: one job per step).
export function usePickerReady(
  step: ChoiceStep | null,
  limits: GenerationLimits,
): boolean {
  const job: JobState = useGeneratedUI(step, limits, true);
  return !!step && job.status === "done";
}

const normalize = (text: string) =>
  text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
