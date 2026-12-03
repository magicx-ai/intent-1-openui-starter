"use client";

import React from "react";

import { enterPanel, fadeReached, MORPH_GHOST_MS, morphPanel } from "./morph";

// Content that changes identity (`id`) dissolves: a snapshot of the outgoing content, pinned to the
// bottom, fades out over the incoming content as it fades in (morph.ts).
export function Swap(props: { id: string; children: React.ReactNode }) {
  const host = React.useRef<HTMLDivElement>(null);
  // The outgoing snapshot, handed from the leaving item to the arriving one.
  const ghost = React.useRef<HTMLElement>(undefined);
  return (
    <div className="swap swap--morph" ref={host}>
      <SwapItem key={props.id} hostRef={host} ghostRef={ghost}>
        {props.children}
      </SwapItem>
    </div>
  );
}

function SwapItem(props: {
  hostRef: React.RefObject<HTMLDivElement | null>;
  ghostRef: React.RefObject<HTMLElement | undefined>;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const { hostRef, ghostRef } = props;
  React.useLayoutEffect(() => {
    const el = ref.current;
    const parent = hostRef.current;
    if (el) {
      // The leaving item's cleanup ran first, so its snapshot is already in place.
      const ghost = ghostRef.current;
      ghostRef.current = undefined;
      if (ghost?.isConnected) morphPanel(ghost, el);
      else enterPanel(el);
    }
    return () => {
      if (!el || !parent?.isConnected) return;
      const ghost = el.cloneNode(true) as HTMLElement;
      // A picker part-way through its fade (it was picked) keeps the opacity it had reached:
      // the clone would otherwise restart the fade from full.
      const fading = ghost.querySelector<HTMLElement>("[data-fade-since]");
      if (fading) {
        const { opacity, blur } = fadeReached(Number(fading.dataset.fadeSince));
        fading.style.animation = "none";
        fading.style.opacity = String(opacity);
        fading.style.filter = `blur(${blur}px)`;
      }
      ghost.className = "swap-ghost";
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      parent.appendChild(ghost);
      ghostRef.current = ghost;
      setTimeout(() => ghost.remove(), MORPH_GHOST_MS);
    };
  }, [hostRef, ghostRef]);
  return (
    <div ref={ref} className="swap-item">
      {props.children}
    </div>
  );
}
