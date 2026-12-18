"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap, MapGeoJSONFeature, Popup, StyleSpecification } from "maplibre-gl";
import { Mountain, RotateCcw, Square } from "lucide-react";
import { BARANGAYS, DEL_GALLEGO as geo, dms, searchName, TOWN_CENTRE, type Barangay } from "@/lib/del-gallego";
import { cn } from "@/lib/utils";

/**
 * A 3D satellite globe that flies in from Earth to Del Gallego: the
 * Philippines, then Camarines Sur, then the town on real terrain with its
 * boundary in gold and its barangays. Drag to move, right-drag (or two
 * fingers) to tilt and turn, Ctrl/⌘ + scroll to zoom. Tap a barangay for its
 * records.
 *
 * Imagery: Sentinel-2 cloudless 2018 by EOX (CC BY-NC-SA 4.0, free for
 * non-commercial use such as this public records site). Elevation: Mapzen
 * terrain tiles on AWS Open Data. Label glyphs: OpenFreeMap. None needs a key.
 * The boundary and barangay points are stored with the app
 * (src/data/del-gallego.json).
 */

const IMAGERY = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2018_3857/default/g/{z}/{y}/{x}.jpg";
const TERRAIN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
const NAVY = "#102a66";
const BLUE = "#1d3f8f";
const GOLD = "#f2c230";
const EXAGGERATION = 1.8;

const [W, S, E, N] = geo.bbox as [number, number, number, number];
const BOUNDS: [[number, number], [number, number]] = [[W, S], [E, N]];
const TOWN = TOWN_CENTRE;
const HOME = { pitch: 58, bearing: -12 };

