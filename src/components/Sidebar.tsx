import type { JSX, RefObject } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { CATEGORY_OPTIONS, DEFAULT_SCALE_SLOTS } from "../lib/defaults";
import type {
  CategoryFilter,
  CollectionFilter,
  ComparisonMode,
  GlyphSettings,
  LicenseFilter,
  ScaleSlot,
  SourceFilter,
} from "../types";
import { CloseIcon, SearchIcon, StarIcon, UploadIcon } from "./Icons";

interface SidebarProps {
  isMobileViewport: boolean;
  desktopCollapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  closeBtnRef: RefObject<HTMLButtonElement | null>;
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  collectionFilter: CollectionFilter;
  onCollectionChange: (value: CollectionFilter) => void;
  favoritesCount: number;
  sourceFilter: SourceFilter;
  onSourceChange: (value: SourceFilter) => void;
  googleCount: number;
  fontshareCount: number;
  fontsourceCount: number;
  localCount: number;
  categoryFilter: CategoryFilter;
  onCategoryChange: (value: CategoryFilter) => void;
  licenseFilter: LicenseFilter;
  onLicenseChange: (value: LicenseFilter) => void;
  commercialCount: number;
  nonCommercialCount: number;
  verifyCount: number;
  fileInputRef: RefObject<HTMLInputElement | null>;
  folderInputRef: RefObject<HTMLInputElement | null>;
  onFilesSelected: (files: FileList) => void;
  importingSystem: boolean;
  onSystemImport: () => void;
  localStatus: string | null;
  comparisonMode: ComparisonMode;
  glyphSettings: GlyphSettings;
  onGlyphSettingsChange: (
    updater: (prev: GlyphSettings) => GlyphSettings,
  ) => void;
  scaleSlots: ScaleSlot[];
  onScaleSlotsReset: (slots: ScaleSlot[]) => void;
  onOpenScaleConfig: () => void;
}

