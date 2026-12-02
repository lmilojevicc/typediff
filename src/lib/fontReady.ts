import { quoteFamily } from "./family";
import type { FontEntry } from "../types";
import { loadRemoteFont } from "./fontLoader";

/**
 * Font delivery for long specimen lists.
 *
 * Three things made scrolling feel slow and "weird" once hundreds of cards were mounted:
 * every font injected its own <style> (one full-document style recalc each), every card
 * owned an IntersectionObserver that waited 100ms before starting a load only ~300px
 * ahead, and the sample was painted in the fallback face and then swapped. This module
 * batches stylesheet writes into one per frame, shares a single observer that starts
 * loading well ahead of the viewport, and reports when a face is actually usable so the
 * card can reveal the sample already set in its own face.
 */

export type FontReadyState = "loading" | "ready" | "failed";

/* One observer for every card. Roughly two screens of lead means a face has usually
   finished downloading before its card scrolls into view. */
const callbacks = new WeakMap<Element, () => void>();
let sharedObserver: IntersectionObserver | null = null;

function getObserver(): IntersectionObserver {
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const cb = callbacks.get(entry.target);
          sharedObserver?.unobserve(entry.target);
          callbacks.delete(entry.target);
          cb?.();
        }
      },
      { rootMargin: "1600px 0px" },
    );
  }
  return sharedObserver;
}

/** Calls `onNear` once, the first time `el` comes within ~2 screens of the viewport. */
export function whenNearViewport(el: Element, onNear: () => void): () => void {
  const observer = getObserver();
  callbacks.set(el, onNear);
  observer.observe(el);
  return () => {
    callbacks.delete(el);
    observer.unobserve(el);
  };
}

const readyFamilies = new Set<string>();
const failedFamilies = new Set<string>();
const READY_TIMEOUT_MS = 3500;
/* Loads still deciding what their card shows: the first reveal waits for these. */
const inFlight = new Set<Promise<FontReadyState>>();

/** Synchronous answer for a remount: a face that was ready once is shown immediately. */
export function knownFontState(font: FontEntry): FontReadyState {
  if (font.source === "local" || font.source === "system") return "ready";
  if (readyFamilies.has(font.cssFamily)) return "ready";
  if (failedFamilies.has(font.cssFamily)) return "failed";
  return "loading";
}

/**
 * Loads the family and resolves once the face that will render the sample is usable.
 * Slow networks still get text: after a short budget the sample is revealed in the
 * fallback and swaps in when the face arrives (font-display: swap).
 */
export async function ensureFontReady(
  font: FontEntry,
  weight: number,
  italic: boolean,
  /** Text to load glyphs for; a function is read after the family's CSS is known. */
  text: string | (() => string),
): Promise<FontReadyState> {
  const known = knownFontState(font);
  if (known !== "loading") return known;

  const attempt = (async (): Promise<FontReadyState> => {
    const spec = `${italic ? "italic " : ""}${weight} 1em ${quoteFamily(font.cssFamily)}`;
    try {
      await loadRemoteFont(font);
      const sample = typeof text === "function" ? text() : text;
      const faces = await document.fonts.load(spec, sample.slice(0, 120) || "Aa");
      const failed =
        faces.length > 0 && faces.every((face) => face.status === "error");
      return failed ? "failed" : "ready";
    } catch {
      return "failed";
    }
  })();

  const timeout = new Promise<FontReadyState>((resolve) => {
    window.setTimeout(() => resolve("ready"), READY_TIMEOUT_MS);
  });

  const race = Promise.race([attempt, timeout]);
  inFlight.add(race);
  void race.finally(() => inFlight.delete(race));
  const result = await race;
  // The race may have been won by the timeout; record the real outcome when it lands.
  void attempt.then((final) => {
    if (final === "failed") failedFamilies.add(font.cssFamily);
    else readyFamilies.add(font.cssFamily);
    // Ordinary successes stay quiet: every card is a listener.
    const retried = retrying.delete(font.cssFamily);
    if (final === "failed" || retried) notify(font.cssFamily);
  });
  return result;
}

/**
 * Resolves once no specimen is waiting on its face, including any that start while
 * waiting. Each load is capped by READY_TIMEOUT_MS, so this always settles.
 */
export async function whenFontsSettle(): Promise<void> {
  while (inFlight.size > 0) await Promise.allSettled(inFlight);
}

/* A failure can land long after the callers were answered, and a retry clears it from
   anywhere: whatever shows the badge listens here. */
const listeners = new Set<(cssFamily: string) => void>();
const retrying = new Set<string>();
const notify = (cssFamily: string): void => {
  for (const listener of listeners) listener(cssFamily);
};

export function subscribeFontState(
  listener: (cssFamily: string) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Forgets a failure and loads the family again. */
export function retryFont(
  font: FontEntry,
  weight: number,
  italic: boolean,
  text: string | (() => string),
): Promise<FontReadyState> {
  failedFamilies.delete(font.cssFamily);
  retrying.add(font.cssFamily);
  notify(font.cssFamily);
  return ensureFontReady(font, weight, italic, text);
}

export interface FaceSpec {
  weight: number;
  italic: boolean;
}

const faceSpec = (font: FontEntry, face: FaceSpec): string =>
  `${face.italic ? "italic " : ""}${face.weight} 1em ${quoteFamily(font.cssFamily)}`;

/**
 * Every face a specimen uses is drawable. The family being "ready" only means one face
 * loaded: a row setting H1 bold and body regular still reflowed when the second arrived.
 */
export function facesLoaded(font: FontEntry, faces: FaceSpec[]): boolean {
  if (font.source === "local" || font.source === "system") return true;
  // check() answers true for a family whose CSS is not registered yet, so ask first.
  if (knownFontState(font) !== "ready") return false;
  return faces.every((face) => document.fonts.check(faceSpec(font, face), "Aa"));
}

/** Loads every face in `faces`, capped like ensureFontReady so a slow one cannot block. */
export async function ensureFacesReady(
  font: FontEntry,
  faces: FaceSpec[],
  text: string,
): Promise<FontReadyState> {
  const first = faces[0] ?? { weight: 400, italic: false };
  const state = await ensureFontReady(font, first.weight, first.italic, text);
  if (state === "failed" || font.source === "local" || font.source === "system") {
    return state;
  }
  const sample = text.slice(0, 120) || "Aa";
  const all = Promise.all(
    faces.map((face) => document.fonts.load(faceSpec(font, face), sample)),
  ).then(() => "ready" as const, () => "ready" as const);
  const cap = new Promise<FontReadyState>((resolve) => {
    window.setTimeout(() => resolve("ready"), READY_TIMEOUT_MS);
  });
  return Promise.race([all, cap]);
}
