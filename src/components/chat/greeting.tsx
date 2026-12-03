"use client";

import { CloudSun, Moon, Sun, Sunrise } from "lucide-react";
import React from "react";

// The start screen's greeting, in one of 20 looks. Pick one with `?greet=1`…`?greet=20`; the default
// is GREET_DEFAULT.

const GREET_DEFAULT = 1;

// Faint gradients: mostly ink, drifting into a muted tint at the end of the line.
const INK = {
  graphite: "linear-gradient(90deg, #222 45%, #6f6f6f)",
  rausch: "linear-gradient(90deg, #222 40%, #b23a52)",
  clay: "linear-gradient(90deg, #262220 40%, #8c5a3c)",
  dusk: "linear-gradient(90deg, #1f2433 40%, #6a5ca6)",
  sunset: "linear-gradient(90deg, #2a2222 35%, #c2563a 80%, #d48a2c)",
};

type Look = {
  font: string; // Google Fonts family
  weight: number;
  italic?: boolean;
  size?: number;
  ink: keyof typeof INK;
  sun: "sun" | "rise" | "cloud";
};

export const LOOKS: Look[] = [
  { font: "Fraunces", weight: 500, ink: "clay", sun: "sun" },
  {
    font: "Instrument Serif",
    weight: 400,
    size: 44,
    ink: "rausch",
    sun: "sun",
  },
  { font: "Playfair Display", weight: 500, ink: "graphite", sun: "rise" },
  { font: "DM Serif Display", weight: 400, ink: "sunset", sun: "sun" },
  {
    font: "Cormorant Garamond",
    weight: 600,
    size: 42,
    ink: "dusk",
    sun: "sun",
  },
  { font: "Newsreader", weight: 500, ink: "clay", sun: "cloud" },
  { font: "Young Serif", weight: 400, ink: "rausch", sun: "sun" },
  { font: "Gloock", weight: 400, ink: "graphite", sun: "sun" },
  { font: "EB Garamond", weight: 500, size: 40, ink: "sunset", sun: "rise" },
  { font: "Libre Caslon Text", weight: 400, ink: "dusk", sun: "sun" },
  { font: "Lora", weight: 500, italic: true, ink: "clay", sun: "sun" },
  { font: "Plus Jakarta Sans", weight: 700, ink: "rausch", sun: "sun" },
  { font: "Nunito Sans", weight: 700, ink: "sunset", sun: "sun" },
  { font: "Manrope", weight: 700, ink: "graphite", sun: "cloud" },
  { font: "Outfit", weight: 600, ink: "dusk", sun: "sun" },
  { font: "Bricolage Grotesque", weight: 600, ink: "clay", sun: "rise" },
  { font: "Sora", weight: 600, ink: "rausch", sun: "sun" },
  { font: "Figtree", weight: 700, ink: "sunset", sun: "sun" },
  { font: "Albert Sans", weight: 700, ink: "dusk", sun: "sun" },
  { font: "Bodoni Moda", weight: 500, italic: true, ink: "rausch", sun: "sun" },
];

const param = (name: string) =>
  new URLSearchParams(window.location.search).get(name);

function lookIndex(): number {
  const n = Number(param("greet"));
  return (n >= 1 && n <= LOOKS.length ? n : GREET_DEFAULT) - 1;
}

// The greeting reads the clock and the URL, so it is drawn only in the browser.
const subscribe = () => () => {};
const useInBrowser = () =>
  React.useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

// One stylesheet per family, added once.
function useFont(look: Look) {
  React.useEffect(() => {
    const id = `gu-font-${look.font.replace(/\W+/g, "-")}`;
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    const axis = look.italic
      ? `ital,wght@1,${look.weight}`
      : `wght@${look.weight}`;
    link.href = `https://fonts.googleapis.com/css2?family=${look.font.replace(/ /g, "+")}:${axis}&display=swap`;
    document.head.appendChild(link);
  }, [look]);
}

// `text`: the line to show (demo.config.ts); empty, it greets by the time of day.
export function Greeting(props: { text?: string; gone?: boolean }) {
  if (!useInBrowser())
    return <h1 className="chat-greeting gu-greet" aria-hidden />;
  return <GreetingLine {...props} />;
}

function GreetingLine(props: { text?: string; gone?: boolean }) {
  const look = LOOKS[lookIndex()];
  useFont(look);
  const hour = new Date().getHours();
  const part = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const Icon =
    part === "evening"
      ? Moon
      : look.sun === "rise"
        ? Sunrise
        : look.sun === "cloud"
          ? CloudSun
          : Sun;
  return (
    <h1 className={`chat-greeting gu-greet${props.gone ? " is-gone" : ""}`}>
      <span
        className="gu-greet-text"
        style={{
          fontFamily: `"${look.font}", Georgia, serif`,
          fontWeight: look.weight,
          fontStyle: look.italic ? "italic" : undefined,
          fontSize: look.size ? `${look.size / 38}em` : undefined,
          backgroundImage: INK[look.ink],
        }}
      >
        {props.text || `Good ${part}`}
      </span>
      <Icon
        className={`gu-greet-sun${part === "evening" ? " is-moon" : ""}`}
        size={26}
        strokeWidth={1.8}
        aria-hidden
      />
    </h1>
  );
}
