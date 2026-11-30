import type { JSX } from "preact";
import { useMemo, useState } from "preact/hooks";
import type { ScaleSlot } from "../types";
import { ChevronIcon } from "./Icons";

/**
 * Which text styles the comparison shows. One choice for List, Columns and By Style:
 * switching layout keeps the same specimens on screen.
 */

// Kept from when only List had these toggles, so a saved choice carries over.
const SHOWN_KEY = "typediff:table-columns-v1";
const SHOW_ID = "compare-show-slots";

/* Saved ids are "slot:<id>"; the numeral and glyph roles once used another prefix. */
const LEGACY_IDS: Record<string, string> = {
  "extra:numerals": "numerals",
  "extra:glyphs": "glyphs",
};

function readShown(): string[] | null {
  try {
    const raw = localStorage.getItem(SHOWN_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.every((v) => typeof v === "string")) {
      return parsed.map((id: string) => LEGACY_IDS[id] ?? id.replace(/^slot:/, ""));
    }
  } catch {
    // ignore
  }
  return null;
}

/** The scale itself, without the extra specimens (numerals, glyphs). */
const defaultShown = (slots: ScaleSlot[]): ScaleSlot[] =>
  slots.filter((slot) => !slot.listOnly);

export interface ShownSlots {
  shown: ScaleSlot[];
  toggle: (slotId: string) => void;
}

export function useShownSlots(slots: ScaleSlot[]): ShownSlots {
  const [saved, setSaved] = useState<string[] | null>(readShown);
  // A saved id can name a slot since removed from the scale; never show nothing.
  const shown = useMemo(() => {
    if (saved) {
      const wanted = new Set(saved);
      const picked = slots.filter((slot) => wanted.has(slot.id));
      if (picked.length > 0) return picked;
    }
    return defaultShown(slots);
  }, [slots, saved]);
  const toggle = (slotId: string): void => {
    const current = new Set(shown.map((slot) => slot.id));
    if (current.has(slotId)) current.delete(slotId);
    else current.add(slotId);
    if (current.size === 0) return;
    const next = slots.map((slot) => slot.id).filter((id) => current.has(id));
    setSaved(next);
    try {
      localStorage.setItem(SHOWN_KEY, JSON.stringify(next.map((id) => `slot:${id}`)));
    } catch {
      // ignore
    }
  };
  return { shown, toggle };
}

interface ShowTogglesProps {
  slots: ScaleSlot[];
  shown: ScaleSlot[];
  onToggle: (slotId: string) => void;
}

export function ShowToggles({ slots, shown, onToggle }: ShowTogglesProps): JSX.Element {
  // A phone only: the chip row is two rows of chrome above the first specimen. A single
  // <select> cannot say "which of these five are on", so the chips fold behind one
  // button shaped like the other compact controls instead.
  const [open, setOpen] = useState(false);
  return (
    <div className="show-toggles">
      <button
        type="button"
        className="show-toggles__toggle"
        aria-expanded={open}
        aria-controls={SHOW_ID}
        onClick={() => setOpen((prev) => !prev)}
      >
        <ChevronIcon size={12} className="show-toggles__chevron" />
        <span>Show</span>
        <span className="tabular">
          {shown.length}/{slots.length}
        </span>
      </button>
      <fieldset
        id={SHOW_ID}
        className="font-table-bar__columns"
        data-open={open || undefined}
      >
        <legend className="font-table-bar__legend">Show</legend>
        {slots.map((slot) => {
          const on = shown.some((s) => s.id === slot.id);
          return (
            <button
              key={slot.id}
              type="button"
              className={`mini-toggle ${on ? "is-active" : ""}`}
              aria-pressed={on}
              disabled={on && shown.length === 1}
              onClick={() => onToggle(slot.id)}
            >
              {slot.label}
            </button>
          );
        })}
      </fieldset>
    </div>
  );
}
