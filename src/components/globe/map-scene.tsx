"use client";

import { defineComponent } from "@openuidev/react-lang";
import React from "react";
import { z } from "zod/v4";

import { useStage } from "@/lib/stage";

// The scene behind the box, written by the model from what the user has said: the place the
// request is about (if it names one), where the user is, how they would get there, and a few
// spots around it. It draws nothing of its own: it hands the scene to the stage (lib/stage.ts),
// whose one map shows it. So the background is generated like the pickers are, from the same kind
// of program.
const Spot = z.object({
  label: z.string(),
  lat: z.number(),
  lng: z.number(),
});

const SceneProps = z.object({
  focus: Spot.nullable().optional(),
  travel: z.string().nullable().optional(),
  sights: z.array(Spot).nullable().optional(),
  home: Spot.nullable().optional(),
});

const ok = (s: { lat: number; lng: number } | null | undefined) =>
  !!s &&
  Number.isFinite(s.lat) &&
  Number.isFinite(s.lng) &&
  Math.abs(s.lat) <= 90 &&
  Math.abs(s.lng) <= 180;

const name = (s: { label: string }) => s.label.trim().toLowerCase();
const near = (a: { lat: number; lng: number }, b: typeof a) =>
  Math.hypot(a.lat - b.lat, a.lng - b.lng) < 0.08;

function SceneView({ props }: { props: z.infer<typeof SceneProps> }) {
  const key = JSON.stringify(props);
  React.useEffect(() => {
    const stage = useStage.getState();
    // No place named: the globe goes back to turning.
    if (!props.focus?.label || !ok(props.focus)) {
      useStage.setState({ scene: undefined, home: undefined });
      return;
    }
    const focus = props.focus;
    const home = props.home?.label && ok(props.home) ? props.home : undefined;
    // The model is asked again each time the sentence changes, and words the same place a little
    // differently each time (other spots, or one of its own spots as the place). So the map moves
    // only when something real changes: another place, or a starting point that was not there
    // (or is another one), which draws the way between the two.
    const now = stage.scene;
    const samePlace =
      !!now &&
      (name(now.focus) === name(focus) ||
        now.sights.some((s) => name(s) === name(focus)) ||
        near(now.focus, focus));
    // A scene that comes back without the start: kept while the start is still in what was said
    // (the model left it out), dropped once the user has taken it out of the sentence.
    const stillSaid =
      !!stage.home &&
      (stage.said ?? "").toLowerCase().includes(name(stage.home));
    const sameStart = home
      ? !!stage.home &&
        (name(stage.home) === name(home) || near(stage.home, home))
      : !stage.home || stillSaid;
    if (samePlace && sameStart) return;
    const travel = props.travel?.trim() || undefined;
    // One update, so the map redraws once.
    useStage.setState({
      home,
      scene:
        samePlace && now
          ? { ...now, travel: home ? (travel ?? now.travel) : undefined }
          : {
              focus,
              travel,
              sights: (props.sights ?? [])
                .filter((s) => s?.label && ok(s))
                .slice(0, 5),
            },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key is the props
  }, [key]);
  return null;
}

export const MapScene = defineComponent({
  name: "MapScene",
  description:
    'The map behind the search box. focus: {label, lat, lng}, the one real place the request is about, under the name the user used, at its real coordinates; null when the request names no place. travel: how the user gets there from home, in a few words with a rough time ("20 min walk", "4 h drive", "11 h flight"); null when unknown. sights: three to five well-known spots at that place that fit the request, each {label, lat, lng} at its real coordinates. home: {label, lat, lng}, where the way there starts: the starting point the request names ("from Chicago", "leaving from JFK"), else where the user is when the user message says; left out when neither is known.',
  props: SceneProps,
  component: SceneView,
});
