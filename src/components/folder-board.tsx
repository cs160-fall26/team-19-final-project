"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Folder as FolderIcon, Pencil, Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TileMenu, type MenuItem } from "@/components/tile-menu";
import { useReferences } from "@/components/references-provider";
import type { DesignReference, Folder } from "@/lib/types";

/**
 * The Folders view: one card per folder, shown by its newest photo. The
 * cards start in a grid; dragging one places it anywhere on the board, and
 * that arrangement is kept in this browser until "Reset layout".
 */

type Point = { x: number; y: number };
type Layout = Record<string, Point>;

const STORAGE_KEY = "wml:folder-layout";
const GAP = 16;
const MIN_CARD = 200;
/** Height of the name line under each card's photos. */
const LABEL = 44;
/** How far the pointer moves before a press counts as a drag, not a click. */
const DRAG_THRESHOLD = 4;

function loadLayout(): Layout {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as Layout) : {};
  } catch {
    return {};
  }
}

function saveLayout(layout: Layout) {
  try {
    if (Object.keys(layout).length === 0) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Storage full or blocked: the arrangement just lasts until reload.
  }
}

type FolderAction = "open" | "rename" | "delete";

const FOLDER_ITEMS: MenuItem<FolderAction>[] = [
  { action: "open", label: "Open", icon: <FolderIcon className="size-3.5" /> },
  { action: "rename", label: "Rename", icon: <Pencil className="size-3.5" /> },
  { action: "delete", label: "Delete…", icon: <Trash2 className="size-3.5" />, danger: true },
];

