"use client";

import { DynamicIcon, type IconName } from "lucide-react/dynamic";

import lucideNames from "@/generated/lucide-names.json";

// Only real lucide names are drawn (a name can also arrive half-streamed, "map-p…").
const LUCIDE = new Set<string>(lucideNames);

export const isKnownIcon = (name?: string) => !!name && LUCIDE.has(name);

// Icon colours, Airbnb-like: a few warm, muted inks, one per kind of thing, never a rainbow.
// Names not listed get one of the same inks, picked by a hash of the name so it never changes.
const ROSE = "#D9475F";
const CLAY = "#D2693C";
const AMBER = "#C98A16";
const GREEN = "#2E8B66";
const TEAL = "#1F8A99";
const BLUE = "#3D67C9";
const VIOLET = "#7457C4";
const INKS = [ROSE, CLAY, AMBER, GREEN, TEAL, BLUE, VIOLET];
const INK: Record<string, string> = {
  heart: ROSE,
  cake: ROSE,
  "party-popper": ROSE,
  gift: ROSE,
  flame: CLAY,
  pizza: CLAY,
  croissant: CLAY,
  utensils: CLAY,
  "utensils-crossed": CLAY,
  soup: CLAY,
  beef: CLAY,
  sparkles: AMBER,
  star: AMBER,
  "trending-up": AMBER,
  sun: AMBER,
  leaf: GREEN,
  sprout: GREEN,
  salad: GREEN,
  "check-square": GREEN,
  wallet: GREEN,
  "dollar-sign": GREEN,
  "map-pin": TEAL,
  map: TEAL,
  "message-circle": TEAL,
  wine: VIOLET,
  clock: VIOLET,
  moon: VIOLET,
  calendar: BLUE,
  "calendar-check": BLUE,
  "calendar-days": BLUE,
  users: BLUE,
  user: BLUE,
  briefcase: BLUE,
  search: BLUE,
};
export function inkFor(name: string): string {
  const known = INK[name];
  if (known) return known;
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return INKS[h % INKS.length];
}

// A generated icon (a lucide name the model chose) as a line drawing in its ink; an empty square of
// the same size, never a placeholder dot, when the name is not a lucide icon.
export function Glyph({ name, size }: { name?: string; size: number }) {
  const known = name && LUCIDE.has(name) ? name : undefined;
  return (
    <span
      className="glyph"
      aria-hidden
      key={known ?? "none"}
      style={known ? { color: inkFor(known) } : undefined}
    >
      {known ? (
        <DynamicIcon
          name={known as IconName}
          size={size}
          strokeWidth={1.8}
          fallback={() => <Blank size={size} />}
        />
      ) : (
        <Blank size={size} />
      )}
    </span>
  );
}

function Blank({ size }: { size: number }) {
  return <span style={{ display: "block", width: size, height: size }} />;
}
