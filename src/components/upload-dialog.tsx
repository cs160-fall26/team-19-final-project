"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BoxSelector, newBoxId, type DraftBox } from "@/components/box-selector";
import { LimeCta } from "@/components/lime-cta";
import { useReferences } from "@/components/references-provider";
import { requestExtraction } from "@/lib/extraction";
import { formatCapturedAt, formatCoordinates } from "@/lib/format";
import {
  buildMetadata,
  cropToDataUrl,
  dominantColors,
  preparePhoto,
  readPhotoFacts,
  type PhotoFacts,
  type PreparedPhoto,
} from "@/lib/photo";
import { startStudy } from "@/lib/study";
import type { BoundingBox, DesignReference } from "@/lib/types";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

/** One photo waiting to be boxed. Each keeps its own boxes and notes. */
type Draft = {
  key: string;
  file: File;
  photo: PreparedPhoto;
  facts: PhotoFacts;
  boxes: DraftBox[];
  /** Notes are kept apart from the boxes so redrawing a box keeps its note. */
  notes: Record<string, string>;
  selectedId: string | null;
};

/** The most photos one upload holds; each is kept in memory at full size. */
const MAX_PHOTOS = 20;
/** How far a swipe must travel, in pixels, to change photo. */
const SWIPE_MIN = 40;
let nextDraftKey = 0;

const WHOLE_PHOTO: BoundingBox = { x: 0, y: 0, width: 1, height: 1 };
const NOTE_MAX = 500;

const isWholePhoto = (box: BoundingBox) =>
  box.x === 0 && box.y === 0 && box.width === 1 && box.height === 1;

/** How much is worked out about a new reference. */
type Analysis = "light" | "deep";

const ANALYSES: { value: Analysis; title: string; text: string }[] = [
  {
    value: "light",
    title: "Light",
    text: "A title, labels, a description and a prompt. A few seconds.",
  },
  {
    value: "deep",
    title: "Deep",
    text: "The same, then Codex extracts reusable parts as pictures and editable files, guided by the box's note. Several minutes more.",
  },
];

