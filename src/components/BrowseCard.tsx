import type { JSX } from "preact";
import { memo } from "preact/compat";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { getSubsetRange, pickClosestWeight } from "../lib/bunny";
import { sampleFromUnicodeRange, scriptSampleFor } from "../lib/languages";
import { formatSourceLabel, getCommercialBadge } from "../lib/fontLoader";
import {
  ensureFontReady,
  knownFontState,
  whenNearViewport,
  type FontReadyState,
} from "../lib/fontReady";
import { buildOpenTypePresentation } from "../lib/opentype";
import type {
  ComparisonMode,
  FontEntry,
  OpenTypeFeatureState,
  ScaleSlot,
  SpecimenSettings,
} from "../types";
import { CheckIcon, PlusIcon, SlidersIcon, StarIcon } from "./Icons";
import { SampleField } from "./SampleField";
import { ScalePreview } from "./ScalePreview";

interface BrowseCardProps {
  font: FontEntry;
  mode: ComparisonMode;
  sampleText: string;
  onSampleChange: (value: string) => void;
  specimen: SpecimenSettings;
  scaleSlots: ScaleSlot[];
  openType: OpenTypeFeatureState;
  hasCustomOpenType?: boolean;
  exiting?: boolean;
  isFavorite: boolean;
  isCompared: boolean;
  onToggleFavorite: (fontId: string) => void;
  onToggleCompare: (fontId: string) => void;
  onOpenOpenType: (fontId: string) => void;
  /** Writing system to set the specimen in; Latin text when undefined. */
  script?: string;
  /** Language variants folded into this family by the grouping filter. */
  variantCount?: number;
  onShowVariants?: (fontId: string) => void;
}

