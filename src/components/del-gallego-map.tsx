"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap, MapGeoJSONFeature, NavigationControl, PaddingOptions, Popup, StyleSpecification } from "maplibre-gl";
import { BARANGAYS, DEL_GALLEGO as geo, dms, MUNICIPAL_HALL, searchName, type Barangay } from "@/lib/del-gallego";
import { cn } from "@/lib/utils";

/**
 * A 3D satellite map of Del Gallego that the page steers: each `stop` moves
 * the camera (the Philippines, Camarines Sur, the town, the Municipal Hall),
 * and `interactive` hands it to the visitor at the end. Before that it ignores
 * pointer input, so scrolling the page is never caught by the map.
 *
 * Imagery: Sentinel-2 cloudless 2018 by EOX (CC BY-NC-SA 4.0, free for
 * non-commercial use such as this public records site). Elevation: Mapzen
 * terrain tiles on AWS Open Data. Label glyphs: OpenFreeMap. None needs a key.
 * The boundary and barangay points are stored with the app
 * (src/data/del-gallego.json).
 */

export type StopId = "ph" | "cs" | "dg" | "hall" | "free";
export type MapApi = { show: (b: Barangay) => void };

const IMAGERY = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2018_3857/default/g/{z}/{y}/{x}.jpg";
const TERRAIN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
const NAVY = "#102a66";
const BLUE = "#1d3f8f";
const GOLD = "#f2c230";
const EXAGGERATION = 1.8;
const TOWN_VIEW = { pitch: 58, bearing: -12 };

const [W, S, E, N] = geo.bbox as [number, number, number, number];

type Camera = { center: [number, number]; zoom: number; pitch: number; bearing: number };
const CAMERAS: Partial<Record<StopId, Camera>> = {
  ph: { center: [121.9, 12.4], zoom: 4.3, pitch: 0, bearing: 0 },
  cs: { center: [123.0, 13.65], zoom: 7.9, pitch: 45, bearing: -10 },
  // Past about zoom 14 the 10 m satellite imagery turns soft.
  hall: { center: [MUNICIPAL_HALL.lng, MUNICIPAL_HALL.lat], zoom: 13.6, pitch: 60, bearing: 24 },
};

const PLACES: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [
    { kind: "country", name: "PHILIPPINES", at: [121.3, 16.6] },
    { kind: "city", name: "Manila", at: [120.98, 14.6] },
    { kind: "city", name: "Naga City", at: [123.18, 13.62] },
    { kind: "water", name: "Ragay Gulf", at: [122.62, 13.77] },
    { kind: "region", name: "QUEZON", at: [122.4, 13.97] },
  ].map((p) => ({
    type: "Feature",
    properties: { kind: p.kind, name: p.name },
    geometry: { type: "Point", coordinates: p.at },
  })),
};

