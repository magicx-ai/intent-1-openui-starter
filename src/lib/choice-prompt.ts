import lucideNames from "../generated/lucide-names.json";

// AIA icon names that OpenUI's Icon (lucide) can also draw; any other AIA icon is dropped.
const LUCIDE = new Set<string>(lucideNames);

// The shape of one "pick an option" step. Kept independent of the /suggest wire format;
// fromSuggestion() below is the only code that knows that format.
export type ChoiceOption = {
  text: string;
  // What a tap sends back (the /suggest client echoes value, falling back to text).
  value: string;
  icon?: string;
  imageUrl?: string;
  itemCount?: number;
};

export type ChoiceStep = {
  // What the search box is for (the use case), so headers and wording fit the domain.
  context?: string;
  query?: string;
  parameter: string;
  options: ChoiceOption[];
  // From /suggest value_type: the parameter needs a date or date-range picker.
  valueType?: "date" | "date_range";
};

// The generated field must use this name so the page can read the pick from form state.
export const CHOICE_FIELD = "selection";

// The model follows constraints in the user turn more reliably than system-prompt rules,
// so the must-haves are restated here.
const CHOICE_CONSTRAINTS = [
  "Rules: answer with root = Pick(field, title, join, icon) where field is one OptionList, Chips, Stars, Slider, Stepper, DateGrid, DatePicker or TimeWheel for this parameter only; nothing pre-selected;",
  "an OptionList or Chips offers only these options with values exactly as given.",
  "Choose the picker by what the options are: days for one day (tonight, friday, Nov 18) → DateGrid; spans of days → DatePicker range; times of day → TimeWheel; ratings or star levels → Stars; a limit on one number or a budget (under $20, $250 per night, within 5 miles, under 30 min) → Slider; a count of people or things, the options bare numbers (1, 2, 3…) → Stepper; five or more one- or two-word options with no details → Chips; anything else → OptionList.",
].join(" ");

export function buildChoicePrompt(step: ChoiceStep): string {
  const lines = [
    step.context ? `This search box is for ${step.context}.` : null,
    step.query ? `The user has typed: "${step.query}".` : null,
    `Generate UI for choosing ${step.parameter}.`,
  ];

  if (step.valueType) {
    const mode = step.valueType === "date_range" ? "range" : "single";
    lines.push(
      mode === "range"
        ? 'It is a date range: use one DatePicker in "range" mode.'
        : "It is a single date: use one DateGrid.",
    );
  } else {
    lines.push("Options (value | label | details):");
    for (const o of step.options) {
      const details = [
        o.itemCount !== undefined ? `${o.itemCount} items` : null,
        o.icon ? `icon: ${o.icon}` : null,
        o.imageUrl ? `image: ${o.imageUrl}` : null,
      ].filter(Boolean);
      lines.push(
        `- ${o.value} | ${o.text}${details.length ? ` | ${details.join(", ")}` : ""}`,
      );
    }
  }
  lines.push(CHOICE_CONSTRAINTS);
  return lines.filter(Boolean).join("\n");
}

// --- /suggest adapter -------------------------------------------------------

// The /suggest wire format (schema 1.0, as the SDK speaks it; older responses named `parameter`
// `type` and sent `value_type`).
export type SuggestOption = {
  text: string;
  is_tappable?: boolean;
  value?: string;
  icon?: string;
  icon_svg?: string;
  item_count?: number;
  image_url?: string;
};

export type SuggestSuggestion = {
  parameter?: string;
  type?: string | { kind?: string };
  text: string;
  required?: boolean;
  options?: SuggestOption[];
  value_type?: string;
};

// Accepts one suggestion, a suggestions array, or a whole /suggest response, and turns the
// first suggestion into a ChoiceStep. Non-tappable options ("or type something else...") are dropped.
export function fromSuggestion(
  input: unknown,
  query?: string,
  context?: string,
): ChoiceStep {
  const suggestion = findSuggestion(input);
  if (!suggestion)
    throw new Error(
      "No suggestion found: expected {text, options} or a /suggest response.",
    );
  const kind =
    typeof suggestion.type === "object"
      ? suggestion.type?.kind
      : suggestion.value_type;
  const valueType = kind === "date" || kind === "date_range" ? kind : undefined;
  // An item count says something only when it sets options apart: the same count on every option
  // (a fixed list reads as "1 items" each) is left out.
  const countsDiffer =
    new Set((suggestion.options ?? []).map((o) => o.item_count)).size > 1;
  return {
    context,
    query,
    parameter: suggestion.text,
    valueType,
    options: (suggestion.options ?? [])
      .filter((o) => o.is_tappable !== false)
      .map((o) => ({
        text: o.text,
        value: o.value || o.text,
        icon: o.icon && LUCIDE.has(o.icon) ? o.icon : undefined,
        imageUrl: o.image_url,
        itemCount: countsDiffer ? o.item_count : undefined,
      })),
  };
}

function findSuggestion(input: unknown): SuggestSuggestion | undefined {
  if (!input || typeof input !== "object") return undefined;
  if (Array.isArray(input)) return input.map(findSuggestion).find(Boolean);
  const obj = input as Record<string, unknown>;
  if (
    typeof obj.text === "string" &&
    (Array.isArray(obj.options) ||
      typeof obj.value_type === "string" ||
      typeof obj.type === "object")
  ) {
    return obj as SuggestSuggestion;
  }
  for (const key of ["suggestion", "data", "suggestions"]) {
    const found = findSuggestion(obj[key]);
    if (found) return found;
  }
  return undefined;
}
