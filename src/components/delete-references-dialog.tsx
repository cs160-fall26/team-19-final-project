"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useReferences } from "@/components/references-provider";

type DeleteReferencesDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ids: string[];
  /** Called with the ids that were deleted, once at least one was. */
  onDeleted?: (deletedIds: string[]) => void;
};

/** Asks before deleting references for good, then deletes them. */
export function DeleteReferencesDialog({
  open,
  onOpenChange,
  ids,
  onDeleted,
}: DeleteReferencesDialogProps) {
  const { getById, removeReferences } = useReferences();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refs = ids.map((id) => getById(id)).filter((ref) => ref !== undefined);
  const count = refs.length;
  const noun = count === 1 ? "reference" : "references";

  async function confirm() {
    setBusy(true);
    setError(null);
    const failed = await removeReferences(ids);
    setBusy(false);
    const deleted = ids.filter((id) => !failed.some((f) => f.id === id));
    if (deleted.length > 0) onDeleted?.(deleted);
    if (failed.length === 0) {
      onOpenChange(false);
    } else {
      setError(
        `${failed.length} of ${ids.length} could not be deleted. ${failed[0].error}`,
      );
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (!next) setError(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="gap-5 rounded-none border-black/10 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-sans text-xl">
            Delete {count === 1 ? "this reference" : `${count} references`}?
          </DialogTitle>
          <DialogDescription className="font-mono text-xs leading-relaxed text-black/55">
            This removes the {noun} from the library for good, with the photo,
            the crop and any deep-analysis parts. It can’t be undone. Generate
            chats that used {count === 1 ? "it" : "them"} keep their designs, but
            the {count === 1 ? "image" : "images"} will be missing.
          </DialogDescription>
        </DialogHeader>

        {count > 0 ? (
          <ul className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
            {refs.map((ref) => (
              <li key={ref.id} title={ref.title}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ref.thumbnailUrl ?? ref.imageUrl}
                  alt={ref.title}
                  className="size-12 bg-[#e8e8e8] object-cover"
                />
              </li>
            ))}
          </ul>
        ) : null}

        {error ? (
          <p role="alert" className="font-mono text-xs leading-relaxed text-red-600">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => onOpenChange(false)}
            className="font-mono text-[11px] underline underline-offset-4 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || count === 0}
            onClick={() => void confirm()}
            className="inline-flex h-10 items-center justify-center rounded-full bg-red-600 px-5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
          >
            {busy ? "Deleting…" : `Delete ${count === 1 ? "reference" : `${count} references`}`}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
