// The step-to-step transition: the whole picker blurs out
// and the next one blurs in, whatever kind either of them is. It works on a DOM
// snapshot: `ghost` is a clone of the old picker laid over the new one, pinned to the text box.

const SOFT = "cubic-bezier(0.25, 0.1, 0.25, 1)";
const LEAVE_MS = 280;
const ENTER_MS = 320;
const BLUR = "blur(2px)";

// The moment an option is picked, the picker starts to fade out over 1.5s, slowly and then faster
// (the CSS is `.apanel.is-fading`). If the next
// picker comes back mid-fade it crossfades in over whatever is left; if nothing comes, the picker
// just finishes fading.
export const FADE_MS = 1500;
const FADE_X1 = 0.4; // cubic-bezier(0.4, 0, 1, 1), the same curve as the CSS
const FADE_BLUR = 2;

// How far a fade that started at `since` (performance.now()) has got: the CSS curve, worked out
// here because the snapshot is taken once the picker has already left the page.
export function fadeReached(since: number) {
  const x = Math.min(1, Math.max(0, (performance.now() - since) / FADE_MS));
  const bez = (t: number, a: number, b: number) =>
    3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (bez(mid, FADE_X1, 1) < x) lo = mid;
    else hi = mid;
  }
  const progress = bez((lo + hi) / 2, 0, 1);
  return { opacity: 1 - progress, blur: FADE_BLUR * progress };
}

// How long the ghost must live to finish leaving.
export const MORPH_GHOST_MS = LEAVE_MS + 100;

const reduced = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

function dissolveIn(el: HTMLElement, delay: number) {
  el.animate(
    [
      { opacity: 0, filter: BLUR },
      { opacity: 1, filter: "blur(0)" },
    ],
    { duration: ENTER_MS, delay, easing: SOFT, fill: "backwards" },
  );
}

export function enterPanel(el: HTMLElement) {
  if (!reduced()) dissolveIn(el, 40);
}

export function morphPanel(ghost: HTMLElement, el: HTMLElement) {
  if (reduced()) {
    ghost.remove();
    return;
  }
  // A picker already fading after its pick keeps going from wherever it got to.
  const faded = ghost.querySelector<HTMLElement>(".is-fading");
  const target = faded ?? ghost;
  target.animate(
    [
      { opacity: faded ? Number(faded.style.opacity || 1) : 1 },
      { opacity: 0, filter: BLUR },
    ],
    { duration: LEAVE_MS, easing: SOFT, fill: "forwards" },
  );
  dissolveIn(el, 40);
}
