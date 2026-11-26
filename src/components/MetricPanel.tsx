import type { JSX } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { pickClosestWeight } from "../lib/bunny";
import {
  getCachedMetrics,
  measureFontMetrics,
  metricsKeyForFont,
  percentDelta,
  type FontMetrics,
} from "../lib/metrics";
import type { CompareColumnOverride, FontEntry } from "../types";

interface MetricPanelProps {
  fonts: FontEntry[];
  overrides: Record<string, CompareColumnOverride>;
  specimenWeight: number;
  specimenItalic: boolean;
}

interface Row {
  font: FontEntry;
  metrics: FontMetrics | null;
}

const DETAIL_ROWS: Array<{
  key: keyof FontMetrics;
  label: string;
}> = [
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
 * One compact strip of per-font figures, with the full table behind a disclosure.
 * Metrics are reference data, not the specimen, so they must never outgrow the fonts.
 */
export function MetricPanel({
  fonts,
  overrides,
  specimenWeight,
  specimenItalic,
}: MetricPanelProps): JSX.Element | null {
  const [rows, setRows] = useState<Row[]>([]);
  const [detailsOpen, setDetailsOpen] = useState(false);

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
        if (cancelled || !metrics) return;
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
  }, [requests]);

  if (fonts.length === 0) return null;

  const reference = rows.find((row) => row.metrics)?.metrics ?? null;
  const measured = rows.filter((row) => row.metrics).length;

  return (
    <section className="metric-strip" aria-label="Font metrics">
      <div className="metric-strip__bar">
        <span className="metric-strip__title">Metrics</span>

        <ul className="metric-strip__chips">
          {rows.map((row) => {
            const m = row.metrics;
            const xDelta =
              m && reference && m !== reference
                ? percentDelta(reference.xHeight, m.xHeight)
                : 0;
            return (
              <li key={row.font.id} className="metric-chip">
                <span className="metric-chip__name">{row.font.familyName}</span>
                {m ? (
                  <span className="metric-chip__values tabular">
                    x {m.xHeight.toFixed(3)} · cap {m.capHeight.toFixed(3)}
                    {Math.abs(xDelta) >= 1 && (
                      <span
                        className={`metric-chip__delta ${xDelta > 0 ? "is-plus" : "is-minus"}`}
                      >
                        {xDelta > 0 ? "+" : ""}
                        {xDelta.toFixed(0)}%
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="metric-chip__values">—</span>
                )}
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          className="text-btn metric-strip__toggle"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((v) => !v)}
        >
          {detailsOpen ? "Hide" : "Details"}
          <span className="metric-strip__count tabular">
            {measured}/{rows.length}
          </span>
        </button>
      </div>

      {detailsOpen && (
        <div className="metric-strip__details">
          <table className="metric-table">
            <caption className="sr-only">
              Measured font metrics per compared font, in em units, with
              percentage difference from the first font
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
              {DETAIL_ROWS.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{row.label}</th>
                  {rows.map((entry) => {
                    const value = entry.metrics?.[row.key];
                    if (value === undefined || !entry.metrics) {
                      return (
                        <td key={entry.font.id} className="metric-table__empty">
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
      )}
    </section>
  );
}
