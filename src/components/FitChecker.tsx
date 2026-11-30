import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { useBackdropClose } from "../lib/useBackdropClose";
import { DEFAULT_SAMPLE_TEXT } from "../lib/defaults";
import { fitToWidth, charsPerLine, type FitResult } from "../lib/fit";
import { usePresence } from "../lib/usePresence";
import type { FontEntry } from "../types";
import { CloseIcon } from "./Icons";
import { MOTION } from "../lib/motion";

interface FitCheckerProps {
  open: boolean;
  onClose: () => void;
  fonts: FontEntry[];
  weight: number;
  italic: boolean;
  trackingEm: number;
  initialText: string;
}

export function FitChecker({
  open,
  onClose,
  fonts,
  weight,
  italic,
  trackingEm,
  initialText,
}: FitCheckerProps): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const presence = usePresence(open, MOTION.exitUnmount);
  const [targetWidth, setTargetWidth] = useState(640);
  const [text, setText] = useState(initialText);
  const [results, setResults] = useState<FitResult[]>([]);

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

  useEffect(() => {
    if (open) setText(initialText);
  }, [open, initialText]);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (cancelled) return undefined;
      setResults(
        fitToWidth(
          fonts.map((font) => ({
            font,
            text: text || DEFAULT_SAMPLE_TEXT,
            weight,
            italic,
            trackingEm,
          })),
          targetWidth,
        ),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [open, fonts, text, weight, italic, trackingEm, targetWidth]);

  useBackdropClose(dialogRef, onClose);

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog fit-dialog"
      aria-labelledby="fit-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {presence.mounted && (
        <div className="modal-panel">
          <div className="modal-header">
            <div>
              <h2 id="fit-dialog-title" className="modal-title">
                Text fit
              </h2>
              <p className="modal-subtitle">
                Largest size that keeps the line inside the target width, at the
                current weight and tracking.
              </p>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Close text fit"
              onClick={onClose}
            >
              <CloseIcon size={18} />
            </button>
          </div>

          <div className="modal-body">
            <div className="fit-controls">
              <label className="control-cell">
                <span>Target width (px)</span>
                <input
                  type="number"
                  min={40}
                  max={4000}
                  value={targetWidth}
                  onInput={(e) => {
                    const value = Number((e.target as HTMLInputElement).value);
                    if (Number.isFinite(value) && value > 0)
                      setTargetWidth(value);
                  }}
                />
              </label>
              <label className="control-cell control-cell--grow">
                <span>Sample text</span>
                <textarea
                  className="text-input textarea-input fit-text"
                  rows={3}
                  value={text}
                  spellcheck={false}
                  onInput={(e) =>
                    setText((e.target as HTMLTextAreaElement).value)
                  }
                />
              </label>
            </div>

            {results.length === 0 ? (
              <p className="field-hint">
                Add fonts to the comparison or widen the target to see results.
              </p>
            ) : (
              <table className="fit-table">
                <caption className="sr-only">
                  Fitted font sizes for the sample text
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Font</th>
                    <th scope="col">Max size</th>
                    <th scope="col">Characters per line at 16px</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((result) => {
                    const font = fonts.find((f) => f.id === result.fontId);
                    return (
                      <tr key={result.fontId}>
                        <th scope="row">{result.familyName}</th>
                        <td className="tabular">{result.sizePx}px</td>
                        <td className="tabular">
                          {font
                            ? charsPerLine(
                                font,
                                weight,
                                italic,
                                16,
                                targetWidth,
                              )
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            <p className="field-hint">
              Single-line solve (width is linear in size). Recheck in your own
              layout before shipping: hinting can shift a break by ±0.5px.
            </p>
          </div>
        </div>
      )}
    </dialog>
  );
}
