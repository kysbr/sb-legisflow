"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap, MapGeoJSONFeature, NavigationControl, PaddingOptions, Popup, StyleSpecification } from "maplibre-gl";
import { BARANGAYS, DEL_GALLEGO as geo, dms, MUNICIPAL_HALL, searchName, type Barangay } from "@/lib/del-gallego";
import { cn } from "@/lib/utils";

/**
 * A 3D map of Del Gallego that the page drives with its scroll position:
 * `setProgress(0)` shows the whole town, and the camera glides in through the
 * barangays and the Poblacion to the Municipal Hall at `setProgress(3)`.
 * Satellite imagery covers the wide views; closer in it gives way to a street
 * map with buildings raised in 3D, and the hall raised in gold. `interactive`
 * hands the map to the visitor; until then it ignores pointer input, so the
 * page scrolls normally.
 *
 * Imagery: Sentinel-2 cloudless 2018 by EOX (CC BY-NC-SA 4.0, free for
 * non-commercial use such as this public records site). Streets and
 * buildings: OpenFreeMap (OpenStreetMap data). Elevation: Mapzen terrain
 * tiles on AWS Open Data. None needs a key.
 */

export type MapApi = { show: (b: Barangay) => void; setProgress: (p: number) => void };

const IMAGERY = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2018_3857/default/g/{z}/{y}/{x}.jpg";
const TERRAIN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const VECTOR = "https://tiles.openfreemap.org/planet";
const GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
const NAVY = "#102a66";
const BLUE = "#1d3f8f";
const GOLD = "#f2c230";
const LAND = "#eaeee6";
const CASING = "#b3bfd3";
const WATER = "#cfe3f5";
const EXAGGERATION = 1.6;

const [W, S, E, N] = geo.bbox as [number, number, number, number];

type Camera = { center: [number, number]; zoom: number; pitch: number; bearing: number };

/** Mercator y of a latitude, in world units (0..1). */
function mercY(lat: number): number {
  const r = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2;
}

/** The zoom at which Del Gallego's bounds fill a w × h pixel box (512 px world at zoom 0). */
function fitZoom(w: number, h: number): number {
  const dx = ((E - W) / 360) * 512;
  const dy = (mercY(S) - mercY(N)) * 512;
  return Math.log2(Math.min(Math.max(w, 120) / dx, Math.max(h, 120) / dy));
}

/** The four places the camera passes through: the town, its barangays, the Poblacion, the hall. */
function keyframes(w: number, h: number): Camera[] {
  const town = fitZoom(w, h) - 0.3;
  return [
    { center: [(W + E) / 2, (S + N) / 2], zoom: town, pitch: 25, bearing: 0 },
    { center: [122.63, 13.912], zoom: town + 1.1, pitch: 50, bearing: -14 },
    { center: [122.5912, 13.9245], zoom: 15, pitch: 58, bearing: 6 },
    { center: [MUNICIPAL_HALL.lng, MUNICIPAL_HALL.lat], zoom: 17.3, pitch: 63, bearing: 30 },
  ];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The camera at a point between keyframes. The centre leads the zoom, so the target stays in view. */
function cameraAt(frames: Camera[], p: number): Camera {
  const clamped = Math.min(Math.max(p, 0), frames.length - 1);
  const i = Math.min(Math.floor(clamped), frames.length - 2);
  const t = clamped - i;
  const tc = 1 - (1 - t) ** 2.2;
  const [a, b] = [frames[i], frames[i + 1]];
  return {
    center: [lerp(a.center[0], b.center[0], tc), lerp(a.center[1], b.center[1], tc)],
    zoom: lerp(a.zoom, b.zoom, t),
    pitch: lerp(a.pitch, b.pitch, t),
    bearing: lerp(a.bearing, b.bearing, t),
  };
}

const PLACES: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [
    { kind: "water", name: "Ragay Gulf", at: [122.62, 13.77] },
    { kind: "region", name: "QUEZON", at: [122.4, 13.97] },
  ].map((p) => ({
    type: "Feature",
    properties: { kind: p.kind, name: p.name },
    geometry: { type: "Point", coordinates: p.at },
  })),
};

const HALL: GeoJSON.Feature = {
  type: "Feature",
  properties: { name: MUNICIPAL_HALL.name },
  geometry: { type: "Polygon", coordinates: [MUNICIPAL_HALL.footprint] },
};