function buildStyle(): StyleSpecification {
  const fade = (from: number, to: number, value = 1): unknown => ["interpolate", ["linear"], ["zoom"], from, 0, to, value];
  const brgy = ["all", ["==", ["get", "kind"], "barangay"], ["!=", ["get", "center"], true]];
  return {
    version: 8,
    projection: { type: "globe" },
    glyphs: GLYPHS,
    sky: {
      "sky-color": "#8fc3ea",
      "horizon-color": "#e7f1fb",
      "fog-color": "#e7f1fb",
      "sky-horizon-blend": 0.7,
      "horizon-fog-blend": 0.6,
      "fog-ground-blend": 0.55,
      "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 4, 1, 6, 0],
    },
    sources: {
      imagery: {
        type: "raster",
        tiles: [IMAGERY],
        tileSize: 256,
        maxzoom: 16,
        attribution:
          '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless 2018</a> by EOX, CC BY-NC-SA 4.0 (contains modified Copernicus Sentinel data 2017–2018)',
      },
      terrain: { type: "raster-dem", tiles: [TERRAIN], encoding: "terrarium", tileSize: 256, maxzoom: 13,
        attribution: "Elevation: Mapzen terrain tiles (AWS Open Data)" },
      shade: { type: "raster-dem", tiles: [TERRAIN], encoding: "terrarium", tileSize: 256, maxzoom: 13 },
      dg: { type: "geojson", data: geo as unknown as GeoJSON.FeatureCollection,
        attribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>' },
      places: { type: "geojson", data: PLACES },
    },
    terrain: { source: "terrain", exaggeration: EXAGGERATION },
    layers: [
      { id: "space", type: "background", paint: { "background-color": NAVY } },
      { id: "imagery", type: "raster", source: "imagery",
        paint: { "raster-saturation": 0.15, "raster-contrast": 0.12, "raster-brightness-min": 0.06, "raster-fade-duration": 250 } },
      { id: "shade", type: "hillshade", source: "shade", minzoom: 8,
        paint: { "hillshade-shadow-color": NAVY, "hillshade-highlight-color": "#ffffff", "hillshade-accent-color": BLUE,
          "hillshade-exaggeration": 0.18 } },
      { id: "dg-mask", type: "fill", source: "dg", filter: ["==", ["get", "kind"], "mask"], minzoom: 8.5,
        paint: { "fill-color": NAVY, "fill-opacity": fade(8.5, 10.5, 0.32) as number } },
      { id: "dg-line-casing", type: "line", source: "dg", filter: ["==", ["get", "kind"], "boundary"], minzoom: 6,
        paint: { "line-color": NAVY, "line-width": 6, "line-opacity": 0.6 }, layout: { "line-join": "round" } },
      { id: "dg-line", type: "line", source: "dg", filter: ["==", ["get", "kind"], "boundary"], minzoom: 6,
        paint: { "line-color": GOLD, "line-width": ["interpolate", ["linear"], ["zoom"], 7, 1.5, 11, 3] },
        layout: { "line-join": "round" } },
      { id: "dg-brgy", type: "circle", source: "dg", filter: brgy, minzoom: 9.5,
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 4, 14, 8],
          "circle-color": "#ffffff",
          "circle-stroke-color": BLUE,
          "circle-stroke-width": 2,
          "circle-pitch-alignment": "map",
          "circle-opacity": fade(9.5, 10.2) as number,
          "circle-stroke-opacity": fade(9.5, 10.2) as number,
        } },
      { id: "dg-brgy-label", type: "symbol", source: "dg", filter: brgy, minzoom: 10.3,
        layout: {
          "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 10.5, 11, 14, 14],
          "text-offset": [0, 1], "text-anchor": "top", "text-optional": true,
        },
        paint: { "text-color": "#ffffff", "text-halo-color": NAVY, "text-halo-width": 1.6 } },
      { id: "place-water", type: "symbol", source: "places", filter: ["==", ["get", "kind"], "water"], minzoom: 8.5,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Italic"], "text-size": 14, "text-letter-spacing": 0.05 },
        paint: { "text-color": "#dcecf9", "text-halo-color": "rgba(16,42,102,0.6)", "text-halo-width": 1 } },
      { id: "place-region", type: "symbol", source: "places", filter: ["==", ["get", "kind"], "region"], minzoom: 9,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-letter-spacing": 0.35 },
        paint: { "text-color": "rgba(255,255,255,0.8)", "text-halo-color": "rgba(16,42,102,0.7)", "text-halo-width": 1 } },
      { id: "place-country", type: "symbol", source: "places", filter: ["==", ["get", "kind"], "country"], minzoom: 2.5, maxzoom: 6.5,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-letter-spacing": 0.4 },
        paint: { "text-color": "#ffffff", "text-halo-color": "rgba(16,42,102,0.7)", "text-halo-width": 1.2 } },
      { id: "place-city-dot", type: "circle", source: "places", filter: ["==", ["get", "kind"], "city"], minzoom: 3.5, maxzoom: 9.5,
        paint: { "circle-radius": 3.5, "circle-color": "#ffffff", "circle-stroke-color": NAVY, "circle-stroke-width": 1.5 } },
      { id: "place-city", type: "symbol", source: "places", filter: ["==", ["get", "kind"], "city"], minzoom: 3.5, maxzoom: 9.5,
        layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-anchor": "left", "text-offset": [0.7, 0] },
        paint: { "text-color": "#ffffff", "text-halo-color": NAVY, "text-halo-width": 1.4 } },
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
    ? { left: Math.min(480, width * 0.42), right: 40, top: 40, bottom: 40 }
    : { left: 16, right: 16, top: 24, bottom: Math.round(height * 0.42) };
}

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

const HANDLERS = ["dragPan", "scrollZoom", "boxZoom", "dragRotate", "keyboard", "doubleClickZoom", "touchZoomRotate"] as const;

export function DelGallegoMap({
  stop,
  interactive,
  apiRef,
  className,
}: {
  stop: StopId;
  interactive: boolean;
  apiRef?: React.RefObject<MapApi | null>;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const navRef = useRef<NavigationControl | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const reduceMotion = useRef(false);
  const [state, setState] = useState<"loading" | "ready" | "unsupported" | "error">("loading");

  useEffect(() => {
    if (!box.current) return;
    if (!webglAvailable()) {
      // Reported after mount, so the server and first client render match.
      queueMicrotask(() => setState("unsupported"));
      return;
    }
    let cancelled = false;
    reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    import("maplibre-gl").then(({ default: maplibregl }) => {
      if (cancelled || !box.current) return;
      const map = new maplibregl.Map({
        container: box.current,
        style: buildStyle(),
        ...(CAMERAS.ph as Camera),
        minZoom: 0.6,
        maxZoom: 16.5,
        maxPitch: 75,
        cooperativeGestures: true,
        attributionControl: { compact: true },
      });
      mapRef.current = map;
      for (const h of HANDLERS) map[h].disable();
      navRef.current = new maplibregl.NavigationControl({ visualizePitch: true });

      // A gold point with a boxed label on the Municipal Hall. It names the
      // town from afar, the Poblacion closer in, and the hall up close.
      const el = document.createElement("div");
      el.className = "dg-callout";
      el.setAttribute("aria-hidden", "true");
      el.innerHTML =
        '<span class="dg-callout-ring"></span><span class="dg-callout-dot"></span>' +
        '<span class="dg-callout-line"></span><span class="dg-callout-box"></span>';
      new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([MUNICIPAL_HALL.lng, MUNICIPAL_HALL.lat]).addTo(map);
      const label = el.querySelector(".dg-callout-box") as HTMLElement;
      const coords = dms(MUNICIPAL_HALL.lat, MUNICIPAL_HALL.lng);
      const relabel = () => {
        const z = map.getZoom();
        label.innerHTML =
          z >= 13.5 ? `<b>Municipal Hall</b>Poblacion · ${coords}` : z >= 9.5 ? `<b>Poblacion</b>${coords}` : `<b>Del Gallego</b>${coords}`;
      };
      relabel();
      map.on("zoomend", relabel);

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
        map.flyTo({ center: [b.lng, b.lat], zoom: Math.max(map.getZoom(), 12.6), pitch: TOWN_VIEW.pitch,
          duration: reduceMotion.current ? 0 : 1400 });
      };
      if (apiRef) apiRef.current = { show };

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
        box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
        setState("ready");
      });
    }).catch(() => setState("error"));

    return () => {
      cancelled = true;
      popupRef.current?.remove();
      mapRef.current?.remove();
      mapRef.current = null;
      if (apiRef) apiRef.current = null;
    };
  }, [apiRef]);

  // Move to the current stop.
  useEffect(() => {
    const map = mapRef.current;
    if (state !== "ready" || !map || !box.current) return;
    const padding = paddingFor(box.current);
    const duration = reduceMotion.current ? 0 : 2400;
    popupRef.current?.remove();
    const cam = CAMERAS[stop];
    if (cam) {
      map.flyTo({ ...cam, padding, duration, essential: false, curve: 1.5 });
      return;
    }
    // fitBounds and cameraForBounds land far too wide on the globe, so work
    // out the flat Web Mercator zoom that fits the padded area, then tilt.
    const { width, height } = box.current.getBoundingClientRect();
    map.flyTo({
      center: [(W + E) / 2, (S + N) / 2 - 0.015],
      // The tilt enlarges the near side, so back off half a zoom level.
      zoom: fitZoom(width - padding.left - padding.right, height - padding.top - padding.bottom) - 0.5,
      ...TOWN_VIEW,
      padding,
      duration,
      essential: false,
      curve: 1.5,
    });
  }, [stop, state]);

  // Hand the map over at the last stop, and take it back when the visitor scrolls up.
  useEffect(() => {
    const map = mapRef.current;
    const nav = navRef.current;
    if (state !== "ready" || !map || !nav) return;
    for (const h of HANDLERS) {
      if (interactive) map[h].enable();
      else map[h].disable();
    }
    if (interactive && !map.hasControl(nav)) map.addControl(nav, "bottom-right");
    if (!interactive && map.hasControl(nav)) map.removeControl(nav);
  }, [interactive, state]);

  return (
    <div className={cn("relative bg-navy", className)}>
      {/* MapLibre makes its container position: relative, so it sits inside a positioned box. */}
      <div className={cn("absolute inset-0", !interactive && "pointer-events-none")}>
        <div
          ref={box}
          className="h-full w-full"
          role="region"
          aria-label="Satellite map of Del Gallego, Camarines Sur. It moves with the captions on this page; the list of barangays has the same places."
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
