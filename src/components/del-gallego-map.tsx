"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapLibreMap, MapGeoJSONFeature, Popup } from "maplibre-gl";
import { Mountain, RotateCcw, Square } from "lucide-react";
import { BARANGAYS, DEL_GALLEGO as geo, searchName, type Barangay } from "@/lib/del-gallego";
import { cn } from "@/lib/utils";

/**
 * An interactive 3D map of Del Gallego: real terrain, the town boundary in
 * gold, and its barangays. Drag to pan, right-drag (or two fingers) to tilt
 * and turn, Ctrl/⌘ + scroll to zoom. Tap a barangay for its records.
 *
 * Base map: OpenFreeMap (OpenStreetMap data). Elevation: Mapzen terrain tiles
 * on AWS Open Data. Neither needs a key. The boundary and barangay points are
 * stored with the app (src/data/del-gallego.json).
 */

const STYLE = "https://tiles.openfreemap.org/styles/positron";
const TERRAIN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const BLUE = "#1d3f8f";
const NAVY = "#102a66";
const GOLD = "#f2c230";
const SKY = "#8fc3ea";

const [W, S, E, N] = geo.bbox as [number, number, number, number];
const BOUNDS: [[number, number], [number, number]] = [[W, S], [E, N]];
const HOME = { pitch: 58, bearing: -18 };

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

