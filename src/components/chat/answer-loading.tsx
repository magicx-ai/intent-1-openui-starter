"use client";

import { Sparkles } from "lucide-react";
import React from "react";

// What the wait for an answer says, step by step (an answer takes 10 seconds to a minute).
const STAGES = [
  "Reading your request",
  "Finding options",
  "Designing your screen",
  "Almost there",
];
const STAGE_MS = 7000;

// An answer on its way: the outline of a results screen (title, a row of chips, two cards) easing
// in piece by piece, and a quiet line saying what is happening.
export function AnswerLoading() {
  const [stage, setStage] = React.useState(0);
  React.useEffect(() => {
    const t = setInterval(
      () => setStage((s) => Math.min(s + 1, STAGES.length - 1)),
      STAGE_MS,
    );
    return () => clearInterval(t);
  }, []);
  return (
    <div className="answer-loading" role="status" aria-label={STAGES[stage]}>
      <div className="answer-loading-status">
        <Sparkles size={14} strokeWidth={2} aria-hidden />
        <span key={stage}>{STAGES[stage]}…</span>
      </div>
      <div className="answer-loading-sheet" aria-hidden>
        <i className="al-title" />
        <i className="al-subtitle" />
        <div className="al-chips">
          <i />
          <i />
          <i />
        </div>
        {[0, 1].map((card) => (
          <div key={card} className="al-card">
            <i className="al-thumb" />
            <div className="al-lines">
              <i />
              <i />
              <div className="al-slots">
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
