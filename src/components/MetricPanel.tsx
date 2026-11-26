import type { JSX } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import {
  getCachedMetrics,
  measureFontMetrics,
  metricsKeyForFont,
  percentDelta,
  type FontMetrics,
} from "../lib/metrics";
import { pickClosestWeight } from "../lib/bunny";
import type { CompareColumnOverride, FontEntry } from "../types";

interface MetricPanelProps {
  fonts: FontEntry[];
  overrides: Record<string, CompareColumnOverride>;
  glyphWeight: number;
  glyphItalic: boolean;
}

interface Row {
  font: FontEntry;
  metrics: FontMetrics | null;
}

const ROWS: Array<{
  key: keyof FontMetrics;
  label: string;
  unit: string;
  digits: number;
}> = [
  { key: "xHeight", label: "x-height", unit: "em", digits: 3 },
  { key: "capHeight", label: "cap height", unit: "em", digits: 3 },
  { key: "ascender", label: "ascender", unit: "em", digits: 3 },
  { key: "descender", label: "descender", unit: "em", digits: 3 },
  { key: "avgWidth", label: "avg width", unit: "em", digits: 3 },
  { key: "advanceN", label: "n advance", unit: "em", digits: 3 },
  { key: "advanceSpace", label: "space", unit: "em", digits: 3 },
  { key: "lineAscent", label: "line ascent", unit: "em", digits: 3 },
  { key: "lineDescent", label: "line descent", unit: "em", digits: 3 },
];

export function MetricPanel({
  fonts,
  overrides,
  glyphWeight,
  glyphItalic,
}: MetricPanelProps): JSX.Element | null {
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(true);

  const requests = useMemo(
    () =>
      fonts.map((font) => {
        const override = overrides[font.id];
        const weight = pickClosestWeight(
          font.weights,
          override?.weight ?? glyphWeight,
        );
        const italic =
          (override?.italic ?? glyphItalic) && font.styles.includes("italic");
        return { font, key: metricsKeyForFont(font, weight, italic) };
      }),
    [fonts, overrides, glyphWeight, glyphItalic],
  );

  useEffect(() => {
    let cancelled = false;
    const initial = requests.map(({ font, key }) => ({
      font,
      metrics: getCachedMetrics(key),
    }));
    setRows(initial);

    for (const { font, key } of requests) {
      if (getCachedMetrics(key)) continue;
      void measureFontMetrics(key).then((metrics) => {
        if (cancelled || !metrics) return;
        setRows((prev) => {
          const next = prev.map((row) =>
            row.font.id === font.id ? { ...row, metrics } : row,
          );
          return next.some((row) => row.font.id === font.id)
            ? next
            : [...prev, { font, metrics }];
        });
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
    <section className="metric-panel" aria-label="Font metrics">
      <button
        type="button"
        className="metric-panel__toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="metric-panel__title">Metrics</span>
        <span className="metric-panel__hint">
          {rows.length === 0
            ? "measuring…"
            : `${measured} of ${rows.length} measured · em ratios`}
        </span>
      </button>

      {open && (
        <div className="metric-panel__scroll">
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
              {ROWS.map((row) => (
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
                      entry.metrics && reference && entry.metrics !== reference
                        ? percentDelta(
                            reference[row.key],
                            entry.metrics[row.key],
                          )
                        : 0;
                    const shown = Math.abs(delta) >= 1;
                    return (
                      <td key={entry.font.id} className="tabular">
                        {value.toFixed(row.digits)}
                        {shown && (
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
