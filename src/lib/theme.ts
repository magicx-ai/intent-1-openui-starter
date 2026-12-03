import {
  createTheme,
  defaultDarkTheme,
  defaultLightTheme,
  type Theme,
} from "@openuidev/react-ui";

export type Font = "system" | "rounded" | "serif";

// System font stacks; Inter stays as the fallback where the system has none of these.
const SF =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Helvetica Neue", "Inter", system-ui, sans-serif';
export const FONT_STACKS: Record<Font, string> = {
  system: SF,
  rounded: `"SF Pro Rounded", ui-rounded, ${SF}`,
  serif: `"New York", ui-serif, "Iowan Old Style", Georgia, serif`,
};

// The compound typography tokens (e.g. textBodyDefault: `440 14px/1.5 "Inter", sans-serif`) embed the
// family, so swap it inside every one of them rather than only setting fontBody.
function withFont(base: Readonly<Theme>, stack: string): Partial<Theme> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(base)) {
    if (typeof value === "string" && value.includes('"Inter", sans-serif')) {
      out[key] = value.replace('"Inter", sans-serif', stack);
    }
  }
  return out as Partial<Theme>;
}

const px = (n: number) => `${Math.round(n)}px`;
const mix = (color: string, pct: number, other = "transparent") =>
  `color-mix(in srgb, ${color} ${pct}%, ${other})`;

type ThemeInput = { accent: string; font: Font; radius: number };

function shared(
  { accent, font, radius }: ThemeInput,
  base: Readonly<Theme>,
): Partial<Theme> {
  const r = radius / 20; // 20 = the default card radius
  return {
    ...withFont(base, FONT_STACKS[font]),
    radiusS: px(8 * r),
    radiusM: px(12 * r),
    radiusL: px(14 * r),
    radiusXl: px(18 * r),
    radius2xl: px(22 * r),
    radius3xl: px(26 * r),
    letterSpacingNormal: "-0.012em",
    letterSpacingTight: "-0.02em",
    letterSpacingTighter: "-0.03em",
    interactiveAccentDefault: accent,
    interactiveAccentHover: mix(accent, 85, "#fff"),
    interactiveAccentPressed: mix(accent, 85, "#000"),
    interactiveAccentDisabled: mix(accent, 35),
    textAccentPrimary: "#ffffff",
    borderInteractiveSelected: accent,
    borderAccent: mix(accent, 38),
    chatUserResponseBg: accent,
    chatUserResponseText: "#ffffff",
  };
}

export function makeThemes(input: ThemeInput): { light: Theme; dark: Theme } {
  const light = createTheme({
    ...shared(input, defaultLightTheme),
    background: "#f5f5f7",
    foreground: "#ffffff",
    popoverBackground: "rgba(255, 255, 255, 0.86)",
    sunkLight: "#f7f7f9",
    sunk: "#f0f0f3",
    sunkDeep: "#e8e8ed",
    elevated: "#ffffff",
    highlight: mix(input.accent, 8),
    highlightStrong: mix(input.accent, 14),
    textNeutralPrimary: "#1d1d1f",
    textNeutralSecondary: "#6e6e73",
    textNeutralTertiary: "#86868b",
    textNeutralLink: "#0066cc",
    borderDefault: "rgba(0, 0, 0, 0.08)",
    borderInteractive: "rgba(0, 0, 0, 0.1)",
    borderInteractiveEmphasis: "rgba(0, 0, 0, 0.18)",
    shadowS: "0 1px 2px rgba(0,0,0,0.04), 0 1px 1px rgba(0,0,0,0.02)",
    shadowM: "0 2px 8px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)",
    shadowL: "0 8px 24px rgba(0,0,0,0.08), 0 2px 6px rgba(0,0,0,0.04)",
    shadowXl: "0 18px 48px rgba(0,0,0,0.12), 0 4px 12px rgba(0,0,0,0.05)",
  }) as Theme;

  const dark = createTheme({
    ...shared(input, defaultDarkTheme),
    background: "#000000",
    foreground: "#1c1c1e",
    popoverBackground: "rgba(36, 36, 38, 0.86)",
    sunkLight: "#1c1c1e",
    sunk: "#141416",
    sunkDeep: "#0b0b0c",
    elevated: "#2c2c2e",
    elevatedStrong: "#3a3a3c",
    highlight: mix(input.accent, 14),
    highlightStrong: mix(input.accent, 22),
    textNeutralPrimary: "#f5f5f7",
    textNeutralSecondary: "#a1a1a6",
    textNeutralTertiary: "#6e6e73",
    textNeutralLink: "#2997ff",
    borderDefault: "rgba(255, 255, 255, 0.08)",
    borderInteractive: "rgba(255, 255, 255, 0.12)",
    borderInteractiveEmphasis: "rgba(255, 255, 255, 0.22)",
    shadowS: "0 1px 2px rgba(0,0,0,0.4)",
    shadowM: "0 4px 12px rgba(0,0,0,0.45)",
    shadowL: "0 10px 30px rgba(0,0,0,0.5)",
    shadowXl: "0 24px 60px rgba(0,0,0,0.6)",
  }) as Theme;

  return { light, dark };
}
