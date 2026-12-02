"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import type { DesignReference } from "@/lib/types";

export type GridTile = {
  ref: DesignReference;
  /** Shown under the photo while searching: why it is here, then what else it is. */
  labels?: { matched: string[]; other: string[] };
};

export type SelectKeys = { shift: boolean };

/**
 * Picking tiles. While `active`, a click on a tile toggles it. Otherwise a
 * click opens the reference, and the check circle shown on hover, or a
 * ⌘/Ctrl- or ⇧-click, starts a selection with that tile.
 */
export type GridSelection = {
  selectedIds: string[];
  active: boolean;
  onToggle: (id: string, keys: SelectKeys) => void;
};

export function ReferenceGrid({
  tiles,
  selection,
  onTileMenu,
}: {
  tiles: GridTile[];
  selection?: GridSelection;
  /** Right-click (or the keyboard's menu key) on a tile, at that point on screen. */
  onTileMenu?: (ref: DesignReference, at: { x: number; y: number }) => void;
}) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 md:gap-3 lg:grid-cols-5 xl:grid-cols-6">
      {tiles.map(({ ref, labels }, index) => {
        const isSelected = selection?.selectedIds.includes(ref.id) ?? false;
        const selecting = selection?.active ?? false;
        const tileClass = `group relative block aspect-square w-full overflow-hidden bg-[#e8e8e8] outline-none focus-visible:ring-2 focus-visible:ring-black ${isSelected ? "ring-2 ring-black ring-offset-2 ring-offset-[#f4f4f4]" : ""}`;
        const image = (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={ref.thumbnailUrl ?? ref.imageUrl}
            alt={ref.title}
            draggable={false}
            className={`size-full object-cover transition duration-500 ease-out group-hover:scale-[1.03] ${selecting && !isSelected ? "opacity-60" : ""}`}
          />
        );
        // The circle: always there while selecting, on hover or focus otherwise.
        const check = selection ? (
          <button
            type="button"
            tabIndex={selecting ? -1 : 0}
            aria-label={isSelected ? `Deselect ${ref.title}` : `Select ${ref.title}`}
            aria-pressed={isSelected}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              selection.onToggle(ref.id, { shift: event.shiftKey });
            }}
            className={`absolute top-2 left-2 z-10 flex size-6 items-center justify-center rounded-full border transition-opacity duration-150 outline-none focus-visible:ring-2 focus-visible:ring-black ${
              isSelected
                ? "border-black bg-[#CCFF00] opacity-100"
                : `border-white bg-black/25 hover:bg-black/45 ${selecting ? "opacity-100" : "opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100"}`
            }`}
          >
            {isSelected ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
          </button>
        ) : null;
        return (
          <li
            key={ref.id}
            data-keeps-selection
            className="group/tile relative animate-[wml-fade_0.5s_ease_forwards] opacity-0"
            style={{ animationDelay: `${Math.min(index, 18) * 28}ms` }}
            onContextMenu={
              onTileMenu
                ? (event) => {
                    event.preventDefault();
                    // From the keyboard there is no pointer: open by the tile.
                    const box = event.currentTarget.getBoundingClientRect();
                    const fromKeys = event.clientX === 0 && event.clientY === 0;
                    onTileMenu(ref, {
                      x: fromKeys ? box.left + 12 : event.clientX,
                      y: fromKeys ? box.top + 12 : event.clientY,
                    });
                  }
                : undefined
            }
          >
            {selecting && selection ? (
              <button
                type="button"
                onClick={(event) => selection.onToggle(ref.id, { shift: event.shiftKey })}
                aria-pressed={isSelected}
                aria-label={ref.title}
                className={tileClass}
              >
                {image}
              </button>
            ) : (
              <Link
                href={`/r/${ref.id}`}
                className={tileClass}
                onClick={(event) => {
                  // ⌘/Ctrl- or ⇧-click selects instead of opening.
                  if (!selection || !(event.metaKey || event.ctrlKey || event.shiftKey)) return;
                  event.preventDefault();
                  selection.onToggle(ref.id, { shift: event.shiftKey });
                }}
              >
                {image}
              </Link>
            )}
            {check}
            {labels ? (
              <p className="mt-1.5 truncate font-mono text-[10px] leading-4 text-black/40">
                {labels.matched.length > 0 ? (
                  <span className="text-black">
                    {labels.matched.join(" · ")}
                  </span>
                ) : null}
                {labels.matched.length > 0 && labels.other.length > 0
                  ? " · "
                  : ""}
                {labels.other.join(" · ")}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
