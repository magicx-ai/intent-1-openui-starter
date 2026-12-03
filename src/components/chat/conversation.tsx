"use client";

import {
  useAIAutocomplete,
  type CompletedParamState,
  type Suggestion,
  type SuggestionOption,
} from "@magicx-eng/ai-autocomplete-react";
import { Renderer } from "@openuidev/react-lang";
import React from "react";

import { demo } from "@/demo.config";
import { useAnswerChat } from "@/lib/answer-chat";
import { fromSuggestion, type ChoiceStep } from "@/lib/choice-prompt";
import {
  startOver,
  useGeneratedUI,
  type GenerationLimits,
} from "@/lib/genui/engine";
import type { GenHeader } from "@/lib/genui/header";
import { useParamLabels } from "@/lib/genui/labels";
import { humanize } from "@/lib/humanize";
import { useIconSvgs } from "@/lib/icon-svg";
import { sceneLibrary } from "@/lib/scene-library";
import { sceneFor, useStage } from "@/lib/stage";

import { AnswerTurns, ChatStats } from "./answer";
import { Composer, FollowUpComposer } from "./composer";
import { GeneratedPicker, usePickerReady } from "./generated-picker";
import { Greeting } from "./greeting";
import { FADE_MS } from "./morph";
import { Submitted, type SentStep, type SubmittedTurn } from "./submitted";

// A parameter's display name and icon: its picker's generated header, else a generated label (for
// parameters that never had a picker), else its wire name.
export type Label = { title: string; icon?: string };

// One understood parameter of the query, in the order it appears in the text.
export type Entry = {
  id: string;
  // Stable across responses (the SDK re-ids inferred params on every response): one per parameter.
  key: string;
  kind: "completed" | "identified";
  parameter: string;
  value: string;
  param?: CompletedParamState;
};

// How long a confirmation may take before a plain one stands in.
const CONFIRM_TIMEOUT_MS = 2500;

// A chat with one AI Autocomplete product. The SDK (headless) owns the query: typing, requests,
// completed and inferred params, re-edit. The picker for the parameter being chosen is designed by
// the model from this app's picker library and sits above the box; the chips in the box are the
// only record while picking, and a tapped chip reopens its picker there. AI Autocomplete builds the
// first request only: once it is sent, the box is a plain one for follow-up questions to the model
// that answers.
// Next.js writes NEXT_PUBLIC_ values into the page at build time (.env).
export const AIA_KEY = process.env.NEXT_PUBLIC_AIA_KEY ?? "";

// MapLibre touches `window` at import: the globe loads in the browser only, and only when on.
const StageMap = React.lazy(() => import("@/components/globe/stage-map"));

