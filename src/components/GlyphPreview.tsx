import type { CSSProperties, JSX } from "preact";
import { pickClosestWeight } from "../lib/bunny";
import { GLYPH_STRINGS } from "../lib/defaults";
import { buildOpenTypePresentation } from "../lib/opentype";
import type { FontEntry, GlyphSettings, OpenTypeFeatureState } from "../types";

interface GlyphPreviewProps {
  font: FontEntry;
  settings: GlyphSettings;
  openType: OpenTypeFeatureState;
  overrideWeight?: number;
  overrideItalic?: boolean;
  compact?: boolean;
}

export function GlyphPreview({
  font,
  settings,
  openType,
  overrideWeight,
  overrideItalic,
  compact = false,
}: GlyphPreviewProps): JSX.Element {
  const targetWeight = overrideWeight ?? settings.weight;
  const actualWeight = pickClosestWeight(font.weights, targetWeight);
  const useItalic =
    (overrideItalic ?? settings.italic) && font.styles.includes("italic");
  const openTypeCss = buildOpenTypePresentation(openType);

  const specimenStyle: CSSProperties = {
    fontFamily: `"${font.cssFamily}", system-ui, sans-serif`,
    fontSize: `${settings.fontSizePx}px`,
    lineHeight: String(settings.lineHeight),
    letterSpacing: `${settings.letterSpacingEm}em`,
    fontWeight: actualWeight,
    fontStyle: useItalic ? "italic" : "normal",
    ...(openTypeCss.style as CSSProperties),
  };

  return (
    <div className="glyph-preview" style={specimenStyle}>
      {settings.customSample.trim().length > 0 && (
        <div className="glyph-row glyph-row--sample">
          <span className="glyph-row__tag">Sample</span>
          <p className="glyph-row__text">{settings.customSample}</p>
        </div>
      )}
      {settings.showUppercase && (
        <div className="glyph-row">
          <span className="glyph-row__tag">A–Z</span>
          <p className="glyph-row__text">{GLYPH_STRINGS.uppercase}</p>
        </div>
      )}
      {settings.showLowercase && (
        <div className="glyph-row">
          <span className="glyph-row__tag">a–z</span>
          <p className="glyph-row__text">{GLYPH_STRINGS.lowercase}</p>
        </div>
      )}
      {settings.showNumbersSymbols && (
        <div className="glyph-row">
          <span className="glyph-row__tag">0–9 &amp; Sym</span>
          <p className="glyph-row__text">{GLYPH_STRINGS.numbersSymbols}</p>
        </div>
      )}
      {settings.showConfusables && !compact && (
        <div className="glyph-row">
          <span className="glyph-row__tag">Pairs</span>
          <p className="glyph-row__text">{GLYPH_STRINGS.confusables}</p>
        </div>
      )}
    </div>
  );
}
