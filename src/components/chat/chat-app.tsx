"use client";

import { ThemeProvider } from "@openuidev/react-ui";
import { SquarePen } from "lucide-react";
import React from "react";

import { Glyph, isKnownIcon } from "@/components/picker/glyph";
import { GlyphContext, KnownIconContext } from "@/components/picker/glyph-slot";
import { demo } from "@/demo.config";
import type { GenerationLimits } from "@/lib/genui/engine";
import { FONT_STACKS, makeThemes } from "@/lib/theme";

import { Conversation } from "./conversation";

// The look of the app and of OpenUI's components inside it.
const LOOK = { accent: "#0d0d0d", radius: 16, font: "system" } as const;
const themes = makeThemes(LOOK);

const noopSubscribe = () => () => {};

// Everything here depends on the browser (session designs, the clock), so the app renders
// client-side only; the page background covers the first frame.
export default function ChatApp() {
  const mounted = React.useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  if (!mounted) return null;
  return <Shell />;
}

function Shell() {
  // Which keys .env has (GET /api/aia/status); unknown until it answers.
  const [keys, setKeys] = React.useState<{ aia: boolean; model: boolean }>();
  React.useEffect(() => {
    fetch("/api/aia/status")
      .then((r) => r.json())
      .then((j) => setKeys({ aia: !!j.aia, model: !!j.model }))
      .catch(() => setKeys({ aia: false, model: false }));
  }, []);

  // With no model key the pickers are drawn from the built-in template (lib/genui/template.ts).
  const limits: GenerationLimits = React.useMemo(
    () => ({
      model: "server",
      generate: !!keys?.model,
      offReason: "No model key",
      perMinute: 20,
      dailyBudget: 400,
    }),
    [keys?.model],
  );

  // A new chat remounts the conversation (and the SDK session inside it).
  const [round, setRound] = React.useState(0);
  // The light screen that goes with the globe, while the conversation has it up.
  const [stage, setStage] = React.useState(false);

  return (
    <ThemeProvider mode="light" lightTheme={themes.light} darkTheme={themes.light}>
      <GlyphContext.Provider value={Glyph}>
        <KnownIconContext.Provider value={isKnownIcon}>
          <div
            className={`app app--collapsed${stage ? " app--stage" : ""}`}
            data-mode="light"
            style={{ "--app-font": FONT_STACKS[LOOK.font] } as React.CSSProperties}
          >
            <main className="main">
              <header className="topbar">
                <span className="topbar-name">{demo.name}</span>
                <button
                  type="button"
                  className="icon-btn topbar-new"
                  aria-label="New chat"
                  onClick={() => setRound((r) => r + 1)}
                >
                  <SquarePen size={20} strokeWidth={1.8} />
                </button>
              </header>
              {keys && (
                <Conversation
                  key={round}
                  live={keys.aia}
                  limits={limits}
                  onStage={setStage}
                />
              )}
            </main>
          </div>
        </KnownIconContext.Provider>
      </GlyphContext.Provider>
    </ThemeProvider>
  );
}
