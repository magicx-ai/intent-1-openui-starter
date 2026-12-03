// Writes src/generated/lucide-names.json: every icon name OpenUI's Icon component can draw.
// AI Autocomplete options carry AIA's own icon names; only the ones that are also lucide names
// are passed on (see fromSuggestion in src/lib/choice-prompt.ts).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
// dist/cjs/lucide-react.js → dist/esm/dynamicIconImports(.mjs in lucide-react 1.x, .js before).
const esm = path.join(path.dirname(require.resolve("lucide-react")), "../esm");
const file = ["dynamicIconImports.mjs", "dynamicIconImports.js"]
  .map((f) => path.join(esm, f))
  .find((f) => existsSync(f));
if (!file) throw new Error(`no dynamicIconImports in ${esm}`);
const source = readFileSync(file, "utf8");
const names = [...source.matchAll(/"([a-z0-9-]+)": \(\) =>/g)].map((m) => m[1]).sort();
if (names.length < 1000) throw new Error(`expected ~1900 lucide icon names, found ${names.length}`);
writeFileSync(new URL("../src/generated/lucide-names.json", import.meta.url), JSON.stringify(names));
console.log(`lucide-names.json: ${names.length} icons`);