function buildStyle(): StyleSpecification {
  const fade = (from: number, to: number, value = 1): unknown => ["interpolate", ["linear"], ["zoom"], from, 0, to, value];
  const brgy = ["all", ["==", ["get", "kind"], "barangay"], ["!=", ["get", "center"], true]];
  const road = (classes: string[], width: number[], color: string, id: string, minzoom = 12) => ({
    id, type: "line", source: "streets", "source-layer": "transportation", minzoom,
    filter: ["in", ["get", "class"], ["literal", classes]],
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": color, "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 12, width[0], 18, width[1]] },
  });
  const minor = ["minor", "service", "track", "path"];
  const major = ["primary", "secondary", "tertiary", "trunk"];
  return {
    version: 8,
    glyphs: GLYPHS,
    sky: {
      "sky-color": "#8fc3ea",
      "horizon-color": "#e7f1fb",
      "fog-color": "#e7f1fb",
      "sky-horizon-blend": 0.7,
      "horizon-fog-blend": 0.6,
      "fog-ground-blend": 0.55,
    },
    sources: {
      imagery: {
        type: "raster", tiles: [IMAGERY], tileSize: 256, maxzoom: 16,
        attribution:
          '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless 2018</a> by EOX, CC BY-NC-SA 4.0 (contains modified Copernicus Sentinel data 2017–2018)',
      },
      streets: { type: "vector", url: VECTOR,
        attribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>' },
      terrain: { type: "raster-dem", tiles: [TERRAIN], encoding: "terrarium", tileSize: 256, maxzoom: 13,
        attribution: "Elevation: Mapzen terrain tiles (AWS Open Data)" },
      shade: { type: "raster-dem", tiles: [TERRAIN], encoding: "terrarium", tileSize: 256, maxzoom: 13 },
      dg: { type: "geojson", data: geo as unknown as GeoJSON.FeatureCollection },
      places: { type: "geojson", data: PLACES },
      hall: { type: "geojson", data: HALL },
    },
    terrain: { source: "terrain", exaggeration: EXAGGERATION },
    layers: [
      // Street map underneath, shown as the satellite layer fades out close in.
      { id: "land", type: "background", paint: { "background-color": LAND } },
      { id: "landcover", type: "fill", source: "streets", "source-layer": "landcover", minzoom: 11,
        paint: { "fill-color": ["match", ["get", "class"], ["wood", "forest"], "#c9dcb8", "#d9e6cc"] } },
      { id: "landuse", type: "fill", source: "streets", "source-layer": "landuse", minzoom: 12,
        filter: ["in", ["get", "class"], ["literal", ["residential", "school", "commercial", "hospital", "cemetery", "religious"]]],
        paint: { "fill-color": "#e4e1d6" } },
      { id: "water", type: "fill", source: "streets", "source-layer": "water", minzoom: 11, paint: { "fill-color": WATER } },
      { id: "waterway", type: "line", source: "streets", "source-layer": "waterway", minzoom: 12,
        paint: { "line-color": WATER, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1, 18, 6] } },
      road(minor, [1.2, 12], CASING, "road-minor-casing", 13),
      road(major, [2.6, 22], "#c9a227", "road-major-casing"),
      road(minor, [0.6, 9], "#ffffff", "road-minor", 13),
      road(major, [1.6, 18], "#fbe7a1", "road-major"),
      road(["rail"], [0.8, 3], "#9aa6bd", "rail"),
      { id: "imagery", type: "raster", source: "imagery",
        paint: { "raster-saturation": 0.15, "raster-contrast": 0.12, "raster-brightness-min": 0.06, "raster-fade-duration": 250,
          "raster-opacity": ["interpolate", ["linear"], ["zoom"], 13.8, 1, 15.4, 0] } },
      { id: "shade", type: "hillshade", source: "shade", minzoom: 8, maxzoom: 15,
        paint: { "hillshade-shadow-color": NAVY, "hillshade-highlight-color": "#ffffff", "hillshade-accent-color": BLUE,
          "hillshade-exaggeration": 0.18 } },
      { id: "dg-mask", type: "fill", source: "dg", filter: ["==", ["get", "kind"], "mask"], maxzoom: 14,
        paint: { "fill-color": NAVY, "fill-opacity": 0.3 } },
      { id: "dg-line-casing", type: "line", source: "dg", filter: ["==", ["get", "kind"], "boundary"],
        paint: { "line-color": NAVY, "line-width": 6, "line-opacity": 0.6 }, layout: { "line-join": "round" } },
      { id: "dg-line", type: "line", source: "dg", filter: ["==", ["get", "kind"], "boundary"],
        paint: { "line-color": GOLD, "line-width": ["interpolate", ["linear"], ["zoom"], 9, 2, 12, 3.5] },
        layout: { "line-join": "round" } },
      // Buildings in 3D, and the hall in gold.
      { id: "buildings", type: "fill-extrusion", source: "streets", "source-layer": "building", minzoom: 14,
        paint: {
          "fill-extrusion-color": "#cdd7e6",
          "fill-extrusion-height": ["max", ["coalesce", ["get", "render_height"], 0], 6],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": fade(14, 15, 0.95) as number,
          "fill-extrusion-vertical-gradient": true,
        } },
      { id: "hall", type: "fill-extrusion", source: "hall", minzoom: 13,
        paint: { "fill-extrusion-color": GOLD, "fill-extrusion-height": 16, "fill-extrusion-base": 0,
          "fill-extrusion-opacity": fade(13, 14) as number } },
      { id: "street-label", type: "symbol", source: "streets", "source-layer": "transportation_name", minzoom: 15.5,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12, "symbol-placement": "line" },
        paint: { "text-color": "#4a5878", "text-halo-color": "#ffffff", "text-halo-width": 1.5 } },
      { id: "dg-brgy", type: "circle", source: "dg", filter: brgy, minzoom: 10, maxzoom: 15,
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 4, 14, 8],
          "circle-color": "#ffffff",
          "circle-stroke-color": BLUE,
          "circle-stroke-width": 2,
          "circle-pitch-alignment": "map",
        } },
      { id: "dg-brgy-label", type: "symbol", source: "dg", filter: brgy, minzoom: 10.6, maxzoom: 15,
        layout: {
          "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 10.5, 11, 14, 14],
          "text-offset": [0, 1], "text-anchor": "top", "text-optional": true,
        },
        paint: { "text-color": "#ffffff", "text-halo-color": NAVY, "text-halo-width": 1.6 } },
      { id: "place-water", type: "symbol", source: "places", filter: ["==", ["get", "kind"], "water"], maxzoom: 13,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Italic"], "text-size": 14, "text-letter-spacing": 0.05 },
        paint: { "text-color": "#dcecf9", "text-halo-color": "rgba(16,42,102,0.6)", "text-halo-width": 1 } },
      { id: "place-region", type: "symbol", source: "places", filter: ["==", ["get", "kind"], "region"], maxzoom: 13,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-letter-spacing": 0.35 },
        paint: { "text-color": "rgba(255,255,255,0.85)", "text-halo-color": "rgba(16,42,102,0.7)", "text-halo-width": 1 } },
    ],
  } as StyleSpecification;
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

