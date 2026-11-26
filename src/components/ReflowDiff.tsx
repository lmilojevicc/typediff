import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { useBackdropClose } from "../lib/useBackdropClose";
import {
  compareReflow,
  measureReflow,
  splitWords,
  type ReflowResult,
} from "../lib/reflow";
import { usePresence } from "../lib/usePresence";
import type { FontEntry } from "../types";
import { CloseIcon } from "./Icons";

interface ReflowDiffProps {
  open: boolean;
  onClose: () => void;
  fonts: FontEntry[];
  weight: number;
  italic: boolean;
  trackingEm: number;
  initialText: string;
}

interface Measured {
  font: FontEntry;
  result: ReflowResult;
}

export function ReflowDiff({
  open,
  onClose,
  fonts,
  weight,
  italic,
  trackingEm,
  initialText,
}: ReflowDiffProps): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const presence = usePresence(open, 170);

  const [measure, setMeasure] = useState(480);
  const [sizePx, setSizePx] = useState(16);
  const [lineHeight, setLineHeight] = useState(1.5);
  const [text, setText] = useState(initialText);
  const [measured, setMeasured] = useState<Measured[]>([]);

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
    const root = probeRef.current;
    if (!root) return undefined;

    let cancelled = false;
    const run = (): void => {
      if (cancelled) return undefined;
      const next: Measured[] = [];
      for (const font of fonts) {
        const container = root.querySelector<HTMLElement>(
          `[data-probe="${CSS.escape(font.id)}"]`,
        );
        if (!container) continue;
        next.push({ font, result: measureReflow(font.id, container, measure) });
      }
      setMeasured(next);
    };

    void document.fonts.ready.then(() => {
      // One frame so freshly loaded faces are laid out before rectangles are read.
      requestAnimationFrame(run);
    });
    return () => {
      cancelled = true;
    };
  }, [
    open,
    fonts,
    text,
    measure,
    sizePx,
    lineHeight,
    trackingEm,
    weight,
    italic,
  ]);

  const words = splitWords(text);
  const reference = measured[0]?.result ?? null;
  const maxLines = measured.reduce(
    (max, entry) => Math.max(max, entry.result.lineCount),
    0,
  );

  useBackdropClose(dialogRef, onClose);

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog reflow-dialog"
      aria-labelledby="reflow-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {presence.mounted && (
        <div className="modal-panel">
          <div className="modal-header">
            <div>
              <h2 id="reflow-dialog-title" className="modal-title">
                Paragraph reflow
              </h2>
              <p className="modal-subtitle">
                Same text, same measure, same leading — compared by where the
                browser actually breaks each line.
              </p>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Close reflow comparison"
              onClick={onClose}
            >
              <CloseIcon size={18} />
            </button>
          </div>

          <div className="modal-body">
            <div className="reflow-controls">
              <label className="control-cell">
                <span>Measure (px)</span>
                <input
                  type="number"
                  min={80}
                  max={2000}
                  value={measure}
                  onInput={(e) => {
                    const value = Number((e.target as HTMLInputElement).value);
                    if (Number.isFinite(value) && value > 0) setMeasure(value);
                  }}
                />
              </label>
              <label className="control-cell">
                <span>Size (px)</span>
                <input
                  type="number"
                  min={8}
                  max={72}
                  value={sizePx}
                  onInput={(e) => {
                    const value = Number((e.target as HTMLInputElement).value);
                    if (Number.isFinite(value) && value > 0) setSizePx(value);
                  }}
                />
              </label>
              <label className="control-cell">
                <span>Leading</span>
                <input
                  type="number"
                  min={1}
                  max={2.4}
                  step={0.05}
                  value={lineHeight}
                  onInput={(e) => {
                    const value = Number((e.target as HTMLInputElement).value);
                    if (Number.isFinite(value) && value > 0) {
                      setLineHeight(value);
                    }
                  }}
                />
              </label>
            </div>

            <label className="field-block">
              <span className="field-block__label">Paragraph</span>
              <textarea
                className="text-input textarea-input"
                rows={3}
                value={text}
                onInput={(e) =>
                  setText((e.target as HTMLTextAreaElement).value)
                }
              />
            </label>

            {measured.length === 0 ? (
              <p className="field-hint">
                Add fonts to the comparison to diff their line breaking.
              </p>
            ) : (
              <>
                <div className="reflow-summary">
                  {measured.map((entry) => {
                    const diff =
                      reference && entry.result !== reference
                        ? compareReflow(reference, entry.result)
                        : null;
                    return (
                      <span
                        key={entry.font.id}
                        className={`reflow-count ${diff && diff.divergence > 0 ? "has-diff" : ""}`}
                      >
                        <span className="reflow-count__name">
                          {entry.font.familyName}
                        </span>
                        <span className="tabular">
                          {entry.result.lineCount}{" "}
                          {entry.result.lineCount === 1 ? "line" : "lines"}
                        </span>
                        {diff && (
                          <span className="tabular">
                            {diff.divergence} break
                            {diff.divergence === 1 ? "" : "s"} differ
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>

                <div className="reflow-table-wrap">
                  <table className="reflow-table">
                    <caption className="sr-only">
                      Line-by-line word breaks per font, against the first font
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Line</th>
                        {measured.map((entry) => (
                          <th scope="col" key={entry.font.id}>
                            {entry.font.familyName}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: maxLines }, (_, lineIndex) => (
                        <tr key={lineIndex}>
                          <th scope="row" className="tabular">
                            {lineIndex + 1}
                          </th>
                          {measured.map((entry) => {
                            const line = entry.result.lines[lineIndex];
                            const refLine = reference?.lines[lineIndex];
                            const differs =
                              Boolean(line && refLine) &&
                              line.firstWord !== refLine.firstWord;
                            return (
                              <td
                                key={entry.font.id}
                                className={differs ? "is-diff" : ""}
                              >
                                {line ? line.firstWord : "—"}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <p className="field-hint">
                  Breaks are read from the browser’s own typesetting at{" "}
                  {measure}px wide, {sizePx}px / {lineHeight} leading. A break
                  that differs near the threshold is normal, not an error.
                </p>

                <div className="reflow-probe" aria-hidden="true">
                  <div ref={probeRef}>
                    {fonts.map((font) => (
                      <div
                        key={font.id}
                        data-probe={font.id}
                        style={{
                          width: `${measure}px`,
                          fontFamily: `"${font.cssFamily}", system-ui, sans-serif`,
                          fontSize: `${sizePx}px`,
                          fontWeight: weight,
                          fontStyle: italic ? "italic" : "normal",
                          lineHeight: String(lineHeight),
                          letterSpacing: `${trackingEm}em`,
                          hyphens: "manual",
                        }}
                      >
                        {words.map((word, index) => (
                          <span data-word={index} key={`${word}-${index}`}>
                            {word}{" "}
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
