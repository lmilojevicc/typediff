import type { CSSProperties, JSX } from "preact";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { pickClosestWeight } from "../lib/bunny";
import { useFontsReady } from "../lib/useFontsReady";
import { useAnimatedList } from "../lib/usePresence";
import { useSortableList } from "../lib/useSortable";
import { GripIcon } from "./Icons";
import { SampleField } from "./SampleField";
import {
  getCachedMetrics,
  measureFontMetrics,
  metricsKeyForFont,
  normalizationScale,
  type FontMetrics,
  type MetricNormalization,
} from "../lib/metrics";
import type {
  CompareColumnOverride,
  FontEntry,
  SpecimenSettings,
} from "../types";
import { MOTION } from "../lib/motion";
import { useFlipList } from "../lib/useFlip";

interface RowCompareProps {
  fonts: FontEntry[];
  settings: SpecimenSettings;
  sampleText: string;
  onSampleChange: (value: string) => void;
  onReorderOrder: (ids: string[]) => void;
  normalization: MetricNormalization;
  overrides: Record<string, CompareColumnOverride>;
}

interface RowState {
  font: FontEntry;
  weight: number;
  italic: boolean;
  metrics: FontMetrics | null;
}

export function RowCompare({
  fonts,
  settings,
  sampleText,
  onSampleChange,
  onReorderOrder,
  normalization,
  overrides,
}: RowCompareProps): JSX.Element {
  const [metricsById, setMetricsById] = useState<Record<string, FontMetrics>>(
    {},
  );
  const fontsReady = useFontsReady();
  const listRef = useRef<HTMLDivElement>(null);

  // Rows are the default comparison surface, so reordering has to work here too.
  useSortableList(
    listRef,
    fonts.length > 1,
    // Whole row; the sample textarea and controls are filtered out by the hook.
    { handle: ".row-compare__row", item: ".row-compare__row" },
    onReorderOrder,
  );

  const rows = useMemo<RowState[]>(
    () =>
      fonts.map((font) => {
        const override = overrides[font.id];
        const weight = pickClosestWeight(
          font.weights,
          override?.weight ?? settings.weight,
        );
        const italic =
          (override?.italic ?? settings.italic) &&
          font.styles.includes("italic");
        const key = metricsKeyForFont(font, weight, italic);
        return {
          font,
          weight,
          italic,
          metrics: metricsById[font.id] ?? getCachedMetrics(key),
        };
      }),
    [fonts, overrides, settings.weight, settings.italic, metricsById],
  );

  useEffect(() => {
    let cancelled = false;
    for (const row of rows) {
      if (row.metrics) continue;
      const key = metricsKeyForFont(row.font, row.weight, row.italic);
      void measureFontMetrics(key).then((metrics) => {
        if (cancelled || !metrics) return;
        setMetricsById((prev) => ({ ...prev, [row.font.id]: metrics }));
      });
    }
    return () => {
      cancelled = true;
    };
  }, [rows, fontsReady]);

  // Rows must animate out as well as in; rendering straight from `fonts` removes a row
  // in the same frame the font is dropped.
  const rowKey = useCallback((row: RowState) => row.font.id, []);
  const animatedRows = useAnimatedList(rows, rowKey, MOTION.exitUnmount);
  useFlipList(listRef, ".row-compare__row", animatedRows);
  const reference = rows.find((row) => row.metrics)?.metrics ?? null;
  return (
    <section className="row-compare" aria-label="Aligned row comparison">
      {/* The animated list, not `rows`: on Clear all the rows must still be mounted to
          play their exit, instead of the empty message replacing them in one frame. */}
      {animatedRows.length === 0 ? (
        <p className="row-compare__empty">
          Add fonts to compare them on a shared baseline.
        </p>
      ) : (
        <div ref={listRef} className="row-compare__list">
          {animatedRows.map(({ item: row, exiting }) => {
            const { metrics } = row;
            const scale = normalizationScale({
              reference,
              current: metrics,
              mode: normalization,
            });
            const effectiveSize = settings.fontSizePx * scale;

            // With `line-height: lineAscent + lineDescent` the half-leading is zero,
            // so the baseline sits exactly `lineAscent * size` below the cell top.
            const lineAscent = metrics?.lineAscent ?? 0.8;
            const lineDescent = metrics?.lineDescent ?? 0.2;
            const baselinePx = lineAscent * effectiveSize;
            const hasGuides = Boolean(metrics) && normalization !== "none";

            const cellStyle = {
              "--row-size": `${effectiveSize}px`,
              "--row-line": String(Math.max(1, lineAscent + lineDescent)),
              "--row-h": `${Math.ceil((lineAscent + lineDescent) * effectiveSize + 16)}px`,
              "--guide-baseline": `${baselinePx.toFixed(2)}px`,
              "--guide-x": `${(baselinePx - (metrics?.xHeight ?? 0) * effectiveSize).toFixed(2)}px`,
              "--guide-cap": `${(baselinePx - (metrics?.capHeight ?? 0) * effectiveSize).toFixed(2)}px`,
              "--guide-asc": `${(baselinePx - (metrics?.ascender ?? 0) * effectiveSize).toFixed(2)}px`,
              "--guide-desc": `${(baselinePx + (metrics?.descender ?? 0) * effectiveSize).toFixed(2)}px`,
              fontFamily: `"${row.font.cssFamily}", system-ui, sans-serif`,
              fontSize: `${effectiveSize}px`,
              fontWeight: row.weight,
              fontStyle: row.italic ? "italic" : "normal",
              letterSpacing: `${settings.letterSpacingEm}em`,
              lineHeight: String(Math.max(1, lineAscent + lineDescent)),
            } as CSSProperties;

            return (
              <div
                className={`row-compare__row ${exiting ? "is-exiting" : ""}`}
                key={row.font.id}
                data-font-id={row.font.id}
              >
                <div className="row-compare__meta">
                  <span className="row-compare__name">
                    {fonts.length > 1 && (
                      <GripIcon size={13} className="row-compare__grip" />
                    )}
                    {row.font.familyName}
                  </span>
                  <span className="row-compare__size tabular">
                    {effectiveSize.toFixed(1)}px
                    {scale !== 1 && (
                      <span className="row-compare__scale">
                        {" "}
                        ×{scale.toFixed(2)}
                      </span>
                    )}
                  </span>
                  {metrics && (
                    <span className="row-compare__metrics tabular">
                      x {metrics.xHeight.toFixed(3)} · cap{" "}
                      {metrics.capHeight.toFixed(3)}
                    </span>
                  )}
                </div>

                <div className="row-compare__cell" style={cellStyle}>
                  <SampleField
                    className="row-compare__text"
                    value={sampleText}
                    onInput={onSampleChange}
                    label={`Sample text for ${row.font.familyName}`}
                    placeholder="Type to set the sample…"
                  />
                  {hasGuides && (
                    <span className="row-compare__guides" aria-hidden="true">
                      <span className="guide guide--asc" />
                      <span className="guide guide--cap" />
                      <span className="guide guide--x" />
                      <span className="guide guide--baseline" />
                      <span className="guide guide--desc" />
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="row-compare__legend">
        Guides: ascender, cap height, x-height, baseline, descender. Enable
        “match x-height” in the toolbar to compare at equal apparent size
        instead of equal font size.
      </p>
    </section>
  );
}
