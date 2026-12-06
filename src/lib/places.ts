import "server-only";

import { createRequire } from "node:module";
import type { GeoPoint } from "@/lib/types";

/**
 * Names the city a photo was taken in, from its GPS position, using a world
 * list of towns bundled with the app (GeoNames, via all-the-cities). Nothing
 * leaves this computer.
 */

export type Place = {
  city: string;
  /** ISO country code, e.g. "JP". */
  country: string;
  /** The city's own position, so photos taken around it gather there. */
  lat: number;
  lng: number;
};

type City = {
  name: string;
  country: string;
  population: number;
  loc: { coordinates: [number, number] };
};

/** Small towns are left out, so photos gather under the city people know. */
const MIN_POPULATION = 15_000;
/** Grid cell size in degrees for the lookup. */
const CELL = 1;
/** Farther than this from any listed city, a photo is named by its country's nearest. */
const MAX_DISTANCE_KM = 60;

type Indexed = { city: City; lat: number; lng: number };
let grid: Map<string, Indexed[]> | null = null;

function key(lat: number, lng: number) {
  return `${Math.floor(lat / CELL)}:${Math.floor(lng / CELL)}`;
}

function load(): Map<string, Indexed[]> {
  if (grid) return grid;
  const require = createRequire(import.meta.url);
  const cities = require("all-the-cities") as City[];
  grid = new Map();
  for (const city of cities) {
    if (city.population < MIN_POPULATION) continue;
    const [lng, lat] = city.loc.coordinates;
    const k = key(lat, lng);
    const list = grid.get(k);
    const item = { city, lat, lng };
    if (list) list.push(item);
    else grid.set(k, [item]);
  }
  return grid;
}

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The city a point belongs to: within reach, the biggest nearby city wins
 * over a closer small town (a photo in Shibuya says Tokyo). Null in the
 * middle of nowhere.
 */
export function placeOf(point: GeoPoint): Place | null {
  const cells = load();
  const near: { item: Indexed; km: number }[] = [];
  const reach = Math.ceil(MAX_DISTANCE_KM / 111 / CELL) + 1;
  const baseLat = Math.floor(point.lat / CELL);
  const baseLng = Math.floor(point.lng / CELL);
  for (let dy = -reach; dy <= reach; dy += 1) {
    for (let dx = -reach; dx <= reach; dx += 1) {
      for (const item of cells.get(`${baseLat + dy}:${baseLng + dx}`) ?? []) {
        const km = distanceKm(point, item);
        if (km <= MAX_DISTANCE_KM) near.push({ item, km });
      }
    }
  }
  if (near.length === 0) return null;
  // A much bigger city wins over a district right beside it (Shibuya is
  // Tokyo), but not over a real city of its own a few kilometres off
  // (Berkeley stays Berkeley, not Oakland).
  const weight = (n: { item: Indexed; km: number }) =>
    n.item.city.population / (1 + n.km / 3) ** 2;
  const best = near.reduce((a, b) => (weight(b) > weight(a) ? b : a));
  return {
    city: best.item.city.name,
    country: best.item.city.country,
    lat: best.item.lat,
    lng: best.item.lng,
  };
}
