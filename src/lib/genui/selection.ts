import {
  formatDate,
  formatDateRange,
} from "@magicx-eng/ai-autocomplete-vanilla";

import { CHOICE_FIELD, type ChoiceStep } from "../choice-prompt";

// Renderer form state looks like { formName: { fieldName: { value, componentType } } }.
// The prompt asks for a field named CHOICE_FIELD, but models sometimes name it after the
// parameter; a picker holds a single field, so fall back to whichever field has a value.
export function findSelection(state: unknown): unknown {
  const fields: [string, unknown][] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
      if (key.startsWith("$")) continue;
      if (val && typeof val === "object" && "value" in val)
        fields.push([key, (val as { value: unknown }).value]);
      else walk(val);
    }
  };
  walk(state);
  return (fields.find(([key]) => key === CHOICE_FIELD) ??
    fields.find(([, v]) => v !== undefined && v !== ""))?.[1];
}

// A finished pick as the text that goes into the query, or undefined while it is incomplete
// (e.g. a date range with only a start date). `range`: the generated picker is a date-range calendar.
export function pickText(
  step: ChoiceStep,
  value: unknown,
  range = step.valueType === "date_range",
): string | undefined {
  if (typeof value !== "string" || !value) return undefined;
  // Written the way the AIA SDK writes calendar answers, which is what the server parses back.
  const fmt = (d: string) => formatDate(new Date(`${d}T00:00:00`));
  const [from, to, ...rest] = value.split(" to ");
  const isDay = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
  // Calendar values: one ISO day, or "from to to". A range waits for its end date.
  if (isDay(from) && !rest.length) {
    if (to === undefined) return range ? undefined : fmt(from);
    if (isDay(to)) return formatDateRange({ start: from, end: to });
  }
  // An option (or a calendar preset): show its label.
  return step.options.find((o) => o.value === value)?.text ?? value;
}

// A multi-select picker (the model sometimes chooses one for plural things like amenities) holds
// an array; the labels are confirmed together with the card's Done button.
export function pickLabels(
  step: ChoiceStep,
  value: unknown,
): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value
    .filter((v): v is string => typeof v === "string" && v !== "")
    .map((v) => step.options.find((o) => o.value === v)?.text ?? v);
}

// ---------- composed pickers (several inputs, counters, sliders) ----------

// The inputs a program declares, in order, by name (an input repeated across tabs counts once).
const INPUT_CALL =
  /\b(OptionCards|Chips|IconTiles|LevelPicker|TimeScrubber|DayStrip|PriorityChips|SegmentedControl|RadioGroup|Select|CheckBoxGroup|SwitchGroup|Slider|Stepper|RatingPicker|SwatchPicker|DatePicker|MapPicker)\("([^"]+)"(?:\s*,\s*"(single|multiple|range)")?/g;
export type DeclaredInput = { name: string; type: string; mode?: string };
export function declaredInputs(program: string): DeclaredInput[] {
  const out: DeclaredInput[] = [];
  for (const m of program.matchAll(INPUT_CALL)) {
    if (!out.some((i) => i.name === m[2]))
      out.push({ name: m[2], type: m[1], mode: m[3] });
  }
  return out;
}

// A tap on these answers at once; anything else (several inputs, counters, sliders, multi-select)
// waits for Done.
const INSTANT = new Set([
  "OptionCards",
  "Chips",
  "IconTiles",
  "LevelPicker",
  "TimeScrubber",
  "DayStrip",
  "SegmentedControl",
  "RadioGroup",
  "Select",
  "RatingPicker",
  "SwatchPicker",
  "DatePicker",
  "MapPicker",
]);
export function answersOnTap(inputs: DeclaredInput[]): boolean {
  return (
    inputs.length <= 1 &&
    (!inputs[0] ||
      (INSTANT.has(inputs[0].type) && inputs[0].mode !== "multiple"))
  );
}

// Every field in the renderer's form state, by name.
export function readFields(state: unknown): Map<string, unknown> {
  const fields = new Map<string, unknown>();
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
      if (key.startsWith("$")) continue;
      if (val && typeof val === "object" && "value" in val)
        fields.set(key, (val as { value: unknown }).value);
      else walk(val);
    }
  };
  walk(state);
  return fields;
}

// One field's value as text: an option's label, a count, a slider's span, the checked items.
export function fieldText(
  step: ChoiceStep,
  value: unknown,
  range: boolean,
): string | undefined {
  const label = (v: string) =>
    step.options.find((o) => o.value === v)?.text ?? v;
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return pickText(step, value, range);
  if (Array.isArray(value)) {
    const items = value.filter((v) => v !== "" && v != null);
    if (!items.length) return undefined;
    if (items.every((v) => typeof v === "number"))
      return items.length > 1 && items[0] !== items[1]
        ? `${items[0]}–${items[1]}`
        : String(items[0]);
    return items.map((v) => label(String(v))).join(", ");
  }
  if (value && typeof value === "object") {
    // Checked items (true), or must-have / nice-to-have ones, must-haves first.
    const entries = Object.entries(value as Record<string, unknown>);
    const on = [
      ...entries
        .filter(([, v]) => v === "must")
        .map(([k]) => `${label(k)} (must)`),
      ...entries
        .filter(([, v]) => v === true || v === "nice")
        .map(([k]) => label(k)),
    ];
    return on.length ? on.join(", ") : undefined;
  }
  return undefined;
}

// The answer a composed picker gives: its template filled in, or its inputs' values joined.
// Undefined until every input the answer needs has a value.
export function composeAnswer(
  step: ChoiceStep,
  inputs: DeclaredInput[],
  fields: Map<string, unknown>,
  template: string | undefined,
): string | undefined {
  const text = (name: string) => {
    const input = inputs.find((i) => i.name === name);
    return fieldText(step, fields.get(name), input?.mode === "range");
  };
  if (template && /\{[^}]+\}/.test(template)) {
    let missing = false;
    const filled = template.replace(/\{([^}]+)\}/g, (_, name: string) => {
      const t = text(name.trim());
      if (t === undefined) missing = true;
      return t ?? "";
    });
    return missing ? undefined : singular(filled.replace(/\s+/g, " ").trim());
  }
  const parts = inputs.map((i) => text(i.name));
  return parts.every((p) => p !== undefined) && parts.length
    ? parts.join(", ")
    : undefined;
}

// "1 adults" → "1 adult": a template is written for any count, so a count of one needs its noun
// made singular (English).
function singular(text: string): string {
  return text.replace(/\b1 ([A-Za-z]+)\b/g, (whole, noun: string) => {
    const lower = noun.toLowerCase();
    if (/ies$/.test(lower)) return `1 ${noun.slice(0, -3)}y`;
    if (/(ses|xes|ches|shes)$/.test(lower)) return `1 ${noun.slice(0, -2)}`;
    if (/[^s]s$/.test(lower)) return `1 ${noun.slice(0, -1)}`;
    return whole;
  });
}
