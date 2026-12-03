import pickerSpec from "../generated/picker-spec.json";

// The pickers the model may choose from: every component in the generated library spec except
// the root and Icon. The one list everything else reads (prompts, the validity check), so adding
// a picker to lib/picker-library.ts and running `npm run generate` is enough to make it known.
export const PICKER_NAMES: string[] = Object.keys(pickerSpec.components).filter(
  (name) => name !== pickerSpec.root && name !== "Icon",
);

// "OptionList, Chips, ... or TimeWheel", as the prompts say it.
export const PICKER_LIST =
  PICKER_NAMES.length > 1
    ? `${PICKER_NAMES.slice(0, -1).join(", ")} or ${PICKER_NAMES.at(-1)}`
    : (PICKER_NAMES[0] ?? "");
