"use client";

import { useEffect, useRef } from "react";
import { referenceImage } from "@/lib/generation";
import type { MentionMatch } from "@/lib/mention-search";

/**
 * The @ list above the chat box: thumbnail, title and file name per row,
 * the active row highlighted. The text box keeps focus throughout.
 */
export function MentionMenu({
  items,
  activeIndex,
  query,
  libraryEmpty,
  onHover,
  onChoose,
}: {
  items: MentionMatch[];
  activeIndex: number;
  query: string;
  libraryEmpty: boolean;
  onHover: (index: number) => void;
  onChoose: (match: MentionMatch) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the active row in view while moving with the arrow keys.
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  return (
    <div
      ref={listRef}
      id="mention-menu"
      role="listbox"
      aria-label="References"
      // A click on a row must not take focus from the text box first.
      onMouseDown={(e) => e.preventDefault()}
      className="absolute inset-x-5 bottom-full z-30 mb-2 max-h-80 overflow-y-auto overscroll-contain rounded-2xl border border-black/10 bg-white p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.12)] md:inset-x-6"
    >
      {items.length === 0 ? (
        <p className="px-3 py-3 font-mono text-[11px] text-black/45">
          {libraryEmpty
            ? "Your library is empty. Upload a photo first."
            : `No reference matches “${query}”.`}
        </p>
      ) : (
        items.map((match, index) => {
          const { ref } = match;
          const active = index === activeIndex;
          return (
            <button
              key={ref.id}
              type="button"
              role="option"
              id={`mention-${ref.id}`}
              aria-selected={active}
              data-index={index}
              onMouseMove={() => !active && onHover(index)}
              onClick={() => onChoose(match)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${active ? "bg-[#ebebeb]" : ""}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={referenceImage(ref)}
                alt=""
                className="size-6 shrink-0 rounded-[5px] bg-[#e8e8e8] object-cover"
              />
              {/* The title keeps its room; a long file name shortens first. */}
              <span className="max-w-[80%] min-w-0 flex-none truncate text-[14px] text-black">
                {ref.title}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-black/45">
                {ref.metadata.fileName}
              </span>
            </button>
          );
        })
      )}
    </div>
  );
}
