import { normalize, searchReferences } from "@/lib/search";
import type { LibraryPart } from "@/lib/study";
import type { DesignReference } from "@/lib/types";

/**
 * Ranks the library for an @ mention in the Generate chat.
 *
 * With nothing typed after the @, the newest uploads come first. Once
 * something is typed, references are ordered by how well their name matches
 * (the title, or the original image's file name), then by how well their
 * content matches (labels, description, note, what is in the photo), then by
 * closeness in meaning from the related search. A reference that matches in
 * none of these ways is left out.
 */

/** The file name without its extension, e.g. "IMG_2041" from "IMG_2041.jpg". */
function baseName(fileName: string): string {
  return fileName.replace(/\.[a-z0-9]{2,5}$/i, "");
}

/** Letters and digits only, so "img_2041" matches "IMG 2041". */
function compact(text: string): string {
  return normalize(text).replace(/[^\p{L}\p{N}]+/gu, "");
}

/**
 * How well `query` matches one name, 0 to 100: the whole name starting with
 * it, then a word of the name starting with it, then anywhere in the name,
 * then the words' initials ("tub" for "Textured underwater boulders"), then
 * its letters appearing close together in order.
 */
function nameScore(name: string, query: string): number {
  const q = compact(query);
  if (!q) return 0;
  const whole = compact(name);
  if (!whole) return 0;
  if (whole === q) return 100;
  if (whole.startsWith(q)) return 90;
  const words = normalize(name).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.some((word) => word.startsWith(q))) return 75;
  if (whole.includes(q)) return 60;
  if (q.length >= 2 && words.map((word) => word[0]).join("").startsWith(q)) return 50;
  // Letters in order, e.g. "brs" in "brass". Only when they sit close
  // together: spread across a long title, any few letters would match.
  if (q.length < 3) return 0;
  let best = 0;
  for (let first = whole.indexOf(q[0]); first !== -1; first = whole.indexOf(q[0], first + 1)) {
    let at = first;
    for (const letter of q.slice(1)) {
      at = whole.indexOf(letter, at + 1);
      if (at === -1) break;
    }
    if (at === -1) break;
    const span = at - first + 1;
    if (span <= Math.ceil(q.length * 1.6)) best = Math.max(best, Math.round(40 * (q.length / span)));
  }
  return best;
}

export type MentionMatch = { ref: DesignReference; reason: "recent" | "name" | "content" | "meaning" };

/** A part in the @ list, under the references. */
export type PartMention = { part: LibraryPart; reason: "recent" | "name" | "content" };

export type MentionItem = MentionMatch | PartMention;

export const isPartMention = (item: MentionItem): item is PartMention => "part" in item;

/**
 * Ranks parts for an @ mention: by their name, then by their keywords and the
 * title of the photo they came from. With nothing typed, newest first.
 */
export function rankPartMentions(parts: LibraryPart[], query: string): PartMention[] {
  // Listed newest reference first already.
  if (!query.trim()) return parts.map((part) => ({ part, reason: "recent" }));
  return parts
    .map((part, order) => ({
      part,
      order,
      name: nameScore(part.name, query),
      content: Math.max(
        0,
        ...part.keywords.map((keyword) => nameScore(keyword, query)),
        nameScore(part.reference.title, query) * 0.8,
      ),
    }))
    .filter((m) => m.name > 0 || m.content > 0)
    .sort((a, b) => b.name - a.name || b.content - a.content || a.order - b.order)
    .map((m) => ({ part: m.part, reason: m.name > 0 ? "name" : "content" }));
}

export function rankMentions(
  references: DesignReference[],
  query: string,
  /** Ids from the related search, closest in meaning first. */
  related: string[] = [],
): MentionMatch[] {
  const byRecency = [...references].sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  if (!query.trim()) return byRecency.map((ref) => ({ ref, reason: "recent" }));

  const content = new Map(
    searchReferences(references, query).matches.map((m) => [m.ref.id, m.score]),
  );
  const meaning = new Map(related.map((id, i) => [id, related.length - i]));
  const recency = new Map(byRecency.map((ref, i) => [ref.id, i]));

  return references
    .map((ref) => {
      const name = Math.max(
        nameScore(ref.title, query),
        nameScore(baseName(ref.metadata.fileName), query),
      );
      return {
        ref,
        name,
        content: content.get(ref.id) ?? 0,
        meaning: meaning.get(ref.id) ?? 0,
      };
    })
    .filter((m) => m.name > 0 || m.content > 0 || m.meaning > 0)
    .sort(
      (a, b) =>
        b.name - a.name ||
        b.content - a.content ||
        b.meaning - a.meaning ||
        (recency.get(a.ref.id) ?? 0) - (recency.get(b.ref.id) ?? 0),
    )
    .map((m) => ({
      ref: m.ref,
      reason: m.name > 0 ? "name" : m.content > 0 ? "content" : "meaning",
    }));
}

/**
 * The @ mention being typed at the caret, if any: an @ at the start or after
 * whitespace, followed by non-space characters up to the caret.
 */
export function mentionAt(
  text: string,
  caret: number,
): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const match = before.match(/(^|\s)@([^\s@]*)$/);
  if (!match) return null;
  return { start: caret - match[2].length - 1, query: match[2] };
}
