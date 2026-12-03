"use client";

import dynamicIconImports from "lucide-react/dynamicIconImports";
import React from "react";

// A lucide icon as SVG markup (for places that take markup, like the SDK's chips), loaded on demand
// and kept for the session.
type IconNode = [string, Record<string, string>][];
const svgs = new Map<string, string>();
const loading = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;

const attrs = (a: Record<string, string>) =>
  Object.entries(a)
    .filter(([k]) => k !== "key")
    .map(([k, v]) => `${k}="${String(v).replace(/"/g, "&quot;")}"`)
    .join(" ");

function load(name: string) {
  const importer = (
    dynamicIconImports as Record<string, () => Promise<unknown>>
  )[name];
  if (!importer || svgs.has(name) || loading.has(name)) return;
  loading.add(name);
  importer()
    .then((mod) => {
      // lucide-react 1.x exports { __iconData: { node } }; 0.x exported __iconNode.
      const m = mod as {
        __iconNode?: IconNode;
        __iconData?: { node?: IconNode };
      };
      const node = m.__iconData?.node ?? m.__iconNode ?? [];
      svgs.set(
        name,
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${node
          .map(([tag, a]) => `<${tag} ${attrs(a)}/>`)
          .join("")}</svg>`,
      );
    })
    .catch(() => {})
    .finally(() => {
      loading.delete(name);
      version++;
      listeners.forEach((l) => l());
    });
}

// SVG markup for each known name (names still loading, or not lucide icons, are absent).
export function useIconSvgs(
  names: (string | undefined)[],
): Map<string, string> {
  React.useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => version,
  );
  const key = names.filter(Boolean).join("|");
  React.useEffect(() => {
    for (const n of key ? key.split("|") : []) load(n);
  }, [key]);
  return svgs;
}

// The markup for a name already loaded (see useIconSvgs), for code outside React.
export const iconSvg = (name?: string) => (name ? svgs.get(name) : undefined);
