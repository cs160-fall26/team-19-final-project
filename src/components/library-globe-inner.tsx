"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Globe, { type GlobeMethods } from "react-globe.gl";
import { CitySpread } from "@/components/city-spread";
import {
  buildCities,
  buildLinks,
  LINK_MODES,
  type City,
  type GlobeData,
  type Link,
  type LinkMode,
} from "@/lib/globe";
import type { DesignReference } from "@/lib/types";

export type GlobeItem = { ref: DesignReference; related: boolean };

/** Photos fanned around a city; more than this shows as "+N". */
const RING = 8;

/** NASA Blue Marble, washed light (sea near the page grey), plus relief. */
const EARTH_IMAGE = "/globe/earth-light.jpg";
const EARTH_RELIEF = "/globe/earth-topology.png";

export function LibraryGlobeInner({ items }: { items: GlobeItem[] }) {
  const router = useRouter();
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [data, setData] = useState<GlobeData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<LinkMode>("similar");
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [openCity, setOpenCity] = useState<string | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/globe")
      .then(async (response) => {
        const body = (await response.json()) as GlobeData & { error?: string };
        if (!response.ok || body.error)
          throw new Error(body.error ?? `HTTP ${response.status}`);
        if (!cancelled) setData(body);
      })
      .catch((cause) => {
        if (!cancelled)
          setLoadError(
            cause instanceof Error ? cause.message : "Could not load places.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const refs = useMemo(() => items.map((item) => item.ref), [items]);
  const cities = useMemo(
    () => buildCities(refs, data?.places ?? {}),
    [refs, data],
  );
  const links = useMemo(
    () => buildLinks(mode, cities, data?.pairs ?? []),
    [mode, cities, data],
  );
  const cityById = useMemo(
    () => new Map(cities.map((c) => [c.id, c])),
    [cities],
  );

  // Start over the photos, turning slowly until someone takes hold of it.
  useEffect(() => {
    const globe = globeRef.current;
    if (!globe || cities.length === 0 || size.width === 0) return;
    const lat = cities.reduce((s, c) => s + c.lat, 0) / cities.length;
    const lng = cities.reduce((s, c) => s + c.lng, 0) / cities.length;
    globe.pointOfView({ lat, lng, altitude: 2.1 }, 0);
    const controls = globe.controls() as {
      autoRotate: boolean;
      autoRotateSpeed: number;
      addEventListener: (t: string, f: () => void) => void;
    };
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.35;
    controls.addEventListener("start", () => {
      controls.autoRotate = false;
    });
  }, [cities, size.width]);

  // Hovering a photo lights its lines and its partners; the rest fade.
  const lit = useMemo(() => {
    if (!hoverId) return null;
    const ids = new Set<string>([hoverId]);
    for (const link of links) {
      if (link.a === hoverId) ids.add(link.b);
      if (link.b === hoverId) ids.add(link.a);
    }
    return ids;
  }, [hoverId, links]);
  // The markers belong to the globe, not React, so they are lit by hand.
  const linksRef = useRef(links);
  useEffect(() => {
    linksRef.current = links;
  }, [links]);
  // Built once: a new function here would make the globe rebuild every marker.
  const cityElement = useCallback(
    (d: object): HTMLElement => {
      function paint(from: HTMLElement, id: string | null) {
        const scene = from.closest(".scene-container") ?? document;
        const on = new Set<string>();
        if (id) {
          on.add(id);
          for (const link of linksRef.current) {
            if (link.a === id) on.add(link.b);
            if (link.b === id) on.add(link.a);
          }
        }
        for (const el of scene.querySelectorAll<HTMLElement>("[data-photo]")) {
          el.dataset.state = !id
            ? ""
            : on.has(el.dataset.photo!)
              ? "lit"
              : "dim";
        }
      }

      function focusCity(city: City) {
        const globe = globeRef.current;
        if (!globe) return setOpenCity(city.id);
        (globe.controls() as { autoRotate: boolean }).autoRotate = false;
        globe.pointOfView({ lat: city.lat, lng: city.lng, altitude: 0.9 }, 900);
        window.setTimeout(() => setOpenCity(city.id), 750);
      }

      // City markers are plain elements the globe places.
      const city = d as City;
      const root = document.createElement("div");
      root.className = "wml-city";
      const shown = city.refs.slice(0, RING);
      // An oval around the name, wide enough to clear it.
      const rx = Math.max(62, city.name.length * 9.5 + 30);
      const ry = 50 + Math.min(shown.length, RING) * 2;
      shown.forEach((ref, i) => {
        const angle = (i / shown.length) * Math.PI * 2 - Math.PI / 2;
        const img = document.createElement("img");
        img.src = ref.thumbnailUrl ?? ref.imageUrl;
        img.alt = ref.title;
        img.title = ref.title;
        img.draggable = false;
        img.dataset.photo = ref.id;
        img.className = "wml-city-photo";
        img.style.transform = `translate(${Math.cos(angle) * rx}px, ${Math.sin(angle) * ry}px)`;
        img.addEventListener("pointerenter", () => {
          setHoverId(ref.id);
          paint(img, ref.id);
        });
        img.addEventListener("pointerleave", () => {
          setHoverId(null);
          paint(img, null);
        });
        img.addEventListener("click", (e) => {
          e.stopPropagation();
          router.push(`/r/${ref.id}`);
        });
        root.appendChild(img);
      });
      if (city.refs.length > RING) {
        const more = document.createElement("span");
        more.className = "wml-city-more";
        more.textContent = `+${city.refs.length - RING}`;
        more.style.transform = `translate(0, ${ry + 28}px)`;
        root.appendChild(more);
      }
      const name = document.createElement("button");
      name.type = "button";
      name.className = "wml-city-name";
      name.textContent = city.name;
      name.title = `Open ${city.name}`;
      name.addEventListener("click", (e) => {
        e.stopPropagation();
        focusCity(city);
      });
      root.appendChild(name);
      return root;
    },
    [router],
  );

  const open = openCity ? (cityById.get(openCity) ?? null) : null;
  const unplaced = items.length - cities.reduce((n, c) => n + c.refs.length, 0);

  return (
    <div className="space-y-3">
      <div
        ref={boxRef}
        className="relative h-[78vh] max-h-[860px] min-h-[520px] w-full overflow-hidden bg-[#ececec]"
      >
        {size.width > 0 ? (
          <Globe
            ref={globeRef}
            width={size.width}
            height={size.height}
            backgroundColor="rgba(0,0,0,0)"
            globeImageUrl={EARTH_IMAGE}
            bumpImageUrl={EARTH_RELIEF}
            showAtmosphere
            atmosphereColor="#ffffff"
            atmosphereAltitude={0.12}
            htmlElementsData={cities}
            htmlLat="lat"
            htmlLng="lng"
            htmlAltitude={0.02}
            htmlElement={cityElement}
            htmlElementVisibilityModifier={(el, visible) => {
              el.style.opacity = visible ? "1" : "0";
              el.style.pointerEvents = visible ? "auto" : "none";
            }}
            arcsData={links}
            arcStartLat={(d) => (d as Link).from.lat}
            arcStartLng={(d) => (d as Link).from.lng}
            arcEndLat={(d) => (d as Link).to.lat}
            arcEndLng={(d) => (d as Link).to.lng}
            arcAltitudeAutoScale={0.45}
            arcStroke={(d: object) => {
              const link = d as Link;
              return hoverId && (link.a === hoverId || link.b === hoverId)
                ? 1.1
                : 0.45;
            }}
            arcColor={(d: object) => {
              const link = d as Link;
              if (!lit)
                return mode === "trip"
                  ? ["rgba(17,17,17,0.15)", "rgba(17,17,17,0.85)"]
                  : "rgba(17,17,17,0.55)";
              const on = link.a === hoverId || link.b === hoverId;
              return on ? ["#111111", "#111111"] : "rgba(17,17,17,0.08)";
            }}
            arcDashLength={mode === "trip" ? 0.4 : 1}
            arcDashGap={mode === "trip" ? 0.15 : 0}
            arcDashAnimateTime={mode === "trip" ? 2600 : 0}
            arcsTransitionDuration={400}
            arcLabel={(d) => (d as Link).label}
          />
        ) : null}

        {/* Line meaning, top left. */}
        <div className="absolute top-4 left-4 z-10 flex items-center gap-3 border border-black/10 bg-white/85 px-3 py-2 font-mono text-[11px] backdrop-blur-sm">
          <span className="text-[10px] tracking-[0.14em] text-black/45 uppercase">
            Lines
          </span>
          {LINK_MODES.map((option) => (
            <button
              key={option.mode}
              type="button"
              aria-pressed={mode === option.mode}
              onClick={() => setMode(option.mode)}
              className="text-black/45 underline-offset-4 hover:text-black aria-pressed:text-black aria-pressed:underline"
            >
              {option.label}
            </button>
          ))}
        </div>

        <p className="absolute right-4 bottom-4 z-10 font-mono text-[10px] text-black/40">
          {loadError
            ? `Places unavailable: ${loadError}`
            : data
              ? `${cities.length} ${cities.length === 1 ? "city" : "cities"} · ${links.length} ${links.length === 1 ? "line" : "lines"}`
              : "Finding places…"}
        </p>

        {data && cities.length === 0 ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center p-6">
            <p className="max-w-sm bg-white/85 px-5 py-4 text-center font-mono text-[11px] leading-relaxed text-black/55">
              None of these photos carries a GPS position, so there is nothing
              to place on the globe yet. Photos straight from a phone or camera
              keep their location; many messaging and social apps strip it.
            </p>
          </div>
        ) : null}
      </div>

      {unplaced > 0 ? (
        <SomewhereShelf
          refs={refs.filter((ref) => !cities.some((c) => c.refs.includes(ref)))}
        />
      ) : null}

      {open ? (
        <CitySpread
          city={open}
          cities={cities}
          links={links}
          mode={mode}
          onClose={() => setOpenCity(null)}
          onCity={(id) => {
            const next = cityById.get(id);
            if (!next) return;
            setOpenCity(id);
            globeRef.current?.pointOfView(
              { lat: next.lat, lng: next.lng, altitude: 0.9 },
              0,
            );
          }}
        />
      ) : null}
    </div>
  );
}

/** Photos with no position, beside the globe rather than left out. */
function SomewhereShelf({ refs }: { refs: DesignReference[] }) {
  return (
    <section
      aria-label="Somewhere"
      className="flex items-center gap-3 overflow-x-auto"
    >
      <span className="shrink-0 font-mono text-[10px] tracking-[0.14em] text-black/45 uppercase">
        Somewhere · {refs.length}
      </span>
      {refs.map((ref) => (
        <a
          key={ref.id}
          href={`/r/${ref.id}`}
          title={ref.title}
          className="shrink-0"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={ref.thumbnailUrl ?? ref.imageUrl}
            alt={ref.title}
            className="size-10 bg-[#e8e8e8] object-cover"
          />
        </a>
      ))}
    </section>
  );
}
