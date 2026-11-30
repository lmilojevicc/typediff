import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { useBackdropClose } from "../lib/useBackdropClose";
import { DEFAULT_OPENTYPE_STATE } from "../lib/defaults";
import { formatSourceLabel, loadRemoteFont } from "../lib/fontLoader";
import {
  buildOpenTypePresentation,
  CHARACTER_VARIANT_TAGS,
  STANDARD_OPENTYPE_FEATURES,
  STYLISTIC_SET_TAGS,
} from "../lib/opentype";
import { usePresence } from "../lib/usePresence";
import type { FontEntry, OpenTypeFeatureState } from "../types";
import { CheckIcon, CloseIcon, CopyIcon, PlusIcon } from "./Icons";
import { MOTION } from "../lib/motion";

interface OpenTypeEditorProps {
  open: boolean;
  value: OpenTypeFeatureState;
  onChange: (next: OpenTypeFeatureState) => void;
  onClose: () => void;
  previewFont: FontEntry | null;
  availableFonts: FontEntry[];
  onSelectPreviewFont: (fontId: string) => void;
  isCompared?: boolean;
  onToggleCompare?: (fontId: string) => void;
  onUseGlobal?: () => void;
  title?: string;
}

const OPENTYPE_SPECIMEN_DEFAULT =
  "Sphinx fi fl 0123456789 1/2 3/4 -> != Small Caps & Alternates (a g Q R)";

