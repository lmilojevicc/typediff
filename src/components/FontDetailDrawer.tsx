import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { pickClosestWeight } from "../lib/bunny";
import { copyText } from "../lib/clipboard";
import {
  saveDownload,
  fontDownload,
  NETWORK_TIMEOUT_MS,
  type FontDownload,
} from "../lib/download";
import { quoteFamily } from "../lib/family";
import { nerdReleaseAsset } from "../lib/codeTags";
import { cssSnippet, licenseBlock, sourcePageUrl } from "../lib/fontInfo";
import { formatSourceLabel, getCommercialBadge } from "../lib/fontLoader";
import { ensureFontReady } from "../lib/fontReady";
import { MOTION } from "../lib/motion";
import { useBackdropClose } from "../lib/useBackdropClose";
import { useModalDialog } from "../lib/useModalDialog";
import { usePresence } from "../lib/usePresence";
import type { NerdLookup } from "../lib/nerdfonts";
import type { FontEntry } from "../types";
import { CloseIcon, CopyIcon, DownloadIcon } from "./Icons";
import { SampleField } from "./SampleField";
import { categoryLabel } from "../lib/defaults";

export type DetailSection = "details" | "license";

interface FontDetailDrawerProps {
  open: boolean;
  /** The variant whose file, licence and CSS are shown. */
  font: FontEntry | null;
  /** Every source of the same family; a family can be licensed differently per source. */
  variants: FontEntry[];
  section: DetailSection;
  sampleText: string;
  onSampleChange: (value: string) => void;
  nerd: NerdLookup | null;
  onClose: () => void;
  onToast: (message: string) => void;
}

const SPECIMEN_WEIGHT = 400;

/**
 * One drawer for everything a person needs to leave with the font: what it looks like,
 * which weights exist, where it comes from, what the licence allows, the CSS to use it,
 * and the files. Every source names its licence differently, so the licence section
 * covers each variant of the family rather than one blended verdict.
 */
