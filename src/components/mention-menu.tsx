"use client";

import { useEffect, useRef } from "react";
import { partAttachmentId, referenceImage } from "@/lib/generation";
import { isPartMention, type MentionItem } from "@/lib/mention-search";

/**
 * The @ list above the chat box: references first (thumbnail, title, file
 * name), then parts from deep analyses (picture, name, the photo it came
 * from). The active row is highlighted; the text box keeps focus throughout.
 */
export function MentionMenu({
  items,
  activeIndex,
  query,
  libraryEmpty,
  onHover,
  onChoose,
}: {
  items: MentionItem[];
  activeIndex: number;
  query: string;
  libraryEmpty: boolean;
  onHover: (index: number) => void;
  onChoose: (item: MentionItem) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the active row in view while moving with the arrow keys.
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const firstPart = items.findIndex(isPartMention);

  return (
    <div
      ref={listRef}
      id="mention-menu"
      role="listbox"
      aria-label="References and parts"
      // A click on a row must not take focus from the text box first.
      onMouseDown={(e) => e.preventDefault()}
      className="absolute inset-x-5 bottom-full z-30 mb-2 max-h-80 overflow-y-auto overscroll-contain rounded-2xl border border-black/10 bg-white p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.12)] md:inset-x-6"
    >
      {items.length === 0 ? (
        <p className="px-3 py-3 font-mono text-[11px] text-black/45">
          {libraryEmpty
            ? "Your library is empty. Upload a photo first."
            : `Nothing matches “${query}”.`}
        </p>
      ) : (
        items.map((item, index) => {
          const active = index === activeIndex;
          const part = isPartMention(item) ? item.part : null;
          const ref = isPartMention(item) ? null : item.ref;
          const id = part ? partAttachmentId(part) : ref!.id;
          return (
            <div key={id}>
              {index === firstPart ? (
                <p
                  role="presentation"
                  className={`px-3 pb-1 font-mono text-[10px] tracking-[0.14em] text-black/40 uppercase ${index > 0 ? "mt-1.5 border-t border-black/8 pt-2.5" : "pt-1.5"}`}
                >
                  Parts
                </p>
              ) : null}
              <button
                type="button"
                role="option"
                id={`mention-${id}`}
                aria-selected={active}
                data-index={index}
                onMouseMove={() => !active && onHover(index)}
                onClick={() => onChoose(item)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${active ? "bg-[#ebebeb]" : ""}`}
              >
                {part ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={part.image}
                      alt=""
                      className="size-6 shrink-0 rounded-[5px] bg-[#ececec] object-contain p-0.5"
                    />
                    <span className="max-w-[70%] min-w-0 flex-none truncate text-[14px] text-black">
                      {part.name}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-black/45">
                      {part.format === "svg" ? "SVG" : "picture"} · {part.reference.title}
                    </span>
                  </>
                ) : ref ? (
                  <>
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
                  </>
                ) : null}
              </button>
            </div>
          );
        })
      )}
    </div>
  );
}
