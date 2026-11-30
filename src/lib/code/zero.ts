import type { FontEntry } from "../../types";
import type { CodeTags } from "../codeTags";

/**
 * What the app can say about a face's slashed-zero support. Nothing in the browser
 * queries OpenType features, and catalog files are Brotli-compressed WOFF2, so the
 * answer comes from metadata that already travelled with the font:
 *  - a "zero" entry in an uploaded file's parsed feature table, or in Fontshare's list;
 *  - programmingfonts.org's specimen tags, which record the zero the face draws by
 *    default (that zero cannot be toggled away, so the switch has nothing to do).
 */
export type ZeroState =
  /** The feature table lists `zero`. */
  | "feature"
  /** The face draws a slashed zero whatever the setting says. */
  | "already-slashed"
  | "already-dotted"
  /** A parsed feature table without `zero`: the toggle cannot do anything here. */
  | "absent"
  | "unknown";

export function zeroState(font: FontEntry, tags: CodeTags | undefined): ZeroState {
  if (tags?.zero === "slashed") return "already-slashed";
  if (tags?.zero === "dotted") return "already-dotted";
  const features = font.detectedFeatures;
  if (features?.includes("zero")) return "feature";
  // Only our own parse is exhaustive: Fontshare lists a selection, so a missing entry
  // there is not evidence of absence.
  if (font.source === "local" && features && features.length > 0) return "absent";
  return "unknown";
}

/** The sentence a pane shows while Slashed zero is on, or null when it adds nothing. */
export function zeroNote(
  font: FontEntry,
  tags: CodeTags | undefined,
): string | null {
  switch (zeroState(font, tags)) {
    case "already-slashed":
      return "This face draws a slashed zero by default.";
    case "already-dotted":
      return "This face draws a dotted zero by default.";
    case "absent":
      return "No zero feature in this file, so the switch changes nothing.";
    default:
      return null;
  }
}
