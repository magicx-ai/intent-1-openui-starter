"use client";

import { create } from "zustand";

import { errorText } from "./stream-response";

// The stage (demo.config.ts, `globe: true`): one map fills the screen behind the box. This store
// ties the page to it: the model's scene for what the user has said goes in here, and the map
// (components/globe/stage-map.tsx) draws it.

export type Spot = { label: string; lat: number; lng: number };

// A place a picker offers, as a pin that can be tapped. No picker in this starter puts places
// here yet; the map already draws and reports them (see README, "Put a picker's options on the globe").
export type StagePlace = Spot & { value: string; price?: number };

// The scene the model wrote for the place a request names (components/globe/map-scene.tsx).
export type Scene = { focus: Spot; travel?: string; sights: Spot[] };

type Stage = {
  // The pins of the picker on screen, and who put them there.
  owner?: string;
  places: StagePlace[];
  pick?: (value: string) => void;
  // The place under the pointer, by label.
  hot?: string;
  // A place the page itself knows; unused here, where the scene's focus is the only place.
  anchor?: Spot;
  // Where the user is, when the scene says: drawn with a line to the place.
  home?: Spot;
  scene?: Scene;
  // The words the latest scene was asked for (the sentence, and where the user is).
  said?: string;
  show: (
    owner: string,
    places: StagePlace[],
    pick: (value: string) => void,
  ) => void;
  clear: (owner: string) => void;
  setHot: (label?: string) => void;
  setHome: (home?: Spot) => void;
  setScene: (scene?: Scene) => void;
};

export const useStage = create<Stage>((set) => ({
  places: [],
  show: (owner, places, pick) => set({ owner, places, pick, hot: undefined }),
  clear: (owner) =>
    set((s) =>
      s.owner === owner
        ? { owner: undefined, places: [], pick: undefined, hot: undefined }
        : s,
    ),
  setHot: (hot) => set({ hot }),
  setHome: (home) => set({ home }),
  setScene: (scene) => set({ scene }),
}));

// The model's map scene for what the user has said so far (/api/scene), as an OpenUI Lang program:
// asked once per distinct request for the life of the page.
export type SceneInput = { context?: string; said: string; userLocation?: string };
const scenes = new Map<string, Promise<string | null>>();
export function sceneFor(input: SceneInput): Promise<string | null> {
  useStage.setState({ said: `${input.said} ${input.userLocation ?? ""}` });
  const key = JSON.stringify(input).toLowerCase();
  let found = scenes.get(key);
  if (!found) {
    found = fetch("/api/scene", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    })
      .then(async (res) => {
        if (res.ok) return res.text();
        console.warn(`Globe scene failed: ${await errorText(res)}`);
        return null;
      })
      .then((text) => {
        const program =
          text?.match(/```openui-lang\n([\s\S]*?)```/)?.[1]?.trim() ??
          text?.trim() ??
          "";
        return /root\s*=\s*MapScene\(/.test(program) ? program : null;
      })
      .catch(() => null);
    scenes.set(key, found);
    // A failed ask is forgotten, so the next change tries again.
    void found.then((program) => {
      if (!program) scenes.delete(key);
    });
  }
  return found;
}
