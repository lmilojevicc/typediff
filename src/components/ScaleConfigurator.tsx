import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { useBackdropClose } from "../lib/useBackdropClose";
import { DEFAULT_SCALE_SLOTS } from "../lib/defaults";
import { usePresence } from "../lib/usePresence";
import type { ScaleSlot } from "../types";
import { CloseIcon, PlusIcon } from "./Icons";
import { MOTION } from "../lib/motion";

interface ScaleConfiguratorProps {
  open: boolean;
  slots: ScaleSlot[];
  onChange: (next: ScaleSlot[]) => void;
  onClose: () => void;
}

const WEIGHT_CHOICES = [100, 200, 300, 400, 500, 600, 700, 800, 900];

export function ScaleConfigurator({
  open,
  slots,
  onChange,
  onClose,
}: ScaleConfiguratorProps): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const panelPresence = usePresence(open, MOTION.exitUnmount);
  const [draft, setDraft] = useState<ScaleSlot[]>(slots);

  useEffect(() => {
    if (open) {
      setDraft(slots);
    }
    // Reset the draft only when the dialog opens, so in-progress edits are kept.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (open && !dialog.open) {
      triggerRef.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
      triggerRef.current?.focus();
      triggerRef.current = null;
    }
  }, [open]);

  const updateSlot = (id: string, patch: Partial<ScaleSlot>): void => {
    setDraft((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeSlot = (id: string): void => {
    if (draft.length <= 1) return;
    setDraft((prev) => prev.filter((s) => s.id !== id));
  };

  const addSlot = (): void => {
    const nextIdx = draft.length + 1;
    setDraft([
      ...draft,
      {
        id: `custom-${Date.now()}`,
        label: `Row ${nextIdx}`,
        kind: "heading",
        sizePx: 20,
        weight: 400,
        lineHeight: 1.4,
        letterSpacingEm: 0,
        italic: false,
        text: "Custom scale row — pack my box with five dozen liquor jugs.",
      },
    ]);
  };

  useBackdropClose(dialogRef, onClose);

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog scale-dialog"
      aria-labelledby="scale-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {panelPresence.mounted && (
        <div className="modal-panel">
          <div className="modal-header">
            <div>
              <h2 id="scale-dialog-title" className="modal-title">
                Configure Scale &amp; Paragraphs
              </h2>
              <p className="modal-subtitle">
                Customize heading sizes, weights, line heights, tracking, and
                copy for each slot.
              </p>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Close scale configurator"
              onClick={onClose}
            >
              <CloseIcon size={18} />
            </button>
          </div>

          <div className="modal-body scale-config-list">
            {draft.map((slot) => (
              <div key={slot.id} className="scale-config-item">
                <div className="scale-config-item__top">
                  <input
                    type="text"
                    className="text-input text-input--compact"
                    aria-label="Slot label"
                    value={slot.label}
                    onInput={(e) =>
                      updateSlot(slot.id, {
                        label: (e.target as HTMLInputElement).value,
                      })
                    }
                  />
                  <select
                    className="select-control"
                    aria-label="Slot type"
                    value={slot.kind}
                    onChange={(e) =>
                      updateSlot(slot.id, {
                        kind: (e.target as HTMLSelectElement)
                          .value as ScaleSlot["kind"],
                      })
                    }
                  >
                    <option value="heading">Heading / Line</option>
                    <option value="ramp">All-Weights Ramp</option>
                    <option value="body">Paragraph</option>
                  </select>
                  {draft.length > 1 && (
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Remove ${slot.label}`}
                      onClick={() => removeSlot(slot.id)}
                    >
                      <CloseIcon size={14} />
                    </button>
                  )}
                </div>

                <div className="scale-config-controls">
                  <label className="control-cell">
                    <span>Size (px)</span>
                    <input
                      type="number"
                      min={10}
                      max={120}
                      value={slot.sizePx}
                      onInput={(e) =>
                        updateSlot(slot.id, {
                          sizePx: Math.max(
                            10,
                            Math.min(
                              120,
                              Number((e.target as HTMLInputElement).value) ||
                                16,
                            ),
                          ),
                        })
                      }
                    />
                  </label>

                  {slot.kind !== "ramp" && (
                    <label className="control-cell">
                      <span>Weight</span>
                      <select
                        className="select-control"
                        value={slot.weight}
                        onChange={(e) =>
                          updateSlot(slot.id, {
                            weight: Number(
                              (e.target as HTMLSelectElement).value,
                            ),
                          })
                        }
                      >
                        {WEIGHT_CHOICES.map((w) => (
                          <option key={w} value={w}>
                            {w}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className="control-cell">
                    <span>Line height</span>
                    <input
                      type="number"
                      min={0.8}
                      max={2.5}
                      step={0.05}
                      value={slot.lineHeight}
                      onInput={(e) =>
                        updateSlot(slot.id, {
                          lineHeight: Math.max(
                            0.8,
                            Math.min(
                              2.5,
                              Number((e.target as HTMLInputElement).value) ||
                                1.4,
                            ),
                          ),
                        })
                      }
                    />
                  </label>

                  <label className="control-cell">
                    <span>Tracking (em)</span>
                    <input
                      type="number"
                      min={-0.1}
                      max={0.3}
                      step={0.005}
                      value={slot.letterSpacingEm}
                      onInput={(e) =>
                        updateSlot(slot.id, {
                          letterSpacingEm:
                            Number((e.target as HTMLInputElement).value) || 0,
                        })
                      }
                    />
                  </label>

                  <label className="checkbox-inline">
                    <input
                      type="checkbox"
                      checked={slot.italic}
                      onChange={(e) =>
                        updateSlot(slot.id, {
                          italic: (e.target as HTMLInputElement).checked,
                        })
                      }
                    />
                    <span>Italic</span>
                  </label>
                </div>

                <textarea
                  className="text-input textarea-input"
                  aria-label={`${slot.label} sample text`}
                  rows={slot.kind === "body" ? 3 : 1}
                  value={slot.text}
                  onInput={(e) =>
                    updateSlot(slot.id, {
                      text: (e.target as HTMLTextAreaElement).value,
                    })
                  }
                />
              </div>
            ))}
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn--secondary btn--icon-left"
              onClick={addSlot}
            >
              <PlusIcon size={14} strokeWidth={2} />
              <span>Add slot</span>
            </button>
            <div className="modal-footer__actions">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() =>
                  onChange(DEFAULT_SCALE_SLOTS.map((s) => ({ ...s })))
                }
              >
                Reset default
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={onClose}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