export function DelGallegoMap({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const showRef = useRef<(b: Barangay) => void>(() => {});
  const [state, setState] = useState<"loading" | "ready" | "unsupported" | "error">("loading");
  const [threeD, setThreeD] = useState(true);

  useEffect(() => {
    if (!box.current) return;
    if (!webglAvailable()) {
      // Reported after mount, so the server and first client render match.
      queueMicrotask(() => setState("unsupported"));
      return;
    }
    let cancelled = false;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    import("maplibre-gl").then(({ default: maplibregl }) => {
      if (cancelled || !box.current) return;
      const map = new maplibregl.Map({
        container: box.current,
        style: STYLE,
        bounds: BOUNDS,
        fitBoundsOptions: { padding: 24 },
        pitch: reduceMotion ? HOME.pitch : 0,
        bearing: reduceMotion ? HOME.bearing : 0,
        maxPitch: 75,
        maxBounds: [[W - 0.35, S - 0.3], [E + 0.35, N + 0.3]],
        cooperativeGestures: true,
        attributionControl: { compact: true, customAttribution: "Elevation: Mapzen terrain tiles (AWS Open Data)" },
      });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
      map.addControl(new maplibregl.FullscreenControl(), "top-right");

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
        map.easeTo({ center: [b.lng, b.lat], zoom: Math.max(map.getZoom(), 12.5), duration: reduceMotion ? 0 : 900 });
      };
      showRef.current = show;

      map.on("error", (e) => {
        // A missing tile is not fatal; a style that fails to load is.
        if (!map.isStyleLoaded() && /style/i.test(String(e.error?.message ?? ""))) setState("error");
      });

      map.on("load", () => {
        // Barangay names come from our own layer, so hide the base map's village labels.
        for (const id of ["label_village", "label_other"]) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none");

        map.addSource("terrain", { type: "raster-dem", tiles: [TERRAIN], encoding: "terrarium", tileSize: 256, maxzoom: 14 });
        map.addSource("hillshade", { type: "raster-dem", tiles: [TERRAIN], encoding: "terrarium", tileSize: 256, maxzoom: 14 });
        map.addLayer(
          { id: "hillshade", type: "hillshade", source: "hillshade",
            paint: { "hillshade-shadow-color": NAVY, "hillshade-highlight-color": "#ffffff", "hillshade-accent-color": BLUE, "hillshade-exaggeration": 0.45 } },
          "waterway",
        );
        map.setTerrain({ source: "terrain", exaggeration: 1.6 });
        map.setSky({ "sky-color": "#cfe5f7", "horizon-color": "#f3f8fd", "fog-color": "#ffffff", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.4 });

        map.addSource("dg", { type: "geojson", data: geo as unknown as GeoJSON.FeatureCollection });
        map.addLayer({ id: "dg-mask", type: "fill", source: "dg", filter: ["==", ["get", "kind"], "mask"],
          paint: { "fill-color": NAVY, "fill-opacity": 0.16 } });
        map.addLayer({ id: "dg-fill", type: "fill", source: "dg", filter: ["==", ["get", "kind"], "boundary"],
          paint: { "fill-color": SKY, "fill-opacity": 0.12 } });
        map.addLayer({ id: "dg-line-casing", type: "line", source: "dg", filter: ["==", ["get", "kind"], "boundary"],
          paint: { "line-color": NAVY, "line-width": 6, "line-opacity": 0.55 }, layout: { "line-join": "round" } });
        map.addLayer({ id: "dg-line", type: "line", source: "dg", filter: ["==", ["get", "kind"], "boundary"],
          paint: { "line-color": GOLD, "line-width": 3 }, layout: { "line-join": "round" } });
        map.addLayer({ id: "dg-brgy", type: "circle", source: "dg", filter: ["==", ["get", "kind"], "barangay"],
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, ["case", ["==", ["get", "center"], true], 7, 4.5], 14, ["case", ["==", ["get", "center"], true], 11, 8]],
            "circle-color": ["case", ["==", ["get", "center"], true], GOLD, BLUE],
            "circle-stroke-color": ["case", ["==", ["get", "center"], true], NAVY, "#ffffff"],
            "circle-stroke-width": 2,
            "circle-pitch-alignment": "map",
          } });
        map.addLayer({ id: "dg-brgy-label", type: "symbol", source: "dg", filter: ["==", ["get", "kind"], "barangay"],
          layout: {
            "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 10, 10.5, 14, 14],
            "text-offset": [0, 1.1], "text-anchor": "top", "text-optional": true,
          },
          paint: { "text-color": NAVY, "text-halo-color": "#ffffff", "text-halo-width": 1.6 } });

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
        if (!reduceMotion) map.easeTo({ ...HOME, duration: 2600, essential: false });
        // Keep TypeScript aware the source exists for later updates.
        void (map.getSource("dg") as GeoJSONSource | undefined);
      });
    }).catch(() => setState("error"));

    return () => {
      cancelled = true;
      popupRef.current?.remove();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  const resetView = () => {
    const map = mapRef.current;
    if (!map) return;
    popupRef.current?.remove();
    map.fitBounds(BOUNDS, { padding: 24, pitch: threeD ? HOME.pitch : 0, bearing: threeD ? HOME.bearing : 0, duration: 1200 });
  };

  const toggle3D = () => {
    const map = mapRef.current;
    if (!map) return;
    const next = !threeD;
    setThreeD(next);
    if (next) map.setTerrain({ source: "terrain", exaggeration: 1.6 });
    else map.setTerrain(null);
    map.easeTo({ pitch: next ? HOME.pitch : 0, bearing: next ? HOME.bearing : 0, duration: 900 });
  };

  const fly = (b: Barangay) => {
    if (state !== "ready") return;
    showRef.current(b);
    box.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="space-y-4">
    <div className={cn("relative overflow-hidden rounded-2xl border border-border bg-sky shadow-lg shadow-primary/10", className)}>
      {/* MapLibre makes its container position: relative, so it sits inside a positioned box. */}
      <div className="absolute inset-0">
        <div
          ref={box}
          className="h-full w-full"
          role="region"
          aria-label="Interactive 3D map of Del Gallego, Camarines Sur, with its barangays. The list of barangays below the map has the same places."
        />
      </div>
      {state !== "ready" && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <p className="max-w-xs text-sm text-navy">
            {state === "loading" && "Loading the map of Del Gallego…"}
            {state === "unsupported" && "This device cannot show the 3D map. The barangays are listed below."}
            {state === "error" && "The map could not load right now. The barangays are listed below."}
          </p>
        </div>
      )}
      {state === "ready" && (
        <div className="absolute top-3 left-3 flex gap-2">
          <MapButton onClick={toggle3D} label={threeD ? "Flat view" : "3D view"}>
            {threeD ? <Square aria-hidden="true" className="size-4" /> : <Mountain aria-hidden="true" className="size-4" />}
          </MapButton>
          <MapButton onClick={resetView} label="Reset view">
            <RotateCcw aria-hidden="true" className="size-4" />
          </MapButton>
        </div>
      )}
    </div>
    <details className="group rounded-xl border bg-card">
      <summary className="cursor-pointer list-none px-4 py-3 font-medium text-primary marker:hidden">
        <span className="underline-offset-4 group-open:underline">The barangays of Del Gallego</span>
        <span className="text-sm font-normal text-muted-foreground"> · choose one to see it on the map</span>
      </summary>
      <ul className="flex flex-wrap gap-2 border-t px-4 py-3">
        {BARANGAYS.map((b) => (
          <li key={b.name}>
            {state === "ready" ? (
              <button type="button" onClick={() => fly(b)}
                className={cn("inline-flex h-9 items-center rounded-full border px-3 text-sm hover:border-primary hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  b.center && "border-highlight bg-highlight/20 font-medium")}>
                {b.name}
              </button>
            ) : (
              <a href={`/browse?q=${encodeURIComponent(searchName(b))}`} className="inline-flex h-9 items-center rounded-full border px-3 text-sm hover:bg-accent">
                {b.name}
              </a>
            )}
          </li>
        ))}
      </ul>
    </details>
    </div>
  );
}


function MapButton({ onClick, label, children }: { onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white/95 px-4 text-sm font-medium text-navy shadow-md backdrop-blur hover:bg-white focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {children}
      {label}
    </button>
  );
}
