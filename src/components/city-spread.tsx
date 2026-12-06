"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { City, Link as GlobeLink, LinkMode } from "@/lib/globe";
import type { DesignReference } from "@/lib/types";

const MODE_WORDS: Record<LinkMode, string> = {
  similar: "Looks like",
  colour: "Shares colour with",
  trip: "Before and after",
};

/**
 * One city, full screen: its name in large type, its photos as a collage,
 * and the photos elsewhere they are linked to.
 */
export function CitySpread({
  city,
  cities,
  links,
  mode,
  onClose,
  onCity,
}: {
  city: City;
  cities: City[];
  links: GlobeLink[];
  mode: LinkMode;
  onClose: () => void;
  onCity: (id: string) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  // Links from this city, grouped by the city at the other end.
  const elsewhere = useMemo(() => {
    const refOf = new Map<string, DesignReference>();
    for (const c of cities) for (const r of c.refs) refOf.set(r.id, r);
    const groups = new Map<string, { city: City; pairs: [DesignReference, DesignReference][] }>();
    for (const link of links) {
      const here = link.from === city ? link.a : link.to === city ? link.b : null;
      if (!here) continue;
      const other = link.from === city ? link.to : link.from;
      const there = link.from === city ? link.b : link.a;
      const a = refOf.get(here);
      const b = refOf.get(there);
      if (!a || !b) continue;
      const group = groups.get(other.id) ?? { city: other, pairs: [] };
      group.pairs.push([a, b]);
      groups.set(other.id, group);
    }
    return [...groups.values()].sort((x, y) => y.pairs.length - x.pairs.length);
  }, [city, cities, links]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={city.name}
      className="fixed inset-0 z-50 animate-[wml-message_0.35s_ease-out] overflow-y-auto bg-[#f4f4f4]"
    >
      <div className="mx-auto max-w-[1400px] px-5 pt-5 pb-24 md:px-10">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 font-mono text-[11px] text-black/55 hover:text-black"
        >
          <ArrowLeft className="size-3.5" />
          Globe
        </button>

        <header className="mt-10 mb-10">
          <h2 className="font-[family-name:var(--font-geist-pixel-square)] text-[clamp(3rem,13vw,11rem)] leading-[0.85] tracking-tight break-words text-black">
            {city.name}
          </h2>
          <p className="mt-4 font-mono text-[11px] tracking-wide text-black/50">
            {city.country ? `${city.country} · ` : ""}
            {city.refs.length} {city.refs.length === 1 ? "reference" : "references"}
            {" · "}
            {city.lat.toFixed(2)}°, {city.lng.toFixed(2)}°
          </p>
        </header>

        {/* Collage: photos at their own proportions, in columns. */}
        <div className="columns-2 gap-3 md:columns-3 lg:columns-4">
          {city.refs.map((ref, i) => (
            <Link
              key={ref.id}
              href={`/r/${ref.id}`}
              className="group mb-3 block break-inside-avoid animate-[wml-fade_0.5s_ease_forwards] opacity-0"
              style={{ animationDelay: `${Math.min(i, 16) * 40}ms` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ref.imageUrl}
                alt={ref.title}
                className="w-full bg-[#e8e8e8] transition duration-500 group-hover:opacity-90"
              />
              <span className="mt-1.5 block truncate font-mono text-[10px] text-black/45 group-hover:text-black">
                {ref.title}
              </span>
            </Link>
          ))}
        </div>

        {elsewhere.length > 0 ? (
          <section aria-label="Linked cities" className="mt-20 space-y-12">
            <p className="font-mono text-[10px] tracking-[0.14em] text-black/45 uppercase">
              {MODE_WORDS[mode]} · elsewhere
            </p>
            {elsewhere.map(({ city: other, pairs }) => (
              <div key={other.id} className="space-y-4">
                <button
                  type="button"
                  onClick={() => onCity(other.id)}
                  className="text-left font-[family-name:var(--font-geist-pixel-square)] text-[clamp(1.75rem,5vw,3.5rem)] leading-none tracking-tight text-black/80 hover:text-black hover:underline"
                >
                  {other.name} →
                </button>
                <ul className="flex flex-wrap gap-6">
                  {pairs.map(([a, b]) => (
                    <li key={`${a.id}-${b.id}`} className="flex items-center gap-2">
                      <PairPhoto refItem={a} />
                      <span aria-hidden className="h-px w-6 bg-black/30" />
                      <PairPhoto refItem={b} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ) : (
          <p className="mt-16 font-mono text-[11px] text-black/45">
            No lines from {city.name} to other cities yet.
          </p>
        )}
      </div>
    </div>
  );
}

function PairPhoto({ refItem }: { refItem: DesignReference }) {
  return (
    <Link href={`/r/${refItem.id}`} title={refItem.title} className="block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={refItem.thumbnailUrl ?? refItem.imageUrl}
        alt={refItem.title}
        className="size-20 bg-[#e8e8e8] object-cover transition hover:opacity-85 md:size-24"
      />
    </Link>
  );
}
