import type { JSX } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { pickClosestWeight } from "../lib/bunny";
import {
  getCachedMetrics,
  measureFontMetrics,
  metricsKeyForFont,
  percentDelta,
  type FontMetrics,
} from "../lib/metrics";
import { useBackdropClose } from "../lib/useBackdropClose";
import { useFontsReady } from "../lib/useFontsReady";
import { usePresence } from "../lib/usePresence";
import type { CompareColumnOverride, FontEntry } from "../types";
import { CloseIcon } from "./Icons";
import { MOTION } from "../lib/motion";

interface MetricsDialogProps {
  open: boolean;
  onClose: () => void;
  fonts: FontEntry[];
  overrides: Record<string, CompareColumnOverride>;
  specimenWeight: number;
  specimenItalic: boolean;
}

interface Row {
  font: FontEntry;
  metrics: FontMetrics | null;
}

const METRIC_ROWS: Array<{ key: keyof FontMetrics; label: string }> = [
  { key: "xHeight", label: "x-height" },
  { key: "capHeight", label: "cap height" },
  { key: "ascender", label: "ascender" },
  { key: "descender", label: "descender" },
  { key: "avgWidth", label: "avg width" },
  { key: "advanceN", label: "n advance" },
  { key: "advanceSpace", label: "space" },
  { key: "lineAscent", label: "line ascent" },
  { key: "lineDescent", label: "line descent" },
];

/**
 * Metrics live in a dialog rather than above the columns: anything inserted into the
 * column flow shifts the layout that drag hit-testing depends on.
 */
export function MetricsDialog({
  open,
  onClose,
  fonts,
  overrides,
  specimenWeight,
  specimenItalic,
}: MetricsDialogProps): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const presence = usePresence(open, MOTION.exitUnmount);
  const [rows, setRows] = useState<Row[]>([]);
  const fontsReady = useFontsReady();

  const requests = useMemo(
    () =>
      fonts.map((font) => {
        const override = overrides[font.id];
        const weight = pickClosestWeight(
          font.weights,
          override?.weight ?? specimenWeight,
        );
        const italic =
          (override?.italic ?? specimenItalic) &&
          font.styles.includes("italic");
        return { font, key: metricsKeyForFont(font, weight, italic) };
      }),
    [fonts, overrides, specimenWeight, specimenItalic],
  );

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
    if (!open) return undefined;
    let cancelled = false;
    setRows(
      requests.map(({ font, key }) => ({
        font,
        metrics: getCachedMetrics(key),
      })),
    );

    for (const { font, key } of requests) {
      if (getCachedMetrics(key)) continue;
      void measureFontMetrics(key).then((metrics) => {
        if (cancelled || !metrics) return undefined;
        setRows((prev) =>
          prev.map((row) =>
            row.font.id === font.id ? { ...row, metrics } : row,
          ),
        );
      });
    }

    return () => {
      cancelled = true;
    };
  }, [open, requests, fontsReady]);

  const reference = rows.find((row) => row.metrics)?.metrics ?? null;
  const measured = rows.filter((row) => row.metrics).length;

  useBackdropClose(dialogRef, onClose);

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog metrics-dialog"
      aria-labelledby="metrics-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {presence.mounted && (
        <div className="modal-panel">
          <div className="modal-header">
            <div>
              <h2 id="metrics-dialog-title" className="modal-title">
                Metrics
              </h2>
              <p className="modal-subtitle">
                Measured in em units at the compared weight and style.
                Percentages are relative to the first measured font.
              </p>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Close metrics"
              onClick={onClose}
            >
              <CloseIcon size={18} />
            </button>
          </div>

          <div className="modal-body">
            {rows.length === 0 ? (
              <p className="field-hint">Add fonts to the comparison first.</p>
            ) : (
              <>
                <div className="metrics-dialog__meta tabular">
                  {measured} of {rows.length} measured
                </div>
                <div className="metrics-dialog__scroll">
                  <table className="metric-table">
                    <caption className="sr-only">
                      Measured font metrics per compared font, with percentage
                      difference from the first font
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Metric</th>
                        {rows.map((row) => (
                          <th scope="col" key={row.font.id}>
                            {row.font.familyName}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {METRIC_ROWS.map((row) => (
                        <tr key={row.key}>
                          <th scope="row">{row.label}</th>
                          {rows.map((entry) => {
                            const value = entry.metrics?.[row.key];
                            if (value === undefined || !entry.metrics) {
                              return (
                                <td
                                  key={entry.font.id}
                                  className="metric-table__empty"
                                >
                                  —
                                </td>
                              );
                            }
                            const delta =
                              reference && entry.metrics !== reference
                                ? percentDelta(
                                    reference[row.key],
                                    entry.metrics[row.key],
                                  )
                                : 0;
                            return (
                              <td key={entry.font.id} className="tabular">
                                {value.toFixed(3)}
                                {Math.abs(delta) >= 1 && (
                                  <span
                                    className={`metric-delta ${delta > 0 ? "is-plus" : "is-minus"}`}
                                  >
                                    {delta > 0 ? "+" : ""}
                                    {delta.toFixed(0)}%
                                  </span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="field-hint">
                  A dash means the face has not loaded yet, so nothing was
                  measured rather than a guess being shown.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