export function OpenTypeEditor({
  open,
  value,
  onChange,
  onClose,
  previewFont,
  availableFonts,
  onSelectPreviewFont,
  isCompared = false,
  onToggleCompare,
  onUseGlobal,
  title = "OpenType Features",
}: OpenTypeEditorProps): JSX.Element | null {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const [customTagInput, setCustomTagInput] = useState("");
  const [previewText, setPreviewText] = useState(OPENTYPE_SPECIMEN_DEFAULT);
  const [copied, setCopied] = useState(false);
  const panelPresence = usePresence(open, MOTION.exitUnmount);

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
    if (open && previewFont) {
      void loadRemoteFont(previewFont);
    }
  }, [open, previewFont]);

  const detectedSet = new Set(previewFont?.detectedFeatures ?? []);
  const hasDetectedInfo = Boolean(
    previewFont?.detectedFeatures && previewFont.detectedFeatures.length > 0,
  );
  const openTypeCss = buildOpenTypePresentation(value);

  const toggleStandard = (
    tag: (typeof STANDARD_OPENTYPE_FEATURES)[number]["tag"],
  ): void => {
    const next = { ...value, [tag]: !value[tag] };
    // Keep mutually exclusive numeric pairs coherent when toggled on.
    if (tag === "tnum" && next.tnum) next.pnum = false;
    if (tag === "pnum" && next.pnum) next.tnum = false;
    if (tag === "onum" && next.onum) next.lnum = false;
    if (tag === "lnum" && next.lnum) next.onum = false;
    onChange(next);
  };

  const toggleSet = (
    listKey: "stylisticSets" | "characterVariants",
    tag: string,
  ): void => {
    const current = value[listKey];
    const nextList = current.includes(tag)
      ? current.filter((item) => item !== tag)
      : [...current, tag].sort((a, b) => a.localeCompare(b));
    onChange({ ...value, [listKey]: nextList });
  };

  const handleAddCustomTag = (e: Event): void => {
    e.preventDefault();
    const cleaned = customTagInput.trim();
    if (!/^[a-zA-Z0-9 ]{4}$/.test(cleaned)) return;
    if (!value.customTags.includes(cleaned)) {
      onChange({ ...value, customTags: [...value.customTags, cleaned] });
    }
    setCustomTagInput("");
  };

  const handleCopyCss = async (): Promise<void> => {
    const text =
      openTypeCss.cssLines.length > 0
        ? openTypeCss.cssLines.join("\n")
        : "/* Default OpenType settings */";
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  const groups: Array<{
    id: "ligatures" | "numerals" | "letters";
    label: string;
  }> = [
    { id: "ligatures", label: "Ligatures & Kerning" },
    { id: "numerals", label: "Figures & Fractions" },
    { id: "letters", label: "Capitals & Alternates" },
  ];

  useBackdropClose(dialogRef, onClose);

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog ot-dialog"
      aria-labelledby="ot-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {panelPresence.mounted && (
        <div className="modal-panel">
          <div className="modal-header">
            <div>
              <h2 id="ot-dialog-title" className="modal-title">
                {title}
              </h2>
              <p className="modal-subtitle">
                Toggle OpenType properties, stylistic sets, and character
                variants in real time.
              </p>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Close OpenType editor"
              onClick={onClose}
            >
              <CloseIcon size={18} />
            </button>
          </div>

          <div className="modal-body">
            <section
              className="ot-preview-box"
              aria-label="Live OpenType preview"
            >
              <div className="ot-preview-box__bar">
                <label className="inline-field">
                  <span className="inline-field__label">Preview font</span>
                  <select
                    className="select-control"
                    value={previewFont?.id ?? ""}
                    onChange={(e) =>
                      onSelectPreviewFont((e.target as HTMLSelectElement).value)
                    }
                  >
                    {(previewFont &&
                    !availableFonts
                      .slice(0, 120)
                      .some((f) => f.id === previewFont.id)
                      ? [previewFont, ...availableFonts.slice(0, 119)]
                      : availableFonts.slice(0, 120)
                    ).map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.familyName} ({formatSourceLabel(f)})
                      </option>
                    ))}
                  </select>
                </label>
                <div className="ot-preview-actions">
                  {hasDetectedInfo && (
                    <span
                      className="pill-meta"
                      title="Detected from SFNT GSUB/GPOS tables"
                    >
                      {detectedSet.size} SFNT tags detected
                    </span>
                  )}
                  {previewFont && onToggleCompare && (
                    <button
                      type="button"
                      className={`btn btn--sm btn--icon-left ${
                        isCompared ? "btn--primary" : "btn--secondary"
                      }`}
                      aria-pressed={isCompared}
                      onClick={() => onToggleCompare(previewFont.id)}
                    >
                      {isCompared ? (
                        <CheckIcon size={13} strokeWidth={2} />
                      ) : (
                        <PlusIcon size={13} strokeWidth={2} />
                      )}
                      <span>{isCompared ? "Comparing" : "Compare"}</span>
                    </button>
                  )}
                </div>
              </div>
              <p
                className="ot-preview-specimen"
                style={{
                  fontFamily: previewFont
                    ? `"${previewFont.cssFamily}", system-ui, sans-serif`
                    : "inherit",
                  ...openTypeCss.style,
                }}
              >
                {previewText || OPENTYPE_SPECIMEN_DEFAULT}
              </p>
              <label className="sr-only" htmlFor="ot-sample-input">
                Edit OpenType preview sample text
              </label>
              <input
                id="ot-sample-input"
                type="text"
                className="text-input"
                value={previewText}
                onInput={(e) =>
                  setPreviewText((e.target as HTMLInputElement).value)
                }
              />
              {previewFont?.source === "google" && (
                <div className="ot-subset-notice">
                  <p className="field-hint">
                    Google Fonts CDN builds often omit stylistic sets (
                    <code>ss01</code>–<code>ss20</code>) and character variants
                    — this varies by family. Fontshare and local{" "}
                    <code>.ttf</code>/<code>.otf</code> files keep them.
                  </p>
                  {availableFonts.some((f) => f.id === "fontshare:satoshi") && (
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => onSelectPreviewFont("fontshare:satoshi")}
                    >
                      Try Satoshi (Fontshare)
                    </button>
                  )}
                </div>
              )}
            </section>

            <div className="ot-groups">
              {groups.map((grp) => (
                <section key={grp.id} className="ot-section">
                  <h3 className="ot-section__title">{grp.label}</h3>
                  <div className="ot-toggle-grid">
                    {STANDARD_OPENTYPE_FEATURES.filter(
                      (f) => f.group === grp.id,
                    ).map((feat) => {
                      const active = value[feat.tag];
                      const shipped =
                        hasDetectedInfo && detectedSet.has(feat.tag);
                      return (
                        <button
                          key={feat.tag}
                          type="button"
                          className={`ot-chip ${active ? "is-active" : ""}`}
                          aria-pressed={active}
                          onClick={() => toggleStandard(feat.tag)}
                          title={feat.description}
                        >
                          <span className="ot-chip__top">
                            <code className="ot-tag">{feat.tag}</code>
                            {shipped && (
                              <span className="ot-dot" title="Present in font">
                                <span className="sr-only">
                                  {" "}
                                  (available in font)
                                </span>
                              </span>
                            )}
                          </span>
                          <span className="ot-chip__label">{feat.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}

              <section className="ot-section">
                <div className="ot-section__head">
                  <h3 className="ot-section__title">
                    Stylistic Sets (ss01–ss20)
                  </h3>
                  {value.stylisticSets.length > 0 && (
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => onChange({ ...value, stylisticSets: [] })}
                    >
                      Clear sets
                    </button>
                  )}
                </div>
                <div className="ot-matrix">
                  {STYLISTIC_SET_TAGS.map((tag) => {
                    const active = value.stylisticSets.includes(tag);
                    const shipped = hasDetectedInfo && detectedSet.has(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        className={`ot-cell ${active ? "is-active" : ""} ${shipped ? "is-shipped" : ""}`}
                        aria-pressed={active}
                        onClick={() => toggleSet("stylisticSets", tag)}
                        title={shipped ? `${tag} (detected in font)` : tag}
                      >
                        <span>{tag}</span>
                        {shipped && (
                          <span className="ot-dot">
                            <span className="sr-only">
                              {" "}
                              (available in font)
                            </span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="ot-section">
                <div className="ot-section__head">
                  <h3 className="ot-section__title">
                    Character Variants (cv01–cv10)
                  </h3>
                  {value.characterVariants.length > 0 && (
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() =>
                        onChange({ ...value, characterVariants: [] })
                      }
                    >
                      Clear variants
                    </button>
                  )}
                </div>
                <div className="ot-matrix ot-matrix--compact">
                  {CHARACTER_VARIANT_TAGS.map((tag) => {
                    const active = value.characterVariants.includes(tag);
                    const shipped = hasDetectedInfo && detectedSet.has(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        className={`ot-cell ${active ? "is-active" : ""} ${shipped ? "is-shipped" : ""}`}
                        aria-pressed={active}
                        title={shipped ? `${tag} (detected in font)` : tag}
                        onClick={() => toggleSet("characterVariants", tag)}
                      >
                        <span>{tag}</span>
                        {shipped && (
                          <span className="ot-dot">
                            <span className="sr-only">
                              {" "}
                              (available in font)
                            </span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="ot-section">
                <h3 className="ot-section__title">Custom Feature Tags</h3>
                <form className="custom-tag-form" onSubmit={handleAddCustomTag}>
                  <label className="sr-only" htmlFor="custom-ot-tag">
                    4-character OpenType feature tag
                  </label>
                  <input
                    id="custom-ot-tag"
                    type="text"
                    maxLength={4}
                    placeholder="e.g. salt, titl, ordn"
                    className="text-input"
                    value={customTagInput}
                    onInput={(e) =>
                      setCustomTagInput((e.target as HTMLInputElement).value)
                    }
                  />
                  <button type="submit" className="btn btn--secondary">
                    Add tag
                  </button>
                </form>
                {value.customTags.length > 0 && (
                  <div className="tag-list">
                    {value.customTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        className="tag-pill"
                        aria-label={`Remove custom tag ${tag}`}
                        onClick={() =>
                          onChange({
                            ...value,
                            customTags: value.customTags.filter(
                              (t) => t !== tag,
                            ),
                          })
                        }
                      >
                        <code>{tag}</code>
                        <CloseIcon size={12} />
                      </button>
                    ))}
                  </div>
                )}
                {hasDetectedInfo && (
                  <p className="field-hint">
                    Detected tags in {previewFont?.familyName}:{" "}
                    {previewFont?.detectedFeatures?.join(", ")}
                  </p>
                )}
              </section>
            </div>
          </div>

          <div className="modal-footer">
            <div className="css-output">
              <code>
                {openTypeCss.cssLines.length > 0
                  ? openTypeCss.cssLines.join(" ")
                  : "Default OpenType rendering"}
              </code>
            </div>
            <div className="modal-footer__actions">
              {onUseGlobal && (
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => {
                    onUseGlobal();
                    onClose();
                  }}
                >
                  Use global
                </button>
              )}
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => onChange({ ...DEFAULT_OPENTYPE_STATE })}
              >
                Reset
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--icon-left"
                onClick={handleCopyCss}
              >
                {copied ? (
                  <CheckIcon size={14} strokeWidth={2} />
                ) : (
                  <CopyIcon size={14} strokeWidth={2} />
                )}
                <span>{copied ? "Copied" : "Copy CSS"}</span>
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={onClose}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
