import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { defaultSlotText } from "../lib/defaults";
import type { ScaleSlot } from "../types";
import { SlidersIcon } from "./Icons";

interface SlotLabelProps {
  slot: ScaleSlot;
  onChange: (patch: Partial<ScaleSlot>) => void;
  /** Print the role's name; the By Style layout names the whole section instead. */
  showName?: boolean;
  /** Overrides the measured meta line (a substituted weight, a font's weight count). */
  meta?: string;
  className?: string;
}

/**
 * A specimen's label doubles as its settings button: size, weight, line height,
 * tracking and italic for this role, in every font. The panel is not a dialog — it is a
 * popover anchored to the label, so the specimen it changes stays in view.
 */
export function SlotLabel({
  slot,
  onChange,
  showName = true,
  meta,
  className,
}: SlotLabelProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e: PointerEvent): void => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      btnRef.current?.focus();
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  const slider = (
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    display: string,
    patch: (next: number) => Partial<ScaleSlot>,
  ): JSX.Element => (
    <label className="slot-settings__field">
      <span className="slot-settings__name">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onInput={(e) => {
          const parsed = Number((e.target as HTMLInputElement).value);
          if (Number.isFinite(parsed)) onChange(patch(parsed));
        }}
      />
      <output className="tabular">{display}</output>
    </label>
  );

  return (
    <div ref={wrapRef} className={`slot-label ${className ?? ""}`}>
      <button
        ref={btnRef}
        type="button"
        className="slot-label__btn"
        aria-expanded={open}
        aria-haspopup="true"
        title={`Size, weight and text for ${slot.label}`}
        onClick={() => setOpen((v) => !v)}
      >
        {showName && <span className="slot-label__name">{slot.label}</span>}
        <span className="slot-label__meta tabular">
          {meta ?? `${slot.sizePx}px · ${slot.kind === "ramp" ? "all" : slot.weight}`}
        </span>
        <SlidersIcon size={11} className="slot-label__icon" />
      </button>

      {open && (
        <fieldset
          className="slot-settings"
          aria-label={`${slot.label} specimen settings`}
        >
          <legend className="sr-only">{slot.label} specimen settings</legend>
          {slider("Size", slot.sizePx, 10, 160, 1, `${slot.sizePx}px`, (sizePx) => ({
            sizePx,
          }))}
          {slot.kind !== "ramp" &&
            slider(
              "Weight",
              slot.weight,
              100,
              900,
              100,
              String(slot.weight),
              (weight) => ({ weight }),
            )}
          {slider(
            "Line height",
            slot.lineHeight,
            0.8,
            2.5,
            0.05,
            slot.lineHeight.toFixed(2),
            (lineHeight) => ({ lineHeight }),
          )}
          {slider(
            "Tracking",
            slot.letterSpacingEm,
            -0.1,
            0.3,
            0.005,
            `${slot.letterSpacingEm.toFixed(3)}em`,
            (letterSpacingEm) => ({ letterSpacingEm }),
          )}
          {slot.kind === "ramp" && (
            <label className="slot-settings__field">
              <span className="slot-settings__name">Ramp text</span>
              <input
                type="text"
                className="text-input text-input--compact"
                value={slot.text}
                onInput={(e) =>
                  onChange({ text: (e.target as HTMLInputElement).value })
                }
              />
            </label>
          )}
          <div className="slot-settings__actions">
            {slot.kind !== "ramp" && (
              <label className="checkbox-inline">
                <input
                  type="checkbox"
                  checked={slot.italic}
                  onChange={(e) =>
                    onChange({
                      italic: (e.target as HTMLInputElement).checked,
                    })
                  }
                />
                <span>Italic</span>
              </label>
            )}
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => onChange({ text: defaultSlotText(slot.id) })}
            >
              Reset text
            </button>
          </div>
        </fieldset>
      )}
    </div>
  );
}