export function UploadDialog() {
  const inputRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLOListElement>(null);
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"reading" | "extracting" | null>(null);
  /** Which photo is being extracted, while several are. */
  const [progress, setProgress] = useState<{ at: number; of: number } | null>(null);
  const [analysis, setAnalysis] = useState<Analysis>("light");
  /** Photos whose deep analysis has started, so that a retry of failed boxes starts no second one. */
  const studyStarted = useRef(new Set<string>());
  const swipeFrom = useRef<{ x: number; y: number } | null>(null);
  const { addReference } = useReferences();
  const router = useRouter();

  const draft = drafts[index] ?? null;
  const boxes = draft?.boxes ?? [];
  const selectedId = draft?.selectedId ?? null;
  const notes = draft?.notes ?? {};
  const several = drafts.length > 1;

  /** Changes the photo on screen. */
  function patchDraft(update: (d: Draft) => Partial<Draft>) {
    const key = draft?.key;
    if (!key) return;
    setDrafts((prev) => prev.map((d) => (d.key === key ? { ...d, ...update(d) } : d)));
  }
  const setBoxes = (next: DraftBox[]) => patchDraft(() => ({ boxes: next }));
  const setSelectedId = (id: string | null) => patchDraft(() => ({ selectedId: id }));

  function go(step: number) {
    setIndex((i) => Math.min(Math.max(i + step, 0), Math.max(drafts.length - 1, 0)));
  }

  function reset() {
    setDrafts([]);
    setIndex(0);
    setError(null);
    setBusy(null);
    setProgress(null);
    studyStarted.current = new Set();
    if (inputRef.current) inputRef.current.value = "";
  }

  function handleOpenChange(next: boolean) {
    if (busy === "extracting") return;
    setOpen(next);
    if (!next) reset();
  }

  async function handleFiles(list: FileList | null | undefined) {
    const files = [...(list ?? [])];
    if (inputRef.current) inputRef.current.value = "";
    if (files.length === 0) return;
    const images = files.filter((file) => file.type.startsWith("image/"));
    const room = MAX_PHOTOS - drafts.length;
    const taken = images.slice(0, Math.max(room, 0));
    if (taken.length === 0) {
      setError(
        images.length === 0
          ? "Please choose image files."
          : `One upload holds up to ${MAX_PHOTOS} photos. Extract these first.`,
      );
      return;
    }
    setError(null);
    setBusy("reading");
    const read = await Promise.allSettled(
      taken.map(async (file): Promise<Draft> => {
        const [photo, facts] = await Promise.all([preparePhoto(file), readPhotoFacts(file)]);
        return {
          key: `draft-${nextDraftKey++}`,
          file,
          photo,
          facts,
          boxes: [],
          notes: {},
          selectedId: null,
        };
      }),
    );
    const added = read.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const skipped = files.length - added.length;
    if (added.length > 0) {
      // Show the first of the new photos.
      setIndex(drafts.length);
      setDrafts((prev) => [...prev, ...added]);
    }
    if (skipped > 0) {
      setError(
        added.length === 0
          ? "This browser could not open that image. Try a JPG, PNG or WEBP file."
          : `${skipped} ${skipped === 1 ? "file was" : "files were"} skipped: not an image this browser can open${images.length > room ? `, or past the ${MAX_PHOTOS}-photo limit` : ""}.`,
      );
    }
    setBusy(null);
  }

  function removeDraft() {
    if (!draft) return;
    const key = draft.key;
    setDrafts((prev) => prev.filter((d) => d.key !== key));
    setIndex((i) => Math.max(Math.min(i, drafts.length - 2), 0));
    setError(null);
  }

  // Keep the selected box's note in view inside the scrolling list.
  useEffect(() => {
    if (!selectedId) return;
    notesRef.current
      ?.querySelector(`[data-note-for="${selectedId}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selectedId, boxes.length]);

  function removeBox(id: string) {
    patchDraft((d) => {
      const nextNotes = { ...d.notes };
      delete nextNotes[id];
      return {
        boxes: d.boxes.filter((b) => b.id !== id),
        notes: nextNotes,
        selectedId: d.selectedId === id ? null : d.selectedId,
      };
    });
  }

  function addWholePhoto() {
    const id = newBoxId();
    patchDraft((d) => ({ boxes: [...d.boxes, { id, ...WHOLE_PHOTO }], selectedId: id }));
  }

  /**
   * Extracts every box of one photo, one model call per box, all at once.
   * Each box becomes its own reference.
   */
  async function extractPhoto(d: Draft) {
    const { file, photo, facts, boxes: photoBoxes, notes: photoNotes } = d;
    const now = Date.now();
    const photoId = `photo-${now}`;
    const results = await Promise.allSettled(
      photoBoxes.map(async ({ id: boxId, ...box }, boxIndex) => {
        const note = photoNotes[boxId]?.trim() || undefined;
        const crop = cropToDataUrl(photo, box);
        const extracted = await requestExtraction({
          image: photo.dataUrl,
          crop,
          box,
          note,
        });
        const ref: DesignReference = {
          id: `upload-${now}-${boxIndex}`,
          title: extracted.title,
          imageUrl: photo.dataUrl,
          thumbnailUrl: crop,
          labels: extracted.labels,
          inPhoto: extracted.inPhoto,
          semantic: extracted.semantic,
          prompt: extracted.prompt,
          boundingBox: box,
          note,
          photoId,
          location: facts.location,
          capturedAt: facts.capturedAt,
          // The library lists newest first; this keeps box 1 ahead of box 2.
          addedAt: new Date(now + photoBoxes.length - boxIndex).toISOString(),
          metadata: buildMetadata(file, photo, facts, dominantColors(photo, box)),
          model: extracted.model,
        };
        await addReference(ref);
        return { boxId, ref };
      }),
    );
    const saved = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const failures = results.flatMap((r) => (r.status === "rejected" ? [r.reason] : []));

    // A deep analysis is a Codex run of several minutes, so each photo starts
    // one: for the box drawn last, with that box's note as the hint.
    let studied: DesignReference | null = null;
    if (analysis === "deep" && !studyStarted.current.has(d.key)) {
      const latest = saved.find((s) => s.boxId === photoBoxes.at(-1)?.id);
      if (latest) {
        studyStarted.current.add(d.key);
        // The reference is saved either way. If the run cannot start, the
        // server records why, and the reference's page shows it and offers
        // to start again.
        await startStudy(latest.ref.id, latest.ref.note ?? "").catch(() => undefined);
        studied = latest.ref;
      }
    }
    return { saved, failures, studied };
  }

  async function handleExtract() {
    // Photos without a box wait in the queue.
    const ready = drafts.filter((d) => d.boxes.length > 0);
    if (ready.length === 0) return;
    setError(null);
    setBusy("extracting");

    // One photo at a time, so a long queue does not send dozens of calls at once.
    const outcomes: { draft: Draft; result: Awaited<ReturnType<typeof extractPhoto>> }[] = [];
    for (const [i, d] of ready.entries()) {
      setProgress({ at: i + 1, of: ready.length });
      outcomes.push({ draft: d, result: await extractPhoto(d) });
    }
    setProgress(null);

    const saved = outcomes.flatMap((o) => o.result.saved);
    const failures = outcomes.flatMap((o) => o.result.failures);
    const waiting = drafts.filter((d) => d.boxes.length === 0);

    if (failures.length === 0 && waiting.length === 0) {
      setOpen(false);
      reset();
      // One photo: land on its reference, or where its analysis is running.
      // Several: stay on the library, where they all appear.
      if (ready.length === 1) {
        router.push(`/r/${(outcomes[0].result.studied ?? saved[0].ref).id}`);
      }
      return;
    }

    // Keep only the boxes that failed, so a retry does not duplicate the rest,
    // and the photos that were not boxed yet.
    const savedBoxIds = new Set(saved.map((s) => s.boxId));
    const left = drafts.flatMap((d) => {
      if (d.boxes.length === 0) return [d];
      const failed = d.boxes.filter((b) => !savedBoxIds.has(b.id));
      return failed.length > 0 ? [{ ...d, boxes: failed, selectedId: null }] : [];
    });
    setDrafts(left);
    setIndex(0);
    const parts: string[] = [];
    if (saved.length > 0) {
      parts.push(`${saved.length} ${saved.length === 1 ? "reference was" : "references were"} saved.`);
    }
    if (failures.length > 0) {
      const first = failures[0];
      const reason = first instanceof Error && first.message ? first.message : "Extraction failed.";
      parts.push(`${failures.length} ${failures.length === 1 ? "box" : "boxes"} failed: ${reason} Try again to retry them.`);
    }
    if (waiting.length > 0) {
      parts.push(`${waiting.length} ${waiting.length === 1 ? "photo has" : "photos have"} no box yet.`);
    }
    setError(parts.join(" "));
    setBusy(null);
  }

  const extracting = busy === "extracting";
  const totalBoxes = drafts.reduce((n, d) => n + d.boxes.length, 0);
  const boxedPhotos = drafts.filter((d) => d.boxes.length > 0).length;

  return (
    <>
      <LimeCta
        onClick={() => setOpen(true)}
        className="fixed right-5 bottom-5 z-40 shadow-sm md:right-8 md:bottom-8"
      >
        Upload
      </LimeCta>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          onKeyDown={(e) => {
            // ← and → change photo, except while typing or choosing an analysis.
            if (!several || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
            if (e.key === "ArrowLeft") go(-1);
            else if (e.key === "ArrowRight") go(1);
          }}
          className={`max-h-[92vh] auto-rows-max gap-5 overflow-y-auto rounded-none border-black/10 ${draft ? "top-[4vh]! translate-y-0! sm:max-w-2xl" : "sm:max-w-md"}`}
        >
          <DialogHeader>
            <DialogTitle className="font-sans text-xl">
              {draft ? "Box the element" : "Capture references"}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs text-black/55">
              {draft
                ? `Drag on the photo to draw a box around each element you want extracted. Drag a box to move it, or a corner to resize it. Each box becomes its own reference.${several ? " Use the arrows, or swipe across the thumbnails, to box the next one." : ""}`
                : "Upload one photo or several, box the elements you want, and World Material Library reads each file’s metadata and location and writes a description and prompt for them."}
            </DialogDescription>
          </DialogHeader>

          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />

          {draft ? (
            <>
              {several ? (
                <div
                  // Swipe sideways on this strip to change photo; the photo itself is for drawing boxes.
                  onPointerDown={(e) => {
                    swipeFrom.current = { x: e.clientX, y: e.clientY };
                  }}
                  onPointerUp={(e) => {
                    const from = swipeFrom.current;
                    swipeFrom.current = null;
                    if (!from) return;
                    const dx = e.clientX - from.x;
                    const dy = e.clientY - from.y;
                    if (Math.abs(dx) >= SWIPE_MIN && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
                  }}
                  onPointerCancel={() => {
                    swipeFrom.current = null;
                  }}
                  className="flex touch-pan-y items-center gap-2 select-none"
                >
                  <button
                    type="button"
                    onClick={() => go(-1)}
                    disabled={index === 0}
                    aria-label="Previous photo"
                    className="flex size-8 shrink-0 items-center justify-center border border-black/15 outline-none hover:border-black focus-visible:ring-2 focus-visible:ring-black disabled:opacity-30 disabled:hover:border-black/15"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <ol aria-label="Photos" className="flex flex-1 flex-wrap justify-center gap-1.5">
                    {drafts.map((d, i) => (
                      <li key={d.key}>
                        <button
                          type="button"
                          onClick={() => setIndex(i)}
                          aria-current={i === index ? "true" : undefined}
                          aria-label={`Photo ${i + 1} of ${drafts.length}, ${d.boxes.length} ${d.boxes.length === 1 ? "box" : "boxes"}`}
                          className={`relative block size-10 overflow-hidden bg-[#e4e4e4] outline-none focus-visible:ring-2 focus-visible:ring-black ${i === index ? "ring-2 ring-black ring-offset-1" : "opacity-60 hover:opacity-100"}`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={d.photo.dataUrl} alt="" draggable={false} className="size-full object-cover" />
                          {d.boxes.length > 0 ? (
                            <span className="absolute right-0 bottom-0 bg-[#CCFF00] px-1 font-mono text-[9px] leading-3.5 text-black">
                              {d.boxes.length}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ol>
                  <button
                    type="button"
                    onClick={() => go(1)}
                    disabled={index === drafts.length - 1}
                    aria-label="Next photo"
                    className="flex size-8 shrink-0 items-center justify-center border border-black/15 outline-none hover:border-black focus-visible:ring-2 focus-visible:ring-black disabled:opacity-30 disabled:hover:border-black/15"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              ) : null}

              <BoxSelector
                key={draft.key}
                src={draft.photo.dataUrl}
                width={draft.photo.canvas.width}
                height={draft.photo.canvas.height}
                boxes={boxes}
                selectedId={selectedId}
                onChange={setBoxes}
                onSelect={setSelectedId}
                disabled={extracting}
              />

              {boxes.length > 0 ? (
                <ol
                  ref={notesRef}
                  aria-label="Notes for each box"
                  className="grid max-h-[9.5rem] auto-rows-max gap-2 overflow-y-auto overscroll-contain pr-1"
                >
                  {boxes.map((b, index) => {
                    const selected = b.id === selectedId;
                    return (
                      <li
                        key={b.id}
                        data-note-for={b.id}
                        className={`flex items-start gap-2 border p-2 ${selected ? "border-black" : "border-black/10"}`}
                      >
                        <span
                          className={`mt-1 inline-flex h-5 min-w-5 items-center justify-center px-1 font-mono text-[10px] font-medium ${selected ? "bg-[#CCFF00]" : "bg-black/8"}`}
                        >
                          {index + 1}
                        </span>
                        <textarea
                          rows={2}
                          maxLength={NOTE_MAX}
                          disabled={extracting}
                          value={notes[b.id] ?? ""}
                          onFocus={() => setSelectedId(b.id)}
                          onChange={(e) => {
                            const value = e.target.value;
                            patchDraft((d) => ({ notes: { ...d.notes, [b.id]: value } }));
                          }}
                          aria-label={`Note for box ${index + 1} (optional)`}
                          placeholder={
                            isWholePhoto(b)
                              ? "Optional note: what in the whole photo you're after"
                              : "Optional note: what you want from this box, e.g. “the woven texture, not the frame”"
                          }
                          className="min-h-10 flex-1 resize-none bg-transparent font-mono text-[11px] leading-relaxed outline-none placeholder:text-black/35 disabled:opacity-60"
                        />
                        <button
                          type="button"
                          disabled={extracting}
                          onClick={() => removeBox(b.id)}
                          aria-label={`Remove box ${index + 1}`}
                          className="mt-0.5 p-1 text-black/45 hover:text-black disabled:opacity-40"
                        >
                          <X className="size-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ol>
              ) : null}

              <dl className="grid gap-1 font-mono text-[11px] text-black/60">
                <div className="flex gap-2">
                  <dt className="w-16 shrink-0 text-black/40">Location</dt>
                  <dd>
                    {draft.facts.location
                      ? formatCoordinates(draft.facts.location)
                      : "No GPS position in this file"}
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-16 shrink-0 text-black/40">Taken</dt>
                  <dd>
                    {draft.facts.capturedAt
                      ? formatCapturedAt(draft.facts.capturedAt)
                      : "No capture date in this file"}
                  </dd>
                </div>
              </dl>

              {/* One line and a sentence: the dialog is already tall with a photo and its notes. */}
              <div
                role="radiogroup"
                aria-label="Analysis"
                className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono text-[11px]"
              >
                <span className="text-[10px] tracking-[0.14em] text-black/45 uppercase">
                  Analysis
                </span>
                {ANALYSES.map((option) => (
                  <label
                    key={option.value}
                    className={`cursor-pointer underline-offset-4 transition-colors has-focus-visible:underline has-disabled:cursor-default has-disabled:opacity-60 ${
                      analysis === option.value
                        ? "text-black underline"
                        : "text-black/45 hover:text-black"
                    }`}
                  >
                    <input
                      type="radio"
                      name="analysis"
                      value={option.value}
                      checked={analysis === option.value}
                      disabled={extracting}
                      onChange={() => setAnalysis(option.value)}
                      className="sr-only"
                    />
                    {option.title}
                  </label>
                ))}
                <span className="basis-full text-[10px] leading-4 text-black/55">
                  {ANALYSES.find((option) => option.value === analysis)?.text}
                  {analysis === "deep" && several ? (
                    <span> Codex studies the latest box of each photo, 3 at a time; the rest can be started from their pages.</span>
                  ) : analysis === "deep" && boxes.length > 1 ? (
                    <span> Codex studies the latest box only: box {boxes.length}.</span>
                  ) : null}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <LimeCta
                  onClick={() => void handleExtract()}
                  disabled={totalBoxes === 0 || extracting}
                >
                  {extracting
                    ? progress && progress.of > 1
                      ? `Extracting ${progress.at} of ${progress.of}…`
                      : "Extracting…"
                    : boxedPhotos > 1
                      ? `Extract ${totalBoxes} from ${boxedPhotos} photos`
                      : totalBoxes > 1
                        ? `Extract ${totalBoxes}`
                        : "Extract"}
                </LimeCta>
                <button
                  type="button"
                  disabled={extracting || boxes.some(isWholePhoto)}
                  onClick={addWholePhoto}
                  className="font-mono text-[11px] underline underline-offset-4 disabled:opacity-40"
                >
                  Use whole photo
                </button>
                <button
                  type="button"
                  disabled={extracting || busy === "reading" || drafts.length >= MAX_PHOTOS}
                  onClick={() => inputRef.current?.click()}
                  className="font-mono text-[11px] underline underline-offset-4 disabled:opacity-40"
                >
                  {busy === "reading" ? "Reading…" : "Add photos"}
                </button>
                <button
                  type="button"
                  disabled={extracting}
                  onClick={() => {
                    if (several) return removeDraft();
                    reset();
                    inputRef.current?.click();
                  }}
                  className="font-mono text-[11px] underline underline-offset-4 disabled:opacity-40"
                >
                  {several ? "Remove this photo" : "Choose another"}
                </button>
                {totalBoxes === 0 ? (
                  <span className="font-mono text-[11px] text-black/45">
                    Draw a box to continue.
                  </span>
                ) : several && boxedPhotos < drafts.length ? (
                  <span className="font-mono text-[11px] text-black/45">
                    Photos without a box stay here.
                  </span>
                ) : null}
              </div>
            </>
          ) : (
            <button
              type="button"
              disabled={busy === "reading"}
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFiles(e.dataTransfer.files);
              }}
              className="flex h-40 w-full flex-col items-center justify-center gap-2 border border-dashed border-black/25 bg-[#f6f6f6] text-sm transition-colors hover:bg-[#efefef] disabled:opacity-60"
            >
              {busy === "reading" ? (
                <span className="font-mono text-xs tracking-wide">
                  Reading photos…
                </span>
              ) : (
                <>
                  {/* Touch screens have nothing to drop from. */}
                  <span className="pointer-coarse:hidden">Drop or choose images</span>
                  <span className="hidden pointer-coarse:inline">Take or choose photos</span>
                  <span className="font-mono text-[10px] text-black/45">
                    JPG · PNG · WEBP · up to {MAX_PHOTOS} at once
                  </span>
                </>
              )}
            </button>
          )}

          {error ? (
            <p className="font-mono text-xs text-red-600" role="alert">
              {error}
            </p>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
