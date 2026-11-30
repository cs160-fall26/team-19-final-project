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
import { referenceImage } from "@/lib/generation";
import { matchesFolder } from "@/lib/library-url";

type ReferencePickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Ids already attached; they start selected. */
  selectedIds: string[];
  onDone: (ids: string[]) => void;
};

/** Multi-select over the whole library. */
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

  function toggle(id: string) {
    setPicked((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  const folderOptions = useMemo(() => {
    if (folders.length === 0) return [];
    const unfiled = references.filter((ref) => !ref.folderId).length;
    return [
      ...folders.map((f) => ({
        id: f.id,
        name: f.name,
        count: references.filter((ref) => ref.folderId === f.id).length,
      })),
      { id: "unfiled", name: "Unfiled", count: unfiled },
    ];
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
            Pick as many as you like. They go with your next message.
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
            onClick={() => setPicked(shown.map((r) => r.id))}
            className="font-mono text-[11px] underline underline-offset-4"
          >
            Select all
          </button>
          {picked.length > 0 ? (
            <button
              type="button"
              onClick={() => setMoveOpen(true)}
              className="font-mono text-[11px] underline underline-offset-4"
            >
              Move {picked.length} to folder
            </button>
          ) : null}
        </div>
      </DialogContent>
      <FolderDialog
        open={moveOpen}
        onOpenChange={setMoveOpen}
        targetIds={picked}
      />
    </Dialog>
  );
}
