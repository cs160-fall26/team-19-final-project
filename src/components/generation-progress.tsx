"use client";

import { useEffect, useState } from "react";

export type GenerationProgressState = {
  status: string;
  /** Characters the model has written so far. */
  chars: number;
  revising: boolean;
  startedAt: number;
};

// Typical length of a reply: a whole compact page, or a revision's edits.
const EXPECTED_PAGE_CHARS = 11_000;
const EXPECTED_EDIT_CHARS = 1_500;

/**
 * How far along the reply probably is, or null while nothing has been written
 * (the model is still reading and planning). Held below 95% until it is done,
 * since the real length is only known at the end.
 */
export function progressFraction(p: GenerationProgressState): number | null {
  if (p.chars === 0) return null;
  const expected = p.revising ? EXPECTED_EDIT_CHARS : EXPECTED_PAGE_CHARS;
  return Math.min(0.95, 0.05 + (p.chars / expected) * 0.9);
}

function useElapsedSeconds(startedAt: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return Math.max(0, Math.floor((now - startedAt) / 1000));
}

/** A thin lime bar: sliding while the model plans, filling as it writes. */
export function ProgressBar({
  fraction,
  className = "",
}: {
  fraction: number | null;
  className?: string;
}) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={fraction === null ? undefined : Math.round(fraction * 100)}
      className={`relative h-1 overflow-hidden bg-black/8 ${className}`}
    >
      {fraction === null ? (
        <div className="absolute inset-y-0 left-0 w-2/5 animate-[wml-indeterminate_1.4s_ease-in-out_infinite] bg-[#CCFF00]" />
      ) : (
        <div
          className="absolute inset-y-0 left-0 bg-[#CCFF00] transition-[width] duration-700 ease-out"
          style={{ width: `${fraction * 100}%` }}
        />
      )}
    </div>
  );
}

/** Status line, bar and elapsed time for the reply being written. */
export function GenerationProgress({ progress }: { progress: GenerationProgressState }) {
  const elapsed = useElapsedSeconds(progress.startedAt);
  const fraction = progressFraction(progress);
  return (
    <div className="max-w-[85%] space-y-2" aria-live="polite">
      <div className="flex items-baseline justify-between gap-3 font-mono text-[11px] tracking-wide text-black/55">
        <span>
          {progress.status}
          {progress.chars > 0 ? ` ${(progress.chars / 1000).toFixed(1)}k characters` : ""}
        </span>
        <span className="tabular-nums text-black/40">{elapsed}s</span>
      </div>
      <ProgressBar fraction={fraction} />
    </div>
  );
}