/** Keep the map's subject clear of the caption: beside it on wide screens, above it on phones. */
function paddingFor(el: HTMLElement): Required<PaddingOptions> {
  const { width, height } = el.getBoundingClientRect();
  return width >= 768
    ? { left: Math.min(640, width * 0.46), right: 40, top: 40, bottom: 40 }
    : { left: 16, right: 16, top: 16, bottom: Math.round(height * 0.45) };
}

const HANDLERS = ["dragPan", "scrollZoom", "boxZoom", "dragRotate", "keyboard", "doubleClickZoom", "touchZoomRotate"] as const;

export function DelGallegoMap({
  interactive,
  apiRef,
  className,
}: {
  interactive: boolean;
  apiRef?: React.RefObject<MapApi | null>;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const navRef = useRef<NavigationControl | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const interactiveRef = useRef(interactive);
  const [state, setState] = useState<"loading" | "ready" | "unsupported" | "error">("loading");

  useEffect(() => {
    if (!box.current) return;
    if (!webglAvailable()) {
      // Reported after mount, so the server and first client render match.
      queueMicrotask(() => setState("unsupported"));
      return;
    }
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    import("maplibre-gl").then(({ default: maplibregl }) => {
      if (cancelled || !box.current) return;
      const el = box.current;
      const padding = paddingFor(el);
      const size = () => {
        const r = el.getBoundingClientRect();
        const p = paddingFor(el);
        return keyframes(r.width - p.left - p.right, r.height - p.top - p.bottom);
      };
      let frames = size();
      let progress = 0;
      let queued = false;

      const map = new maplibregl.Map({
        container: el,
        style: buildStyle(),
        ...frames[0],
        minZoom: 8,
        maxZoom: 18.5,
        maxPitch: 75,
        cooperativeGestures: true,
        attributionControl: { compact: true },
      });
      mapRef.current = map;
      map.setPadding(padding);
      map.jumpTo(frames[0]);
      for (const h of HANDLERS) map[h].disable();
      navRef.current = new maplibregl.NavigationControl({ visualizePitch: true });

      const render = () => {
        queued = false;
        if (interactiveRef.current) return;
        // With reduced motion, the camera jumps between the four places instead of gliding.
        map.jumpTo(cameraAt(frames, reduceMotion ? Math.round(progress) : progress));
      };
      const setProgress = (p: number) => {
        progress = p;
        if (!queued) {
          queued = true;
          requestAnimationFrame(render);
        }
      };

      resizeObserver = new ResizeObserver(() => {
        map.setPadding(paddingFor(el));
        frames = size();
        setProgress(progress);
      });
      resizeObserver.observe(el);

      // A gold point with a boxed label on the Municipal Hall. It names the
      // town from afar, the Poblacion closer in, and the hall up close.
      const callout = document.createElement("div");
      callout.className = "dg-callout";
      callout.setAttribute("aria-hidden", "true");
      callout.innerHTML =
        '<span class="dg-callout-ring"></span><span class="dg-callout-dot"></span>' +
        '<span class="dg-callout-line"></span><span class="dg-callout-box"></span>';
      new maplibregl.Marker({ element: callout, anchor: "center" }).setLngLat([MUNICIPAL_HALL.lng, MUNICIPAL_HALL.lat]).addTo(map);
      const label = callout.querySelector(".dg-callout-box") as HTMLElement;
      const coords = dms(MUNICIPAL_HALL.lat, MUNICIPAL_HALL.lng);
      let shown = "";
      const relabel = () => {
        const z = map.getZoom();
        const next =
          z >= 15.8 ? `<b>Municipal Hall</b>Office of the SB Secretary` : z >= 12.5 ? `<b>Poblacion</b>${coords}` : `<b>Del Gallego</b>${coords}`;
        if (next !== shown) label.innerHTML = shown = next;
      };
      relabel();
      map.on("zoom", relabel);

      const popup = new maplibregl.Popup({ closeButton: true, maxWidth: "260px", offset: 12 });
      popupRef.current = popup;
      const show = (b: Barangay) => {
        popup
          .setLngLat([b.lng, b.lat])
          .setHTML(
            `<p class="dg-popup-kicker">Barangay</p><p class="dg-popup-title">${escapeHtml(b.name)}</p>` +
              `<a class="dg-popup-link" href="/browse?q=${encodeURIComponent(searchName(b))}">Search records about ${escapeHtml(searchName(b))} →</a>`,
          )
          .addTo(map);
        map.flyTo({ center: [b.lng, b.lat], zoom: 13, pitch: 55, duration: reduceMotion ? 0 : 1600 });
      };
      if (apiRef) apiRef.current = { show, setProgress };

      map.on("error", (e) => {
        // A missing tile is not fatal; a style that fails to load is.
        if (!map.isStyleLoaded() && /style/i.test(String(e.error?.message ?? ""))) setState("error");
      });

      map.on("load", () => {
        map.on("mouseenter", "dg-brgy", () => { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", "dg-brgy", () => { map.getCanvas().style.cursor = ""; });
        map.on("click", "dg-brgy", (e) => {
          const f = e.features?.[0] as MapGeoJSONFeature | undefined;
          const b = BARANGAYS.find((x) => x.name === f?.properties?.name);
          if (b) show(b);
        });
        // Start with the credits folded into the (i) button; they open on tap.
        el.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
        setState("ready");
        setProgress(progress);
      });
    }).catch(() => setState("error"));

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      popupRef.current?.remove();
      mapRef.current?.remove();
      mapRef.current = null;
      if (apiRef) apiRef.current = null;
    };
  }, [apiRef]);

  // Hand the map over at the end, and take it back when the visitor scrolls up.
  useEffect(() => {
    interactiveRef.current = interactive;
    const map = mapRef.current;
    const nav = navRef.current;
    if (state !== "ready" || !map || !nav) return;
    for (const h of HANDLERS) {
      if (interactive) map[h].enable();
      else map[h].disable();
    }
    if (interactive && !map.hasControl(nav)) map.addControl(nav, "bottom-right");
    if (!interactive) {
      if (map.hasControl(nav)) map.removeControl(nav);
      popupRef.current?.remove();
    }
  }, [interactive, state]);

  return (
    <div className={cn("relative bg-navy", className)}>
      {/* MapLibre makes its container position: relative, so it sits inside a positioned box. */}
      <div className={cn("absolute inset-0", !interactive && "pointer-events-none")}>
        <div
          ref={box}
          className="h-full w-full"
          role="region"
          aria-label="3D map of Del Gallego, Camarines Sur, that moves from the whole town to the Municipal Hall as you scroll. The list of barangays has the same places."
        />
      </div>
      {state !== "ready" && (
        <p className="absolute right-4 bottom-4 max-w-xs text-right text-sm text-white/85">
          {state === "loading" && "Loading the map of Del Gallego…"}
          {state === "unsupported" && "This device cannot show the 3D map."}
          {state === "error" && "The map could not load right now."}
        </p>
      )}
    </div>
  );
}