export function FolderBoard({ onOpen }: { onOpen: (folderId: string) => void }) {
  const { references, folders, renameFolder } = useReferences();
  /** Right-click menu on a folder card. */
  const [menu, setMenu] = useState<{ folder: Folder; at: Point } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<Folder | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [layout, setLayout] = useState<Layout>(() => loadLayout());
  /** The card being dragged, once it has moved past the threshold. */
  const [draggingId, setDraggingId] = useState<string | null>(null);
  // The press in progress. Kept out of state: the card follows the pointer
  // through its CSS `translate`, set directly once per frame, so dragging
  // does not re-render the board on every move.
  const press = useRef<{
    id: string;
    el: HTMLElement;
    start: Point;
    origin: Point;
    offset: Point;
    maxX: number;
    moved: boolean;
    frame: number;
    stop: () => void;
  } | null>(null);

  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(board);
    setWidth(board.getBoundingClientRect().width);
    return () => observer.disconnect();
  }, []);

  const cols = Math.max(2, Math.floor((width + GAP) / (MIN_CARD + GAP)));
  const cardW = width > 0 ? (width - GAP * (cols - 1)) / cols : MIN_CARD;
  const cardH = cardW + LABEL;
  const gridSpot = useCallback(
    (index: number): Point => ({
      x: (index % cols) * (cardW + GAP),
      y: Math.floor(index / cols) * (cardH + GAP),
    }),
    [cols, cardW, cardH],
  );

  const byFolder = useMemo(() => {
    const map = new Map<string, DesignReference[]>();
    for (const ref of [...references].sort((a, b) => b.addedAt.localeCompare(a.addedAt))) {
      if (!ref.folderId) continue;
      map.set(ref.folderId, [...(map.get(ref.folderId) ?? []), ref]);
    }
    return map;
  }, [references]);

  // Where every card sits: its saved spot, or its grid spot while nothing
  // has been moved. Once something has, a folder without a spot (a new one)
  // goes just right of the newest folder, or starts a new row under
  // everything when that spot is off the board or taken.
  const custom = folders.some((f) => layout[f.id]);
  const placed: Point[] = [];
  const overlaps = (p: Point) =>
    placed.some(
      (q) => Math.abs(q.x - p.x) < cardW + GAP / 2 && Math.abs(q.y - p.y) < cardH + GAP / 2,
    );
  const positions: Point[] = [];
  folders.forEach((folder, index) => {
    const saved = layout[folder.id];
    let at: Point;
    if (saved) {
      at = { x: Math.min(Math.max(0, saved.x), Math.max(0, width - cardW)), y: Math.max(0, saved.y) };
    } else if (!custom) {
      at = gridSpot(index);
    } else {
      const last = positions.at(-1);
      const right = last ? { x: last.x + cardW + GAP, y: last.y } : { x: 0, y: 0 };
      if (last && right.x + cardW <= width + 1 && !overlaps(right)) {
        at = right;
      } else {
        const bottom = placed.reduce((max, q) => Math.max(max, q.y + cardH + GAP), 0);
        at = { x: 0, y: bottom };
      }
    }
    positions.push(at);
    placed.push(at);
  });
  const height = Math.max(cardH, ...positions.map((p) => p.y + cardH)) + GAP;

  function onPointerDown(e: React.PointerEvent<HTMLElement>, folder: Folder, at: Point) {
    if (e.button !== 0 || e.ctrlKey || press.current) return;
    const el = e.currentTarget;
    const onMove = (ev: PointerEvent) => {
      const p = press.current;
      if (!p) return;
      // The button came up somewhere this page never heard about.
      if (ev.buttons === 0) return finish(true);
      const dx = ev.clientX - p.start.x;
      const dy = ev.clientY - p.start.y;
      if (!p.moved) {
        if (Math.hypot(dx, dy) <= DRAG_THRESHOLD) return;
        p.moved = true;
        p.el.style.transition = "none";
        setDraggingId(p.id);
      }
      p.offset = {
        x: Math.min(Math.max(-p.origin.x, dx), p.maxX - p.origin.x),
        y: Math.max(-p.origin.y, dy),
      };
      if (!p.frame) {
        p.frame = requestAnimationFrame(() => {
          p.frame = 0;
          p.el.style.translate = `${p.offset.x}px ${p.offset.y}px`;
        });
      }
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("blur", onCancel);
    press.current = {
      id: folder.id,
      el,
      start: { x: e.clientX, y: e.clientY },
      origin: at,
      offset: { x: 0, y: 0 },
      maxX: Math.max(0, width - cardW),
      moved: false,
      frame: 0,
      stop: () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        window.removeEventListener("blur", onCancel);
      },
    };
  }

  /** Ends the press: a click opens the folder, a drag pins it where it was let go. */
  function finish(keep: boolean) {
    const p = press.current;
    if (!p) return;
    press.current = null;
    p.stop();
    if (p.frame) cancelAnimationFrame(p.frame);
    if (!p.moved) {
      if (keep) onOpen(p.id);
      return;
    }
    const at = { x: p.origin.x + p.offset.x, y: p.origin.y + p.offset.y };
    // Pin every card where it is now, so moving one never shifts the rest.
    const next: Layout = {};
    folders.forEach((f, i) => {
      next[f.id] = f.id === p.id && keep ? at : positions[i];
    });
    // Commit the new spot before dropping the offset, so the card never
    // jumps back for a frame.
    flushSync(() => {
      setLayout(next);
      setDraggingId(null);
    });
    p.el.style.translate = "";
    p.el.style.transition = "";
    saveLayout(next);
  }

  // A drag in progress ends with the board.
  useEffect(() => () => press.current?.stop(), []);

  function onMenuAction(action: FolderAction) {
    if (!menu) return;
    const { folder } = menu;
    setMenu(null);
    if (action === "open") onOpen(folder.id);
    else if (action === "rename") {
      setRenameError(null);
      setRenaming({ id: folder.id, name: folder.name });
    } else setDeleting(folder);
  }

  async function submitRename() {
    if (!renaming) return;
    const { id, name } = renaming;
    setRenaming(null);
    const trimmed = name.trim();
    const folder = folders.find((f) => f.id === id);
    if (!trimmed || !folder || trimmed === folder.name) return;
    try {
      await renameFolder(id, trimmed);
    } catch (cause) {
      setRenameError(cause instanceof Error ? cause.message : "Could not rename the folder.");
    }
  }

  function reset() {
    setLayout({});
    saveLayout({});
  }

  return (
    <section aria-label="Folders" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-black/55">
        <p>
          {folders.length === 0
            ? "No folders yet."
            : `${folders.length} ${folders.length === 1 ? "folder" : "folders"}`}
        </p>
        <div className="flex items-center gap-4">
          {custom ? (
            <button
              type="button"
              onClick={reset}
              className="underline underline-offset-4 hover:text-black"
            >
              Reset layout
            </button>
          ) : null}
          <NewFolderButton />
        </div>
      </div>

      <div ref={boardRef} className="relative" style={{ height: folders.length ? height : 0 }}>
        {width > 0
          ? folders.map((folder, index) => {
              const at = positions[index];
              const inside = byFolder.get(folder.id) ?? [];
              const dragging = draggingId === folder.id;
              return (
                <div
                  key={folder.id}
                  onPointerDown={(e) => onPointerDown(e, folder, at)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    finish(false);
                    const box = e.currentTarget.getBoundingClientRect();
                    const fromKeys = e.clientX === 0 && e.clientY === 0;
                    setMenu({
                      folder,
                      at: {
                        x: fromKeys ? box.left + 12 : e.clientX,
                        y: fromKeys ? box.top + 12 : e.clientY,
                      },
                    });
                  }}
                  className={`group absolute top-0 left-0 touch-none select-none ${
                    dragging
                      ? "z-20 cursor-grabbing"
                      : "cursor-grab transition-transform duration-300 ease-out"
                  }`}
                  style={{
                    width: cardW,
                    height: cardH,
                    transform: `translate(${at.x}px, ${at.y}px)`,
                  }}
                >
                  <button
                    type="button"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onOpen(folder.id);
                      }
                    }}
                    aria-label={`${folder.name}, ${inside.length} ${inside.length === 1 ? "reference" : "references"}`}
                    className={`block w-full overflow-hidden bg-[#e8e8e8] outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-black ${
                      dragging ? "shadow-[0_12px_40px_rgba(0,0,0,0.18)]" : "group-hover:shadow-[0_6px_20px_rgba(0,0,0,0.08)]"
                    }`}
                    style={{ height: cardW, cursor: "inherit" }}
                  >
                    {inside.length === 0 ? (
                      <span className="flex size-full items-center justify-center text-black/25">
                        <FolderIcon className="size-10" strokeWidth={1.25} />
                      </span>
                    ) : (
                      // The newest photo in the folder stands for it.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={inside[0].thumbnailUrl ?? inside[0].imageUrl}
                        alt=""
                        draggable={false}
                        className="size-full object-cover"
                      />
                    )}
                  </button>
                  <span className="flex items-baseline justify-between gap-2 pt-2">
                    {renaming?.id === folder.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={renaming.name}
                        maxLength={80}
                        aria-label={`Rename ${folder.name}`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => setRenaming({ id: folder.id, name: e.target.value })}
                        onBlur={() => void submitRename()}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void submitRename();
                          } else if (e.key === "Escape") {
                            setRenaming(null);
                          }
                        }}
                        className="min-w-0 flex-1 cursor-text border-b border-black bg-transparent text-[14px] text-black outline-none"
                      />
                    ) : (
                      <span className="truncate text-[14px] text-black">{folder.name}</span>
                    )}
                    <span className="shrink-0 font-mono text-[11px] text-black/40">
                      {inside.length}
                    </span>
                  </span>
                </div>
              );
            })
          : null}
      </div>

      {renameError ? (
        <p role="alert" className="font-mono text-[11px] text-red-600">
          {renameError}
        </p>
      ) : null}

      {menu ? (
        <TileMenu
          at={menu.at}
          title={menu.folder.name}
          items={FOLDER_ITEMS}
          onAction={onMenuAction}
          onClose={closeMenu}
        />
      ) : null}

      <DeleteFolderDialog folder={deleting} onClose={() => setDeleting(null)} />

      {folders.length === 0 ? (
        <p className="bg-[#ececec] px-4 py-16 text-center font-mono text-[11px] leading-relaxed text-black/55">
          Make a folder here, or select photos in the grid and choose Add to folder.
        </p>
      ) : null}
    </section>
  );
}

