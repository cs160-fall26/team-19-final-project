"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { PartCard } from "@/components/part-card";
import type { GridSelection } from "@/components/reference-grid";
import { partAttachmentId } from "@/lib/generation";
import type { LibraryPart } from "@/lib/study";

export type PartTile = {
  part: LibraryPart;
  /** The keywords the search matched. */
  matched?: string[];
};

/**
 * Parts from anywhere in the library. Each tile opens its reference with that
 * part shown. With `selection`, parts are picked the way references are: the
 * check circle on hover, ⌘/Ctrl- or ⇧-click, or any click while selecting.
 * A part's selection id is its attachment id ("part:<reference>/<part>").
 */
export function PartGrid({
  tiles,
  selection,
}: {
  tiles: PartTile[];
  selection?: GridSelection;
}) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {tiles.map(({ part, matched }, index) => {
        const id = partAttachmentId(part);
        const isSelected = selection?.selectedIds.includes(id) ?? false;
        const selecting = selection?.active ?? false;
        const tileClass = `group block w-full text-left outline-none ${selecting && !isSelected ? "opacity-60" : ""}`;
        const card = (
          <PartCard
            part={part}
            selected={isSelected}
            matched={matched}
            from={part.reference.title}
          />
        );
        return (
          <li
            key={id}
            data-keeps-selection
            className="group/tile relative animate-[wml-fade_0.5s_ease_forwards] opacity-0"
            style={{ animationDelay: `${Math.min(index, 18) * 28}ms` }}
          >
            {selecting && selection ? (
              <button
                type="button"
                onClick={(event) => selection.onToggle(id, { shift: event.shiftKey })}
                aria-pressed={isSelected}
                aria-label={part.name}
                className={tileClass}
              >
                {card}
              </button>
            ) : (
              <Link
                href={`/r/${part.reference.id}?part=${encodeURIComponent(part.id)}`}
                className={tileClass}
                onClick={(event) => {
                  // ⌘/Ctrl- or ⇧-click selects instead of opening.
                  if (!selection || !(event.metaKey || event.ctrlKey || event.shiftKey)) return;
                  event.preventDefault();
                  selection.onToggle(id, { shift: event.shiftKey });
                }}
              >
                {card}
              </Link>
            )}
            {selection ? (
              <button
                type="button"
                tabIndex={selecting ? -1 : 0}
                aria-label={isSelected ? `Deselect ${part.name}` : `Select ${part.name}`}
                aria-pressed={isSelected}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  selection.onToggle(id, { shift: event.shiftKey });
                }}
                className={`absolute top-2 left-2 z-10 flex size-6 items-center justify-center rounded-full border transition-opacity duration-150 outline-none focus-visible:ring-2 focus-visible:ring-black ${
                  isSelected
                    ? "border-black bg-[#CCFF00] opacity-100"
                    : `border-white bg-black/25 hover:bg-black/45 ${selecting ? "opacity-100" : "opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100"}`
                }`}
              >
                {isSelected ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