type Camera = { center: [number, number]; zoom: number; pitch: number; bearing: number };
const STAGES: { id: string; label: string; camera: Camera | null }[] = [
  { id: "earth", label: "Earth", camera: { center: [TOWN.lng, TOWN.lat - 4], zoom: 1.25, pitch: 0, bearing: 0 } },
  { id: "ph", label: "The Philippines", camera: { center: [121.9, 12.6], zoom: 4.4, pitch: 20, bearing: 0 } },
  { id: "cs", label: "Camarines Sur", camera: { center: [123.05, 13.62], zoom: 7.7, pitch: 48, bearing: -12 } },
  { id: "dg", label: "Del Gallego", camera: null },
];
type StageIndex = 0 | 1 | 2 | 3;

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
      { id: "dg-brgy", type: "circle", source: "dg", filter: ["all", ["==", ["get", "kind"], "barangay"], ["!=", ["get", "center"], true]], minzoom: 9.5,
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 4, 14, 8],
          "circle-color": "#ffffff",
          "circle-stroke-color": BLUE,
          "circle-stroke-width": 2,
          "circle-pitch-alignment": "map",
          "circle-opacity": fade(9.5, 10.2) as number,
          "circle-stroke-opacity": fade(9.5, 10.2) as number,
        } },
      { id: "dg-brgy-label", type: "symbol", source: "dg", filter: ["all", ["==", ["get", "kind"], "barangay"], ["!=", ["get", "center"], true]], minzoom: 10.3,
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

/** The camera that frames Del Gallego in 3D, for the current map size. */
function townCamera(map: MapLibreMap, threeD: boolean): Camera {
  const fit = map.cameraForBounds(BOUNDS, { padding: 36 });
  const c = (fit?.center as { lng: number; lat: number } | undefined) ?? { lng: TOWN.lng, lat: TOWN.lat };
  return {
    // Nudge south so the tilted view keeps the coast in frame.
    center: [c.lng + (threeD ? 0.02 : 0), c.lat - (threeD ? 0.02 : 0)],
    zoom: (fit?.zoom ?? 10.8) - (threeD ? 0.05 : 0),
    pitch: threeD ? HOME.pitch : 0,
    bearing: threeD ? HOME.bearing : 0,
  };
}

export function DelGallegoMap({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const showRef = useRef<(b: Barangay) => void>(() => {});
  const goRef = useRef<(i: StageIndex) => void>(() => {});
  const [state, setState] = useState<"loading" | "ready" | "unsupported" | "error">("loading");
  const [stage, setStage] = useState<StageIndex>(0);
  const [threeD, setThreeD] = useState(true);
  const threeDRef = useRef(true);

  useEffect(() => {
    if (!box.current) return;
    if (!webglAvailable()) {
      // Reported after mount, so the server and first client render match.
      queueMicrotask(() => setState("unsupported"));
      return;
    }
    let cancelled = false;
    let introRun = 0; // bumped to cancel the fly-in
    let observer: IntersectionObserver | null = null;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    import("maplibre-gl").then(({ default: maplibregl }) => {
      if (cancelled || !box.current) return;
      const start = STAGES[0].camera as Camera;
      const map = new maplibregl.Map({
        container: box.current,
        style: buildStyle(),
        center: reduceMotion ? [TOWN.lng, TOWN.lat] : start.center,
        zoom: reduceMotion ? 10.6 : start.zoom,
        minZoom: 0.6,
        maxZoom: 16,
        maxPitch: 75,
        cooperativeGestures: true,
        attributionControl: { compact: true },
      });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
      map.addControl(new maplibregl.FullscreenControl({ container: frame.current ?? undefined }), "bottom-right");

      // Masba-style callout on the town centre. It names the town from afar and the Poblacion up close.
      const el = document.createElement("div");
      el.className = "dg-callout";
      el.innerHTML =
        '<span class="dg-callout-ring"></span><span class="dg-callout-ring"></span><span class="dg-callout-dot"></span>' +
        `<span class="dg-callout-line"></span><span class="dg-callout-box"><b>Del Gallego</b>${dms(TOWN.lat, TOWN.lng)}</span>`;
      el.setAttribute("aria-hidden", "true");
      new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([TOWN.lng, TOWN.lat]).addTo(map);
      const label = el.querySelector(".dg-callout-box") as HTMLElement;
      const relabel = () => {
        const near = map.getZoom() >= 9.5;
        label.innerHTML = near
          ? `<b>Poblacion</b>Town centre · ${dms(TOWN.lat, TOWN.lng)}`
          : `<b>Del Gallego</b>${dms(TOWN.lat, TOWN.lng)}`;
      };
      map.on("zoomend", relabel);

      const popup = new maplibregl.Popup({ closeButton: true, maxWidth: "260px", offset: 12 });
      popupRef.current = popup;

      const flyTo = (cam: Camera, duration: number) =>
        new Promise<void>((resolve) => {
          map.once("moveend", () => resolve());
          map.flyTo({ ...cam, duration: reduceMotion ? 0 : duration, essential: false, curve: 1.6 });
        });
      const cameraFor = (i: StageIndex): Camera => STAGES[i].camera ?? townCamera(map, threeDRef.current);
      const go = (i: StageIndex) => {
        introRun++;
        popup.remove();
        setStage(i);
        void flyTo(cameraFor(i), 2600);
      };
      goRef.current = go;

      const show = (b: Barangay) => {
        introRun++;
        setStage(3);
        popup
          .setLngLat([b.lng, b.lat])
          .setHTML(
            `<p class="dg-popup-kicker">Barangay</p><p class="dg-popup-title">${escapeHtml(b.name)}</p>` +
              `<a class="dg-popup-link" href="/browse?q=${encodeURIComponent(searchName(b))}">Search records about ${escapeHtml(searchName(b))} →</a>`,
          )
          .addTo(map);
        map.flyTo({ center: [b.lng, b.lat], zoom: Math.max(map.getZoom(), 12.6), pitch: threeDRef.current ? HOME.pitch : 0,
          duration: reduceMotion ? 0 : 1400 });
      };
      showRef.current = show;

      const intro = async () => {
        const run = ++introRun;
        for (const i of [1, 2, 3] as const) {
          if (run !== introRun || cancelled) return;
          setStage(i);
          await flyTo(cameraFor(i), i === 3 ? 3800 : 3000);
          await new Promise((r) => setTimeout(r, 350));
        }
      };
      // Any touch of the map hands control to the visitor.
      for (const ev of ["mousedown", "touchstart", "wheel"] as const) map.on(ev, () => { introRun++; });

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
        relabel();

        if (reduceMotion) {
          setStage(3);
          map.jumpTo(townCamera(map, true));
          return;
        }
        // Fly in once the map is on screen.
        observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((x) => x.isIntersecting)) {
              observer?.disconnect();
              void intro();
            }
          },
          { threshold: 0.45 },
        );
        if (frame.current) observer.observe(frame.current);
      });
    }).catch(() => setState("error"));

    return () => {
      cancelled = true;
      observer?.disconnect();
      popupRef.current?.remove();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  const toggle3D = () => {
    const map = mapRef.current;
    if (!map) return;
    const next = !threeD;
    setThreeD(next);
    threeDRef.current = next;
    map.setTerrain(next ? { source: "terrain", exaggeration: EXAGGERATION } : null);
    map.easeTo({ pitch: next ? HOME.pitch : 0, bearing: next ? HOME.bearing : 0, duration: 900 });
  };

  const fly = (b: Barangay) => {
    if (state !== "ready") return;
    showRef.current(b);
    frame.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const rail = (
    <ol className="flex gap-1 sm:flex-col sm:gap-0" aria-label="Zoom to">
      {STAGES.map((s, i) => {
        const active = stage === i;
        return (
          <li key={s.id} className="relative">
            <button
              type="button"
              aria-pressed={active}
              disabled={state !== "ready"}
              onClick={() => goRef.current(i as StageIndex)}
              className={cn(
                "group flex h-9 items-center gap-2 rounded-full px-3 font-mono text-xs whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:ring-highlight/60 focus-visible:outline-none sm:h-11 sm:flex-row-reverse sm:rounded-none sm:px-0 sm:pr-0",
                active ? "bg-highlight text-navy sm:bg-transparent sm:text-white" : "bg-white/10 text-white/70 hover:text-white sm:bg-transparent",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "hidden size-2.5 rounded-full border sm:block",
                  active ? "border-highlight bg-highlight shadow-[0_0_0_4px_rgb(242_194_48/0.25)]" : "border-white/60 bg-navy",
                )}
              />
              {s.label}
            </button>
          </li>
        );
      })}
    </ol>
  );

  return (
    <div className="space-y-4">
      <div
        ref={frame}
        className={cn(
          "relative overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_at_60%_45%,#2a56b8_0%,#13306f_38%,#081633_75%)] ring-1 ring-white/15",
          className,
        )}
      >
        {/* MapLibre makes its container position: relative, so it sits inside a positioned box. */}
        <div className="absolute inset-0">
          <div
            ref={box}
            className="h-full w-full"
            role="region"
            aria-label="Interactive 3D satellite map that flies from Earth to Del Gallego, Camarines Sur, with its barangays. The list of barangays below the map has the same places."
          />
        </div>
        {state !== "ready" && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            <p className="max-w-xs text-sm text-white/85">
              {state === "loading" && "Loading the map of Del Gallego…"}
              {state === "unsupported" && "This device cannot show the 3D map. The barangays are listed below."}
              {state === "error" && "The map could not load right now. The barangays are listed below."}
            </p>
          </div>
        )}
        {state === "ready" && (
          <>
            <div className="pointer-events-none absolute top-4 left-4 space-y-1">
              <p className="font-mono text-[0.7rem] tracking-wider text-white/75 uppercase">{dms(TOWN.lat, TOWN.lng)}</p>
              <p className="text-lg font-bold text-white drop-shadow">{STAGES[stage].label}</p>
            </div>
            <div className="absolute top-4 right-4 hidden rounded-xl bg-navy/60 px-4 py-1 ring-1 ring-white/15 backdrop-blur-sm sm:block">
              <div aria-hidden="true" className="absolute top-6 right-[20.5px] bottom-6 w-px bg-white/35" />
              {rail}
            </div>
            <div className="absolute bottom-3 left-3 flex gap-2">
              <MapButton onClick={toggle3D} label={threeD ? "Flat view" : "3D view"}>
                {threeD ? <Square aria-hidden="true" className="size-4" /> : <Mountain aria-hidden="true" className="size-4" />}
              </MapButton>
              <MapButton onClick={() => goRef.current(3)} label="Reset view">
                <RotateCcw aria-hidden="true" className="size-4" />
              </MapButton>
            </div>
          </>
        )}
      </div>
      {state === "ready" && <div className="-mt-1 overflow-x-auto pb-1 sm:hidden">{rail}</div>}
      <details className="group rounded-xl border border-white/15 bg-white/5 text-white">
        <summary className="cursor-pointer list-none px-4 py-3 font-medium marker:hidden">
          <span className="underline-offset-4 group-open:underline">The barangays of Del Gallego</span>
          <span className="text-sm font-normal text-white/70"> · choose one to see it on the map</span>
        </summary>
        <ul className="flex flex-wrap gap-2 border-t border-white/15 px-4 py-3">
          {BARANGAYS.map((b) => (
            <li key={b.name}>
              {state === "ready" ? (
                <button type="button" onClick={() => fly(b)}
                  className={cn("inline-flex h-9 items-center rounded-full border border-white/25 px-3 text-sm hover:border-highlight hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-highlight/60 focus-visible:outline-none",
                    b.center && "border-highlight bg-highlight/20 font-medium")}>
                  {b.name}
                </button>
              ) : (
                <a href={`/browse?q=${encodeURIComponent(searchName(b))}`} className="inline-flex h-9 items-center rounded-full border border-white/25 px-3 text-sm hover:bg-white/10">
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
      className="inline-flex h-10 items-center gap-2 rounded-full border border-white/30 bg-navy/80 px-4 text-sm font-medium text-white shadow-md backdrop-blur hover:bg-navy focus-visible:ring-3 focus-visible:ring-highlight/60 focus-visible:outline-none"
    >
      {children}
      {label}
    </button>
  );
}