export function Conversation(props: {
  live: boolean;
  limits: GenerationLimits;
  // Whether the globe is up (demo.config.ts, until the first request is sent).
  onStage?: (on: boolean) => void;
}) {
  const { limits } = props;
  // What the picker's model is told the search box is for (demo.config.ts). Empty is fine.
  const context = demo.description;
  const [error, setError] = React.useState<string>();
  // Sent queries, by the message they sent: each shows as the sentence, its steps and the
  // confirmation, then the answer the larger model generates for it.
  const [turns, setTurns] = React.useState<Record<string, SubmittedTurn>>({});
  const chat = useAnswerChat();
  const sentAny = Object.keys(turns).length > 0;
  // The picker that was just tapped: it stays, fading out over 1.5s, until the next one is ready to
  // dissolve in over it. `answered`: AIA's answer to the pick has come back.
  const [held, setHeld] = React.useState<{
    suggestion: Suggestion;
    step: ChoiceStep;
    since: number;
    answered: boolean;
    over: boolean;
  }>();
  // The picker each answer was tapped in, by parameter: changing the answer brings the same one
  // back, also for questions that come with no fixed options (a map to pick a place on).
  const [askedWith, setAskedWith] = React.useState<Record<string, ChoiceStep>>(
    {},
  );
  const heldTimer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  React.useEffect(() => () => clearTimeout(heldTimer.current), []);
  const latest = React.useRef<() => void>(() => {});
  const input = React.useRef<HTMLDivElement>(null);

  // What the app knows about the user, for Intent-1 to tailor its options to: where they are.
  const additionalContext = React.useMemo(
    () => (demo.userLocation ? { user_location: demo.userLocation } : undefined),
    [],
  );

  const sdk = useAIAutocomplete({
    // The SDK talks to Intent-1 itself, straight from the browser, with your public key. A public
    // key (pk_v1_...) is made for that; never put a secret key (sk_v1_...) here.
    apiConfig: { apiKey: AIA_KEY },
    closeDropdownOnBlur: false,
    showProducts: false,
    additionalContext,
    onSubmit: () => latest.current(),
    onError: (e) => {
      setError(e.message);
      setHeld((h) => h && { ...h, answered: true });
    },
    onResult: () => {
      setError(undefined);
      setHeld((h) => h && { ...h, answered: true });
    },
  });
  const text: string = sdk.inputProps.value;
  // The SDK's latest state, for picks that land after a short delay.
  const live = React.useRef(sdk);
  React.useEffect(() => {
    live.current = sdk;
  });

  const entries: Entry[] = React.useMemo(
    () =>
      sdk.segments
        .flatMap((s): Omit<Entry, "key">[] =>
          s.type === "completed"
            ? [
                {
                  id: s.param.id,
                  kind: "completed",
                  parameter: s.param.suggestionParameter || s.param.parameter,
                  value: s.value,
                  param: s.param,
                },
              ]
            : s.type === "identified"
              ? [
                  {
                    id: s.param.id,
                    kind: "identified",
                    parameter: s.param.parameter,
                    value: s.value,
                  },
                ]
              : [],
        )
        .map((e, i, all) => ({
          ...e,
          key:
            all.findIndex((o) => o.parameter === e.parameter) === i
              ? e.parameter
              : `${e.parameter}#${i}`,
        })),
    [sdk.segments],
  );
  // Headers the model wrote for each parameter's picker (title, joining word, icons).
  const [headers, setHeaders] = React.useState<Record<string, GenHeader>>({});
  const onHeader = React.useCallback((parameter: string, header: GenHeader) => {
    setHeaders((prev) =>
      JSON.stringify(prev[parameter]) === JSON.stringify(header)
        ? prev
        : { ...prev, [parameter]: header },
    );
  }, []);
  const labels = useParamLabels(
    context,
    entries
      .filter((e) => !headers[e.parameter]?.icon)
      .map((e) => ({ parameter: e.parameter, text: e.value })),
    limits,
  );
  const labelFor = (parameter: string): Label => ({
    title:
      headers[parameter]?.title ||
      labels[parameter]?.title ||
      humanize(parameter),
    icon: headers[parameter]?.icon || labels[parameter]?.icon,
  });
  // A pick's icon, in the box and in the sent steps: its option's own icon, else its parameter's.
  const iconFor = (parameter: string, value: string) =>
    headers[parameter]?.icons?.[value.trim().toLowerCase()] ??
    labelFor(parameter).icon;
  // The word that joins a tapped answer into the sentence ("for" 2 people). Words typed by hand
  // keep the user's own, so only tapped answers get one.
  const [tapped, setTapped] = React.useState<Set<string>>(() => new Set());
  const tapKey = (parameter: string, value: string) =>
    `${parameter}\u0000${value.trim().toLowerCase()}`;
  // Questions whose joining word Intent-1 supplies (`lead_in`: "near", "staying in a"). The SDK
  // types that word itself before the tapped answer, so the page adds the picker model's own
  // joining word only for a question that came without one.
  const [leadIns, setLeadIns] = React.useState<Set<string>>(() => new Set());
  const leadKey = (sdk.suggestionPills as Suggestion[])
    .filter((s) => s.lead_in?.trim())
    .flatMap((s) => [s.parameter, s.text])
    .map((name) => name.trim().toLowerCase())
    .join("\u0000");
  // Remembered as they are offered: the question is gone by the time its answer is a chip.
  const freshLeads = leadKey
    ? leadKey.split("\u0000").filter((name) => !leadIns.has(name))
    : [];
  if (freshLeads.length) setLeadIns(new Set([...leadIns, ...freshLeads]));
  // Answers tapped into an empty box. There the product's own opening words lead into the answer
  // ("I want to visit" + Mexico), so the picker model's joining word would be one too many.
  const [opened, setOpened] = React.useState<Set<string>>(() => new Set());
  const joinFor = (e: Entry) =>
    e.kind === "completed" &&
    !(e.id === entries[0]?.id && opened.has(e.parameter)) &&
    !leadIns.has(e.parameter.trim().toLowerCase()) &&
    tapped.has(tapKey(e.parameter, e.value))
      ? headers[e.parameter]?.join || undefined
      : undefined;
  const joins = Object.fromEntries(
    entries.flatMap((e) => {
      const join = joinFor(e);
      return join ? [[e.id, join]] : [];
    }),
  );
  const joinsKey = JSON.stringify(joins);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableJoins = React.useMemo(() => joins, [joinsKey]);

  // Chips in the field carry their pick's icon.
  const svgs = useIconSvgs([
    "sparkles",
    ...entries.map((e) => iconFor(e.parameter, e.value)),
  ]);
  const segments = sdk.segments.map((s) => {
    if (s.type !== "completed") return s;
    const icon = iconFor(
      s.param.suggestionParameter || s.param.parameter,
      s.value,
    );
    const svg = icon ? svgs.get(icon) : undefined;
    // Named only once its markup is in: the SDK redraws a chip when its icon name changes.
    return {
      ...s,
      param: { ...s.param, icon: svg ? icon : undefined, icon_svg: svg },
    };
  });
  // The SDK draws no icon on chips it recognized in typed words; the field adds them.
  const chipIcons = Object.fromEntries(
    entries.flatMap((e) => {
      if (e.kind !== "identified") return [];
      // Keyed by the chip's words: the SDK re-ids these chips on every response but keeps the
      // element it drew. With no name for the parameter, a sparkle says "understood".
      const name = iconFor(e.parameter, e.value) ?? "sparkles";
      const svg = svgs.get(name);
      return svg
        ? [[chipWords(e.value), { key: `${e.parameter}:${name}`, name, svg }]]
        : [];
    }),
  );
  const chipIconsKey = JSON.stringify(chipIcons);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableChipIcons = React.useMemo(() => chipIcons, [chipIconsKey]);
  // This app draws no SDK option list, so the keys that move through one are left to the field,
  // and a leftover highlight never turns Enter into a pick.
  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (["Tab", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    if (e.key === "Enter" && sdk.activeIndex >= 0)
      sdk.dropdownProps.onUnhighlight?.(sdk.activeIndex);
    sdk.handleKeyDown(e);
  };

  // ---------- the parameter being chosen ----------

  // AI Autocomplete decides what to ask and in which order: the first question it offers is the
  // one on screen, and the second is designed in the background.
  const pills = sdk.suggestionPills as Suggestion[];
  const active: Suggestion | undefined = pills[0];
  const next: Suggestion | undefined = pills[1];
  const activeStep = React.useMemo(
    () => (active ? stepFor(active, text, context) : null),
    // The step is fully described by the suggestion; the query only seeds its first design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active, context],
  );
  const nextStep = React.useMemo(
    () => (next ? stepFor(next, text, context) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [next, context],
  );
  // Once the request is sent no picker is shown, so none is designed.
  const activeReady = usePickerReady(sentAny ? null : activeStep, limits);

  // What the user has typed for the active parameter narrows its options, as in the SDK's own
  // dropdown; the picker hides the rest. Null while nothing narrows them (or while loading, when
  // the dropdown's rows are placeholders).
  const typedFilter = React.useMemo(() => {
    const shown = sdk.dropdownProps.suggestions[0];
    if (!active || !shown || sdk.isLoading) return null;
    if (shown.parameter !== active.parameter) return null;
    const tappable = (o: SuggestionOption) => o.is_tappable !== false;
    const kept = (shown.options ?? []).filter(tappable);
    const all = (active.options ?? []).filter(tappable);
    if (kept.length === 0 || kept.length >= all.length) return null;
    return kept.map((o) => o.text);
  }, [active, sdk.dropdownProps.suggestions, sdk.isLoading]);

  // A tap: the option goes to the SDK, and its chip gets its joining word.
  const select = (
    parameter: string,
    options: SuggestionOption[] | undefined,
    value: string,
  ) => {
    const option = optionFor(options, value);
    setTapped((prev) => new Set(prev).add(tapKey(parameter, option.text)));
    // Changing an answer keeps what its first tap decided.
    if (!sdk.editingParam) {
      const empty = !String(sdk.inputProps.value ?? "").trim();
      setOpened((prev) => {
        if (prev.has(parameter) === empty) return prev;
        const next = new Set(prev);
        if (empty) next.add(parameter);
        else next.delete(parameter);
        return next;
      });
    }
    // A question that takes several answers, answered with several: the picker's own Done hands
    // them over as one text ("pool, parking"), which is no option of the question, and the SDK
    // drops an answer it cannot find. So each value is ticked in the SDK's own list, then the
    // list is answered, as the SDK's Done button would.
    const several = sdk.multiSelectView;
    if (several && !matches(options, value)) {
      const picked = value.split(", ").map((part) => matches(options, part.trim()));
      // Only when every value names an option the SDK will tick; otherwise the plain path below.
      if (picked.every((o) => o?.is_tappable)) {
        const want = new Set(picked.map((o) => o?.text));
        const ticked = new Set(several.picked);
        const seen = new Set<string>();
        for (const o of options ?? []) {
          // Two options with one text would toggle each other back off.
          if (seen.has(o.text)) continue;
          seen.add(o.text);
          if (want.has(o.text) !== ticked.has(o.text))
            sdk.toggleMultiSelectOption(o);
        }
        sdk.commitMultiSelect();
        return;
      }
    }
    // `commit`: in a question that takes several answers the SDK only ticks a picked option and
    // waits for its own Done button, which this page never draws. The picker here has already
    // decided the answer, so it is given right away.
    sdk.dropdownProps.onSelect(option, { commit: true });
  };

  // A tap lands at once, already a chip, and the picker starts its 1.5s fade; the next picker
  // dissolves in over it when it is ready.
  const pickActive =
    (suggestion: Suggestion, step: ChoiceStep) => (value: string) => {
      const now = live.current;
      // Only if this parameter is still the one being chosen when the pick lands.
      if (
        now.editingParam ||
        now.suggestionPills[0]?.parameter !== suggestion.parameter
      )
        return;
      setHeld({
        suggestion,
        step,
        since: performance.now(),
        answered: false,
        over: false,
      });
      clearTimeout(heldTimer.current);
      heldTimer.current = setTimeout(
        () => setHeld((h) => h && { ...h, over: true }),
        FADE_MS,
      );
      setAskedWith((prev) =>
        prev[suggestion.parameter] === step
          ? prev
          : { ...prev, [suggestion.parameter]: step },
      );
      select(suggestion.parameter, suggestion.options, value);
    };

  // The header's "skip" passes on the question being asked (never one that is required).
  const activeParameter = active?.parameter;
  const skipActive = React.useCallback(() => {
    const now = live.current;
    if (
      !now.editingParam &&
      now.suggestionPills[0]?.parameter === activeParameter
    )
      now.skipActivePill();
  }, [activeParameter]);

  // ---------- changing an answer: tap its chip ----------

  const editing = sdk.editingParam;
  const editEntry = editing
    ? entries.find(
        (e) =>
          e.id === editing.id &&
          !!e.param &&
          (hasChoices(e) || !!askedWith[e.parameter]),
      )
    : undefined;
  const editParam = editEntry?.param;
  const editAsked = editEntry && askedWith[editEntry.parameter];
  const editStep = React.useMemo(
    () =>
      editAsked
        ? editAsked
        : editParam
          ? stepFor(
              {
                parameter: editParam.suggestionParameter,
                text:
                  editParam.suggestionPlaceholder ||
                  editParam.suggestionParameter,
                required: false,
                options: editParam.options,
                type: editParam.suggestionValueType,
              },
              undefined,
              context,
            )
          : null,
    [editAsked, editParam, context],
  );

  // The picker for the chip being changed takes over only once it is ready to draw; until then
  // the picker already on screen stays (an empty frame in between reads as a flash).
  const editReady = usePickerReady(editStep, limits);
  const editPending = !!editEntry && !!editStep && !editReady;
  const editBlocks = !!editing && !editPending;


  // ---------- the globe behind the box ----------

  // The scene is written by the model from the sentence in the box and what AI Autocomplete has
  // understood in it: asked for once typing has paused (never on each keystroke), and drawn by the
  // map when it arrives. The page itself knows nothing about places: no parameter names, no list
  // of cities.
  const onStage = demo.globe && !sentAny;
  const reportStage = props.onStage;
  React.useEffect(() => reportStage?.(onStage), [onStage, reportStage]);
  const understood = entries.map((e) => `${e.parameter}: ${e.value}`).join("; ");
  const worded = text.trim().split(/\s+/).length >= 2 || entries.length > 0;
  const sceneOf =
    onStage && limits.generate && worded ? `${text.trim()}\u0000${understood}` : "";
  const [scene, setSceneProgram] = React.useState<{
    of: string;
    program: string;
  }>();
  React.useEffect(() => {
    if (!sceneOf) {
      useStage.getState().setScene(undefined);
      useStage.getState().setHome(undefined);
      return;
    }
    let current = true;
    const timer = setTimeout(() => {
      const sentence = (input.current?.textContent ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 200);
      void sceneFor({
        context: demo.description || undefined,
        userLocation: demo.userLocation || undefined,
        said: understood ? `${sentence} (${understood})` : sentence,
      }).then((program) => {
        if (current && program) setSceneProgram({ of: sceneOf, program });
      });
    }, 700);
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sceneOf carries what was understood
  }, [sceneOf]);
  const sceneProgram = scene && scene.of === sceneOf ? scene.program : undefined;

  // ---------- send ----------

  const submit = () => {
    if (!text.trim() || chat.busy) return;
    // The sentence as it reads in the box, joining words included.
    const sentence =
      (input.current?.textContent ?? text)
        .replace(/ /g, " ")
        .replace(/\s+/g, " ")
        .trim() || text.trim();
    // One step per answer, said the way it reads in the sentence ("Find a table", "for 2 people").
    const steps: SentStep[] = entries.map((e, i) => {
      const join = joinFor(e);
      const saying = join ? `${join} ${e.value}` : e.value;
      return {
        key: e.key,
        icon: iconFor(e.parameter, e.value),
        saying: i === 0 ? capitalize(saying) : saying,
      };
    });
    // Stands in when the confirmation model is slow: the use case's line plus the joined picks.
    const plain = `${[
      demo.doneTitle,
      ...entries.flatMap((e) => {
        const join = joinFor(e);
        return join ? [`${join} ${e.value}`] : [];
      }),
    ].join(" ")}.`;
    // The query, plus each detail AI Autocomplete understood, named.
    const details = entries
      .map((e) => `- ${labelFor(e.parameter).title}: ${e.value}`)
      .join("\n");
    const message = details ? `${sentence}\n\nDetails:\n${details}` : sentence;
    setTurns((prev) => ({ ...prev, [message]: { text: sentence, steps } }));
    void confirm(context, sentence, steps, plain).then((confirmation) =>
      setTurns((prev) =>
        prev[message]
          ? { ...prev, [message]: { ...prev[message], confirmation } }
          : prev,
      ),
    );
    void chat.send(message, sentence);
    sdk.exitEditMode();
    sdk.reset();
    startOver();
    clearTimeout(heldTimer.current);
    setHeld(undefined);
  };
  React.useEffect(() => {
    latest.current = submit;
  });

  // ---------- the picker above the box ----------

  // The box stays in the middle while picking; the first message sent drops it to the bottom.
  const docked = sentAny;
  const panelClass = (extra = "") => `apanel${extra}`;
  // After a tap, only AIA's answer to it brings the next picker (the old answer's next parameter
  // would flash in first).
  const activeIsNew = !held || held.answered;

  let panel: React.ReactNode;
  let panelId = "none";
  if (sentAny) {
    // Follow-ups go straight to the agent: no picker.
  } else if (editEntry && editStep && editReady) {
    panelId = `edit:${editEntry.id}`;
    panel = (
      <div className={panelClass()}>
        <GeneratedPicker
          step={editStep}
          limits={limits}
          current={editEntry.value}
          onHeader={(h) => onHeader(editEntry.parameter, h)}
          onPick={(value) => {
            if (live.current.editingParam?.id === editEntry.id)
              select(editEntry.parameter, editEntry.param?.options, value);
          }}
        />
      </div>
    );
  } else if (active && activeStep && activeIsNew && !editBlocks) {
    // Up as soon as AI Autocomplete answers: named and loading until its design lands.
    panelId = active.parameter;
    panel = (
      <div className={panelClass(activeReady ? "" : " is-designing")}>
        <GeneratedPicker
          key={active.parameter}
          step={activeStep}
          limits={limits}
          visible={typedFilter}
          onHeader={(h) => onHeader(active.parameter, h)}
          onPick={pickActive(active, activeStep)}
          onSkip={active.required ? undefined : skipActive}
        />
      </div>
    );
  } else if (held && !held.over && !editBlocks) {
    // The tapped picker, fading, until the next one is ready (or, with nothing left, until its fade
    // ends; then the panel folds down into the box).
    panelId = held.suggestion.parameter;
    panel = (
      <div
        className={panelClass(" is-waiting is-fading")}
        data-fade-since={held.since}
      >
        {/* Same key as the active picker: the one just picked stays mounted as it fades, so a
            slider or time wheel keeps the value it was left at instead of starting over. */}
        <GeneratedPicker
          key={held.suggestion.parameter}
          step={held.step}
          limits={limits}
          onPick={() => {}}
        />
      </div>
    );
  }

  const composer = sentAny ? (
    <FollowUpComposer
      busy={chat.busy}
      disabled={!props.live}
      onSend={(message) => void chat.send(message)}
    />
  ) : (
    <Composer
      editable={{
        segments,
        placeholder: demo.placeholder,
        newParamId: sdk.newParamId,
        editingParam: sdk.editingParam,
        editingIdentified: sdk.editingIdentified,
        editingAnchor: sdk.editingAnchor,
        caretOffset: sdk.caretOffset,
        isFocused: sdk.isFocused,
        handleTextChange: sdk.handleTextChange,
        handleKeyDown,
        handleCaretAfterInput: sdk.handleCaretAfterInput,
        handleCaretMove: sdk.handleCaretMove,
        startEditingParam: sdk.startEditingParam,
        replaceEditingRange: sdk.replaceEditingRange,
        setFocused: sdk.setFocused,
        joins: stableJoins,
        chipIcons: stableChipIcons,
      }}
      empty={!text.trim()}
      placeholder={demo.placeholder}
      panel={panel}
      panelId={panelId}
      loading={sdk.isLoading}
      ready={!!text.trim()}
      complete={
        entries.length > 0 &&
        !active &&
        !sdk.isLoading &&
        (!held || held.over)
      }
      disabled={!props.live}
      onSubmit={submit}
      inputRef={input}
    />
  );

  const note = !props.live ? (
    <p className="composer-note composer-note--warn">
      Not connected. Set NEXT_PUBLIC_AIA_KEY in .env and restart the dev server.
    </p>
  ) : error ? (
    <p className="composer-note composer-note--warn">
      Couldn’t reach AI Autocomplete — {error}
    </p>
  ) : !limits.generate ? (
    <p className="composer-note">
      No model key, so pickers use the built-in template. Set GOOGLE_API_KEY in
      .env to have them designed.
    </p>
  ) : docked ? (
    <p className="composer-note">
      <ChatStats sent={chat.sent} />
    </p>
  ) : null;

  // Designing the next parameter's picker in the background, so it is ready when it comes up.
  const prefetch =
    !sentAny &&
    nextStep &&
    panelId === active?.parameter ? (
      <Prefetch step={nextStep} limits={limits} />
    ) : null;

  // The newest message stays in view just above the box: when it is sent, and when the picker
  // grows or shrinks under it.
  const scroller = React.useRef<HTMLDivElement>(null);
  const reveal = React.useCallback((smooth: boolean) => {
    const el = scroller.current;
    el?.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
  }, []);
  const turnCount = chat.turns.length;
  React.useEffect(() => reveal(true), [turnCount, reveal]);
  React.useEffect(() => {
    const el = scroller.current;
    if (!el || editing) return;
    const observer = new ResizeObserver(() => reveal(false));
    observer.observe(el);
    return () => observer.disconnect();
  }, [editing, reveal]);

  // The composer is one element in both layouts (in the middle, then docked at the bottom), so
  // typing never loses focus; when it moves, it glides from where it was.
  const dock = React.useRef<HTMLDivElement>(null);
  const lastTop = React.useRef<number>(undefined);
  React.useLayoutEffect(() => {
    const el = dock.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (lastTop.current !== undefined && lastTop.current !== top) {
      el.animate(
        [
          { transform: `translateY(${lastTop.current - top}px)` },
          { transform: "none" },
        ],
        { duration: 460, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
      );
    }
    lastTop.current = top;
  }, [docked]);

  return (
    <div
      className={`chat ${docked ? "chat--docked" : "chat--empty"}${onStage ? " is-stage" : ""}`}
    >
      {onStage && (
        <React.Suspense fallback={null}>
          <StageMap />
        </React.Suspense>
      )}
      {/* The model's scene: an OpenUI program like the pickers', whose one component hands the
          scene to the map above and draws nothing itself. */}
      {onStage && sceneProgram && (
        <div hidden>
          <Renderer
            key={sceneProgram}
            response={sceneProgram}
            library={sceneLibrary}
            isStreaming={false}
          />
        </div>
      )}
      {docked ? null : (
        <Greeting
          text={demo.greeting}
          gone={!!text.trim() || entries.length > 0 || !!held}
        />
      )}
      <div className="chat-scroll" ref={scroller}>
        {docked ? (
          <div className="chat-thread">
            <div className="answer-thread">
              <AnswerTurns
                turns={chat.turns}
                renderUser={(t) =>
                  turns[t.content] ? (
                    <Submitted turn={turns[t.content]} />
                  ) : undefined
                }
                onSend={(content, display) => {
                  if (!chat.busy) void chat.send(content, display);
                }}
              />
            </div>
          </div>
        ) : null}
      </div>
      <div className="chat-dock" ref={dock}>
        {composer}
        {note}
      </div>
      {prefetch}
    </div>
  );
}


// Keeps the next parameter's design in flight while it is not on screen.
function Prefetch(props: { step: ChoiceStep; limits: GenerationLimits }) {
  useGeneratedUI(props.step, props.limits, true, "low");
  return null;
}

// ---------- helpers ----------

// How a chip's words key its icon in the field.
export const chipWords = (text: string) => `words:${text.trim().toLowerCase()}`;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// What the assistant says is being done (/api/confirm, in the picks' words); `plain` if the model is
// slow or fails.
async function confirm(
  context: string,
  request: string,
  steps: SentStep[],
  plain: string,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIRM_TIMEOUT_MS);
  try {
    const res = await fetch("/api/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        context,
        request,
        steps: steps.map((s) => s.saying),
      }),
      signal: controller.signal,
    });
    const body = (await res.json()) as { text?: string };
    return res.ok && body.text ? body.text : plain;
  } catch {
    return plain;
  } finally {
    clearTimeout(timer);
  }
}

function stepFor(
  suggestion: Suggestion,
  query: string | undefined,
  context: string,
): ChoiceStep {
  return fromSuggestion(
    { ...suggestion, options: suggestion.options ?? [] },
    query,
    context,
  );
}

// A picked value as an SDK option: the suggestion's own option when it is one, otherwise a free
// value the picker produced (a day from the calendar, a typed time, several rows at once).
function optionFor(
  options: SuggestionOption[] | undefined,
  value: string,
): SuggestionOption {
  return matches(options, value) ?? { text: value, is_tappable: true, kind: null };
}

// The question's own option a value names, by its text or its value.
function matches(
  options: SuggestionOption[] | undefined,
  value: string,
): SuggestionOption | undefined {
  const lower = value.toLowerCase();
  return options?.find(
    (o) => o.text.toLowerCase() === lower || o.value?.toLowerCase() === lower,
  );
}

// A completed parameter can reopen when it came with real choices (or a calendar).
function hasChoices(entry: Entry): boolean {
  const p = entry.param;
  if (!p) return false;
  const kind = p.suggestionValueType?.kind;
  return (
    kind === "date" ||
    kind === "date_range" ||
    p.options.some((o) => o.is_tappable)
  );
}
