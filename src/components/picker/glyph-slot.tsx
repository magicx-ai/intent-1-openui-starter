"use client";

import React from "react";

// Where the generated components draw an icon. The renderer (glyph.tsx, lucide's DynamicIcon) is
// provided by the app, so the component libraries stay loadable by `openui generate` in Node.
export type GlyphProps = { name?: string; size: number };

export const GlyphContext = React.createContext<
  (props: GlyphProps) => React.ReactNode
>(() => null);

// Whether a name is an icon the app can draw (also provided by the app).
export const KnownIconContext = React.createContext<(name?: string) => boolean>(
  () => true,
);

export function GlyphSlot(props: GlyphProps) {
  return React.useContext(GlyphContext)(props);
}

// The parameter's own icon (Pick's icon), for a row whose icon the app cannot draw.
export const PickIconContext = React.createContext<string | undefined>(
  undefined,
);

// The lucide name inside a parsed Icon(name, category) element.
export function iconName(icon: unknown): string | undefined {
  const name = (icon as { props?: { name?: unknown } } | undefined)?.props
    ?.name;
  return typeof name === "string" ? name : undefined;
}

// The image URLs the options came with. Generated pickers may show only these: a URL the model
// wrote itself is dropped.
export const AllowedImagesContext = React.createContext<Set<string>>(new Set());

// How a picker answers: a tap (or the multi-select's Done) hands its text straight to the page, and
// `current` is the answer already in the box when a chip is tapped to change it.
// `skip` (when given) passes on the question: the header shows a quiet "skip" after the title.
export type PickAnswer = {
  commit: (text: string) => void;
  current?: string;
  skip?: () => void;
};
export const PickAnswerContext = React.createContext<PickAnswer>({
  commit: () => {},
});
