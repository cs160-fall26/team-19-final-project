import type { DesignReference } from "@/lib/types";

/** From /api/globe. */
export type GlobePlace = { city: string; country: string; lat: number; lng: number };
export type GlobePair = { a: string; b: string; score: number };
export type GlobeData = { places: Record<string, GlobePlace>; pairs: GlobePair[] };

/** Photos gathered under one city, newest first. */
export type City = {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  refs: DesignReference[];
};

export type LinkMode = "similar" | "colour" | "trip";

export const LINK_MODES: { mode: LinkMode; label: string }[] = [
  { mode: "similar", label: "Similar look" },
  { mode: "colour", label: "Shared colour" },
  { mode: "trip", label: "Trip order" },
];

/** A line between two photos in two different cities. */
export type Link = {
  a: string;
  b: string;
  from: City;
  to: City;
  label: string;
};

/** Groups the located photos by the city each was taken in. */
export function buildCities(
  refs: DesignReference[],
  places: Record<string, GlobePlace>,
): City[] {
  const byId = new Map<string, City>();
  for (const ref of refs) {
    if (!ref.location) continue;
    const place = places[ref.id];
    // Off the city list (at sea, in the wild): its own spot, named by position.
    const id = place
      ? `${place.city}|${place.country}`
      : `${ref.location.lat.toFixed(1)},${ref.location.lng.toFixed(1)}`;
    const city =
      byId.get(id) ??
      ({
        id,
        name: place?.city ?? `${ref.location.lat.toFixed(2)}°, ${ref.location.lng.toFixed(2)}°`,
        country: place?.country ?? "",
        lat: place?.lat ?? ref.location.lat,
        lng: place?.lng ?? ref.location.lng,
        refs: [],
      } satisfies City);
    city.refs.push(ref);
    byId.set(id, city);
  }
  const cities = [...byId.values()];
  for (const city of cities) city.refs.sort((x, y) => y.addedAt.localeCompare(x.addedAt));
  return cities.sort((x, y) => y.refs.length - x.refs.length);
}

function rgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** How far apart two palettes are: each main colour of one to its nearest in the other. */
function paletteDistance(a: string[], b: string[]): number {
  const pa = a.slice(0, 3).map(rgb).filter((c) => c !== null);
  const pb = b.slice(0, 4).map(rgb).filter((c) => c !== null);
  if (pa.length === 0 || pb.length === 0) return Infinity;
  let total = 0;
  for (const c of pa) {
    total += Math.min(...pb.map((d) => Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2])));
  }
  return total / pa.length;
}

/** Palettes closer than this count as sharing colour. */
const MAX_PALETTE_DISTANCE = 42;
const COLOUR_LINKS_PER_PHOTO = 2;

/**
 * The lines to draw. Similar look and shared colour join photos in different
 * cities; trip order joins each city to the next one visited, by capture date.
 */
export function buildLinks(mode: LinkMode, cities: City[], pairs: GlobePair[]): Link[] {
  const cityOf = new Map<string, City>();
  const refOf = new Map<string, DesignReference>();
  for (const city of cities) {
    for (const ref of city.refs) {
      cityOf.set(ref.id, city);
      refOf.set(ref.id, ref);
    }
  }

  if (mode === "similar") {
    return pairs.flatMap((pair) => {
      const from = cityOf.get(pair.a);
      const to = cityOf.get(pair.b);
      if (!from || !to || from === to) return [];
      return [{
        a: pair.a,
        b: pair.b,
        from,
        to,
        label: `${refOf.get(pair.a)?.title} ↔ ${refOf.get(pair.b)?.title}`,
      }];
    });
  }

  if (mode === "colour") {
    const scored: { a: string; b: string; d: number }[] = [];
    const all = [...refOf.values()];
    for (let i = 0; i < all.length; i += 1) {
      for (let j = i + 1; j < all.length; j += 1) {
        if (cityOf.get(all[i].id) === cityOf.get(all[j].id)) continue;
        const d = paletteDistance(all[i].metadata.palette ?? [], all[j].metadata.palette ?? []);
        if (d <= MAX_PALETTE_DISTANCE) scored.push({ a: all[i].id, b: all[j].id, d });
      }
    }
    scored.sort((x, y) => x.d - y.d);
    const used = new Map<string, number>();
    const links: Link[] = [];
    for (const s of scored) {
      const ua = used.get(s.a) ?? 0;
      const ub = used.get(s.b) ?? 0;
      if (ua >= COLOUR_LINKS_PER_PHOTO || ub >= COLOUR_LINKS_PER_PHOTO) continue;
      used.set(s.a, ua + 1);
      used.set(s.b, ub + 1);
      links.push({
        a: s.a,
        b: s.b,
        from: cityOf.get(s.a)!,
        to: cityOf.get(s.b)!,
        label: `${refOf.get(s.a)?.title} ↔ ${refOf.get(s.b)?.title}`,
      });
    }
    return links;
  }

  // Trip order: by when each photo was taken (or added), city to next city.
  const ordered = [...refOf.values()].sort((x, y) =>
    (x.capturedAt ?? x.addedAt).localeCompare(y.capturedAt ?? y.addedAt),
  );
  const links: Link[] = [];
  for (let i = 1; i < ordered.length; i += 1) {
    const from = cityOf.get(ordered[i - 1].id)!;
    const to = cityOf.get(ordered[i].id)!;
    if (from === to) continue;
    links.push({
      a: ordered[i - 1].id,
      b: ordered[i].id,
      from,
      to,
      label: `${from.name} → ${to.name}`,
    });
  }
  return links;
}
