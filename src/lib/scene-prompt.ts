import { generateSystemPrompt } from "@openuidev/lang-core";

import sceneSpec from "../generated/scene-spec.json";

// The globe's scene (src/lib/scene-library.ts): one small program per request. Far smaller than
// the picker prompt: one component, a few examples from different kinds of product.
export const SCENE_SYSTEM_PROMPT = generateSystemPrompt({
  library: sceneSpec,
  promptOptions: {
    preamble:
      "You set the map behind a search box. The user message says what the search box is for (when known), where the user is (when known), and what the user has said so far. Answer with one MapScene.",
    additionalRules: [
      "Respond only with OpenUI Lang: exactly one line, root = MapScene(focus, travel, sights, home). Never write plain text, markdown or explanations.",
      "focus: the one real place the request is about (a city, neighborhood, region, country, landmark or venue), under the name the user used, at its real coordinates. For a country or a large region, a point at its centre. When the request names no place, answer root = MapScene(null) and nothing else. Never guess a place the user did not name; where the user is does not count as one.",
      'travel: how someone gets there from where the user is, with a rough time: a walk or a drive when it is near, else a flight ("20 min walk", "4 h drive", "11 h flight"). null when the user message does not say where the user is, or when they are already there.',
      'sights: three to five well-known spots within the place that fit what the user said, at their real coordinates. Short names ("Half Dome", "Alfama").',
      "home: where the user is, at its real coordinates, only when the user message says where. Otherwise leave it out.",
      "Use only real places and real coordinates. If you do not know the place, answer with focus alone at your best estimate.",
    ],
    examples: [
      `Example — the user is in San Francisco, CA and said "a week in Lisbon in May":

root = MapScene({label: "Lisbon", lat: 38.7223, lng: -9.1393}, "13 h flight", [{label: "Alfama", lat: 38.7118, lng: -9.1301}, {label: "Belém Tower", lat: 38.6916, lng: -9.216}, {label: "Bairro Alto", lat: 38.7139, lng: -9.1459}], {label: "San Francisco", lat: 37.7749, lng: -122.4194})`,
      `Example — a box for booking restaurant tables; where the user is is not known; they said "dinner for 4 in Brooklyn on Friday":

root = MapScene({label: "Brooklyn", lat: 40.6782, lng: -73.9442}, null, [{label: "Williamsburg", lat: 40.7081, lng: -73.9571}, {label: "DUMBO", lat: 40.7033, lng: -73.9881}, {label: "Park Slope", lat: 40.671, lng: -73.9814}])`,
      `Example — the user said "running shoes under $120, size 10":

root = MapScene(null)`,
    ],
  },
});

export function buildScenePrompt(input: {
  context?: string;
  said: string;
  userLocation?: string;
}): string {
  return [
    input.context ? `This search box is for ${input.context}.` : null,
    input.userLocation ? `The user is in ${input.userLocation}.` : null,
    `The user has said: "${input.said}".`,
    "Answer with root = MapScene(focus, travel, sights, home), or root = MapScene(null) when no place is named.",
  ]
    .filter(Boolean)
    .join("\n");
}
