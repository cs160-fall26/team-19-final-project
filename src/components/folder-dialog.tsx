"use client";

import { useState } from "react";
import { Check, Pencil, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LimeCta } from "@/components/lime-cta";
import { useReferences } from "@/components/references-provider";

type FolderDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * The references to file when a folder row is picked. Omit to open the
   * dialog in manage-only mode, where rows just rename or delete.
   */
  targetIds?: string[];
};

/**
 * Lists every folder with its count. With `targetIds`, picking a row files
 * them into that folder (or out of any folder, for "No folder") and closes.
 * Every row also renames and deletes inline, and a folder can be created
 * from here — the one place folders are organized, reused wherever a folder
 * can be picked or managed.
 */
export function FolderDialog({ open, onOpenChange, targetIds }: FolderDialogProps) {
  const { references, folders, createFolder, renameFolder, deleteFolder, moveToFolder } =
    useReferences();
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const moving = targetIds !== undefined && targetIds.length > 0;
  const countOf = (folderId: string) =>
    references.filter((ref) => ref.folderId === folderId).length;

  async function pick(folderId: string | null) {
    if (!moving) return;
    setError(null);
    setBusyId(folderId ?? "none");
    try {
      await moveToFolder(targetIds!, folderId);
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not move those references.");
    } finally {
      setBusyId(null);
    }
  }

  async function submitNew() {
    const name = newName.trim();
    if (!name || creating) return;
    setCreating(true);
    setError(null);
    try {
      const folder = await createFolder(name);
      setNewName("");
      if (moving) await pick(folder.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the folder.");
    } finally {
      setCreating(false);
    }
  }

  function startEditing(id: string, name: string) {
    setEditingId(id);
    setEditingName(name);
  }

  async function submitRename(id: string) {
    const name = editingName.trim();
    setEditingId(null);
    const folder = folders.find((f) => f.id === id);
    if (!name || !folder || name === folder.name) return;
    try {
      await renameFolder(id, name);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not rename the folder.");
    }
  }

  async function remove(id: string, name: string) {
    if (!window.confirm(`Delete “${name}”? References in it become unfiled.`)) return;
    setBusyId(id);
    setError(null);
    try {
      await deleteFolder(id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete the folder.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] auto-rows-max gap-5 overflow-y-auto rounded-none border-black/10 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-sans text-xl">
            {moving ? `Move ${targetIds!.length} to a folder` : "Manage folders"}
          </DialogTitle>
          <DialogDescription className="font-mono text-xs text-black/55">
            {moving
              ? "Pick a folder, or make a new one."
              : "Rename or delete a folder. Deleting one unfiles what was in it."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitNew();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New folder name"
            maxLength={80}
            disabled={creating}
            className="min-w-0 flex-1 border border-black/15 bg-transparent px-3 py-2 font-mono text-xs outline-none placeholder:text-black/35 focus:border-black disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!newName.trim() || creating}
            className="border border-black px-3 py-2 font-mono text-[11px] tracking-wide transition-colors hover:bg-black hover:text-white disabled:pointer-events-none disabled:opacity-40"
          >
            {creating ? "Creating…" : "Create"}
          </button>
        </form>

        <ul className="space-y-1">
          {moving ? (
            <li>
              <button
                type="button"
                onClick={() => void pick(null)}
                disabled={busyId !== null}
                className="flex w-full items-center justify-between gap-2 border border-black/10 px-3 py-2 text-left font-mono text-xs transition-colors hover:border-black disabled:opacity-60"
              >
                <span>No folder</span>
                {busyId === "none" ? <Check className="size-3.5" /> : null}
              </button>
            </li>
          ) : null}
          {folders.length === 0 ? (
            <li className="py-6 text-center font-mono text-xs text-black/45">
              No folders yet.
            </li>
          ) : (
            folders.map((folder) => (
              <li
                key={folder.id}
                className="flex items-center gap-2 border border-black/10 px-3 py-2"
              >
                {editingId === folder.id ? (
                  <input
                    type="text"
                    autoFocus
                    value={editingName}
                    maxLength={80}
                    onChange={(e) => setEditingName(e.target.value)}
                    onBlur={() => void submitRename(folder.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void submitRename(folder.id);
                      } else if (e.key === "Escape") {
                        setEditingId(null);
                      }
                    }}
                    className="min-w-0 flex-1 border-b border-black bg-transparent font-mono text-xs outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => void pick(folder.id)}
                    disabled={!moving || busyId !== null}
                    className="min-w-0 flex-1 truncate text-left font-mono text-xs disabled:cursor-default"
                  >
                    {folder.name}{" "}
                    <span className="text-black/40">{countOf(folder.id)}</span>
                  </button>
                )}
                {moving && busyId === folder.id ? (
                  <Check className="size-3.5 shrink-0" />
                ) : (
                  <span className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEditing(folder.id, folder.name)}
                      aria-label={`Rename ${folder.name}`}
                      disabled={busyId !== null}
                      className="p-1 text-black/40 hover:text-black disabled:opacity-40"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(folder.id, folder.name)}
                      aria-label={`Delete ${folder.name}`}
                      disabled={busyId !== null}
                      className="p-1 text-black/40 hover:text-black disabled:opacity-40"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </span>
                )}
              </li>
            ))
          )}
        </ul>

        {error ? (
          <p role="alert" className="font-mono text-xs text-red-600">
            {error}
          </p>
        ) : null}

        {!moving ? (
          <LimeCta onClick={() => onOpenChange(false)} showArrow={false}>
            Done
          </LimeCta>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