export function FontDetailDrawer({
  open,
  font,
  variants,
  section,
  sampleText,
  onSampleChange,
  nerd,
  onClose,
  onToast,
}: FontDetailDrawerProps): JSX.Element {
  const dialogRef = useModalDialog(open, onClose);
  const presence = usePresence(open, MOTION.exitUnmount);
  useBackdropClose(dialogRef, onClose);
  const licenseRef = useRef<HTMLElement>(null);
  const [downloading, setDownloading] = useState(false);

  // Kept after closing so the drawer does not empty itself while it fades out.
  const [last, setLast] = useState<{
    font: FontEntry;
    variants: FontEntry[];
  } | null>(font ? { font, variants } : null);
  // Kept during render, not after it: the closing drawer still shows the last font.
  if (font && (last?.font !== font || last.variants !== variants)) {
    setLast({ font, variants });
  }

  const current = font ?? last?.font ?? null;
  const shownVariants = font ? variants : (last?.variants ?? []);

  // A badge opens the drawer on its licence section; the deep link has to be visible and
  // announced, not just scrolled to.
  useEffect(() => {
    if (!open || section !== "license") return undefined;
    const timer = window.setTimeout(() => {
      licenseRef.current?.scrollIntoView({ block: "start" });
      licenseRef.current?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, section, font?.id]);

  useEffect(() => {
    if (!downloading) return;
    // A stalled fetch must not leave the button spinning forever.
    const timer = window.setTimeout(() => setDownloading(false), NETWORK_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [downloading]);

  const weight = current
    ? pickClosestWeight(current.weights, SPECIMEN_WEIGHT)
    : SPECIMEN_WEIGHT;

  // The face has to be in the document before the specimen means anything.
  useEffect(() => {
    if (!open || !font) return;
    void ensureFontReady(
      font,
      pickClosestWeight(font.weights, SPECIMEN_WEIGHT),
      false,
      sampleText || "Aa",
    );
  }, [open, font, sampleText]);

  const download: FontDownload | null = current ? fontDownload(current) : null;
  const sourceUrl = current ? sourcePageUrl(current) : null;
  const snippet = current ? cssSnippet(current) : null;
  const nerdUrl = current ? nerdReleaseAsset(current.familyName, nerd) : null;
  const familyStyle = current
    ? `${quoteFamily(current.cssFamily)}, system-ui, sans-serif`
    : "inherit";

  const runDownload = async (): Promise<void> => {
    if (!download || !current || downloading) return;
    setDownloading(true);
    try {
      const result = await saveDownload(download, current.familyName);
      onToast(result.message);
    } finally {
      setDownloading(false);
    }
  };

  const copyCss = async (): Promise<void> => {
    if (!snippet) return;
    const result = await copyText(snippet);
    onToast(result === "copied" ? "CSS copied" : "Couldn’t copy — select the CSS and copy it.");
  };

  const downloadLabel = ((): string => {
    if (!download) return "";
    if (download.kind === "none") return "";
    if (download.kind === "pack") {
      return `Download ${download.files.length} ${download.files.length === 1 ? "file" : "files"} as a zip`;
    }
    return download.kind === "open"
      ? "Download zip from Fontshare"
      : "Download zip";
  })();

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog detail-drawer"
      aria-modal="true"
      aria-labelledby="font-detail-title"
    >
      {presence.mounted && current && (
        <div className="modal-panel detail-drawer__panel">
          <header className="modal-header">
            <div className="detail-drawer__heading">
              <h2 id="font-detail-title" className="modal-title">
                {current.familyName}
              </h2>
              <p className="modal-subtitle">
                {shownVariants
                  .map((variant) => formatSourceLabel(variant))
                  .filter((label, index, all) => all.indexOf(label) === index)
                  .join(" · ")}
                {current.category !== "unknown" ? ` · ${categoryLabel(current.category)}` : ""}
                {current.isVariable ? " · Variable" : ""}
              </p>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Close font details"
              onClick={onClose}
            >
              <CloseIcon size={16} />
            </button>
          </header>

          <div className="modal-body detail-drawer__body">
            <section className="detail-section">
              <h3 className="detail-section__title">Specimen</h3>
              <SampleField
                className="detail-drawer__specimen"
                value={sampleText}
                onInput={onSampleChange}
                label={`Sample text, shown in ${current.familyName}`}
                placeholder="Type to set the sample…"
                style={{
                  fontFamily: familyStyle,
                  fontSize: "1.5rem",
                  lineHeight: "1.35",
                  fontWeight: weight,
                }}
              />
              <p className="field-hint">
                The sample is the one shared by every font in the app; editing it here
                edits it everywhere.
              </p>
            </section>

            <section className="detail-section">
              <h3 className="detail-section__title">
                Weights &amp; styles
                <span className="detail-section__count tabular">
                  {current.weights.length}{" "}
                  {current.weights.length === 1 ? "weight" : "weights"}
                  {current.styles.includes("italic") ? " · italic" : ""}
                </span>
              </h3>
              <ul className="detail-weights">
                {current.weights.map((entry) => (
                  <li key={entry} className="detail-weights__item">
                    <span
                      className="detail-weights__sample"
                      style={{ fontFamily: familyStyle, fontWeight: entry }}
                      aria-hidden="true"
                    >
                      Aa
                    </span>
                    <span className="detail-weights__label tabular">{entry}</span>
                  </li>
                ))}
                {current.styles.includes("italic") && (
                  <li className="detail-weights__item">
                    <span
                      className="detail-weights__sample"
                      style={{ fontFamily: familyStyle, fontStyle: "italic" }}
                      aria-hidden="true"
                    >
                      Aa
                    </span>
                    <span className="detail-weights__label">italic</span>
                  </li>
                )}
              </ul>
            </section>

            <section className="detail-section">
              <h3 className="detail-section__title">Sources</h3>
              <ul className="detail-sources">
                {shownVariants.map((variant) => {
                  const badge = getCommercialBadge(variant);
                  const page = sourcePageUrl(variant);
                  return (
                    <li key={variant.id} className="detail-sources__item">
                      <span className="detail-sources__name">
                        {formatSourceLabel(variant)}
                      </span>
                      <button
                        type="button"
                        className={`badge badge--license badge--license-${badge.status}`}
                        title={`${badge.title}. Open the licence section.`}
                        onClick={() => {
                          licenseRef.current?.scrollIntoView({ block: "start" });
                          licenseRef.current?.focus({ preventScroll: true });
                        }}
                      >
                        <span>{badge.label}</span>
                      </button>
                      <span className="detail-sources__meta tabular">
                        {variant.weights.length}{" "}
                        {variant.weights.length === 1 ? "weight" : "weights"}
                      </span>
                      {page && (
                        <a
                          className="detail-link"
                          href={page}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          Source page ↗
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>

            <section
              ref={licenseRef}
              id="font-detail-license"
              className="detail-section"
              tabIndex={-1}
              aria-labelledby="font-detail-license-title"
            >
              <h3 id="font-detail-license-title" className="detail-section__title">
                Licence
              </h3>
              {shownVariants.map((variant) => {
                const { badge, license, meaning } = licenseBlock(variant);
                return (
                  <div key={variant.id} className="license-block">
                    <div className="license-block__head">
                      <span className="license-block__source">
                        {formatSourceLabel(variant)}
                      </span>
                      <span
                        className={`badge badge--license badge--license-${badge.status}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="license-block__name">{license.name}</p>
                    <p className="license-block__use">{license.commercialUse}</p>
                    {/* Per source: two providers of one family can differ in status. */}
                    <p className="field-hint detail-license__meaning">{meaning}</p>
                    {license.termsUrl && (
                      <a
                        className="detail-link"
                        href={license.termsUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        Read the licence terms ↗
                      </a>
                    )}
                  </div>
                );
              })}
            </section>

            <section className="detail-section">
              <h3 className="detail-section__title">
                CSS
                <button
                  type="button"
                  className="btn btn--secondary btn--sm btn--icon-left"
                  onClick={() => void copyCss()}
                  disabled={!snippet}
                >
                  <CopyIcon size={12} />
                  <span>Copy CSS</span>
                </button>
              </h3>
              {snippet ? (
                <pre className="detail-code" translate={false}>
                  <code>{snippet}</code>
                </pre>
              ) : (
                <p className="field-hint">
                  {current.source === "local" || current.source === "system"
                    ? "There is no hosted CSS for a font that lives on this device."
                    : "This font’s face files have not loaded yet, so there is nothing to copy."}
                </p>
              )}
            </section>

            <section className="detail-section">
              <h3 className="detail-section__title">Get the font</h3>
              {download && download.kind !== "none" ? (
                <>
                  <button
                    type="button"
                    className="btn btn--primary btn--sm btn--icon-left"
                    onClick={() => void runDownload()}
                    disabled={downloading}
                  >
                    <DownloadIcon size={16} />
                    <span>{downloading ? "Preparing…" : downloadLabel}</span>
                  </button>
                  <p className="field-hint">{download.note}</p>
                </>
              ) : (
                <p className="field-hint">
                  {download && download.kind === "none"
                    ? download.reason
                    : "Nothing to download."}
                </p>
              )}
              {nerdUrl && (
                <p className="field-hint">
                  <a
                    className="detail-link"
                    href={nerdUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    Nerd Fonts patched version (GitHub release zip) ↗
                  </a>{" "}
                  — patched with the icon sets Code mode shows.
                </p>
              )}
              {sourceUrl && (
                <p className="field-hint">
                  Prefer the foundry?{" "}
                  <a
                    className="detail-link"
                    href={sourceUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    Open the source page ↗
                  </a>
                </p>
              )}
            </section>
          </div>
        </div>
      )}
    </dialog>
  );
}
