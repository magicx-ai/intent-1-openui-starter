"use client";

import { Check } from "lucide-react";

import { Glyph } from "@/components/picker/glyph";

// One answer of a sent request, said the way it reads in the sentence ("for 2 people"), with its
// option's icon.
export type SentStep = { key: string; icon?: string; saying: string };

export type SubmittedTurn = {
  text: string;
  steps: SentStep[];
  // What the assistant says is being done; undefined until it is written.
  confirmation?: string;
};

// A sent request, as a chat turn: the user's sentence as a right-aligned bubble,
// then what it was made of as small grey steps (icon, words, a light check) and a grey bubble saying
// what is being done, all fading in together once the confirmation is written.
export function Submitted(props: { turn: SubmittedTurn }) {
  const { steps, confirmation } = props.turn;
  return (
    <div className="turn">
      <div className="turn-user">
        <p className="bubble">{props.turn.text}</p>
      </div>
      {confirmation !== undefined && (
        <div className="turn-assistant">
          {steps.length > 0 && (
            <ul className="tsteps" aria-label="Understood">
              {steps.map((s) => (
                <li key={s.key} className="tstep">
                  <Glyph name={s.icon} size={14} />
                  <span className="prow-value">{s.saying}</span>
                  <Check className="prow-check" size={12} strokeWidth={2.4} />
                </li>
              ))}
            </ul>
          )}
          <p className={`bubble confirm${steps.length ? " is-after" : ""}`}>
            {confirmation}
          </p>
        </div>
      )}
    </div>
  );
}
