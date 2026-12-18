"use client";

import { useEffect, useRef, useState } from "react";
import { DelGallegoMap, type MapApi, type StopId } from "@/components/del-gallego-map";
import { BARANGAYS } from "@/lib/del-gallego";
import { cn } from "@/lib/utils";

export type StoryStep = { stop: StopId; content: React.ReactNode };

/**
 * The opening of the home page: the map fills the screen and stays put while
 * captions scroll over it. Each caption that reaches the middle of the screen
 * moves the map to its stop; the last one hands the map to the visitor.
 * Captions are ordinary page content, so they read in order without the map.
 */
export function MapStory({ steps }: { steps: StoryStep[] }) {
  const [active, setActive] = useState<StopId>(steps[0]?.stop ?? "ph");
  const apiRef = useRef<MapApi | null>(null);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive((e.target as HTMLElement).dataset.stop as StopId);
        }
      },
      // A caption is current while it crosses the middle line of the screen.
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const el of stepRefs.current) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const last = steps.length - 1;
  return (
    <div className="relative">
      <div className="sticky top-0 h-svh">
        <DelGallegoMap stop={active} interactive={active === "free"} apiRef={apiRef} className="h-full" />
      </div>
      <div className="pointer-events-none relative -mt-[100svh]">
        {steps.map((step, i) => (
          <div
            key={step.stop}
            ref={(el) => {
              stepRefs.current[i] = el;
            }}
            data-stop={step.stop}
            className={cn(
              "flex min-h-svh px-4",
              i === 0 ? "items-start pt-8 md:pt-20" : "items-end pb-6 md:items-center md:pb-0",
              i === last && "min-h-[110svh]",
            )}
          >
            <div className="mx-auto w-full max-w-6xl">
              <div
                className={cn(
                  "pointer-events-auto border-t-4 border-highlight bg-white p-5 sm:p-6",
                  i === 0 ? "max-w-xl" : "max-w-md",
                )}
              >
                {step.content}
                {step.stop === "free" && <BarangayList onPick={(b) => apiRef.current?.show(b)} />}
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
