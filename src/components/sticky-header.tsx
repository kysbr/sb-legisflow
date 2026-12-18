"use client";

import { useEffect, useRef } from "react";

/**
 * A header that stays at the top while the page scrolls. It publishes its
 * height as --header-h, so full-screen content (the home page map) can sit
 * just below it.
 */
export function StickyHeader({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () => root.style.setProperty("--header-h", `${el.offsetHeight}px`);
    set();
    const observer = new ResizeObserver(set);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--header-h");
    };
  }, []);
  return (
    <header ref={ref} className={className}>
      {children}
    </header>
  );
}
