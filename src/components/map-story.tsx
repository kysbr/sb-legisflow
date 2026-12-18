"use client";

import { useEffect, useRef, useState } from "react";
import { DelGallegoMap, type MapApi } from "@/components/del-gallego-map";
import { BARANGAYS } from "@/lib/del-gallego";
import { cn } from "@/lib/utils";

/**
 * The opening of the home page: the map fills the screen under the sticky
 * header while captions scroll over it. The scroll position steers the
 * camera from the whole town (first caption) to the Municipal Hall (fourth),
 * gliding in between. The fifth caption hands the map to the visitor.
 * Captions are ordinary page content, so they read in order without the map.
 */
export function MapStory({ steps }: { steps: React.ReactNode[] }) {
  const apiRef = useRef<MapApi | null>(null);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [interactive, setInteractive] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      // Progress counts captions: 0 while the first is centred, 1 at the second, and so on.
      const mid = window.innerHeight / 2;
      const centres = stepRefs.current.map((el) => {
        if (!el) return Infinity;
        const r = el.getBoundingClientRect();
        return r.top + r.height / 2;
      });
      let p = 0;
      for (let i = 0; i < centres.length - 1; i++) {
        const [a, b] = [centres[i], centres[i + 1]];
        if (mid >= b) p = i + 1;
        else if (mid > a) p = i + (mid - a) / (b - a);
      }
      apiRef.current?.setProgress(Math.min(p, 3));
      setInteractive(p >= 3.5);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    // The map may load after the first scroll; catch it up.
    const timer = window.setInterval(update, 500);
    window.setTimeout(() => window.clearInterval(timer), 6000);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.clearInterval(timer);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const last = steps.length - 1;
  return (
    <div className="relative">
      <div className="sticky top-(--header-h) h-[calc(100svh-var(--header-h))]">
        <DelGallegoMap interactive={interactive} apiRef={apiRef} className="h-full" />
      </div>
      <div className="pointer-events-none relative -mt-[calc(100svh-var(--header-h))]">
        {steps.map((content, i) => (
          <div
            key={i}
            ref={(el) => {
              stepRefs.current[i] = el;
            }}
            className={cn(
              "flex min-h-[calc(100svh-var(--header-h))] px-4",
              // Phones: captions sit low, under the map's subject. Wide screens: beside it.
              i === 0 ? "items-end pb-6 md:items-start md:pt-16 md:pb-0" : "items-end pb-6 md:items-center md:pb-0",
            )}
          >
            <div className="mx-auto w-full max-w-6xl">
              <div
                className={cn(
                  "pointer-events-auto border-t-4 border-highlight bg-white p-5 sm:p-6",
                  i === 0 ? "max-w-xl" : "max-w-md",
                )}
              >
                {content}
                {i === last && <BarangayList onPick={(b) => apiRef.current?.show(b)} />}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BarangayList({ onPick }: { onPick: (b: (typeof BARANGAYS)[number]) => void }) {
  return (
    <details className="group mt-4 border-t border-rule pt-3">
      <summary className="cursor-pointer font-semibold text-primary underline-offset-4 hover:underline">
        Barangays on the map
      </summary>
      <ul className="mt-3 grid max-h-60 grid-cols-2 gap-x-4 overflow-y-auto text-sm">
        {BARANGAYS.map((b) => (
          <li key={b.name}>
            <button
              type="button"
              onClick={() => onPick(b)}
              className="w-full border-b border-rule py-1.5 text-left text-navy hover:text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
            >
              {b.name}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
