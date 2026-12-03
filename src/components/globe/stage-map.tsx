"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import maplibregl from "maplibre-gl";
import React from "react";

import { useStage, type Spot, type StagePlace } from "@/lib/stage";

// The stage's map: it fills the screen behind the box and follows the conversation. Before the
// request names a place it is a slowly turning globe. Once the model's scene names one
// (components/globe/map-scene.tsx), the map flies there, draws a dotted line from where the user is
// when that is known, and then moves in on the spots around it. A picker can also put its own
// places on it as pins that can be tapped (lib/stage.ts, `show`).
// OpenFreeMap: free vector tiles, no API key.
const STYLE = "https://tiles.openfreemap.org/styles/positron";

// A light palette: sage land, pale blue water.
function retint(m: maplibregl.Map) {
  for (const layer of m.getStyle().layers ?? []) {
    const id = layer.id.toLowerCase();
    try {
      if (layer.type === "background")
        m.setPaintProperty(layer.id, "background-color", "#dce7d5");
      else if (layer.type === "fill" && id.includes("water"))
        m.setPaintProperty(layer.id, "fill-color", "#e6eff5");
      // The reel's globe has no borders: they come in with the names, once it is a map.
      else if (layer.type === "line" && id.includes("boundary"))
        m.setLayerZoomRange(layer.id, Math.max(3.2, layer.minzoom ?? 0), 24);
      else if (layer.type === "line" && id.includes("waterway"))
        m.setPaintProperty(layer.id, "line-color", "#cfdfea");
      else if (layer.type === "fill" && /ice|glacier/.test(id))
        m.setPaintProperty(layer.id, "fill-color", "#f1f5f1");
      else if (layer.type === "fill" && /park|wood|grass|landcover/.test(id))
        m.setPaintProperty(layer.id, "fill-color", "#d3e1cb");
      else if (
        layer.type === "symbol" &&
        (id.includes("shield") || !/place|country|state|city|town/.test(id))
      )
        m.setLayoutProperty(layer.id, "visibility", "none");
      // The globe carries no names of its own, as in the reel: only the pins are labelled. On
      // the map the names are quiet, in the reel's greys, so the pins lead.
      else if (layer.type === "symbol") {
        m.setLayerZoomRange(layer.id, Math.max(3.2, layer.minzoom ?? 0), 24);
        m.setPaintProperty(
          layer.id,
          "text-color",
          id.includes("country") ? "#5c5b57" : "#8a8984",
        );
        m.setPaintProperty(
          layer.id,
          "text-halo-color",
          "rgba(253,253,252,0.8)",
        );
      }
    } catch {
      // A layer the style does not let us repaint keeps its own look.
    }
  }
}

const GLOBE_FIT = 1.18;

const miles = (a: Spot, b: Spot) => {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 3959 * 2 * Math.asin(Math.sqrt(h));
};

// A gentle arc from one spot to the other, as the reel draws the way there.
function arc(a: Spot, b: Spot): [number, number][] {
  const lift = Math.min(6, Math.hypot(b.lng - a.lng, b.lat - a.lat) * 0.18);
  return Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    return [
      a.lng + (b.lng - a.lng) * t,
      a.lat + (b.lat - a.lat) * t + Math.sin(Math.PI * t) * lift,
    ];
  });
}

// The camera that shows all of `points` inside the part of the screen the padding leaves free.
type Pad = { top: number; bottom: number; left: number; right: number };
function fit(
  points: { lat: number; lng: number }[],
  pad: Pad,
  w: number,
  h: number,
  maxZoom: number,
) {
  const y = (lat: number) =>
    Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  const lngs = points.map((p) => p.lng);
  const ys = points.map((p) => y(Math.max(-80, Math.min(80, p.lat))));
  const [west, east] = [Math.min(...lngs), Math.max(...lngs)];
  const [south, north] = [Math.min(...ys), Math.max(...ys)];
  const across = Math.max(80, w - pad.left - pad.right);
  const down = Math.max(80, h - pad.top - pad.bottom);
  const zoom = Math.min(
    maxZoom,
    east > west ? Math.log2((across * 360) / (512 * (east - west))) : maxZoom,
    north > south
      ? Math.log2((down * 2 * Math.PI) / (512 * (north - south)))
      : maxZoom,
  );
  const midY = (south + north) / 2;
  const lat = (Math.atan(Math.exp(midY)) * 360) / Math.PI - 90;
  return { center: [(west + east) / 2, lat] as [number, number], zoom };
}

