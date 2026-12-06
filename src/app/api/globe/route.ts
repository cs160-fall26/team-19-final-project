import { describeStorageError, isStorageError, listReferences } from "@/lib/reference-store";
import { placeOf, type Place } from "@/lib/places";
import { storedSimilarPairs } from "@/lib/semantic-search";

/**
 * What the globe needs beyond the references themselves: the city each
 * located photo belongs to, and which photos are close in meaning.
 */
export async function GET() {
  try {
    const references = (await listReferences()).filter((ref) => ref.location);
    const places: Record<string, Place> = {};
    for (const ref of references) {
      const place = placeOf(ref.location!);
      if (place) places[ref.id] = place;
    }
    const pairs = await storedSimilarPairs(references);
    return Response.json({ places, pairs }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isStorageError(error)) {
      return Response.json({ error: describeStorageError(error) }, { status: 500 });
    }
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not prepare the globe." },
      { status: 500 },
    );
  }
}
