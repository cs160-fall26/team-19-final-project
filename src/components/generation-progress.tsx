"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { GENERATION_TIPS, useRotating } from "@/components/composer-hints";

export type GenerationStep = { text: string; at: number };

export type GenerationProgressState = {
  status: string;
  /** Characters the model has written so far. */
  chars: number;
  /** What the model has written so far. */
  partial?: string;
  revising: boolean;
  startedAt: number;
  /** Every stage the reply went through, oldest first. */
  steps?: GenerationStep[];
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

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** "12s", "1m 20s". */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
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

// While nothing has been written yet, these take turns every few seconds.
const PLANNING = [
  "Reading your references",
  "Studying the palette",
  "Looking at the type",
  "Planning the layout",
  "Sketching the structure",
];
const PLANNING_REVISION = [
  "Reading your request",
  "Finding what to change",
  "Working out the changes",
];

/** Tags whose opening says what part of the page is being written. */
const PART_OF_PAGE: [RegExp, string][] = [
  [/<footer\b/gi, "Finishing the footer"],
  [/\{\{REFERENCE_IMAGE_\d+\}\}|<img\b/gi, "Placing reference images"],
  [/<(?:button|form|input)\b/gi, "Adding controls"],
  [/<h[1-3]\b/gi, "Writing headlines"],
  [/<(?:section|article|main)\b/gi, "Laying out sections"],
  [/<(?:header|nav)\b/gi, "Building the header"],
  [/<svg\b/gi, "Drawing shapes"],
];

/**
 * What the model is working on, read from the end of what it has written:
 * the styles, then whichever part of the page it opened last.
 */
export function describeWork(partial: string, revising: boolean): string {
  if (revising) return "Writing the changes";
  const lower = partial.toLowerCase();
  const inStyle = lower.lastIndexOf("<style") > lower.lastIndexOf("</style");
  if (inStyle || !lower.includes("<body")) {
    return lower.includes("@keyframes") && inStyle ? "Adding motion" : "Setting up styles and colours";
  }
  let best = { at: -1, text: "Writing the page" };
  for (const [pattern, text] of PART_OF_PAGE) {
    for (const match of partial.matchAll(pattern)) {
      if (match.index !== undefined && match.index > best.at) best = { at: match.index, text };
    }
  }
  return best.text;
}

/** The message shown now: a real stage when one is known, else a turn of the planning list. */
function currentMessage(p: GenerationProgressState, now: number): string {
  if (/rewriting/i.test(p.status)) return p.chars > 0 ? describeWork(p.partial ?? "", false) : "Rewriting the full page";
  if (p.chars > 0) return describeWork(p.partial ?? "", p.revising);
  const list = p.revising ? PLANNING_REVISION : PLANNING;
  const turn = Math.floor((now - p.startedAt) / 3500);
  return list[turn % list.length];
}

/** Last lines of what the model has written, for the open panel. */
function tail(text: string, lines = 40): string {
  const all = text.split("\n");
  return all.slice(-lines).join("\n");
}

/**
 * The reply being written: pulsing dots, a message that follows the work,
 * the elapsed time, and an arrow that opens the steps so far and the code as
 * it comes in.
 */
export function GenerationProgress({ progress }: { progress: GenerationProgressState }) {
  const now = useNow(500);
  const [open, setOpen] = useState(false);
  const message = currentMessage(progress, now);
  const codeRef = useRef<HTMLPreElement>(null);

  // Follow the newest code while the panel is open.
  useEffect(() => {
    const code = codeRef.current;
    if (code) code.scrollTop = code.scrollHeight;
  }, [progress.partial, open]);

  const steps = progress.steps ?? [];
  // A tip to read while waiting, starting somewhere different each time.
  const [tips] = useState(() => {
    const start = Math.floor(Math.random() * GENERATION_TIPS.length);
    return [...GENERATION_TIPS.slice(start), ...GENERATION_TIPS.slice(0, start)];
  });
  const tip = useRotating(tips, 7000);
  return (
    <div className="max-w-[85%]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="generation-work"
        className="group flex items-center gap-3 py-1 text-left"
      >
        <span aria-hidden className="flex items-center gap-[3px]">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="size-[6px] animate-[wml-dot_1.2s_ease-in-out_infinite] rounded-full border-[0.5px] border-black/60 bg-[#CCFF00]"
              style={{ animationDelay: `${i * 0.16}s` }}
            />
          ))}
        </span>
        <span aria-live="polite" className="text-[15px] text-black/55">
          <span key={message} className="inline-block animate-[wml-message_0.4s_ease-out]">
            {message}
          </span>
        </span>
        <span className="font-mono text-[13px] tabular-nums text-black/45">
          {formatElapsed(now - progress.startedAt)}
        </span>
        <ChevronRight
          aria-hidden
          className={`size-4 text-black/45 transition-transform duration-200 group-hover:text-black ${open ? "rotate-90" : ""}`}
        />
        <span className="sr-only">{open ? "Hide the work" : "Show the work"}</span>
      </button>
      <p className="flex gap-2 pl-[3px] font-mono text-[11px] leading-relaxed text-black/40">
        <span aria-hidden className="text-black/25">⎿</span>
        <span key={tip} className="animate-[wml-message_0.4s_ease-out]">
          Tip: {tip}
        </span>
      </p>

      {open ? (
        <div
          id="generation-work"
          className="mt-2 space-y-3 border-l-2 border-black/10 pl-4 animate-[wml-message_0.25s_ease-out]"
        >
          <ol className="space-y-1 font-mono text-[11px] text-black/55">
            {steps.map((step, i) => (
              <li key={`${step.at}-${i}`} className="flex gap-3">
                <span className="w-12 shrink-0 tabular-nums text-black/35">
                  {formatElapsed(step.at - progress.startedAt)}
                </span>
                <span className={i === steps.length - 1 ? "text-black" : ""}>{step.text}</span>
              </li>
            ))}
          </ol>
          {progress.partial ? (
            <div className="space-y-1">
              <p className="font-mono text-[10px] tracking-[0.14em] text-black/40 uppercase">
                {progress.revising ? "Edits" : "HTML"} · {(progress.chars / 1000).toFixed(1)}k characters
              </p>
              <pre
                ref={codeRef}
                className="max-h-56 overflow-auto bg-[#ececec] p-3 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap text-black/70"
              >
                {tail(progress.partial)}
              </pre>
            </div>
          ) : (
            <p className="font-mono text-[11px] text-black/40">
              The model is still reading. Code appears here once it starts writing.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