function pinElement(text: string, kind: "dot" | "price" | "spot") {
  const el = document.createElement("button");
  el.type = "button";
  el.className = `spin spin--${kind}`;
  el.innerHTML = `<i></i><span></span>`;
  el.querySelector("span")!.textContent = text;
  return el;
}

export default function StageMap() {
  const container = React.useRef<HTMLDivElement>(null);
  const map = React.useRef<maplibregl.Map | null>(null);
  const markers = React.useRef(new Map<string, maplibregl.Marker>());
  const [ready, setReady] = React.useState(false);
  // While the whole globe is up: its size and place, for the glow drawn around it.
  const [globeAt, setGlobe] = React.useState<{
    radius: number;
    centreY: number;
  }>();
  // Whether the globe is turning, and whether the pins up are spread around it.
  const spin = React.useRef(false);
  const wide = React.useRef(false);
  const globeRun = React.useRef(0);
  const [settled, setSettled] = React.useState(false);
  const places = useStage((s) => s.places);
  const hot = useStage((s) => s.hot);
  const knownAnchor = useStage((s) => s.anchor);
  // The model's scene for the destination: it places a destination the page does not know, says
  // how the user gets there, and adds sights around it.
  const scene = useStage((s) => s.scene);
  const anchor = knownAnchor ?? scene?.focus;
  const areaTimer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const home = useStage((s) => s.home);

  React.useEffect(() => {
    if (!container.current) return;
    const m = new maplibregl.Map({
      container: container.current,
      style: STYLE,
      center: [-98, 30],
      zoom: 1.6,
      attributionControl: { compact: true },
      // The map is scenery: the pins on it are what is tapped.
      interactive: false,
    });
    m.on("style.load", () => {
      retint(m);
      try {
        m.setProjection({ type: "globe" });
        // The reel's graticule: faint lines every 15 degrees, on the globe only.
        const lines: [number, number][][] = [];
        for (let lng = -180; lng < 180; lng += 15)
          lines.push(Array.from({ length: 37 }, (_, i) => [lng, -90 + i * 5]));
        for (let lat = -75; lat <= 75; lat += 15)
          lines.push(Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat]));
        m.addSource("stage-graticule", {
          type: "geojson",
          data: {
            type: "Feature",
            properties: {},
            geometry: { type: "MultiLineString", coordinates: lines },
          },
        });
        m.addLayer({
          id: "stage-graticule",
          type: "line",
          source: "stage-graticule",
          maxzoom: 3.2,
          paint: {
            "line-color": "#1b1b19",
            "line-opacity": 0.07,
            "line-width": 0.7,
          },
        });
      } catch {
        // A build without the globe stays a flat map.
      }
      setReady(true);
    });
    // The turn: a steady drift west to east whenever the globe is idle.
    let frame = 0;
    let last = performance.now();
    const turn = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      if (spin.current && !m.isMoving()) {
        const c = m.getCenter();
        // The reel's pace: 0.0045 degrees a millisecond.
        m.setCenter([c.lng + dt * 0.0045, c.lat]);
      }
      frame = requestAnimationFrame(turn);
    };
    frame = requestAnimationFrame(turn);
    const resize = new ResizeObserver(() => m.resize());
    resize.observe(container.current);
    map.current = m;
    const held = markers.current;
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      m.remove();
      map.current = null;
      held.clear();
    };
  }, []);

  const placesKey = places
    .map((p) => `${p.label}@${p.lat},${p.lng},${p.price ?? ""}`)
    .join("|");
  const spotsKey = JSON.stringify([
    anchor ?? null,
    home ?? null,
    scene ?? null,
  ]);

  React.useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    markers.current.forEach((mk) => mk.remove());
    markers.current.clear();
    for (const id of ["stage-route"]) if (m.getLayer(id)) m.removeLayer(id);
    if (m.getSource("stage-route")) m.removeSource("stage-route");

    const add = (
      key: string,
      at: { lat: number; lng: number },
      el: HTMLElement,
    ) =>
      markers.current.set(
        key,
        new maplibregl.Marker({
          element: el,
          anchor: "left",
          offset: [-6, 0],
          // A pin on the far side of the globe is gone, as in the reel, not ghosted through it.
          opacityWhenCovered: "0",
        })
          .setLngLat([at.lng, at.lat])
          .addTo(m),
      );

    // The box and its picker cover the lower part of the screen: the pins are framed above them.
    const h = m.getContainer().clientHeight || 700;
    const w = m.getContainer().clientWidth || 1100;
    const padding = {
      top: Math.round(h * 0.1) + 30,
      bottom: Math.round(h * 0.52),
      left: Math.round(w * 0.16),
      right: Math.round(w * 0.2),
    };
    const none = { top: 0, bottom: 0, left: 0, right: 0 };
    spin.current = false;
    wide.current = false;
    globeRun.current++;
    setSettled(false);
    setGlobe(undefined);
    clearTimeout(areaTimer.current);
    // One glide to the points. The padding is part of the move, so the map never jumps from
    // where the globe sat; a long way in takes longer than a short one.
    const frame = (points: { lat: number; lng: number }[], maxZoom: number) => {
      if (points.length === 0) return;
      const to = fit(points, padding, w, h, maxZoom);
      const change = Math.abs(to.zoom - m.getZoom());
      m.flyTo({
        ...to,
        padding,
        duration: Math.min(3200, Math.max(1400, 900 + 300 * change)),
        essential: true,
      });
    };
    // The whole globe, sitting above the box, turning.
    // Sized and placed as the reel has it on its 1280x720 stage: a radius of 185 (a little over
    // half the height across), centred 236 down, tilted 18 degrees north.
    const globe = () => {
      const radius = h * (185 / 720);
      const centreY = h * (236 / 720);
      const tilt = 18;
      m.easeTo({
        center: [m.getCenter().lng, tilt],
        // The zoom that draws the globe at that radius (GLOBE_FIT is measured on screen: the
        // globe comes out that much smaller than 512 * 2^zoom / 2π would suggest).
        zoom: Math.log2((radius * GLOBE_FIT * 2 * Math.PI) / 512),
        // The tilt lifts the drawn globe a little above the camera's centre: 34px brings it back.
        padding: { ...none, bottom: Math.round(h - 2 * centreY - 34) },
        duration: 1400,
      });
      spin.current = true;
      // The glow goes up only once the globe is in its place, never ahead of it. The same goes
      // for the sheen over it.
      setGlobe({ radius, centreY });
      const mine = ++globeRun.current;
      m.once("moveend", () => {
        if (globeRun.current === mine && spin.current) setSettled(true);
      });
    };

    if (places.length > 0) {
      const stage = useStage.getState();
      for (const p of places as StagePlace[]) {
        const el = pinElement(
          p.price !== undefined ? `$${Math.round(p.price)}` : p.label,
          p.price !== undefined ? "price" : "dot",
        );
        el.setAttribute("aria-label", p.label);
        el.addEventListener("click", () => useStage.getState().pick?.(p.value));
        el.addEventListener("mouseenter", () => stage.setHot(p.label));
        el.addEventListener("mouseleave", () => stage.setHot(undefined));
        add(p.label, p, el);
      }
      // Places spread around the world stay on the turning globe; closer ones are framed.
      const lngs = places.map((p) => p.lng);
      if (Math.max(...lngs) - Math.min(...lngs) > 100) {
        wide.current = true;
        globe();
      } else {
        frame(places, places.some((p) => p.price !== undefined) ? 11.5 : 6);
      }
      return;
    }
    if (anchor) {
      add(`anchor:${anchor.label}`, anchor, pinElement(anchor.label, "spot"));
      // The way there is the short way round: across the Pacific from San Francisco to Tokyo,
      // not back over the Atlantic. The far end's longitude is written on home's side of the
      // date line (past 180 if need be), so the line and the framing both cross it.
      const there =
        home && Math.abs(anchor.lng - home.lng) > 180
          ? {
              ...anchor,
              lng: anchor.lng + (anchor.lng > home.lng ? -360 : 360),
            }
          : anchor;
      if (home) {
        const el = pinElement(home.label, "dot");
        el.classList.add("spin--home");
        add(`home:${home.label}`, home, el);
        const line = arc(home, there);
        m.addSource("stage-route", {
          type: "geojson",
          data: {
            type: "Feature",
            properties: {},
            geometry: { type: "LineString", coordinates: line },
          },
        });
        m.addLayer({
          id: "stage-route",
          type: "line",
          source: "stage-route",
          layout: { "line-cap": "round" },
          paint: {
            "line-color": "#1b1b19",
            "line-width": 1.6,
            "line-dasharray": [0.6, 2.2],
          },
        });
        // How the user gets there, in the scene's words ("4 h drive"); until the scene is in,
        // how far it is, measured.
        const away = pinElement(
          scene?.travel ??
            `${Math.round(miles(home, anchor) / 10) * 10} mi away`,
          "dot",
        );
        away.classList.add("spin--note");
        const mid = line[20];
        add("away", { lng: mid[0], lat: mid[1] }, away);
        frame([home, there], 7.5);
      }
      // In close on the place, with its spots. With a way there drawn, that is a second beat
      // after the route has been seen, and only for a place near home: a long way (a flight, or
      // more than 500 miles) stays zoomed out with both ends in view. With no home, the map goes
      // straight in, in one move.
      const far =
        !!home &&
        (miles(home, anchor) > 500 || /fl(y|ight)/i.test(scene?.travel ?? ""));
      const sights = far ? [] : (scene?.sights ?? []);
      const focus = anchor;
      const closeIn = () => {
        for (const sight of sights) {
          if (markers.current.has(`sight:${sight.label}`)) continue;
          const el = pinElement(sight.label, "dot");
          el.classList.add("spin--sight");
          add(`sight:${sight.label}`, sight, el);
        }
        frame([focus, ...sights], 11);
      };
      if (!home) {
        if (sights.length > 0) closeIn();
        else frame([anchor], 6.5);
      } else if (sights.length > 0) {
        areaTimer.current = setTimeout(closeIn, 2800);
      }
      return;
    }
    globe();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the keys capture the pins and spots
  }, [placesKey, spotsKey, ready]);

  React.useEffect(() => {
    markers.current.forEach((mk, key) =>
      mk.getElement().classList.toggle("is-hot", key === hot),
    );
    // On the globe, the place under the pointer turns to face the user; then the turn resumes.
    const m = map.current;
    if (!m || !wide.current) return;
    const place = hot ? places.find((p) => p.label === hot) : undefined;
    if (place) {
      spin.current = false;
      m.easeTo({ center: [place.lng, Math.min(50, place.lat)], duration: 900 });
    } else {
      spin.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- placesKey captures the pins
  }, [hot, placesKey]);

  return (
    <div
      className={`stage-map${globeAt ? " is-globe" : ""}${globeAt && settled ? " is-settled" : ""}`}
      aria-hidden={places.length === 0}
      style={
        globeAt
          ? ({
              "--globe-r": `${globeAt.radius}px`,
              "--globe-y": `${globeAt.centreY}px`,
            } as React.CSSProperties)
          : undefined
      }
    >
      <div className="stage-globe-glow" />
      <div ref={container} className="stage-map-canvas" />
      <div className="stage-map-shade" />
    </div>
  );
}
