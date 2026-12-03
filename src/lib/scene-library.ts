/** Entry point for `openui generate src/lib/scene-library.ts --spec`: the globe's scene. */
import { createLibrary } from "@openuidev/react-lang";

import { MapScene } from "@/components/globe/map-scene";

export const sceneLibrary = createLibrary({
  id: "aia-scene",
  root: "MapScene",
  components: [MapScene],
});

// What `openui generate` reads.
export const library = sceneLibrary;
