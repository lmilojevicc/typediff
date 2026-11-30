import { quoteFamily } from "../lib/family";
import type { JSX } from "preact";
import { pickClosestWeight } from "../lib/bunny";
import type { FontEntry, ScaleSlot } from "../types";
import { SampleField } from "./SampleField";
import { SlotLabel } from "./SlotSettings";
import { SpecimenSkeleton } from "./SpecimenSkeleton";

interface SlotHandlers {
  /** Absent on read-only surfaces (the preview card in the comparison). */
  onSlotChange?: (slotId: string, patch: Partial<ScaleSlot>) => void;
}

interface ScalePreviewProps extends SlotHandlers {
  font: FontEntry;
  slots: ScaleSlot[];
  overrideItalic?: boolean;
  compact?: boolean;
  /** The face is still loading: show shimmer placeholders, not fallback glyphs. */
  loading?: boolean;
  /** Print every slot given, numerals and glyphs too: the caller already chose them. */
  includeExtras?: boolean;
  /** Slots switched off but still collapsing out. */
  exitingIds?: ReadonlySet<string>;
}

export function pickSampleWeights(weights: number[], maxCount: number): number[] {
  if (weights.length <= maxCount) return weights;
  const picked = new Set<number>([weights[0], weights[weights.length - 1]]);
  if (weights.includes(400)) picked.add(400);
  if (weights.includes(700)) picked.add(700);
  for (let i = 0; i < weights.length && picked.size < maxCount; i++) {
    const idx = Math.round((i * (weights.length - 1)) / (maxCount - 1));
    picked.add(weights[idx]);
  }
  return Array.from(picked).toSorted((a, b) => a - b);
}

type SlotTextStyle = {
  fontFamily: string;
  fontSize: string;
  lineHeight: string;
  letterSpacing: string;
  fontStyle: string;
};

/** Family, size, spacing and italic for one slot in one font; weight is left to the
    caller (a ramp sets several). Shared with the table so both resolve alike. */
export function slotTextStyle(
  font: FontEntry,
  slot: ScaleSlot,
  overrideItalic?: boolean,
): SlotTextStyle {
  const canItalic = font.styles.includes("italic");
  const useItalic = (overrideItalic ?? slot.italic) && canItalic;
  return {
    fontFamily: `${quoteFamily(font.cssFamily)}, system-ui, sans-serif`,
    fontSize: `${slot.sizePx}px`,
    lineHeight: String(slot.lineHeight),
    letterSpacing: `${slot.letterSpacingEm}em`,
    fontStyle: useItalic ? "italic" : "normal",
  };
}

interface ScaleSlotSpecimenProps extends SlotHandlers {
  font: FontEntry;
  slot: ScaleSlot;
  overrideItalic?: boolean;
  compact?: boolean;
  /** The style's label row; the by-style layout prints it once per section instead. */
  showLabel?: boolean;
  loading?: boolean;
  /** Switched off and collapsing out. */
  exiting?: boolean;
}

/** One text style set in one font: the unit every comparison layout is built from.
    The sample is editable in place and shared: typing here retypes the role in every
    font and every layout, which is the whole point of comparing. */
export function ScaleSlotSpecimen({
  font,
  slot,
  overrideItalic,
  compact = false,
  showLabel = true,
  loading = false,
  exiting = false,
  onSlotChange,
}: ScaleSlotSpecimenProps): JSX.Element {
  const base = slotTextStyle(font, slot, overrideItalic);
  const editable = Boolean(onSlotChange);
  // Keyed by role, so a toggled-on role grows in every column at once while a column
  // that joins later does not.
  const presence = { "data-presence-key": slot.id };

  if (slot.kind === "ramp") {
    const displayWeights = compact
      ? pickSampleWeights(font.weights, 6)
      : font.weights;
    return (
      <div
        className={`scale-slot scale-slot--ramp ${exiting ? "is-exiting" : ""}`}
        {...presence}
      >
        <div className="scale-slot__meta">
          {showLabel && (
            <SlotLabel
              slot={slot}
              meta={`${slot.sizePx}px · ${font.weights.length} ${
                font.weights.length === 1 ? "weight" : "weights"
              }`}
              onChange={(patch) => onSlotChange?.(slot.id, patch)}
            />
          )}
        </div>
        <div
          className={`scale-slot__body ${loading ? "is-loading" : ""}`}
          aria-busy={loading || undefined}
        >
          <div className="weight-ramp-list">
            {displayWeights.map((w) => (
              <div className="weight-ramp-row" key={w}>
                <span className="weight-ramp-row__num tabular">{w}</span>
                <span
                  className="weight-ramp-row__text"
                  style={{ ...base, fontWeight: w }}
                >
                  {slot.text}
                </span>
              </div>
            ))}
          </div>
          {loading && (
            <SpecimenSkeleton
              sizePx={slot.sizePx}
              lines={displayWeights.length}
            />
          )}
        </div>
      </div>
    );
  }

  const actualWeight = pickClosestWeight(font.weights, slot.weight);
  const snapped = actualWeight !== slot.weight;
  return (
    <div
      className={`scale-slot scale-slot--${slot.kind} ${exiting ? "is-exiting" : ""}`}
      {...presence}
    >
      <div className="scale-slot__meta">
        {showLabel && (
          <SlotLabel
            slot={slot}
            meta={`${slot.sizePx}px · ${
              snapped ? `${slot.weight}→${actualWeight}` : actualWeight
            } · lh ${slot.lineHeight}`}
            onChange={(patch) => onSlotChange?.(slot.id, patch)}
          />
        )}
      </div>
      <div
        className={`scale-slot__body ${loading ? "is-loading" : ""}`}
        aria-busy={loading || undefined}
      >
        <SampleField
          className={`scale-slot__text scale-slot__text--${slot.kind}`}
          value={slot.text}
          onInput={(text) => onSlotChange?.(slot.id, { text })}
          label={`${slot.label} sample text, shown in ${font.familyName}`}
          placeholder="Type to set the sample…"
          readOnly={!editable}
          style={{ ...base, fontWeight: actualWeight }}
        />
        {loading && (
          <SpecimenSkeleton
            sizePx={slot.sizePx}
            lines={slot.kind === "body" ? 2 : 1}
          />
        )}
      </div>
    </div>
  );
}

export function ScalePreview({
  font,
  slots,
  overrideItalic,
  compact = false,
  loading = false,
  includeExtras = false,
  exitingIds,
  onSlotChange,
}: ScalePreviewProps): JSX.Element {
  return (
    <div className="scale-preview">
      {slots
        .filter((slot) => includeExtras || !slot.listOnly)
        .map((slot) => (
          <ScaleSlotSpecimen
            key={slot.id}
            font={font}
            slot={slot}
            overrideItalic={overrideItalic}
            compact={compact}
            loading={loading}
            exiting={exitingIds?.has(slot.id)}
            onSlotChange={onSlotChange}
          />
        ))}
    </div>
  );
}
