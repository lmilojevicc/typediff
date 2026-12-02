import type { JSX, RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import {
  codeFilterRows,
  type CodeFilterCounts,
  type CodeFilters,
  type CodeTags,
} from "../lib/codeTags";
import { CATEGORY_OPTIONS } from "../lib/defaults";
import type {
  CategoryFilter,
  CollectionFilter,
  ComparisonMode,
  FontEntry,
  ItalicFilter,
  LicenseFilter,
  ScaleSlot,
  SourceFilter,
  SpecimenSettings,
  WeightFilter,
} from "../types";
import type { FontFamily } from "../lib/families";
import { AddFontsPanel } from "./AddFontsPanel";
import { CloseIcon, DownloadIcon, SearchIcon, StarIcon, UploadIcon } from "./Icons";

/* The reader's own choice for the Filters disclosure; absent means the responsive
   default below. */
const FILTERS_OPEN_KEY = "typediff:sidebar-filters-open-v1";

function readFiltersOpen(): boolean | null {
  try {
    const raw = localStorage.getItem(FILTERS_OPEN_KEY);
    return raw === null ? null : raw === "true";
  } catch {
    return null;
  }
}

/* Stand-ins the width of a count still on its way, so chips do not rewrap on arrival. */
const PENDING_COUNTS: Partial<Record<string, string>> = {
  google: "0,000",
  fontsource: "000",
  programmingfonts: "000",
};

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
  /** The remote catalogues are still arriving: counts hold their width until known. */
  catalogPending: boolean;
  googleCount: number;
  fontshareCount: number;
  fontsourceCount: number;
  programmingfontsCount: number;
  codefontsCount: number;
  collletttivoCount: number;
  openfoundryCount: number;
  systemCount: number;
  localCount: number;
  categoryFilter: CategoryFilter;
  onCategoryChange: (value: CategoryFilter) => void;
  licenseFilter: LicenseFilter;
  onLicenseChange: (value: LicenseFilter) => void;
  weightFilter: WeightFilter;
  onWeightChange: (value: WeightFilter) => void;
  italicFilter: ItalicFilter;
  onItalicChange: (value: ItalicFilter) => void;
  codeFilters: CodeFilters;
  onCodeFiltersChange: (patch: Partial<CodeFilters>) => void;
  codeCounts: CodeFilterCounts;
  onClearFilters: () => void;
  scriptFilter: string;
  scriptOptions: Array<{ id: string; label: string; count: number }>;
  onScriptChange: (value: string) => void;
  groupLanguages: boolean;
  groupedVariantCount: number;
  onGroupLanguagesChange: (value: boolean) => void;
  styleCounts: {
    single: number;
    multiple: number;
    variable: number;
    hasItalic: number;
    noItalic: number;
  };
  commercialCount: number;
  nonCommercialCount: number;
  verifyCount: number;
  systemLicenseCount: number;
  fileInputRef: RefObject<HTMLInputElement | null>;
  folderInputRef: RefObject<HTMLInputElement | null>;
  onFilesSelected: (files: FileList) => void;
  importingSystem: boolean;
  onSystemImport: () => void;
  localStatus: string | null;
  /** Every local font kept in this browser, with the ones awaiting permission. */
  localFontList: Array<{
    id: string;
    name: string;
    detail: string;
    disconnected: boolean;
  }>;
  onRemoveLocalFont: (fontId: string) => void;
  onReconnectSystemFonts: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  comparisonMode: ComparisonMode;
  specimen: SpecimenSettings;
  onSpecimenChange: (
    updater: (prev: SpecimenSettings) => SpecimenSettings,
  ) => void;
  scaleSlots: ScaleSlot[];
  /** Back to the shipped scale and copy, phone sizes on a phone. */
  onScaleSlotsReset: () => void;
  /** Size, weight, line height, tracking and italic back to the defaults. */
  onSpecimenReset: () => void;
  /** In Compare the sidebar is the Add fonts panel instead of the Browse controls. */
  addPanel?: {
    families: FontFamily[];
    comparedFamilies: Set<string>;
    sampleText: string;
    sampleWeight: number;
    codeTags: Map<string, CodeTags>;
    searchRef: RefObject<HTMLInputElement | null>;
    onAdd: (fontId: string) => void;
    onRemove: (fontId: string) => void;
    onPreview: (font: FontEntry | null) => void;
  };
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
  catalogPending,
  googleCount,
  fontshareCount,
  fontsourceCount,
  programmingfontsCount,
  codefontsCount,
  collletttivoCount,
  openfoundryCount,
  systemCount,
  localCount,
  categoryFilter,
  onCategoryChange,
  licenseFilter,
  onLicenseChange,
  weightFilter,
  onWeightChange,
  italicFilter,
  onItalicChange,
  codeFilters,
  onCodeFiltersChange,
  codeCounts,
  onClearFilters,
  scriptFilter,
  scriptOptions,
  onScriptChange,
  groupLanguages,
  groupedVariantCount,
  onGroupLanguagesChange,
  styleCounts,
  commercialCount,
  nonCommercialCount,
  verifyCount,
  systemLicenseCount,
  fileInputRef,
  folderInputRef,
  onFilesSelected,
  importingSystem,
  onSystemImport,
  onExportBackup,
  onImportBackup,
  localStatus,
  localFontList,
  onRemoveLocalFont,
  onReconnectSystemFonts,
  comparisonMode,
  specimen,
  onSpecimenChange,
  onSpecimenReset,
  scaleSlots,
  onScaleSlotsReset,
  addPanel,
}: SidebarProps): JSX.Element {
  const sidebarRef = useRef<HTMLDivElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  // Open on a desktop, folded in the phone drawer, unless the reader has said otherwise.
  // A 300px column holding search, a collection switch and two closed rows left ~600px
  // of empty paper, so the column read as broken rather than folded.
  const [initialFiltersOpen] = useState<boolean>(
    () => readFiltersOpen() ?? !isMobileViewport,
  );
  const activeFilterCount =
    (sourceFilter !== "all" ? 1 : 0) +
    (categoryFilter !== "all" ? 1 : 0) +
    (licenseFilter !== "all" ? 1 : 0) +
    (weightFilter !== "all" ? 1 : 0) +
    (italicFilter !== "all" ? 1 : 0) +
    (scriptFilter !== "all" ? 1 : 0);
  const activeCodeFilterCount = Object.values(codeFilters).filter(
    (v) => v !== "all",
  ).length;
  const codeRows = codeFilterRows(codeCounts);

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
      aria-label={
        addPanel ? "Add fonts to the comparison" : "Font filters and typography controls"
      }
      inert={isMobileViewport ? !mobileOpen : desktopCollapsed}
    >
      <div className={`sidebar__inner ${addPanel ? "sidebar__inner--fill" : ""}`}>
        <div className="sidebar__mobile-head">
          <span>{addPanel ? "Add fonts" : "Filters & Controls"}</span>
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

        {addPanel ? (
          <AddFontsPanel
            families={addPanel.families}
            comparedFamilies={addPanel.comparedFamilies}
            mode={comparisonMode}
            sampleText={addPanel.sampleText}
            sampleWeight={addPanel.sampleWeight}
            scaleSlots={scaleSlots}
            codeTags={addPanel.codeTags}
            codeFilters={codeFilters}
            onCodeFiltersChange={onCodeFiltersChange}
            codeCounts={codeCounts}
            searchRef={addPanel.searchRef}
            onAdd={addPanel.onAdd}
            onRemove={addPanel.onRemove}
            onPreview={addPanel.onPreview}
          />
        ) : (
          <>
        <div className="sidebar-group">
          <label className="sr-only" htmlFor="font-search-input">
            Search fonts by name
          </label>
          <div className="search-field">
            <SearchIcon size={16} className="search-field__icon" />
            <input
              ref={searchInputRef}
              id="font-search-input"
              type="search"
              name="q"
              className="text-input search-field__input"
              placeholder="Search fonts…"
              aria-keyshortcuts="/"
              autocomplete="off"
              spellcheck={false}
              value={searchQuery}
              onInput={(e) =>
                onSearchChange((e.target as HTMLInputElement).value)
              }
            />
            {!searchQuery && (
              <kbd className="search-field__kbd" aria-hidden="true">
                /
              </kbd>
            )}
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
              <StarIcon size={16} filled={collectionFilter === "favorites"} />
              <span>Favorites</span>
              <span className="count-pill tabular">{favoritesCount}</span>
            </button>
          </fieldset>
        </div>

        <details className="sidebar-filters" open={initialFiltersOpen}>
          <summary
            className="sidebar-filters__summary"
            onClick={(e) => {
              // Persist here, not on `toggle`: setting the open attribute at mount fires
              // a toggle event too, and writing the responsive default would follow the
              // reader to the other breakpoint as if they had chosen it. A click is
              // always a choice. The browser flips `open` after this handler runs, and
              // the Clear button inside the row stops propagation before it gets here.
              const el = e.currentTarget.parentElement;
              if (!(el instanceof HTMLDetailsElement)) return;
              try {
                localStorage.setItem(FILTERS_OPEN_KEY, String(!el.open));
              } catch {
                // Storage blocked: the section still opens for this visit.
              }
            }}
          >
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span
                className="count-pill tabular"
                aria-label={`${activeFilterCount} active`}
              >
                {activeFilterCount}
              </span>
            )}
            {activeFilterCount > 0 && (
              <button
                type="button"
                className="sidebar-filters__clear"
                aria-label="Clear all filters"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onClearFilters();
                }}
              >
                <CloseIcon size={12} />
                <span>Clear</span>
              </button>
            )}
          </summary>
          <div className="sidebar-filters__body">
            <div className="sidebar-group">
              <span className="sidebar-label">Source</span>
              <fieldset className="chip-group">
                <legend className="sr-only">Font source filter</legend>
                {(
                  [
                    { id: "all", label: "All", count: 0 },
                    { id: "google", label: "Google Fonts", count: googleCount },
                    { id: "fontshare", label: "Fontshare", count: fontshareCount },
                    {
                      id: "fontsource",
                      label: "Fontsource",
                      count: fontsourceCount,
                    },
                    {
                      id: "programmingfonts",
                      label: "Programming Fonts",
                      count: programmingfontsCount,
                    },
                    { id: "codefonts", label: "Code fonts", count: codefontsCount },
                    {
                      id: "collletttivo",
                      label: "Collletttivo",
                      count: collletttivoCount,
                    },
                    {
                      id: "openfoundry",
                      label: "Open Foundry",
                      count: openfoundryCount,
                    },
                    { id: "system", label: "System", count: systemCount },
                    { id: "local", label: "Uploaded", count: localCount },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`filter-chip ${sourceFilter === opt.id ? "is-active" : ""}`}
                    aria-pressed={sourceFilter === opt.id}
                    onClick={() => onSourceChange(opt.id)}
                  >
                    {opt.label}
                    {opt.count > 0 ? (
                      <span className="filter-chip__count tabular">
                        {opt.count.toLocaleString()}
                      </span>
                    ) : (
                      catalogPending &&
                      opt.id in PENDING_COUNTS && (
                        <span className="filter-chip__count tabular is-pending">
                          {PENDING_COUNTS[opt.id]}
                        </span>
                      )
                    )}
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
              <label className="sidebar-label" htmlFor="script-filter">
                Language
              </label>
              <div className="select-field">
                <select
                  id="script-filter"
                  className="select-control"
                  value={scriptFilter}
                  onChange={(e) =>
                    onScriptChange((e.target as HTMLSelectElement).value)
                  }
                >
                  <option value="all">Any writing system</option>
                  {scriptOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} ({opt.count})
                    </option>
                  ))}
                </select>
              </div>
              <div className="toggle-row">
                <input
                  id="group-languages"
                  type="checkbox"
                  className="toggle-row__input"
                  checked={groupLanguages}
                  onChange={(e) =>
                    onGroupLanguagesChange(
                      (e.target as HTMLInputElement).checked,
                    )
                  }
                />
                <label htmlFor="group-languages" className="toggle-row__text">
                  Group language versions
                  <span className="toggle-row__hint">
                    Folds{" "}
                    {catalogPending && groupedVariantCount === 0 ? (
                      <span className="is-pending">000</span>
                    ) : (
                      groupedVariantCount
                    )}{" "}
                    families like “Noto Sans Arabic”
                    into their parent.
                  </span>
                </label>
              </div>
            </div>

            <div className="sidebar-group">
              <span
                className="sidebar-label"
                title="What the foundry allows. A card's licence note opens the full terms."
              >
                Licence
              </span>
              <fieldset className="chip-group">
                <legend className="sr-only">Licence filter</legend>
                {(
                  [
                    { id: "all", label: "All", count: 0 },
                    { id: "commercial", label: "Commercial", count: commercialCount },
                    {
                      id: "non-commercial",
                      label: "Non-commercial",
                      count: nonCommercialCount,
                    },
                    { id: "verify", label: "Verify", count: verifyCount },
                    { id: "system", label: "System", count: systemLicenseCount },
                  ] as const
                ).map((lic) => (
                  <button
                    key={lic.id}
                    type="button"
                    className={`filter-chip ${licenseFilter === lic.id ? "is-active" : ""}`}
                    aria-pressed={licenseFilter === lic.id}
                    onClick={() => onLicenseChange(lic.id)}
                  >
                    {lic.label}
                    {lic.count > 0 && (
                      <span className="filter-chip__count tabular">
                        {lic.count.toLocaleString()}
                      </span>
                    )}
                  </button>
                ))}
              </fieldset>
              <p className="sidebar-hint">What the foundry allows.</p>
            </div>

            <div className="sidebar-group">
              <span className="sidebar-label">Weights</span>
              <label className="select-field">
                <span className="sr-only">Weight count filter</span>
                <select
                  className="select-control"
                  value={weightFilter}
                  onChange={(e) =>
                    onWeightChange(
                      (e.target as HTMLSelectElement).value as WeightFilter,
                    )
                  }
                >
                  <option value="all">Any weight count</option>
                  <option value="single">
                    Single weight ({styleCounts.single})
                  </option>
                  <option value="multiple">
                    2+ weights ({styleCounts.multiple})
                  </option>
                  <option value="variable">
                    Variable ({styleCounts.variable})
                  </option>
                </select>
              </label>
            </div>

            <div className="sidebar-group">
              <span className="sidebar-label">Italic</span>
              <label className="select-field">
                <span className="sr-only">Italic availability filter</span>
                <select
                  className="select-control"
                  value={italicFilter}
                  onChange={(e) =>
                    onItalicChange(
                      (e.target as HTMLSelectElement).value as ItalicFilter,
                    )
                  }
                >
                  <option value="all">Any</option>
                  <option value="has">
                    Has italic ({styleCounts.hasItalic})
                  </option>
                  <option value="none">
                    No italic ({styleCounts.noItalic})
                  </option>
                </select>
              </label>
            </div>

            <div className="sidebar-group">
              <span className="sidebar-label">Local Fonts</span>
              <div className="local-box">
                <p className="local-box__hint">
                  Drop <code>.ttf</code>, <code>.otf</code>, <code>.woff</code>,
                  or <code>.woff2</code> files/folders anywhere—parsed and
                  saved only in this browser.
                </p>
                <div className="local-box__actions">
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm btn--icon-left"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UploadIcon size={16} />
                    <span>Files</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm btn--icon-left"
                    onClick={() => folderInputRef.current?.click()}
                  >
                    <UploadIcon size={16} />
                    <span>Folder</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={importingSystem}
                    onClick={onSystemImport}
                  >
                    <span>
                      {importingSystem ? "Scanning…" : "Import system fonts"}
                    </span>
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
                <output className="local-box__status">
                  {localStatus ?? ""}
                </output>
                {localFontList.some((f) => f.disconnected) && (
                  <div className="local-box__reconnect">
                    <span>Some system fonts need your permission again.</span>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled={importingSystem}
                      onClick={onReconnectSystemFonts}
                    >
                      Reconnect
                    </button>
                  </div>
                )}
                {localFontList.length > 0 && (
                  <ul className="local-list" aria-label="Saved local fonts">
                    {localFontList.map((font) => (
                      <li
                        key={font.id}
                        className={`local-list__item ${font.disconnected ? "is-disconnected" : ""}`}
                      >
                        <span className="local-list__name" title={font.name}>
                          {font.name}
                        </span>
                        <span className="local-list__detail tabular">
                          {font.detail}
                        </span>
                        <button
                          type="button"
                          className="local-list__remove"
                          aria-label={`Delete ${font.name} from this browser`}
                          title="Delete from this browser"
                          onClick={() => onRemoveLocalFont(font.id)}
                        >
                          <CloseIcon size={12} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </details>

        <details className="sidebar-disclosure">
          <summary className="sidebar-disclosure__summary">
            <span>
              {comparisonMode === "sample"
                ? "Sample text & size"
                : comparisonMode === "code"
                  ? "Code"
                  : "Type scale"}
            </span>
            {comparisonMode === "code" && activeCodeFilterCount > 0 && (
              <span
                className="count-pill tabular"
                aria-label={`${activeCodeFilterCount} active`}
              >
                {activeCodeFilterCount}
              </span>
            )}
          </summary>
          <div className="sidebar-disclosure__body">
            <div className="sidebar-panel" key={comparisonMode}>
              {comparisonMode === "code" ? (
                <div className="sidebar-group">
                  <span className="sidebar-label">Code font filters</span>
                  {codeRows.map((row) => (
                    <fieldset key={row.key} className="code-filters__row">
                      <legend className="code-filters__legend">
                        {row.label}
                      </legend>
                      <div className="chip-group">
                        {row.options.map((opt) => {
                          const active = codeFilters[row.key] === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              className={`filter-chip tabular ${active ? "is-active" : ""}`}
                              aria-pressed={active}
                              onClick={() =>
                                onCodeFiltersChange({
                                  [row.key]: active ? "all" : opt.id,
                                } as Partial<CodeFilters>)
                              }
                            >
                              {opt.label} ({opt.count})
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                  ))}
                  <p className="code-filters__hint">
                    Tags from programmingfonts.org; width is measured from the
                    “0”.
                    {codeCounts.unmeasured > 0 &&
                      ` ${codeCounts.unmeasured} monospace fonts have no data, so any of these filters hides them.`}
                  </p>
                </div>
              ) : comparisonMode === "sample" ? (
                <div className="controls-stack">
                  <div className="slider-field">
                    <div className="slider-field__head">
                      <span>Size</span>
                      <span className="tabular">{specimen.fontSizePx}px</span>
                    </div>
                    <input
                      aria-label="Size"
                      type="range"
                      min={14}
                      max={96}
                      step={1}
                      value={specimen.fontSizePx}
                      onInput={(e) =>
                        onSpecimenChange((s) => ({
                          ...s,
                          fontSizePx: Number(
                            (e.target as HTMLInputElement).value,
                          ),
                        }))
                      }
                    />
                  </div>

                  <div className="slider-field">
                    <div className="slider-field__head">
                      <span>Weight</span>
                      <span className="tabular">{specimen.weight}</span>
                    </div>
                    <input
                      aria-label="Weight"
                      type="range"
                      min={100}
                      max={900}
                      step={100}
                      value={specimen.weight}
                      onInput={(e) =>
                        onSpecimenChange((s) => ({
                          ...s,
                          weight: Number((e.target as HTMLInputElement).value),
                        }))
                      }
                    />
                  </div>

                  <div className="slider-field">
                    <div className="slider-field__head">
                      <span>Line height</span>
                      <span className="tabular">
                        {specimen.lineHeight.toFixed(2)}
                      </span>
                    </div>
                    <input
                      aria-label="Line height"
                      type="range"
                      min={1.0}
                      max={2.2}
                      step={0.05}
                      value={specimen.lineHeight}
                      onInput={(e) =>
                        onSpecimenChange((s) => ({
                          ...s,
                          lineHeight: Number(
                            (e.target as HTMLInputElement).value,
                          ),
                        }))
                      }
                    />
                  </div>

                  <div className="slider-field">
                    <div className="slider-field__head">
                      <span>Tracking</span>
                      <span className="tabular">
                        {specimen.letterSpacingEm.toFixed(3)}em
                      </span>
                    </div>
                    <input
                      aria-label="Tracking"
                      type="range"
                      min={-0.05}
                      max={0.2}
                      step={0.005}
                      value={specimen.letterSpacingEm}
                      onInput={(e) =>
                        onSpecimenChange((s) => ({
                          ...s,
                          letterSpacingEm: Number(
                            (e.target as HTMLInputElement).value,
                          ),
                        }))
                      }
                    />
                  </div>

                  <div className="chip-group">
                    <button
                      type="button"
                      className={`filter-chip filter-chip--italic ${specimen.italic ? "is-active" : ""}`}
                      aria-pressed={specimen.italic}
                      onClick={() =>
                        onSpecimenChange((s) => ({ ...s, italic: !s.italic }))
                      }
                    >
                      Italic
                    </button>
                  </div>
                  <div className="scale-summary__actions">
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={onSpecimenReset}
                    >
                      Reset size &amp; style
                    </button>
                  </div>
                </div>
              ) : (
                <div className="scale-summary">
                  <ul className="scale-summary__list">
                    {scaleSlots.filter((slot) => !slot.listOnly).map((slot) => (
                      <li key={slot.id} className="scale-summary__row">
                        <span>{slot.label}</span>
                        <span className="tabular">
                          {slot.sizePx}px ·{" "}
                          {slot.kind === "ramp" ? "All" : slot.weight}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="sidebar-hint">
                    Edit any specimen’s text in place. Sizes, weights and line
                    heights are under its label.
                  </p>
                  <div className="scale-summary__actions">
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={onScaleSlotsReset}
                    >
                      Reset scale &amp; text
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </details>

        <details className="sidebar-disclosure">
          <summary className="sidebar-disclosure__summary">
            <span>Backup</span>
          </summary>
          <div className="sidebar-disclosure__body">
            <div className="sidebar-group">
              <p className="sidebar-hint">
                Favourites, local fonts and settings.
              </p>
              <div className="backup-actions">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm btn--icon-left"
                  onClick={onExportBackup}
                >
                  <DownloadIcon size={16} />
                  <span>Export</span>
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm btn--icon-left"
                  onClick={() => backupInputRef.current?.click()}
                >
                  <UploadIcon size={16} />
                  <span>Import…</span>
                </button>
              </div>
              <input
                ref={backupInputRef}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const input = e.target as HTMLInputElement;
                  const file = input.files?.[0];
                  // Cleared so choosing the same file again still fires.
                  input.value = "";
                  if (file) onImportBackup(file);
                }}
              />
            </div>
          </div>
        </details>

          </>
        )}
      </div>
    </div>
  );
}
