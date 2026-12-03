import type { ScaleSlot, SpecimenSettings } from "../types";

export const DEFAULT_SCALE_SLOTS: ScaleSlot[] = [
  {
    id: "h1",
    label: "H1 Display",
    kind: "heading",
    sizePx: 44,
    weight: 700,
    lineHeight: 1.1,
    letterSpacingEm: -0.02,
    italic: false,
    text: "Proportion, rhythm, and contrast at display scale.",
  },
  {
    id: "h2",
    label: "H2 Section",
    kind: "heading",
    sizePx: 28,
    weight: 600,
    lineHeight: 1.2,
    letterSpacingEm: -0.015,
    italic: false,
    text: "Subordinate headings hold clear hierarchy without crowding.",
  },
  {
    id: "h3",
    label: "H3 Subhead",
    kind: "heading",
    sizePx: 20,
    weight: 500,
    lineHeight: 1.3,
    letterSpacingEm: -0.01,
    italic: false,
    text: "Weights and aperture balance across interface sizes",
  },
  {
    id: "body",
    label: "Body Paragraph",
    kind: "body",
    sizePx: 16,
    weight: 400,
    lineHeight: 1.6,
    letterSpacingEm: 0,
    italic: false,
    text: "Good typography disappears when it works and distracts when it fails. Comparing multiple typefaces side by side at real reading sizes makes differences in x-height, stroke contrast, open counters, and line density immediately visible across long-form copy.",
  },
  {
    id: "ramp",
    label: "Weight Ramp",
    kind: "ramp",
    sizePx: 18,
    weight: 400,
    lineHeight: 1.4,
    letterSpacingEm: 0,
    italic: false,
    text: "Sphinx of black quartz, judge my vow — 1234567890",
  },
  {
    id: "numerals",
    label: "Numerals",
    kind: "heading",
    sizePx: 28,
    weight: 400,
    lineHeight: 1.2,
    letterSpacingEm: 0,
    italic: false,
    text: "0123456789 ½ % $ € #",
    listOnly: true,
  },
  {
    id: "glyphs",
    label: "Glyphs",
    kind: "heading",
    sizePx: 32,
    weight: 400,
    lineHeight: 1.2,
    letterSpacingEm: 0,
    italic: false,
    // Pairs that tell faces apart: single/double-storey a g, R leg, Q tail, 1 l I, 0 O.
    text: "a g R Q & 1 l I 0 O ? !",
    listOnly: true,
  },
];

/** The shipped copy for a role, so a specimen's text can be reset to it. */
/* A phone sets display type smaller: a 44px H1 broke words mid-line at 320px. */
export const PHONE_SLOT_PX: Record<string, number> = { h1: 32, h2: 24 };

const isPhoneViewport = (): boolean =>
  typeof window !== "undefined" && window.matchMedia("(max-width: 40em)").matches;

/** A role's shipped size, weight, line height, tracking and italic (phone sizes on a phone). */
export function defaultSlotStyle(
  slotId: string,
): Pick<ScaleSlot, "sizePx" | "weight" | "lineHeight" | "letterSpacingEm" | "italic"> | null {
  const slot = DEFAULT_SCALE_SLOTS.find((s) => s.id === slotId);
  if (!slot) return null;
  const phonePx = isPhoneViewport() ? PHONE_SLOT_PX[slot.id] : undefined;
  return {
    sizePx: phonePx ?? slot.sizePx,
    weight: slot.weight,
    lineHeight: slot.lineHeight,
    letterSpacingEm: slot.letterSpacingEm,
    italic: slot.italic,
  };
}

export function defaultSlotText(slotId: string): string {
  return DEFAULT_SCALE_SLOTS.find((slot) => slot.id === slotId)?.text ?? "";
}

/** The one line every surface typesets, until the operator replaces it. */
export const DEFAULT_SAMPLE_TEXT =
  "The quick brown fox jumps over the lazy dog.";

export const DEFAULT_SPECIMEN_SETTINGS: SpecimenSettings = {
  fontSizePx: 44,
  lineHeight: 1.15,
  letterSpacingEm: -0.01,
  weight: 400,
  italic: false,
};

export const CATEGORY_OPTIONS: Array<{
  id: "all" | "sans-serif" | "serif" | "monospace" | "display" | "handwriting";
  label: string;
}> = [
  { id: "all", label: "All Categories" },
  { id: "sans-serif", label: "Sans Serif" },
  { id: "serif", label: "Serif" },
  { id: "monospace", label: "Mono" },
  { id: "display", label: "Display" },
  { id: "handwriting", label: "Handwriting" },
];

/** A category as every label in the app writes it: "Sans Serif", never "sans-serif". */
export function categoryLabel(category: string): string {
  return CATEGORY_OPTIONS.find((c) => c.id === category)?.label ?? category;
}
