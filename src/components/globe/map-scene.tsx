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

function SceneView({ props }: { props: z.infer<typeof SceneProps> }) {
  const key = JSON.stringify(props);
  React.useEffect(() => {
    const stage = useStage.getState();
    // No place named: the globe goes back to turning.
    if (!props.focus?.label || !ok(props.focus)) {
      stage.setScene(undefined);
      stage.setHome(undefined);
      return;
    }
    // The model is asked again each time the sentence changes, and words the same place a little
    // differently each time (other spots, or one of its own spots as the place). A scene for the
    // place already on the map is left alone, so the map only moves when the place does.
    const now = stage.scene;
    const name = (s: { label: string }) => s.label.trim().toLowerCase();
    if (
      now &&
      (name(now.focus) === name(props.focus) ||
        now.sights.some((s) => name(s) === name(props.focus!)) ||
        Math.hypot(
          now.focus.lat - props.focus.lat,
          now.focus.lng - props.focus.lng,
        ) < 0.08)
    )
      return;
    stage.setHome(props.home?.label && ok(props.home) ? props.home : undefined);
    stage.setScene({
      focus: props.focus,
      travel: props.travel?.trim() || undefined,
      sights: (props.sights ?? []).filter((s) => s?.label && ok(s)).slice(0, 5),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key is the props
  }, [key]);
  return null;
}

export const MapScene = defineComponent({
  name: "MapScene",
  description:
    'The map behind the search box. focus: {label, lat, lng}, the one real place the request is about, under the name the user used, at its real coordinates; null when the request names no place. travel: how the user gets there from where they are, in a few words with a rough time ("20 min walk", "4 h drive", "11 h flight"); null when unknown. sights: three to five well-known spots at that place that fit the request, each {label, lat, lng} at its real coordinates. home: {label, lat, lng}, where the user is, only when the user message says where.',
  props: SceneProps,
  component: SceneView,
});
