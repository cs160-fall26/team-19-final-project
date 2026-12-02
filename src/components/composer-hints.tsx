"use client";

import { useEffect, useState, type ReactNode } from "react";

/** A key as a small chip, e.g. ↵ or ⇧. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] border border-white/25 bg-white/10 px-1 font-mono text-[10px] leading-none">
      {children}
    </kbd>
  );
}

/**
 * A dark label above a control on hover or keyboard focus, with its shortcut
 * as key chips: how a button teaches its own shortcut.
 */
export function ShortcutTip({
  label,
  keys = [],
  children,
}: {
  label: string;
  keys?: ReactNode[];
  children: ReactNode;
}) {
  return (
    <span className="group/tip relative inline-flex shrink-0">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2 flex -translate-x-1/2 translate-y-1 items-center gap-1.5 rounded-md bg-black px-2 py-1.5 font-mono text-[10px] whitespace-nowrap text-white opacity-0 transition duration-150 group-focus-within/tip:translate-y-0 group-focus-within/tip:opacity-100 group-hover/tip:translate-y-0 group-hover/tip:opacity-100"
      >
        {label}
        {keys.map((key, i) => (
          <Kbd key={i}>{key}</Kbd>
        ))}
      </span>
    </span>
  );
}

/** Steps through `items` every `ms` while `active`; back to the first when not. */
export function useRotating<T>(items: T[], ms: number, active = true): T {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!active || items.length < 2) return;
    const timer = window.setInterval(() => setIndex((i) => i + 1), ms);
    return () => {
      window.clearInterval(timer);
      setIndex(0);
    };
  }, [active, items.length, ms]);
  return items[index % Math.max(1, items.length)];
}

/** Tips shown under the loading line while a design is written. */
export const GENERATION_TIPS = [
  "Type @ in the chat box to pull in a reference from your library",
  "Paste an image straight into the chat to design from it",
  "Click Edit on the preview to drag pieces and change text by hand",
  "In Edit mode, ⌘Z or Ctrl+Z undoes a change",
  "Small changes come back much faster than a whole new page",
  "Open the arrow above to watch the code being written",
  "Copy or Download the HTML once you like a design",
];
