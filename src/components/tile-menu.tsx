"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ExternalLink, FolderInput, FolderMinus, Trash2 } from "lucide-react";

export type TileMenuAction = "open" | "move" | "remove" | "delete";

export type MenuItem<A extends string> = {
  action: A;
  label: string;
  icon: ReactNode;
  danger?: boolean;
};

/**
 * A library tile's actions. For a photo in a folder, taking it out of the
 * folder is offered apart from deleting it from the library.
 */
export function tileMenuItems(folderName?: string | null): MenuItem<TileMenuAction>[] {
  return [
    { action: "open", label: "Open", icon: <ExternalLink className="size-3.5" /> },
    { action: "move", label: "Move to folder…", icon: <FolderInput className="size-3.5" /> },
    ...(folderName
      ? [
          {
            action: "remove" as const,
            label: `Remove from “${folderName}”`,
            icon: <FolderMinus className="size-3.5" />,
          },
        ]
      : []),
    {
      action: "delete",
      label: folderName ? "Delete from library…" : "Delete…",
      icon: <Trash2 className="size-3.5" />,
      danger: true,
    },
  ];
}

const TILE_ITEMS = tileMenuItems();

/**
 * A right-click menu placed at the pointer: a library tile's by default, or
 * any other `items`.
 */
export function TileMenu<A extends string = TileMenuAction>({
  at,
  title,
  items = TILE_ITEMS as unknown as MenuItem<A>[],
  onAction,
  onClose,
}: {
  at: { x: number; y: number };
  title: string;
  items?: MenuItem<A>[];
  onAction: (action: A) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(at);

  // Keep the menu on screen near the right and bottom edges.
  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const { width, height } = menu.getBoundingClientRect();
    setPosition({
      x: Math.min(at.x, window.innerWidth - width - 8),
      y: Math.min(at.y, window.innerHeight - height - 8),
    });
    menu.querySelector<HTMLButtonElement>("button")?.focus();
  }, [at]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const items = [...(ref.current?.querySelectorAll("button") ?? [])];
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = e.key === "ArrowDown" ? i + 1 : i - 1;
        items[(next + items.length) % items.length]?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  const item =
    "flex w-full items-center gap-2 px-3 py-2 text-left font-mono text-[11px] outline-none hover:bg-[#f4f4f4] focus-visible:bg-[#f4f4f4]";

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={`Actions for ${title}`}
      className="fixed z-50 w-56 border border-black/10 bg-white p-1 shadow-sm"
      style={{ left: position.x, top: position.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <p className="truncate px-3 pt-1.5 pb-1 font-mono text-[10px] text-black/40">{title}</p>
      {items.map((entry) => (
        <button
          key={entry.action}
          type="button"
          role="menuitem"
          className={`${item} ${entry.danger ? "text-red-600" : ""}`}
          onClick={() => onAction(entry.action)}
        >
          {entry.icon} {entry.label}
        </button>
      ))}
    </div>
  );
}
