import type { CSSProperties, JSX } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { pickClosestWeight } from "../lib/bunny";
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

interface RowCompareProps {
  fonts: FontEntry[];
  settings: SpecimenSettings;
  sampleText: string;
  onSampleChange: (value: string) => void;
  normalization: MetricNormalization;
  overrides: Record<string, CompareColumnOverride>;
}

// `plaintext-only` keeps pasted markup out; older engines reject the value and need
// `true` plus the paste/key guards below.
const SUPPORTS_PLAINTEXT_ONLY = ((): boolean => {
  if (typeof document === "undefined") return false;
  const probe = document.createElement("div");
  try {
    probe.contentEditable = "plaintext-only";
    return probe.contentEditable === "plaintext-only";
  } catch {
    return false;
  }
})();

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
  normalization,
  overrides,
}: RowCompareProps): JSX.Element {
  const [metricsById, setMetricsById] = useState<Record<string, FontMetrics>>(
    {},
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
  }, [rows]);

  const reference = rows.find((row) => row.metrics)?.metrics ?? null;
  const editableRefs = useRef<Map<string, HTMLElement>>(new Map());

  // Controlled contenteditable would move the caret on every keystroke, so the sync
  // skips the focused row and lets the browser own that node while it is being typed in.
  useEffect(() => {
    for (const el of editableRefs.current.values()) {
      if (document.activeElement === el) continue;
      if (el.textContent !== sampleText) el.textContent = sampleText;
    }
  }, [sampleText, rows.length]);

  return (
    <section className="row-compare" aria-label="Aligned row comparison">
      {rows.length === 0 ? (
        <p className="row-compare__empty">
          Add fonts to compare them on a shared baseline.
        </p>
      ) : (
        <div className="row-compare__list">
          {rows.map((row) => {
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
              "--row-h": `${Math.ceil(
                (lineAscent + lineDescent) * effectiveSize + 16,
              )}px`,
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
              <div className="row-compare__row" key={row.font.id}>
                <div className="row-compare__meta">
                  <span className="row-compare__name">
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

                <div
                  className={`row-compare__cell ${hasGuides ? "has-guides" : ""}`}
                  style={cellStyle}
                >
                  <span
                    ref={(el) => {
                      if (!el) {
                        editableRefs.current.delete(row.font.id);
                        return;
                      }
                      editableRefs.current.set(row.font.id, el);
                      if (document.activeElement !== el) {
                        el.textContent = sampleText;
                      }
                    }}
                    className="row-compare__text"
                    contentEditable={
                      SUPPORTS_PLAINTEXT_ONLY ? "plaintext-only" : "true"
                    }
                    role="textbox"
                    aria-label={`Sample text for ${row.font.familyName}`}
                    spellcheck={false}
                    data-placeholder="Type to set the sample…"
                    onInput={(e) =>
                      onSampleChange((e.currentTarget as HTMLElement).innerText)
                    }
                    onPaste={(e) => {
                      e.preventDefault();
                      const text = e.clipboardData?.getData("text/plain") ?? "";
                      document.execCommand("insertText", false, text);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.preventDefault();
                    }}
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
