"use client";

import { useEffect, useState, type ComponentType } from "react";
import type { GlobeItem } from "@/components/library-globe-inner";

export type { GlobeItem };

type GlobeView = ComponentType<{ items: GlobeItem[] }>;

/**
 * The library on a globe. WebGL needs a browser, so the globe itself is
 * loaded only once this has mounted.
 */
export function LibraryGlobe({ items }: { items: GlobeItem[] }) {
  const [View, setView] = useState<GlobeView | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import("./library-globe-inner").then((mod) => {
      if (!cancelled) setView(() => mod.LibraryGlobeInner);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!View) {
    return (
      <div className="flex h-[78vh] max-h-[860px] min-h-[520px] w-full items-center justify-center bg-[#ececec] font-mono text-xs text-black/50">
        Loading globe…
      </div>
    );
  }
  return <View items={items} />;
}
