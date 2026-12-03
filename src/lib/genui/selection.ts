import { PICKER_NAMES } from "../picker-names";

// The inputs a program declares, in order, by name: `list = OptionList("selection", ...)` is one
// input of type OptionList named "selection". Used to check a design holds one picker, not two.
const INPUT_CALL = new RegExp(
  `\\b(${PICKER_NAMES.join("|")})\\("([^"]+)"`,
  "g",
);
export type DeclaredInput = { name: string; type: string };
export function declaredInputs(program: string): DeclaredInput[] {
  const out: DeclaredInput[] = [];
  for (const m of program.matchAll(INPUT_CALL)) out.push({ name: m[2], type: m[1] });
  return out;
}