export const BrowseCard = memo(function BrowseCard({
  font,
  mode,
  sampleText,
  onSampleChange,
  specimen,
  scaleSlots,
  openType,
  hasCustomOpenType = false,
  exiting = false,
  isFavorite,
  isCompared,
  onToggleFavorite,
  onToggleCompare,
  onOpenOpenType,
  script,
  variantCount = 0,
  onShowVariants,
}: BrowseCardProps): JSX.Element {
  const cardRef = useRef<HTMLElement>(null);
  const [starPopping, setStarPopping] = useState(false);
  const [checkAnimating, setCheckAnimating] = useState(false);

  const weight = pickClosestWeight(font.weights, specimen.weight);
  const italic = specimen.italic && font.styles.includes("italic");
  const [fontState, setFontState] = useState<FontReadyState>(() =>
    knownFontState(font),
  );
  // Read at load time only. A later weight, style or sample change swaps in place; only
  // a different family should restart the gated load.
  const scriptSample = useMemo(
    () => (script ? scriptSampleFor(script) : null),
    [script],
  );
  const loadText = (): string => {
    if (!scriptSample) return sampleText;
    return (
      scriptSample.text ??
      sampleFromUnicodeRange(getSubsetRange(font.cssFamily, scriptSample.script) ?? "")
    );
  };
  const loadSpecRef = useRef({ weight, italic, loadText });
  useEffect(() => {
    loadSpecRef.current = { weight, italic, loadText };
  });

  // Start well before the card is visible and keep the sample hidden until its own face
  // can render it, so scrolling shows finished specimens instead of a fallback swap.
  useEffect(() => {
    const el = cardRef.current;
    if (!el || knownFontState(font) !== "loading") return undefined;
    let cancelled = false;
    const stop = whenNearViewport(el, () => {
      const spec = loadSpecRef.current;
      void ensureFontReady(font, spec.weight, spec.italic, spec.loadText).then(
        (state) => {
          if (!cancelled) setFontState(state);
        },
      );
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [font]);

  const sourceLabel = formatSourceLabel(font);
  const commercialBadge = getCommercialBadge(font);
  const openTypeCss = buildOpenTypePresentation(openType);
  // Curated text, or letters from the face's own range once its CSS has arrived.
  const scriptText = scriptSample
    ? (scriptSample.text ??
      (fontState === "loading"
        ? ""
        : sampleFromUnicodeRange(
            getSubsetRange(font.cssFamily, scriptSample.script) ?? "",
          )))
    : "";
  const specimenStyle = {
    fontFamily: `"${font.cssFamily}", system-ui, sans-serif`,
    fontSize: `${specimen.fontSizePx}px`,
    lineHeight: String(specimen.lineHeight),
    fontWeight: weight,
    fontStyle: specimen.italic ? "italic" : "normal",
    letterSpacing: `${specimen.letterSpacingEm}em`,
    ...openTypeCss.style,
  };

  return (
    <article
      data-font-id={font.id}
      ref={cardRef}
      className={`font-card ${isCompared ? "is-compared" : ""} ${exiting ? "is-exiting" : ""}`}
      data-font-state={fontState}
    >
      <header className="font-card__header">
        <div className="font-card__identity">
          <h2 className="font-card__name">{font.familyName}</h2>
          <div className="font-card__meta">
            <span className="badge">{sourceLabel}</span>
            {font.category !== "unknown" && (
              <span className="badge badge--subtle">{font.category}</span>
            )}
            {font.isVariable && (
              <span className="badge badge--subtle">Variable</span>
            )}
            <span
              className={`badge badge--license badge--license-${commercialBadge.status}`}
              title={commercialBadge.title}
            >
              {commercialBadge.status === "commercial" && (
                <CheckIcon size={11} strokeWidth={2} />
              )}
              <span>{commercialBadge.label}</span>
            </span>
            {scriptSample && (
              <span className="badge badge--subtle" translate={false}>
                {scriptSample.label}
              </span>
            )}
            {variantCount > 0 && onShowVariants && (
              <button
                type="button"
                className="badge badge--button tabular"
                title={`Show the ${variantCount} language versions of ${font.familyName}`}
                onClick={() => onShowVariants(font.id)}
              >
                +{variantCount} {variantCount === 1 ? "language" : "languages"}
              </button>
            )}
            {fontState === "failed" && (
              <span
                className="badge badge--warning"
                title="This font file could not be decoded; the sample is shown in a fallback face."
              >
                Failed to load
              </span>
            )}
            <span className="font-card__weights tabular">
              {font.weights.length}{" "}
              {font.weights.length === 1 ? "weight" : "weights"}
              {font.styles.includes("italic") ? " · italic" : ""}
            </span>
          </div>
        </div>

        <div className="font-card__actions">
          <button
            type="button"
            className={`icon-btn ${hasCustomOpenType ? "is-active" : ""}`}
            aria-label={`OpenType features for ${font.familyName} (this font only)`}
            title={
              hasCustomOpenType
                ? "Edit OpenType for this font (custom)"
                : "Edit OpenType for this font only"
            }
            onClick={() => onOpenOpenType(font.id)}
          >
            <SlidersIcon size={15} />
          </button>

          <button
            type="button"
            className={`icon-btn ${isFavorite ? "is-active" : ""} ${starPopping ? "is-popping" : ""}`}
            aria-label={
              isFavorite
                ? `Remove ${font.familyName} from favorites`
                : `Favorite ${font.familyName}`
            }
            aria-pressed={isFavorite}
            onClick={() => {
              if (!isFavorite) {
                setStarPopping(true);
                window.setTimeout(() => setStarPopping(false), 280);
              }
              onToggleFavorite(font.id);
            }}
          >
            <StarIcon size={15} filled={isFavorite} />
          </button>

          <button
            type="button"
            className={`btn btn--sm btn--icon-left ${isCompared ? "btn--primary" : "btn--secondary"}`}
            aria-pressed={isCompared}
            onClick={() => {
              if (!isCompared) {
                setCheckAnimating(true);
                window.setTimeout(() => setCheckAnimating(false), 280);
              }
              onToggleCompare(font.id);
            }}
          >
            {isCompared ? (
              <CheckIcon
                size={14}
                strokeWidth={2}
                className={`check-draw ${checkAnimating ? "is-animating" : ""}`}
              />
            ) : (
              <PlusIcon size={14} strokeWidth={2} />
            )}
            <span>{isCompared ? "Comparing" : "Compare"}</span>
          </button>
        </div>
      </header>

      <div className="font-card__preview">
        <div className="specimen-panel" key={mode}>
          {mode === "scale" ? (
            <ScalePreview
              font={font}
              slots={scaleSlots}
              openType={openType}
              compact
            />
          ) : (
            scriptSample && scriptText ? (
              <p
                className="font-card__sample font-card__script-sample"
                lang={scriptSample.lang}
                dir={scriptSample.dir ?? "auto"}
                style={specimenStyle}
              >
                {scriptText}
              </p>
            ) : (
              <SampleField
                className="font-card__sample"
                value={sampleText}
                onInput={onSampleChange}
                label={`Sample text, shown in ${font.familyName}`}
                placeholder="Type to set the sample…"
                style={specimenStyle}
              />
            )
          )}
        </div>
      </div>
    </article>
  );
});
