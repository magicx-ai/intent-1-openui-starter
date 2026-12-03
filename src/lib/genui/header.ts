import { createParser } from "@openuidev/lang-core";

import lucideNames from "../../generated/lucide-names.json";
import { library } from "../picker-library";

// The header the model generates as Pick's props: root = Pick(field, title, join, icon). `join` is
// the word that joins the answer into the sentence in the box ("for" 2 people).
export type GenHeader = {
  title?: string;
  join?: string;
  icon?: string;
  // Each option's own icon, by its value lowercased ("find a table" → utensils): a pick shows its
  // option's icon in the box and in the sent steps.
  icons?: Record<string, string>;
};

const parser = createParser(library.toJSONSchema(), "Pick");
const LUCIDE = new Set<string>(lucideNames);

// Reads the header from a (possibly still streaming) program; the root line arrives first, so the
// header can show before the picker does. Unknown icon names are dropped.
export function readHeader(program: string): GenHeader | undefined {
  if (!/root\s*=\s*Pick\(/.test(program)) return undefined;
  const body =
    program.match(/```openui-lang\n([\s\S]*?)(```|$)/)?.[1] ?? program;
  const root = (
    parser.parse(body) as { root?: { props?: Record<string, unknown> } }
  ).root;
  const props = root?.props;
  if (!props) return undefined;
  const iconName = (props.icon as { props?: { name?: unknown } } | undefined)
    ?.props?.name;
  const header: GenHeader = {
    title: typeof props.title === "string" ? props.title : undefined,
    join:
      typeof props.join === "string" && props.join.trim()
        ? props.join.trim().toLowerCase()
        : undefined,
    icon:
      typeof iconName === "string" && LUCIDE.has(iconName)
        ? iconName
        : undefined,
  };
  const icons: Record<string, string> = {};
  for (const m of body.matchAll(/\{value:\s*"([^"]*)"[^}]*?icon:\s*"([^"]+)"/g))
    if (LUCIDE.has(m[2])) icons[m[1].toLowerCase()] = m[2];
  if (Object.keys(icons).length) header.icons = icons;
  return header.title || header.icon ? header : undefined;
}