export function Sidebar({
  isMobileViewport,
  desktopCollapsed,
  mobileOpen,
  onCloseMobile,
  closeBtnRef,
  searchInputRef,
  searchQuery,
  onSearchChange,
  collectionFilter,
  onCollectionChange,
  favoritesCount,
  sourceFilter,
  onSourceChange,
  googleCount,
  fontshareCount,
  fontsourceCount,
  localCount,
  categoryFilter,
  onCategoryChange,
  licenseFilter,
  onLicenseChange,
  commercialCount,
  nonCommercialCount,
  verifyCount,
  fileInputRef,
  folderInputRef,
  onFilesSelected,
  importingSystem,
  onSystemImport,
  localStatus,
  comparisonMode,
  glyphSettings,
  onGlyphSettingsChange,
  scaleSlots,
  onScaleSlotsReset,
  onOpenScaleConfig,
}: SidebarProps): JSX.Element {
  const sidebarRef = useRef<HTMLDivElement>(null);
  const activeFilterCount =
    (sourceFilter !== "all" ? 1 : 0) +
    (categoryFilter !== "all" ? 1 : 0) +
    (licenseFilter !== "all" ? 1 : 0);

  useEffect(() => {
    const el = sidebarRef.current;
    if (!el) return;
    if (isMobileViewport && mobileOpen) {
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-modal", "true");
    } else {
      el.setAttribute("role", "complementary");
      el.removeAttribute("aria-modal");
    }
  }, [isMobileViewport, mobileOpen]);

  return (
    <div
      ref={sidebarRef}
      id="controls-sidebar"
      className={`sidebar ${mobileOpen ? "is-open" : ""}`}
      aria-label="Font filters and typography controls"
      inert={isMobileViewport ? !mobileOpen : desktopCollapsed}
    >
      <div className="sidebar__inner">
        <div className="sidebar__mobile-head">
          <span>Filters &amp; Controls</span>
          <button
            ref={closeBtnRef}
            type="button"
            className="icon-btn"
            aria-label="Close sidebar"
            onClick={onCloseMobile}
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="sidebar-group">
          <label className="sr-only" for="font-search-input">
            Search fonts by name
          </label>
          <div className="search-field">
            <SearchIcon size={15} className="search-field__icon" />
            <input
              ref={searchInputRef}
              id="font-search-input"
              type="search"
              className="text-input search-field__input"
              placeholder="Search fonts… ( / )"
              value={searchQuery}
              onInput={(e) =>
                onSearchChange((e.target as HTMLInputElement).value)
              }
            />
          </div>

          <fieldset className="segmented segmented--full">
            <legend className="sr-only">Collection</legend>
            <button
              type="button"
              className={`segmented__btn ${collectionFilter === "all" ? "is-active" : ""}`}
              aria-pressed={collectionFilter === "all"}
              onClick={() => onCollectionChange("all")}
            >
              All
            </button>
            <button
              type="button"
              className={`segmented__btn ${collectionFilter === "favorites" ? "is-active" : ""}`}
              aria-pressed={collectionFilter === "favorites"}
              onClick={() => onCollectionChange("favorites")}
            >
              <StarIcon size={13} filled={collectionFilter === "favorites"} />
              <span>Favorites</span>
              <span className="count-pill tabular">{favoritesCount}</span>
            </button>
          </fieldset>
        </div>

        <details className="sidebar-filters">
          <summary className="sidebar-filters__summary">
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="count-pill tabular">{activeFilterCount}</span>
            )}
            <span className="sidebar-filters__hint">
              {activeFilterCount > 0 ? "active" : "source · category · license"}
            </span>
          </summary>
          <div className="sidebar-filters__body">
            <div className="sidebar-group">
              <span className="sidebar-label">Source</span>
              <fieldset className="chip-group">
                <legend className="sr-only">Font source filter</legend>
                {(
                  [
                    { id: "all", label: "All" },
                    {
                      id: "google",
                      label:
                        googleCount > 0
                          ? `Google Fonts (${googleCount})`
                          : "Google Fonts",
                    },
                    { id: "fontshare", label: `Fontshare (${fontshareCount})` },
                    {
                      id: "fontsource",
                      label:
                        fontsourceCount > 0
                          ? `Fontsource (${fontsourceCount})`
                          : "Fontsource",
                    },
                    { id: "local", label: `Local (${localCount})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`filter-chip tabular ${sourceFilter === opt.id ? "is-active" : ""}`}
                    aria-pressed={sourceFilter === opt.id}
                    onClick={() => onSourceChange(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </fieldset>
            </div>

            <div className="sidebar-group">
              <span className="sidebar-label">Category</span>
              <fieldset className="chip-group">
                <legend className="sr-only">Font category filter</legend>
                {CATEGORY_OPTIONS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`filter-chip ${categoryFilter === cat.id ? "is-active" : ""}`}
                    aria-pressed={categoryFilter === cat.id}
                    onClick={() => onCategoryChange(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </fieldset>
            </div>

            <div className="sidebar-group">
              <span className="sidebar-label">License</span>
              <fieldset className="chip-group">
                <legend className="sr-only">Commercial license filter</legend>
                {(
                  [
                    { id: "all", label: "All" },
                    {
                      id: "commercial",
                      label: `Commercial OK (${commercialCount})`,
                    },
                    {
                      id: "non-commercial",
                      label: `Non-Commercial (${nonCommercialCount})`,
                    },
                    { id: "verify", label: `Check License (${verifyCount})` },
                  ] as const
                ).map((lic) => (
                  <button
                    key={lic.id}
                    type="button"
                    className={`filter-chip tabular ${licenseFilter === lic.id ? "is-active" : ""}`}
                    aria-pressed={licenseFilter === lic.id}
                    onClick={() => onLicenseChange(lic.id)}
                  >
                    {lic.label}
                  </button>
                ))}
              </fieldset>
            </div>

            <div className="sidebar-group">
              <span className="sidebar-label">Local Fonts</span>
              <div className="local-box">
                <p className="local-box__hint">
                  Drop <code>.ttf</code>, <code>.otf</code>, <code>.woff</code>,
                  or <code>.woff2</code> files/folders anywhere—parsed locally
                  in your browser.
                </p>
                <div className="local-box__actions">
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm btn--icon-left"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UploadIcon size={13} strokeWidth={2} />
                    <span>Files</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm btn--icon-left"
                    onClick={() => folderInputRef.current?.click()}
                  >
                    <UploadIcon size={13} strokeWidth={2} />
                    <span>Folder</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={importingSystem}
                    onClick={onSystemImport}
                  >
                    <span>{importingSystem ? "Scanning…" : "System"}</span>
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".ttf,.otf,.woff,.woff2"
                  hidden
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(e) => {
                    const files = (e.target as HTMLInputElement).files;
                    if (files) onFilesSelected(files);
                    (e.target as HTMLInputElement).value = "";
                  }}
                />
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  // @ts-expect-error webkitdirectory is standard in desktop browsers for folder picking
                  webkitdirectory=""
                  hidden
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(e) => {
                    const files = (e.target as HTMLInputElement).files;
                    if (files) onFilesSelected(files);
                    (e.target as HTMLInputElement).value = "";
                  }}
                />
                <p className="local-box__status" role="status">
                  {localStatus ?? ""}
                </p>
              </div>
            </div>
          </div>
        </details>

        <div className="sidebar-group">
          <div className="sidebar-label-row">
            <span className="sidebar-label">
              {comparisonMode === "glyphs"
                ? "Glyph Controls"
                : "Scale & Paragraphs"}
            </span>
          </div>

          <div className="sidebar-panel" key={comparisonMode}>
            {comparisonMode === "glyphs" ? (
              <div className="controls-stack">
                <label className="field-block">
                  <span className="field-block__label">Sample text</span>
                  <textarea
                    className="text-input textarea-input"
                    rows={3}
                    value={glyphSettings.customSample}
                    onInput={(e) =>
                      onGlyphSettingsChange((s) => ({
                        ...s,
                        customSample: (e.target as HTMLTextAreaElement).value,
                      }))
                    }
                  />
                </label>

                <label className="slider-field">
                  <div className="slider-field__head">
                    <span>Size</span>
                    <span className="tabular">
                      {glyphSettings.fontSizePx}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={14}
                    max={64}
                    step={1}
                    value={glyphSettings.fontSizePx}
                    onInput={(e) =>
                      onGlyphSettingsChange((s) => ({
                        ...s,
                        fontSizePx: Number(
                          (e.target as HTMLInputElement).value,
                        ),
                      }))
                    }
                  />
                </label>

                <label className="slider-field">
                  <div className="slider-field__head">
                    <span>Weight</span>
                    <span className="tabular">{glyphSettings.weight}</span>
                  </div>
                  <input
                    type="range"
                    min={100}
                    max={900}
                    step={100}
                    value={glyphSettings.weight}
                    onInput={(e) =>
                      onGlyphSettingsChange((s) => ({
                        ...s,
                        weight: Number((e.target as HTMLInputElement).value),
                      }))
                    }
                  />
                </label>

                <label className="slider-field">
                  <div className="slider-field__head">
                    <span>Line height</span>
                    <span className="tabular">
                      {glyphSettings.lineHeight.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.0}
                    max={2.2}
                    step={0.05}
                    value={glyphSettings.lineHeight}
                    onInput={(e) =>
                      onGlyphSettingsChange((s) => ({
                        ...s,
                        lineHeight: Number(
                          (e.target as HTMLInputElement).value,
                        ),
                      }))
                    }
                  />
                </label>

                <label className="slider-field">
                  <div className="slider-field__head">
                    <span>Tracking</span>
                    <span className="tabular">
                      {glyphSettings.letterSpacingEm.toFixed(3)}em
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-0.05}
                    max={0.2}
                    step={0.005}
                    value={glyphSettings.letterSpacingEm}
                    onInput={(e) =>
                      onGlyphSettingsChange((s) => ({
                        ...s,
                        letterSpacingEm: Number(
                          (e.target as HTMLInputElement).value,
                        ),
                      }))
                    }
                  />
                </label>

                <div className="check-grid">
                  <label className="checkbox-inline">
                    <input
                      type="checkbox"
                      checked={glyphSettings.showUppercase}
                      onChange={(e) =>
                        onGlyphSettingsChange((s) => ({
                          ...s,
                          showUppercase: (e.target as HTMLInputElement).checked,
                        }))
                      }
                    />
                    <span>A–Z</span>
                  </label>
                  <label className="checkbox-inline">
                    <input
                      type="checkbox"
                      checked={glyphSettings.showLowercase}
                      onChange={(e) =>
                        onGlyphSettingsChange((s) => ({
                          ...s,
                          showLowercase: (e.target as HTMLInputElement).checked,
                        }))
                      }
                    />
                    <span>a–z</span>
                  </label>
                  <label className="checkbox-inline">
                    <input
                      type="checkbox"
                      checked={glyphSettings.showNumbersSymbols}
                      onChange={(e) =>
                        onGlyphSettingsChange((s) => ({
                          ...s,
                          showNumbersSymbols: (e.target as HTMLInputElement)
                            .checked,
                        }))
                      }
                    />
                    <span>0–9 &amp; Sym</span>
                  </label>
                  <label className="checkbox-inline">
                    <input
                      type="checkbox"
                      checked={glyphSettings.showConfusables}
                      onChange={(e) =>
                        onGlyphSettingsChange((s) => ({
                          ...s,
                          showConfusables: (e.target as HTMLInputElement)
                            .checked,
                        }))
                      }
                    />
                    <span>Pairs</span>
                  </label>
                  <label className="checkbox-inline">
                    <input
                      type="checkbox"
                      checked={glyphSettings.italic}
                      onChange={(e) =>
                        onGlyphSettingsChange((s) => ({
                          ...s,
                          italic: (e.target as HTMLInputElement).checked,
                        }))
                      }
                    />
                    <span>Italic</span>
                  </label>
                </div>
              </div>
            ) : (
              <div className="scale-summary">
                <ul className="scale-summary__list">
                  {scaleSlots.map((slot) => (
                    <li key={slot.id} className="scale-summary__row">
                      <span>{slot.label}</span>
                      <span className="tabular">
                        {slot.sizePx}px ·{" "}
                        {slot.kind === "ramp" ? "All" : slot.weight}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="scale-summary__actions">
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={onOpenScaleConfig}
                  >
                    Edit scale &amp; copy
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => onScaleSlotsReset(DEFAULT_SCALE_SLOTS)}
                  >
                    Reset
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
