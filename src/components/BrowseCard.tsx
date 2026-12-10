import { quoteFamily } from "../lib/family";
import type { JSX } from "preact";
import { memo } from "preact/compat";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { getSubsetRange, pickClosestWeight } from "../lib/bunny";
import { sampleFromUnicodeRange, scriptSampleFor } from "../lib/languages";
import { formatSourceLabel, getCommercialBadge } from "../lib/fontLoader";
import {
  shortSourceLabel,
  type FontFamily,
} from "../lib/families";
import {
  ensureFontReady,
  knownFontState,
  subscribeFontState,
  whenNearViewport,
  type FontReadyState,
} from "../lib/fontReady";
import type {
  CodeSettings,
  ComparisonMode,
  FontEntry,
  ScaleSlot,
  SpecimenSettings,
} from "../types";
import { CheckIcon, PlusIcon, StarIcon } from "./Icons";
import type { CodeTags } from "../lib/codeTags";
import { LazyCodeSample } from "./code/LazyCode";
import { HighlightedName } from "./HighlightedName";
import { LoadFailedBadge } from "./LoadFailedBadge";
import { SampleField } from "./SampleField";
import { ScalePreview } from "./ScalePreview";
import { SpecimenSkeleton } from "./SpecimenSkeleton";
import { categoryLabel } from "../lib/defaults";

interface BrowseCardProps {
  /** The family this card stands for; `font` is the variant it is showing. */
  family: FontFamily;
  font: FontEntry;
  mode: ComparisonMode;
  sampleText: string;
  onSampleChange: (value: string) => void;
  specimen: SpecimenSettings;
  scaleSlots: ScaleSlot[];
  /** Edits a scale role: its shared text, size, weight, spacing. Shared by every card. */
  onSlotChange: (slotId: string, patch: Partial<ScaleSlot>) => void;
  codeSettings: CodeSettings;
  /** Code-font tags (Nerd Font version among them); stable per font across renders. */
  codeTags?: CodeTags;
  /** The name search, for marking the matched run. */
  searchQuery?: string;
  exiting?: boolean;
  isFavorite: boolean;
  isCompared: boolean;
  onToggleFavorite: (fontId: string) => void;
  onToggleCompare: (fontId: string) => void;
  /** Switches which source's copy of the family the card draws. */
  onChooseSource: (familyKey: string, fontId: string) => void;
  /** Opens the font detail drawer: licence, CSS and download. */
  onOpenFontDetail: (fontId: string, section?: "details" | "license") => void;
  /** Writing system to set the specimen in; Latin text when undefined. */
  script?: string;
  /** Language variants folded into this family by the grouping filter. */
  variantCount?: number;
  onShowVariants?: (fontId: string) => void;
}

