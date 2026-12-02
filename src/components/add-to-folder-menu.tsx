"use client";

import { useEffect, useRef, useState } from "react";
import { Check, FolderPlus, Folder as FolderIcon, Plus } from "lucide-react";
import { useReferences } from "@/components/references-provider";

/**
 * "Add to folder" on the selection bar: a small menu that opens above it with
 * every folder, plus "New folder…", which turns into a name field. Picking a
 * folder (or pressing Enter on a new name) files the whole selection there.
 */
export function AddToFolderMenu({
  ids,
  onDone,
}: {
  ids: string[];
  /** After the selection was filed, with the folder's name. */
  onDone: (folderName: string) => void;
}) {
  const { references, folders, createFolder, moveToFolder } = useReferences();
  const [open, setOpen] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Start naming right away when there are no folders yet.
  const showNameField = naming || folders.length === 0;

  function close() {
    setOpen(false);
    setNaming(false);
    setName("");
    setError(null);
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function fileInto(folderId: string, folderName: string) {
    setBusy(folderId);
    setError(null);
    try {
      await moveToFolder(ids, folderId);
      close();
      onDone(folderName);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add them to that folder.");
    } finally {
      setBusy(null);
    }
  }

  async function createAndFile() {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    const existing = folders.find((f) => f.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return fileInto(existing.id, existing.name);
    setBusy("new");
    setError(null);
    try {
      const folder = await createFolder(trimmed);
      await fileInto(folder.id, folder.name);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the folder.");
      setBusy(null);
    }
  }

  const countOf = (folderId: string) =>
    references.filter((ref) => ref.folderId === folderId).length;
  const allIn = (folderId: string) =>
    ids.every((id) => references.find((r) => r.id === id)?.folderId === folderId);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
        className="inline-flex items-center gap-1.5 font-mono text-[11px] underline underline-offset-4 hover:text-black"
      >
        <FolderPlus className="size-3.5" strokeWidth={1.75} />
        Add to folder
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Add to folder"
          className="absolute bottom-full left-1/2 z-50 mb-4 w-64 -translate-x-1/2 rounded-2xl border border-black/10 bg-white p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.12)]"
        >
          <p className="px-3 pt-1.5 pb-1 font-mono text-[10px] tracking-[0.14em] text-black/45 uppercase">
            Add {ids.length} to
          </p>

          {folders.length > 0 ? (
            <ul className="max-h-56 overflow-y-auto overscroll-contain">
              {folders.map((folder) => {
                const already = allIn(folder.id);
                return (
                  <li key={folder.id}>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={busy !== null || already}
                      onClick={() => void fileInto(folder.id, folder.name)}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[14px] hover:bg-[#ebebeb] disabled:hover:bg-transparent"
                    >
                      <FolderIcon className="size-4 shrink-0 text-black/45" strokeWidth={1.75} />
                      <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                      {busy === folder.id || already ? (
                        <Check className="size-3.5 shrink-0" />
                      ) : (
                        <span className="font-mono text-[11px] text-black/40">
                          {countOf(folder.id)}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {folders.length > 0 ? <div className="mx-2 my-1 h-px bg-black/10" /> : null}

          {showNameField ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void createAndFile();
              }}
              className="flex items-center gap-2 px-1.5 py-1"
            >
              <input
                type="text"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="New folder name"
                aria-label="New folder name"
                maxLength={80}
                disabled={busy !== null}
                className="min-w-0 flex-1 rounded-lg border border-black/15 bg-transparent px-2.5 py-1.5 text-[14px] outline-none placeholder:text-black/35 focus:border-black disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={!name.trim() || busy !== null}
                className="rounded-lg bg-black px-2.5 py-1.5 font-mono text-[11px] text-white disabled:opacity-30"
              >
                {busy === "new" ? "…" : "Add"}
              </button>
            </form>
          ) : (
            <button
              type="button"
              role="menuitem"
              disabled={busy !== null}
              onClick={() => setNaming(true)}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[14px] hover:bg-[#ebebeb]"
            >
              <Plus className="size-4 shrink-0 text-black/45" strokeWidth={1.75} />
              New folder…
            </button>
          )}

          {error ? (
            <p role="alert" className="px-3 py-1.5 font-mono text-[11px] text-red-600">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
