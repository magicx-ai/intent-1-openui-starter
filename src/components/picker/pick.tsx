"use client";

import { defineComponent, FormNameContext } from "@openuidev/react-lang";
import React from "react";
import { z } from "zod/v4";

import {
  iconName,
  PickAnswerContext,
  PickIconContext,
} from "@/components/picker/glyph-slot";

// Root of the option-picker library: it draws one picker (one of the library's inputs) with the
// parameter's name under it, next to the text box. The pickers answer through PickAnswerContext,
// never through form state. `join` is the word that joins the answer to the sentence in the box
// ("for" before "2 people", "at" before "7:00 PM"); the page shows it in the box before the
// answer's chip.
export const PICK_FORM = "pick";

export function definePick(
  fields: readonly { name: string; ref: unknown }[],
  icon: { ref: unknown },
) {
  // Built-in components type their refs with zod's core types; the union only needs them as schemas.
  const [first, second, ...rest] = fields.map((f) => f.ref as z.ZodType);
  // Named from the inputs it is given, so a picker added to the library is known here too.
  const names = fields.map((f) => f.name);
  const list = `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;
  return defineComponent({
    name: "Pick",
    description:
      `Root. field is one ${list}. title is the parameter's 1–3 word name ("Party size"). join is the word that joins the answer into the user's sentence ("for" before "2 people", "on" before a day, "at" before a time or place name, "in" before a neighborhood, "with" before features), or "" when the answer reads on its own. icon is a fitting lucide Icon for the parameter.`,
    props: z.object({
      field: z.union([first, second, ...rest]),
      title: z.string().optional(),
      join: z.string().optional(),
      icon: (icon.ref as z.ZodType).optional(),
    }),
    component: ({ props, renderNode }) => (
      <FormNameContext.Provider value={PICK_FORM}>
        <PickIconContext.Provider value={iconName(props.icon)}>
          <div className="pick-root">
            {/* Under the options (the CSS puts it there): just the current parameter, then a thin
                line and a quiet "skip". No icon, no question. */}
            {props.title && <PickHead title={props.title} />}
            {renderNode(props.field)}
          </div>
        </PickIconContext.Provider>
      </FormNameContext.Provider>
    ),
  });
}

function PickHead({ title }: { title: string }) {
  const { skip } = React.useContext(PickAnswerContext);
  return (
    <div className="pick-head">
      <span className="pick-title">{title}</span>
      {skip && (
        <button type="button" className="pick-skip" onClick={skip}>
          skip
        </button>
      )}
    </div>
  );
}