/** "New folder" with an inline name field. */
function NewFolderButton() {
  const { createFolder } = useReferences();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      await createFolder(trimmed);
      setName("");
      setNaming(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the folder.");
    } finally {
      setBusy(false);
    }
  }

  if (!naming) {
    return (
      <button
        type="button"
        onClick={() => setNaming(true)}
        className="inline-flex items-center gap-1 text-black underline underline-offset-4"
      >
        <Plus className="size-3.5" />
        New folder
      </button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="flex items-center gap-2"
    >
      <input
        type="text"
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setNaming(false);
            setName("");
          }
        }}
        onBlur={() => {
          if (!name.trim()) setNaming(false);
        }}
        placeholder="Folder name"
        aria-label="New folder name"
        maxLength={80}
        disabled={busy}
        className="w-44 border border-black/15 bg-white px-2 py-1 text-[12px] text-black outline-none placeholder:text-black/35 focus:border-black"
      />
      <button
        type="submit"
        disabled={!name.trim() || busy}
        className="bg-black px-2 py-1 text-white disabled:opacity-30"
      >
        {busy ? "…" : "Create"}
      </button>
      {error ? <span role="alert" className="text-red-600">{error}</span> : null}
    </form>
  );
}

/** Asks before deleting a folder; its photos stay in the library. */
function DeleteFolderDialog({
  folder,
  onClose,
}: {
  folder: Folder | null;
  onClose: () => void;
}) {
  const { references, deleteFolder } = useReferences();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = folder ? references.filter((ref) => ref.folderId === folder.id).length : 0;

  async function confirm() {
    if (!folder) return;
    setBusy(true);
    setError(null);
    try {
      await deleteFolder(folder.id);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete the folder.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={folder !== null}
      onOpenChange={(open) => {
        if (busy || open) return;
        setError(null);
        onClose();
      }}
    >
      <DialogContent className="gap-5 rounded-none border-black/10 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-sans text-xl">
            Delete “{folder?.name}”?
          </DialogTitle>
          <DialogDescription className="font-mono text-xs leading-relaxed text-black/55">
            {count === 0
              ? "The folder is empty."
              : `The ${count} ${count === 1 ? "photo" : "photos"} in it stay in the library; only the folder goes.`}
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="font-mono text-xs text-red-600">
            {error}
          </p>
        ) : null}
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="font-mono text-[11px] underline underline-offset-4 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void confirm()}
            className="inline-flex h-10 items-center justify-center rounded-full bg-red-600 px-5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
          >
            {busy ? "Deleting…" : "Delete folder"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
