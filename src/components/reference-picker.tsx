"use client";

import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FolderDialog } from "@/components/folder-dialog";
import { LimeCta } from "@/components/lime-cta";
import { useReferences } from "@/components/references-provider";
import { isPartAttachment, partAttachmentId, referenceImage } from "@/lib/generation";
import { matchesFolder } from "@/lib/library-url";
import type { LibraryPart } from "@/lib/study";
import { useParts } from "@/lib/use-parts";

type ReferencePickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Ids already attached (references and parts); they start selected. */
  selectedIds: string[];
  onDone: (ids: string[]) => void;
};

function CheckDot({ on, small }: { on: boolean; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute flex items-center justify-center rounded-full border ${small ? "top-1 left-1 size-4" : "top-1.5 left-1.5 size-5"} ${on ? "border-black bg-[#CCFF00]" : "border-white bg-black/25"}`}
    >
      {on ? <Check className={small ? "size-2.5" : "size-3"} strokeWidth={2.5} /> : null}
    </span>
  );
}

/**
 * Multi-select over the whole library. A photo that a deep analysis has
 * studied has a button in its corner that opens its parts into the grid
 * spots right after it, moving the photos that follow along. Hovering a part
 * rings the photo it came from.
 */
export function ReferencePicker({
  open,
  onOpenChange,
  selectedIds,
  onDone,
}: ReferencePickerProps) {
  const { references, folders } = useReferences();
  const [picked, setPicked] = useState<string[]>(selectedIds);
  const [folder, setFolder] = useState<string | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  /** Photos whose parts are open; those with a part already attached start open. */
  const [expanded, setExpanded] = useState<string[]>(() => [
    ...new Set(
      selectedIds.filter(isPartAttachment).map((id) => id.slice("part:".length).split("/")[0]),
    ),
  ]);
  /** The photo whose part is under the pointer. */
  const [hoveredFrom, setHoveredFrom] = useState<string | null>(null);
  const partsLoad = useParts(open);
  const pickedRefIds = picked.filter((id) => !isPartAttachment(id));
  const pickedParts = picked.length - pickedRefIds.length;

  const partsByRef = useMemo(() => {
    const map = new Map<string, LibraryPart[]>();
    if (partsLoad.status !== "done") return map;
    for (const part of partsLoad.parts) {
      map.set(part.reference.id, [...(map.get(part.reference.id) ?? []), part]);
    }
    return map;
  }, [partsLoad]);

  function toggle(id: string) {
    setPicked((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  const folderOptions = useMemo(() => {
    if (folders.length === 0) return [];
    return folders.map((f) => ({
      id: f.id,
      name: f.name,
      count: references.filter((ref) => ref.folderId === f.id).length,
    }));
  }, [folders, references]);
  const shown = useMemo(
    () => references.filter((ref) => matchesFolder(ref, folder)),
    [references, folder],
  );
  const shownIds = useMemo(
    () =>
      shown.flatMap((ref) => [
        ref.id,
        ...(partsByRef.get(ref.id) ?? []).map((part) => partAttachmentId(part)),
      ]),
    [shown, partsByRef],
  );

  return (
    <Dialog
      open={open}
      // Mounted fresh for each opening, so it starts from what is attached now.
      onOpenChange={onOpenChange}
    >
      <DialogContent className="max-h-[88vh] auto-rows-max gap-5 overflow-y-auto rounded-none border-black/10 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-sans text-xl">Attach references</DialogTitle>
          <DialogDescription className="font-mono text-xs text-black/55">
            Pick photos, or the parts a deep analysis took from them. They go
            with your next message.
          </DialogDescription>
        </DialogHeader>

        {folderOptions.length > 0 ? (
          <div
            role="group"
            aria-label="Folder"
            className="flex flex-wrap items-center gap-2 font-mono text-[11px] tracking-wide"
          >
            {folderOptions.map((option) => {
              const active = folder === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFolder(active ? null : option.id)}
                  className="border border-black/15 px-2 py-1 transition-colors outline-none hover:border-black aria-pressed:border-black aria-pressed:bg-black aria-pressed:text-white"
                >
                  {option.name}{" "}
                  <span className={active ? "text-white/60" : "text-black/40"}>
                    {option.count}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        {references.length === 0 ? (
          <p className="py-10 text-center font-mono text-xs text-black/50">
            Your library is empty. Upload a photo from the Library first.
          </p>
        ) : shown.length === 0 ? (
          <p className="py-10 text-center font-mono text-xs text-black/50">
            No references in that folder.
          </p>
        ) : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            {shown.flatMap((ref) => {
              const isPicked = picked.includes(ref.id);
              const refParts = partsByRef.get(ref.id) ?? [];
              const isOpen = refParts.length > 0 && expanded.includes(ref.id);
              const linked = hoveredFrom === ref.id;
              const photo = (
                <li
                  key={ref.id}
                  className={`relative aspect-square ${isOpen ? "bg-[#efefef] p-1.5" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => toggle(ref.id)}
                    aria-pressed={isPicked}
                    title={ref.title}
                    className={`relative block size-full overflow-hidden bg-[#e8e8e8] outline-none focus-visible:ring-2 focus-visible:ring-black ${isPicked ? "ring-2 ring-black ring-offset-2" : linked ? "ring-2 ring-black/35" : ""}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={referenceImage(ref)}
                      alt={ref.title}
                      className={`size-full object-cover ${isPicked || linked ? "" : "opacity-70 hover:opacity-100"}`}
                    />
                    <CheckDot on={isPicked} />
                  </button>
                  {refParts.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setExpanded((prev) =>
                          isOpen ? prev.filter((id) => id !== ref.id) : [...prev, ref.id],
                        )
                      }
                      aria-expanded={isOpen}
                      aria-label={`${isOpen ? "Hide" : "Show"} the ${refParts.length} ${refParts.length === 1 ? "part" : "parts"} of ${ref.title}`}
                      title={isOpen ? "Hide parts" : "Show parts"}
                      className={`absolute flex items-center gap-1 rounded-full bg-white/95 py-0.5 pr-1 pl-1.5 font-mono text-[10px] leading-4 text-black shadow-[0_1px_4px_rgba(0,0,0,0.25)] outline-none hover:bg-[#CCFF00] focus-visible:ring-2 focus-visible:ring-black ${isOpen ? "right-3 bottom-3" : "right-1.5 bottom-1.5"}`}
                    >
                      {refParts.length}
                      {/* > opens the parts to the right; < folds them back. */}
                      {isOpen ? (
                        <ChevronLeft className="size-3.5" strokeWidth={2.25} />
                      ) : (
                        <ChevronRight className="size-3.5" strokeWidth={2.25} />
                      )}
                    </button>
                  ) : null}
                </li>
              );
              if (!isOpen) return [photo];
              // The parts take the next grid spots, on the same grey as their photo.
              return [
                photo,
                ...refParts.map((part, index) => {
                  const id = partAttachmentId(part);
                  const partPicked = picked.includes(id);
                  return (
                    <li
                      key={id}
                      className="aspect-square animate-[wml-fade_0.35s_ease_forwards] bg-[#efefef] p-1.5 opacity-0"
                      style={{ animationDelay: `${index * 40}ms` }}
                    >
                      <button
                        type="button"
                        onClick={() => toggle(id)}
                        onPointerEnter={() => setHoveredFrom(ref.id)}
                        onPointerLeave={() => setHoveredFrom(null)}
                        aria-pressed={partPicked}
                        aria-label={`${part.name}, a part of ${ref.title}`}
                        title={`${part.name} · from ${ref.title}`}
                        className={`relative flex size-full items-center justify-center bg-white p-2 outline-none focus-visible:ring-2 focus-visible:ring-black ${partPicked ? "ring-2 ring-black ring-offset-1" : ""}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={part.image}
                          alt=""
                          className={`max-h-full max-w-full object-contain ${partPicked ? "" : "opacity-75 hover:opacity-100"}`}
                        />
                        <CheckDot on={partPicked} />
                        <span className="absolute right-0 bottom-0 bg-black px-1 font-mono text-[8px] leading-3.5 tracking-wide text-white">
                          {part.format === "svg" ? "SVG" : "PART"}
                        </span>
                      </button>
                    </li>
                  );
                }),
              ];
            })}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-4">
          <LimeCta
            onClick={() => {
              onDone(picked);
              onOpenChange(false);
            }}
          >
            {picked.length === 0 ? "Attach none" : `Attach ${picked.length}`}
          </LimeCta>
          {pickedParts > 0 && pickedRefIds.length > 0 ? (
            <span className="font-mono text-[11px] text-black/45">
              {pickedRefIds.length} {pickedRefIds.length === 1 ? "photo" : "photos"} ·{" "}
              {pickedParts} {pickedParts === 1 ? "part" : "parts"}
            </span>
          ) : null}
          {picked.length > 0 ? (
            <button
              type="button"
              onClick={() => setPicked([])}
              className="font-mono text-[11px] underline underline-offset-4"
            >
              Clear
            </button>
          ) : null}
          <button
            type="button"
            onClick={() =>
              setPicked((prev) => [...prev, ...shownIds.filter((id) => !prev.includes(id))])
            }
            className="font-mono text-[11px] underline underline-offset-4"
          >
            Select all
          </button>
          {pickedRefIds.length > 0 ? (
            <button
              type="button"
              onClick={() => setMoveOpen(true)}
              className="font-mono text-[11px] underline underline-offset-4"
            >
              Move {pickedRefIds.length} to folder
            </button>
          ) : null}
        </div>
      </DialogContent>
      <FolderDialog
        open={moveOpen}
        onOpenChange={setMoveOpen}
        targetIds={pickedRefIds}
      />
    </Dialog>
  );
}
