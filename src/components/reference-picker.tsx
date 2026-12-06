"use client";

import { useMemo, useState } from "react";
import { Check } from "lucide-react";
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
import { useParts } from "@/lib/use-parts";

type ReferencePickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Ids already attached (references and parts); they start selected. */
  selectedIds: string[];
  onDone: (ids: string[]) => void;
};

/** Multi-select over the whole library: its references, and the parts deep analyses took from them. */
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
  const [tab, setTab] = useState<"references" | "parts">("references");
  const partsLoad = useParts(open);
  const parts = partsLoad.status === "done" ? partsLoad.parts : [];
  const pickedRefIds = picked.filter((id) => !isPartAttachment(id));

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
            Pick as many as you like, from either tab. They go with your next message.
          </DialogDescription>
        </DialogHeader>

        <div
          role="group"
          aria-label="Attach from"
          className="flex items-center gap-4 border-b border-black/10 pb-3 font-mono text-[11px] tracking-wide"
        >
          {(["references", "parts"] as const).map((option) => {
            const count = picked.filter((id) =>
              option === "parts" ? isPartAttachment(id) : !isPartAttachment(id),
            ).length;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={tab === option}
                onClick={() => setTab(option)}
                className="text-black/45 capitalize underline-offset-4 hover:text-black aria-pressed:text-black aria-pressed:underline"
              >
                {option}
                {count > 0 ? <span className="ml-1 text-black/40">{count}</span> : null}
              </button>
            );
          })}
        </div>

        {tab === "parts" ? (
          partsLoad.status === "failed" ? (
            <p role="alert" className="py-10 text-center font-mono text-xs text-red-600">
              {partsLoad.error}
            </p>
          ) : partsLoad.status !== "done" ? (
            <p className="py-10 text-center font-mono text-xs text-black/50">Loading parts…</p>
          ) : parts.length === 0 ? (
            <p className="py-10 text-center font-mono text-xs leading-relaxed text-black/50">
              No parts yet. Run a deep analysis on a reference, and the parts it
              finds can be attached here.
            </p>
          ) : (
            <ul className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-4 md:grid-cols-5">
              {parts.map((part) => {
                const id = partAttachmentId(part);
                const isPicked = picked.includes(id);
                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => toggle(id)}
                      aria-pressed={isPicked}
                      title={`${part.name} · from ${part.reference.title}`}
                      className="group block w-full text-left outline-none"
                    >
                      <span
                        className={`relative flex aspect-square w-full items-center justify-center bg-[#ececec] p-2 group-focus-visible:ring-2 group-focus-visible:ring-black ${isPicked ? "ring-2 ring-black ring-offset-2" : ""}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={part.image}
                          alt={part.name}
                          className={`max-h-full max-w-full object-contain ${isPicked ? "" : "opacity-70 group-hover:opacity-100"}`}
                        />
                        <span
                          aria-hidden
                          className={`absolute top-1.5 left-1.5 flex size-5 items-center justify-center rounded-full border ${isPicked ? "border-black bg-[#CCFF00]" : "border-white bg-black/25"}`}
                        >
                          {isPicked ? <Check className="size-3" strokeWidth={2.5} /> : null}
                        </span>
                        <span className="absolute right-1 bottom-1 bg-black px-1 font-mono text-[8px] leading-3.5 tracking-wide text-white">
                          {part.format === "svg" ? "SVG" : "PART"}
                        </span>
                      </span>
                      <span className="mt-1 block truncate font-mono text-[10px] text-black/60">
                        {part.name}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        ) : null}

        {tab === "references" && folderOptions.length > 0 ? (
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

        {tab === "parts" ? null : references.length === 0 ? (
          <p className="py-10 text-center font-mono text-xs text-black/50">
            Your library is empty. Upload a photo from the Library first.
          </p>
        ) : shown.length === 0 ? (
          <p className="py-10 text-center font-mono text-xs text-black/50">
            No references in that folder.
          </p>
        ) : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
            {shown.map((ref) => {
              const isPicked = picked.includes(ref.id);
              return (
                <li key={ref.id}>
                  <button
                    type="button"
                    onClick={() => toggle(ref.id)}
                    aria-pressed={isPicked}
                    title={ref.title}
                    className={`relative block aspect-square w-full overflow-hidden bg-[#e8e8e8] outline-none focus-visible:ring-2 focus-visible:ring-black ${isPicked ? "ring-2 ring-black ring-offset-2" : ""}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={referenceImage(ref)}
                      alt={ref.title}
                      className={`size-full object-cover ${isPicked ? "" : "opacity-70 hover:opacity-100"}`}
                    />
                    <span
                      aria-hidden
                      className={`absolute top-1.5 left-1.5 flex size-5 items-center justify-center rounded-full border ${isPicked ? "border-black bg-[#CCFF00]" : "border-white bg-black/25"}`}
                    >
                      {isPicked ? <Check className="size-3" strokeWidth={2.5} /> : null}
                    </span>
                  </button>
                </li>
              );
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
            {picked.length === 0
              ? "Attach none"
              : `Attach ${picked.length}`}
          </LimeCta>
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
            // Adds what this tab shows; picks in the other tab stay.
            onClick={() => {
              const ids =
                tab === "parts" ? parts.map((part) => partAttachmentId(part)) : shown.map((r) => r.id);
              setPicked((prev) => [...prev, ...ids.filter((id) => !prev.includes(id))]);
            }}
            className="font-mono text-[11px] underline underline-offset-4"
          >
            Select all
          </button>
          {tab === "references" && pickedRefIds.length > 0 ? (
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
