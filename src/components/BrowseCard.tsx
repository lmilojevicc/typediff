import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { pickClosestWeight } from "../lib/bunny";
import {
  formatSourceLabel,
  getCommercialBadge,
  loadRemoteFont,
} from "../lib/fontLoader";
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
}

export function BrowseCard({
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
}: BrowseCardProps): JSX.Element {
  const cardRef = useRef<HTMLElement>(null);
  const [starPopping, setStarPopping] = useState(false);
  const [checkAnimating, setCheckAnimating] = useState(false);

  useEffect(() => {
    if (font.source === "local") return;
    const el = cardRef.current;
    if (!el) return undefined;

    let timer: number | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((entry) => entry.isIntersecting);
        if (isVisible) {
          if (timer === undefined) {
            timer = window.setTimeout(() => {
              loadRemoteFont(font);
              observer.disconnect();
            }, 100);
          }
        } else if (timer !== undefined) {
          window.clearTimeout(timer);
          timer = undefined;
        }
      },
      { rootMargin: "320px 0px" },
    );

    observer.observe(el);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [font]);

  const sourceLabel = formatSourceLabel(font);
  const commercialBadge = getCommercialBadge(font);
  const openTypeCss = buildOpenTypePresentation(openType);
  const weight = pickClosestWeight(font.weights, specimen.weight);

  return (
    <article
      ref={cardRef}
      className={`font-card ${isCompared ? "is-compared" : ""} ${exiting ? "is-exiting" : ""}`}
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
            <SampleField
              className="font-card__sample"
              value={sampleText}
              onInput={onSampleChange}
              label={`Sample text, shown in ${font.familyName}`}
              placeholder="Type to set the sample…"
              style={{
                fontFamily: `"${font.cssFamily}", system-ui, sans-serif`,
                fontSize: `${specimen.fontSizePx}px`,
                lineHeight: String(specimen.lineHeight),
                fontWeight: weight,
                fontStyle: specimen.italic ? "italic" : "normal",
                letterSpacing: `${specimen.letterSpacingEm}em`,
                ...openTypeCss.style,
              }}
            />
          )}
        </div>
      </div>
    </article>
  );
}
