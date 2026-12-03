import { CHOICE_FIELD, type ChoiceStep } from "../choice-prompt";
import { humanize } from "../humanize";

// A picker built locally from the suggestion — no model call: the standard list (or the calendar for
// AIA's date value types), so a throttled or cached-out picker still looks right.
const s = (v: string) => JSON.stringify(v);

export function templateProgram(step: ChoiceStep): string {
  // The header names the parameter; with no model there is no joining word or icon.
  const root = `root = Pick(f, ${s(humanize(step.parameter))})`;
  if (step.valueType) {
    // A calendar needs no design, so this is also the picker shown for AIA's date types without a
    // model call (engine.ts): it carries the joining word and icon a designed header would.
    const head = (join: string, icon: string) =>
      `root = Pick(f, ${s(humanize(step.parameter))}, ${s(join)}, Icon(${s(icon)}, "time"))`;
    return step.valueType === "date_range"
      ? `${head("for", "calendar-days")}\nf = DatePicker(${s(CHOICE_FIELD)}, "range")`
      : `${head("on", "calendar")}\nf = DateGrid(${s(CHOICE_FIELD)})`;
  }
  const opts = step.options;
  // Icons are all or nothing.
  const icons = opts.every((o) => o.icon);
  const items = opts.map((o) =>
    [
      `value: ${s(o.value)}`,
      `label: ${s(o.text)}`,
      o.itemCount !== undefined ? `detail: ${s(`${o.itemCount} items`)}` : "",
      o.imageUrl
        ? `image: ${s(o.imageUrl)}`
        : icons
          ? `icon: ${s(o.icon!)}`
          : "",
    ]
      .filter(Boolean)
      .join(", "),
  );
  return `${root}\nf = OptionList(${s(CHOICE_FIELD)}, [${items.map((i) => `{${i}}`).join(", ")}])`;
}