export const BrowseCard = memo(function BrowseCard({
  family,
  font,
  mode,
  sampleText,
  onSampleChange,
  specimen,
  scaleSlots,
  onSlotChange,
  codeSettings,
  codeTags,
  searchQuery = "",
  exiting = false,
  isFavorite,
  isCompared,
  onToggleFavorite,
  onToggleCompare,
  onChooseSource,
  onOpenFontDetail,
  script,
  variantCount = 0,
  onShowVariants,
}: BrowseCardProps): JSX.Element {
  const cardRef = useRef<HTMLElement>(null);
  // Each click bumps the count, which is the icon's key: a new element replays the
  // animation from its first frame even when the last one is still playing. The flag is
  // cleared by the animation's own end, so no stale timer can cut a later replay short.
  const [starPops, setStarPops] = useState(0);
  const [starPopping, setStarPopping] = useState(false);
  const [checkDraws, setCheckDraws] = useState(0);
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

  // A retry from any badge, or a failure that lands after the load budget.
  useEffect(
    () =>
      subscribeFontState((cssFamily) => {
        if (cssFamily === font.cssFamily) setFontState(knownFontState(font));
      }),
    [font],
  );

  const sourceLabel = formatSourceLabel(font);
  const commercialBadge = getCommercialBadge(font);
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
    fontFamily: `${quoteFamily(font.cssFamily)}, system-ui, sans-serif`,
    fontSize: `${specimen.fontSizePx}px`,
    lineHeight: String(specimen.lineHeight),
    fontWeight: weight,
    fontStyle: specimen.italic ? "italic" : "normal",
    letterSpacing: `${specimen.letterSpacingEm}em`,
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
          <h2 className="font-card__name">
            <button
              type="button"
              className="name-link"
              title={`Details, licence and download for ${family.name}`}
              onClick={() => onOpenFontDetail(font.id)}
            >
              <HighlightedName name={family.name} query={searchQuery} />
            </button>
          </h2>
          <div className="font-card__meta">
            {family.variants.length > 1 ? (
              <fieldset
                className="source-switch"
                aria-label={`Source for ${family.name}`}
              >
                {family.variants.map((variant) => (
                  <button
                    key={variant.id}
                    type="button"
                    className={`source-switch__btn ${variant.id === font.id ? "is-active" : ""}`}
                    aria-pressed={variant.id === font.id}
                    title={`Show ${family.name} from ${formatSourceLabel(variant)}`}
                    onClick={() => onChooseSource(family.key, variant.id)}
                  >
                    {shortSourceLabel(variant.source)}
                  </button>
                ))}
              </fieldset>
            ) : (
              <span className="badge">{sourceLabel}</span>
            )}
            {font.category !== "unknown" && (
              <span className="badge badge--subtle">{categoryLabel(font.category)}</span>
            )}
            {font.isVariable && (
              <span className="badge badge--subtle">Variable</span>
            )}
            {/* Only the exceptions get a label. 2,295 of 2,328 fonts are commercial, so
                printing "Commercial OK" on every card said the same thing 2,295 times
                and read as a checkbox rather than a verdict. */}
            {commercialBadge.status !== "commercial" && (
              <button
                type="button"
                className={`badge badge--license badge--license-${commercialBadge.status}`}
                title={`${commercialBadge.title}. Open the licence details.`}
                aria-label={`Licence: ${commercialBadge.label} for ${family.name}`}
                onClick={() => onOpenFontDetail(font.id, "license")}
              >
                <span>{commercialBadge.label}</span>
              </button>
            )}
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
            {fontState === "failed" && <LoadFailedBadge font={font} />}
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
            className={`icon-btn ${isFavorite ? "is-active" : ""} ${starPopping ? "is-popping" : ""}`}
            aria-label={
              isFavorite
                ? `Remove ${font.familyName} from favorites`
                : `Favorite ${font.familyName}`
            }
            aria-pressed={isFavorite}
            onClick={() => {
              if (!isFavorite) {
                setStarPops((n) => n + 1);
                setStarPopping(true);
              }
              onToggleFavorite(font.id);
            }}
            onAnimationEnd={(e) => {
              if (e.animationName === "starPop") setStarPopping(false);
            }}
          >
            <StarIcon key={starPops} size={16} filled={isFavorite} />
          </button>

          <button
            type="button"
            className={`btn btn--sm btn--icon-left ${isCompared ? "btn--primary" : "btn--secondary"}`}
            aria-pressed={isCompared}
            onClick={() => {
              if (!isCompared) {
                setCheckDraws((n) => n + 1);
                setCheckAnimating(true);
              }
              onToggleCompare(font.id);
            }}
            onAnimationEnd={(e) => {
              if (e.animationName === "checkDraw") setCheckAnimating(false);
            }}
          >
            {isCompared ? (
              <CheckIcon
                key={checkDraws}
                size={16}
                className={`check-draw ${checkAnimating ? "is-animating" : ""}`}
              />
            ) : (
              <PlusIcon size={16} />
            )}
            <span>{isCompared ? "Comparing" : "Compare"}</span>
          </button>
        </div>
      </header>

      <div className="font-card__preview">
        <div className="specimen-panel" key={mode}>
          {mode === "code" ? (
            <LazyCodeSample font={font} settings={codeSettings} tags={codeTags} />
          ) : mode === "scale" ? (
            <ScalePreview
              font={font}
              slots={scaleSlots}
              onSlotChange={onSlotChange}
              compact
              loading={fontState === "loading"}
            />
          ) : (
            <div className="font-card__sample-row">
              {scriptSample && scriptText ? (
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
              )}
              <SpecimenSkeleton
                sizePx={specimen.fontSizePx}
                lines={6}
                lineHeight={specimen.lineHeight}
                active={fontState === "loading"}
              />
            </div>
          )}
        </div>
        {fontState === "loading" && (
          <span className="sr-only">Loading the {family.name} specimen…</span>
        )}
      </div>
    </article>
  );
});
