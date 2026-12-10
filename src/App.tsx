import type { JSX } from "preact";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import { BrowseCard } from "./components/BrowseCard";
import { CompareView } from "./components/CompareView";
import {
  CloseIcon,
  ColumnsIcon,
  LogoMark,
  MenuIcon,
  MoonIcon,
  GridIcon,
  ListIcon,
  ScaleIcon,
  SearchIcon,
  SlidersIcon,
  SunIcon,
  TerminalIcon,
  TypeIcon,
  UploadIcon,
} from "./components/Icons";
import { MetricsDialog } from "./components/MetricsDialog";
import { OnboardingDialog } from "./components/OnboardingDialog";
import { FontDetailDrawer, type DetailSection } from "./components/FontDetailDrawer";
import { Sidebar } from "./components/Sidebar";
import { LazyCodeCompare, LazyCodeControls } from "./components/code/LazyCode";
import { fetchBunnyCatalog } from "./lib/bunny";
import { DEFAULT_CODE_SETTINGS, sanitizeCodeSettings } from "./lib/code/catalog";
import { getCodeFontsCatalog } from "./lib/codefonts";
import { getCollletttivoCatalog, getOpenFoundryCatalog } from "./lib/foundries";
import {
  DEFAULT_CODE_FILTERS,
  buildCodeTags,
  countCodeOptions,
  hasCodeFilters,
  matchesCodeFilters,
  type CodeFilters,
} from "./lib/codeTags";
import {
  CATEGORY_OPTIONS,
  DEFAULT_SAMPLE_TEXT,
  DEFAULT_SCALE_SLOTS,
  DEFAULT_SPECIMEN_SETTINGS,
  PHONE_SLOT_PX,
  defaultSlotText,
} from "./lib/defaults";
import { countStyleOptions, matchesStyleFilters } from "./lib/filters";
import {
  familyKey,
  filterSource,
  groupFontFamilies,
  normalizeFontCategory,
  oneVariantPerFamily,
  pickFamilyEntry,
  type FontFamily,
} from "./lib/families";
import { getFontshareCatalog } from "./lib/fontshare";
import { copyText } from "./lib/clipboard";
import { useBackdropClose } from "./lib/useBackdropClose";
import { useModalDialog } from "./lib/useModalDialog";
import { matchName, rankByName } from "./lib/search";
import { getCommercialBadge } from "./lib/fontLoader";
import { buildLanguageIndex, countScripts, scriptLabel } from "./lib/languages";
import { fetchFontsourceCommunityCatalog } from "./lib/fontsource";
import {
  BackupError,
  MAX_BACKUP_BYTES,
  SETTINGS_KEYS,
  backupFileName,
  buildBackup,
  includedFilesBytes,
  parseBackup,
  planImport,
  type ImportMode,
  type ImportPlan,
} from "./lib/backup";
import { saveBlob } from "./lib/download";
import { BackupDialog, type BackupDialogState } from "./components/BackupDialog";
import {
  collectDroppedFontFiles,
  importSystemFonts,
  ingestLocalFontFiles,
  isLocalFontAccessSupported,
  releaseLocalFont,
  restoreLocalFonts,
} from "./lib/localFonts";
import {
  deleteStoredFont,
  readStoredFontFiles,
  readStoredSystemFonts,
  saveFontFiles,
  saveSystemFonts,
  type StoredFontFile,
  type StoredSystemFont,
} from "./lib/localFontStore";
import {
  applyThemeWithSuppression,
  getInitialTheme,
  type Theme,
} from "./lib/theme";
import {
  useAnimatedList,
  usePresence,
  useWidthPresence,
} from "./lib/usePresence";
import type { NerdLookup } from "./lib/nerdfonts";
import type { ProgrammingFontsData } from "./lib/programmingfonts";
import {
  decodeShareState,
  encodeShareState,
  resolveShareFonts,
  shareCuts,
} from "./lib/urlState";
import { pauseFits, resumeFits } from "./lib/fitScheduler";
import { MOTION, prefersReducedMotion } from "./lib/motion";
import { useFlipList } from "./lib/useFlip";
import { whenFontsSettle } from "./lib/fontReady";
import { SpecimenSkeleton } from "./components/SpecimenSkeleton";
import type {
  CategoryFilter,
  CodeSettings,
  CollectionFilter,
  CompareColumnOverride,
  ComparisonMode,
  FontEntry,
  SpecimenSettings,
  WeightFilter,
  ItalicFilter,
  LicenseFilter,
  BrowseLayout,
  ScaleLayout,
  ScaleSlot,
  SourceFilter,
  ViewMode,
} from "./types";

const CLEAR_ALL_CHIP = "__clear-all";
const getChipKey = (chip: { key: string }): string => chip.key;
const FAVORITES_KEY = "typediff:favorites-v1";
/* Family names of imported favourites, until the catalogs have placed each one: a
   favourite whose source no longer lists it falls back to the same family elsewhere. */
const FAVORITE_NAMES_KEY = "typediff:favorite-names-v1";
const BACKUP_NOTICE_KEY = "typediff:backup-notice";

function readPendingFavoriteNames(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(FAVORITE_NAMES_KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    );
  } catch {
    return {};
  }
}

function writePendingFavoriteNames(names: Record<string, string>): void {
  if (Object.keys(names).length === 0) localStorage.removeItem(FAVORITE_NAMES_KEY);
  else localStorage.setItem(FAVORITE_NAMES_KEY, JSON.stringify(names));
}
const COMPARE_KEY = "typediff:compare-v1";
const SCALE_KEY = "typediff:scale-slots-v2";
const SAMPLE_KEY = "typediff:sample-text-v2";
// v2 is written only once the size or style is changed: v1 was saved on every visit,
// so it could not tell a choice from the default (and pinned 44px on phones).
const SPECIMEN_KEY = "typediff:specimen-v2";
const isPhone = (): boolean => window.matchMedia("(max-width: 40em)").matches;
/* 44px sets a sample in two or three lines on a laptop and five on a phone. */
const PHONE_SAMPLE_PX = 30;
const defaultSpecimen = (): SpecimenSettings =>
  isPhone()
    ? { ...DEFAULT_SPECIMEN_SETTINGS, fontSizePx: PHONE_SAMPLE_PX }
    : DEFAULT_SPECIMEN_SETTINGS;
const SIDEBAR_KEY = "typediff:sidebar-collapsed-v1";
const GROUP_LANGUAGES_KEY = "typediff:group-languages-v1";
const CODE_KEY = "typediff:code-v1";
const SCALE_LAYOUT_KEY = "typediff:scale-layout-v1";
const BROWSE_LAYOUT_KEY = "typediff:browse-layout-v1";
/* Where the app was left: the address bar no longer carries it, so a reload reads these. */
const VIEW_MODE_KEY = "typediff:view-v1";
const COMPARISON_MODE_KEY = "typediff:mode-v1";
const ONBOARDED_KEY = "typediff:onboarded-v1";

/**
 * The welcome opens once, on a first visit. Someone who has used the app before this
 * shipped already has typediff keys saved, and someone arriving through a shared link
 * came to see that comparison: neither is interrupted, and both are marked as done.
 */
function readShowOnboarding(): boolean {
  try {
    if (localStorage.getItem(ONBOARDED_KEY)) return false;
    const returning = Object.keys(localStorage).some((key) => key.startsWith("typediff:"));
    if (returning || window.location.hash.length > 1) {
      localStorage.setItem(ONBOARDED_KEY, "1");
      return false;
    }
    return true;
  } catch {
    // Storage blocked: it could never be dismissed for good, so it never opens.
    return false;
  }
}
/* A link waits for the catalogs it names; this cap keeps a hung fetch from freezing
   hydration for good. */
const SHARE_WAIT_MS = 10000;
const PAGE_SIZE = 40;
const SOURCE_LABELS: Record<Exclude<SourceFilter, "all">, string> = {
  google: "Google Fonts",
  fontshare: "Fontshare",
  fontsource: "Fontsource",
  programmingfonts: "Programming Fonts",
  codefonts: "Code fonts",
  collletttivo: "Collletttivo",
  openfoundry: "Open Foundry",
  system: "System",
  local: "Uploaded",
};
const LICENSE_LABELS: Record<Exclude<LicenseFilter, "all">, string> = {
  commercial: "Commercial",
  "non-commercial": "Non-commercial",
  verify: "Check licence",
  system: "System",
};
const WEIGHT_LABELS: Record<Exclude<WeightFilter, "all">, string> = {
  single: "Single weight",
  multiple: "2+ weights",
  variable: "Variable",
};
const CODE_FILTER_LABELS: {
  [K in keyof CodeFilters]: Record<Exclude<CodeFilters[K], "all">, string>;
} = {
  style: { sans: "Sans mono", serif: "Serif mono" },
  zero: { slashed: "Slashed zero", dotted: "Dotted zero", plain: "Plain zero" },
  rendering: { vector: "Vector", bitmap: "Bitmap" },
  ligatures: { yes: "Ligatures", no: "No ligatures" },
  nerd: { preview: "Nerd Font, previewable", download: "Nerd Font, download only" },
  width: { narrow: "Narrow", normal: "Normal width", wide: "Wide" },
};
const EMPTY_FONTS: FontEntry[] = [];
const EMPTY_FAMILIES: FontFamily[] = [];
/* First visit: the longest the list waits for the catalogue, then for its first faces. */
const FIRST_REVEAL_CATALOG_MS = 8000;
const FIRST_REVEAL_FONT_MS = 2000;
const MOBILE_QUERY = "(max-width: 60em)";
/* Storage that never answers must not hold the comparison back for good. */
const RESTORE_TIMEOUT_MS = 4000;
/* Long enough to notice a mis-clicked delete and reach the toast's Undo button. */
const UNDO_TOAST_MS = 8000;

interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
}

function readSavedStringList(key: string, fallback: string[]): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : fallback;
  } catch {
    return fallback;
  }
}

/* On a phone only a size still at the shipped default moves; one somebody chose is kept. */
function phoneSizes(slots: ScaleSlot[]): ScaleSlot[] {
  if (!isPhone()) return slots;
  return slots.map((slot) => {
    const phonePx = PHONE_SLOT_PX[slot.id];
    const shipped = DEFAULT_SCALE_SLOTS.find((d) => d.id === slot.id)?.sizePx;
    return phonePx && slot.sizePx === shipped ? { ...slot, sizePx: phonePx } : slot;
  });
}

const freshScaleSlots = (): ScaleSlot[] =>
  phoneSizes(DEFAULT_SCALE_SLOTS.map((s) => ({ ...s })));

const BROWSE_STYLES: Array<{
  id: ComparisonMode;
  label: string;
  /** What a phone's tab shows: the full set of labels is wider than the screen. */
  short?: string;
  icon: JSX.Element;
}> = [
  { id: "sample", label: "Sample", icon: <TypeIcon size={16} /> },
  { id: "scale", label: "Scale & Paragraphs", short: "Scale", icon: <ScaleIcon size={16} /> },
  { id: "code", label: "Code", icon: <TerminalIcon size={16} /> },
];

function readSavedScaleLayout(): ScaleLayout {
  try {
    const saved = localStorage.getItem(SCALE_LAYOUT_KEY);
    if (saved === "columns" || saved === "styles" || saved === "table") {
      return saved;
    }
  } catch {
    // Storage blocked: the default layout is still usable.
  }
  // List first: it holds any number of fonts, where Columns gets too narrow past four.
  return "table";
}

function readSavedView(): { view: ViewMode; mode: ComparisonMode } {
  try {
    const view = localStorage.getItem(VIEW_MODE_KEY) === "compare" ? "compare" : "browse";
    const saved = localStorage.getItem(COMPARISON_MODE_KEY);
    const mode: ComparisonMode =
      saved === "scale" || saved === "code" || saved === "sample" ? saved : "sample";
    // Compare has no plain sample line, exactly as when the view is switched by hand.
    return { view, mode: view === "compare" && mode === "sample" ? "scale" : mode };
  } catch {
    return { view: "browse", mode: "sample" };
  }
}

function readSavedBrowseLayout(): BrowseLayout {
  try {
    return localStorage.getItem(BROWSE_LAYOUT_KEY) === "grid" ? "grid" : "list";
  } catch {
    // Storage blocked: the list is still usable.
    return "list";
  }
}

/** Edited copy only: pinning the shipped copy in a link would outlive default changes. */
function shareSlotTexts(slots: ScaleSlot[]): Record<string, string> | undefined {
  const edited = slots.filter((slot) => slot.text !== defaultSlotText(slot.id));
  if (edited.length === 0) return undefined;
  return Object.fromEntries(edited.map((slot) => [slot.id, slot.text]));
}

function readSavedScaleSlots(): ScaleSlot[] {
  try {
    const raw = localStorage.getItem(SCALE_KEY);
    if (!raw) return freshScaleSlots();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return freshScaleSlots();
    const saved = parsed as ScaleSlot[];
    const byId = new Map(saved.map((slot) => [slot.id, slot]));
    // Roles added since the scale was saved (numerals, glyph pairs) still have to exist.
    const merged = DEFAULT_SCALE_SLOTS.map((slot) => ({
      ...slot,
      ...byId.get(slot.id),
    }));
    for (const slot of saved) {
      if (!merged.some((entry) => entry.id === slot.id)) merged.push(slot);
    }
    return phoneSizes(merged);
  } catch {
    return freshScaleSlots();
  }
}

/** The next sidebar open or close lands in one frame: the class holds through the frame
    that commits the change (no transition on the track or the drawer), then lifts. */
function openSidebarInstantly(): void {
  const root = document.documentElement;
  root.classList.add("is-instant-sidebar");
  requestAnimationFrame(() =>
    requestAnimationFrame(() => root.classList.remove("is-instant-sidebar")),
  );
}

export function App(): JSX.Element {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [googleFonts, setGoogleFonts] = useState<FontEntry[]>([]);
  const fontshareFonts = useMemo(() => getFontshareCatalog(), []);
  const [fontsourceFonts, setFontsourceFonts] = useState<FontEntry[]>([]);
  // Bundled data in their own chunks: the Programming Fonts source with its tags and
  // widths, and the Nerd Fonts index the "Nerd Font version" filter reads.
  const [programmingData, setProgrammingData] =
    useState<ProgrammingFontsData | null>(null);
  const [nerdLookup, setNerdLookup] = useState<NerdLookup | null>(null);
  useEffect(() => {
    let cancelled = false;
    void import("./lib/programmingfonts")
      .then((m) => m.loadProgrammingFontsData())
      .then((data) => {
        if (!cancelled) setProgrammingData(data);
      });
    void import("./lib/nerdfonts")
      .then((m) => m.loadNerdLookup())
      .then((lookup) => {
        if (!cancelled) setNerdLookup(lookup);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const programmingFonts = programmingData?.fonts ?? EMPTY_FONTS;
  const codeFonts = useMemo(() => getCodeFontsCatalog(), []);
  const collletttivoFonts = useMemo(() => getCollletttivoCatalog(), []);
  const openFoundryFonts = useMemo(() => getOpenFoundryCatalog(), []);
  // Probed once: canvas widths, no permission prompt (unlike "Import system fonts").
  const [systemFonts, setSystemFonts] = useState<FontEntry[]>([]);
  const [systemProbed, setSystemProbed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void import("./lib/systemfonts").then((m) => {
      if (cancelled) return;
      setSystemFonts(m.detectSystemFonts());
      setSystemProbed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const [localFonts, setLocalFonts] = useState<FontEntry[]>([]);
  // Installed fonts imported through the browser count as System, not Uploaded, and
  // replace the probed copy of the same family: the import carries the real files.
  const importedSystemNames = useMemo(
    () =>
      new Set(
        localFonts
          .filter((font) => filterSource(font) === "system")
          .map((font) => familyKey(font.familyName)),
      ),
    [localFonts],
  );
  const importedSystemCount = useMemo(
    () => localFonts.filter((font) => filterSource(font) === "system").length,
    [localFonts],
  );
  const shownSystemFonts = useMemo(
    () =>
      importedSystemNames.size === 0
        ? systemFonts
        : systemFonts.filter((font) => !importedSystemNames.has(familyKey(font.familyName))),
    [systemFonts, importedSystemNames],
  );
  // Fonts kept from earlier visits are still being read back from this browser.
  const [restoringLocal, setRestoringLocal] = useState(true);
  const [systemRecords, setSystemRecords] = useState<StoredSystemFont[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>(() => readSavedView().view);
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>(
    () => readSavedView().mode,
  );
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_MODE_KEY, viewMode);
      localStorage.setItem(COMPARISON_MODE_KEY, comparisonMode);
    } catch {
      // Storage blocked: the next visit opens on the defaults.
    }
  }, [viewMode, comparisonMode]);
  const [scaleLayout, setScaleLayout] = useState<ScaleLayout>(readSavedScaleLayout);
  const [browseLayout, setBrowseLayout] = useState<BrowseLayout>(readSavedBrowseLayout);
  // Only a one-line sample tiles well: Scale and Code need the full width, so they keep
  // the list whatever the switch says.
  const browseGrid = browseLayout === "grid" && comparisonMode === "sample";
  // The source a family's card was switched to. Display state: the link carries the
  // variant that was compared, not this preference.
  const [sourceChoices, setSourceChoices] = useState<Record<string, string>>({});
  const [collectionFilter, setCollectionFilter] =
    useState<CollectionFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [licenseFilter, setLicenseFilter] = useState<LicenseFilter>("all");
  const [weightFilter, setWeightFilter] = useState<WeightFilter>("all");
  const [italicFilter, setItalicFilter] = useState<ItalicFilter>("all");
  const [codeFilters, setCodeFilters] = useState<CodeFilters>(DEFAULT_CODE_FILTERS);
  const [searchQuery, setSearchQuery] = useState("");
  const [scriptFilter, setScriptFilter] = useState("all");
  // A grouped family the operator expanded via "+N languages"; only its variants unfold.
  const [expandedFamilyId, setExpandedFamilyId] = useState<string | null>(null);
  const [groupLanguages, setGroupLanguages] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GROUP_LANGUAGES_KEY) !== "false";
    } catch {
      return true;
    }
  });
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const [favorites, setFavorites] = useState<Set<string>>(
    () => new Set(readSavedStringList(FAVORITES_KEY, [])),
  );
  // Empty on a first visit: a comparison someone did not choose is a demo, not a start.
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    readSavedStringList(COMPARE_KEY, []),
  );
  const [columnOverrides, setColumnOverrides] = useState<
    Record<string, CompareColumnOverride>
  >({});

  const [specimen, setSpecimen] = useState(() => {
    try {
      const raw = localStorage.getItem(SPECIMEN_KEY);
      if (!raw) return defaultSpecimen();
      const parsed = JSON.parse(raw) as Partial<SpecimenSettings>;
      return {
        fontSizePx:
          typeof parsed.fontSizePx === "number"
            ? Math.min(160, Math.max(8, parsed.fontSizePx))
            : defaultSpecimen().fontSizePx,
        lineHeight:
          typeof parsed.lineHeight === "number"
            ? Math.min(3, Math.max(0.8, parsed.lineHeight))
            : DEFAULT_SPECIMEN_SETTINGS.lineHeight,
        letterSpacingEm:
          typeof parsed.letterSpacingEm === "number"
            ? Math.min(0.5, Math.max(-0.2, parsed.letterSpacingEm))
            : DEFAULT_SPECIMEN_SETTINGS.letterSpacingEm,
        weight: typeof parsed.weight === "number" ? parsed.weight : 400,
        italic: Boolean(parsed.italic),
      };
    } catch {
      return defaultSpecimen();
    }
  });
  // The first render's value is the default or what was saved: nothing to write yet.
  const specimenChangedRef = useRef(false);
  // A reset goes back to "never chosen", so the default keeps following the screen size.
  const specimenResetRef = useRef(false);
  const resetSpecimen = useCallback((): void => {
    specimenResetRef.current = true;
    setSpecimen(defaultSpecimen());
  }, []);
  const [sampleText, setSampleText] = useState(
    () => localStorage.getItem(SAMPLE_KEY) ?? DEFAULT_SAMPLE_TEXT,
  );
  // Only a real edit is worth persisting; writing on mount would pin whichever
  // default shipped first and silently outlive later default changes.
  const sampleEditedRef = useRef(false);
  const updateSampleText = useCallback((next: string): void => {
    sampleEditedRef.current = true;
    setSampleText(next);
  }, []);
  const [scaleSlots, setScaleSlots] =
    useState<ScaleSlot[]>(readSavedScaleSlots);
  const [codeSettings, setCodeSettings] = useState<CodeSettings>(() => {
    try {
      const raw = localStorage.getItem(CODE_KEY);
      return raw ? sanitizeCodeSettings(JSON.parse(raw)) : DEFAULT_CODE_SETTINGS;
    } catch {
      return DEFAULT_CODE_SETTINGS;
    }
  });
  // The picker's preview and, in Code, the font it just added (which becomes B). Both
  // are display state: neither is saved, and neither reaches a share link.
  const [ghostFont, setGhostFont] = useState<FontEntry | null>(null);
  const [codePickedId, setCodePickedId] = useState<string | null>(null);
  const clearCodePicked = useCallback((): void => setCodePickedId(null), []);
  const updateCodeSettings = useCallback((patch: Partial<CodeSettings>): void => {
    setCodeSettings((prev) => ({ ...prev, ...patch }));
  }, []);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);
  const showToast = useCallback(
    (message: string, action?: Toast["action"], durationMs = 4000): void => {
      window.clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), message, action });
      if (durationMs > 0) {
        toastTimerRef.current = window.setTimeout(() => setToast(null), durationMs);
      }
    },
    [],
  );
  const [metricsOpen, setMetricsOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(readShowOnboarding);
  const closeOnboarding = useCallback(() => {
    setOnboardingOpen(false);
    try {
      localStorage.setItem(ONBOARDED_KEY, "1");
    } catch {
      // Storage blocked: readShowOnboarding never opens it without storage anyway.
    }
  }, []);
  // The font whose detail drawer is open, and the section a licence badge asked for.
  const [fontDetail, setFontDetail] = useState<{
    id: string;
    section: DetailSection;
  } | null>(null);
  // The hash the page was opened with; a link pasted into an open tab arrives through
  // `hashchange` below. The address bar holds a link only until it is applied: state
  // lives in storage, and a link is written only when Copy link asks for one.
  const [pendingShare, setPendingShare] = useState<
    Partial<ReturnType<typeof decodeShareState>> | null
  >(() =>
    typeof window === "undefined" ? null : decodeShareState(window.location.hash),
  );
  const shareAppliedRef = useRef(false);
  const shareDeadlineRef = useRef(false);
  const migratedCompareRef = useRef(false);
  // The URL shown when neither clipboard route worked: a field the operator can copy by hand.
  const [linkFallback, setLinkFallback] = useState<string | null>(null);

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window === "undefined"
      ? false
      : window.matchMedia(MOBILE_QUERY).matches,
  );
  // The dock is a bottom overlay on a phone; scrolling down tucks it away so it never
  // covers the card being read, and scrolling back up (or reaching the end) brings it back.
  const [dockTucked, setDockTucked] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === "true";
    } catch {
      return false;
    }
  });

  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [localStatus, setLocalStatus] = useState<string | null>(null);
  const [importingSystem, setImportingSystem] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  // Read inside effects and handlers that must see the current view without re-binding.
  const viewModeRef = useRef(viewMode);
  // The Add panel's field, in Compare's sidebar. Filled in by the panel itself.
  const addSearchRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const topbarRef = useRef<HTMLElement>(null);
  const sidebarToggleBtnRef = useRef<HTMLButtonElement>(null);
  const sidebarCloseBtnRef = useRef<HTMLButtonElement>(null);
  const prevMobileOpenRef = useRef(false);
  const openedForSearchRef = useRef(false);
  const failedProvidersRef = useRef<{
    google: boolean;
    fontsource: boolean;
  }>({
    google: false,
    fontsource: false,
  });

  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    const onChange = (): void => setIsMobileViewport(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!isMobileViewport) {
      setDockTucked(false);
      return undefined;
    }
    let lastY = window.scrollY;
    let frame = 0;
    // Content that grows or shrinks (skeletons filling in, cards arriving) also moves the
    // offset the browser keeps, which fires a scroll event the reader did not cause. Only
    // a real input may untuck the dock, or a restored deep page settles and drops the dock
    // over the card the reader came back to.
    let userScrolled = false;
    const markIntent = (): void => {
      userScrolled = true;
    };
    const read = (): void => {
      frame = 0;
      const y = window.scrollY;
      const delta = y - lastY;
      if (Math.abs(delta) < 6) return;
      lastY = y;
      const atEnd =
        y + window.innerHeight >= document.documentElement.scrollHeight - 24;
      if (delta > 0) {
        setDockTucked(y > 80 && !atEnd);
        return;
      }
      if (userScrolled) setDockTucked(false);
    };
    const onScroll = (): void => {
      if (frame) return;
      frame = window.requestAnimationFrame(read);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", markIntent, { passive: true });
    window.addEventListener("touchmove", markIntent, { passive: true });
    window.addEventListener("keydown", markIntent);
    // A restored deep scroll position fires no scroll event: without this the dock starts
    // shown and covers the card the reader came back to until they scroll.
    const syncPosition = (): void => {
      const y = window.scrollY;
      lastY = y;
      setDockTucked(
        y > 80 && y + window.innerHeight < document.documentElement.scrollHeight - 24,
      );
    };
    syncPosition();
    // The browser restores the offset after load, and bfcache restores fire only pageshow.
    window.addEventListener("pageshow", syncPosition);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", markIntent);
      window.removeEventListener("touchmove", markIntent);
      window.removeEventListener("keydown", markIntent);
      window.removeEventListener("pageshow", syncPosition);
      window.cancelAnimationFrame(frame);
    };
  }, [isMobileViewport]);

  useEffect(() => {
    const el = topbarRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const syncHeight = (): void => {
      document.documentElement.style.setProperty(
        "--topbar-height",
        `${Math.round(el.getBoundingClientRect().height)}px`,
      );
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!isMobileViewport) {
      prevMobileOpenRef.current = mobileSidebarOpen;
      return;
    }
    if (mobileSidebarOpen && !prevMobileOpenRef.current) {
      if (openedForSearchRef.current) {
        openedForSearchRef.current = false;
        const target =
          viewModeRef.current === "compare" ? addSearchRef : searchInputRef;
        window.setTimeout(() => target.current?.focus(), 0);
      } else {
        window.setTimeout(() => sidebarCloseBtnRef.current?.focus(), 0);
      }
    } else if (!mobileSidebarOpen && prevMobileOpenRef.current) {
      window.setTimeout(() => sidebarToggleBtnRef.current?.focus(), 0);
    }
    prevMobileOpenRef.current = mobileSidebarOpen;
  }, [mobileSidebarOpen, isMobileViewport]);

  // Entering Compare with nothing selected puts the caret where the next step is.
  const enteredViewRef = useRef(viewMode);
  useEffect(() => {
    const entered = enteredViewRef.current !== viewMode;
    enteredViewRef.current = viewMode;
    if (!entered || viewMode !== "compare") return;
    if (isMobileViewport || sidebarCollapsed) return;
    if (compareIds.length > 0) return;
    window.setTimeout(() => addSearchRef.current?.focus(), 0);
  }, [viewMode, isMobileViewport, sidebarCollapsed, compareIds.length]);

  const loadRemoteCatalogs = (retryFailedOnly = false): Promise<void> => {
    setCatalogError(null);
    setLoadingCatalog(true);
    const shouldRefreshGoogle =
      !retryFailedOnly || failedProvidersRef.current.google;
    const shouldRefreshFontsource =
      !retryFailedOnly || failedProvidersRef.current.fontsource;
    return Promise.allSettled([
      fetchBunnyCatalog(shouldRefreshGoogle),
      fetchFontsourceCommunityCatalog(shouldRefreshFontsource),
    ]).then(([bunnyRes, fsRes]) => {
      const errors: string[] = [];
      if (bunnyRes.status === "fulfilled") {
        setGoogleFonts(bunnyRes.value.fonts);
        failedProvidersRef.current.google = false;
      } else {
        failedProvidersRef.current.google = true;
        errors.push(
          bunnyRes.reason instanceof Error
            ? bunnyRes.reason.message
            : "Failed to load Google Fonts catalog",
        );
      }
      if (fsRes.status === "fulfilled") {
        setFontsourceFonts(fsRes.value);
        failedProvidersRef.current.fontsource = false;
      } else {
        failedProvidersRef.current.fontsource = true;
        errors.push(
          fsRes.reason instanceof Error
            ? fsRes.reason.message
            : "Failed to load Fontsource catalog",
        );
      }
      if (errors.length > 0) {
        setCatalogError(errors.join("; "));
      }
      setLoadingCatalog(false);
    });
  };

  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([
      fetchBunnyCatalog(),
      fetchFontsourceCommunityCatalog(),
    ]).then(([bunnyRes, fsRes]) => {
      if (cancelled) return undefined;
      const errors: string[] = [];
      if (bunnyRes.status === "fulfilled") {
        setGoogleFonts(bunnyRes.value.fonts);
        failedProvidersRef.current.google = false;
      } else {
        failedProvidersRef.current.google = true;
        errors.push(
          bunnyRes.reason instanceof Error
            ? bunnyRes.reason.message
            : "Failed to load Google Fonts catalog",
        );
      }
      if (fsRes.status === "fulfilled") {
        setFontsourceFonts(fsRes.value);
        failedProvidersRef.current.fontsource = false;
      } else {
        failedProvidersRef.current.fontsource = true;
        errors.push(
          fsRes.reason instanceof Error
            ? fsRes.reason.message
            : "Failed to load Fontsource catalog",
        );
      }
      if (errors.length > 0) {
        setCatalogError(errors.join("; "));
      }
      setLoadingCatalog(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(Array.from(favorites)));
    } catch {
      // ignore
    }
  }, [favorites]);

  useEffect(() => {
    try {
      // Local ids too: their fonts are restored from this browser's storage.
      localStorage.setItem(COMPARE_KEY, JSON.stringify(compareIds));
    } catch {
      // ignore
    }
  }, [compareIds]);

  useEffect(() => {
    try {
      localStorage.setItem(GROUP_LANGUAGES_KEY, String(groupLanguages));
    } catch {
      // ignore
    }
  }, [groupLanguages]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, String(sidebarCollapsed));
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);

  // While the sidebar track animates, every card is re-wrapped on every frame; sample
  // fields that size themselves in JS (no field-sizing) wait and fit once at the end.
  const workspaceGridRef = useRef<HTMLDivElement>(null);
  const sidebarSeenRef = useRef(sidebarCollapsed);
  useLayoutEffect(() => {
    if (sidebarSeenRef.current === sidebarCollapsed) return undefined;
    sidebarSeenRef.current = sidebarCollapsed;
    const grid = workspaceGridRef.current;
    const root = document.documentElement;
    if (
      !grid ||
      isMobileViewport ||
      prefersReducedMotion() ||
      root.classList.contains("is-instant-sidebar")
    ) {
      return undefined;
    }
    pauseFits();
    const onEnd = (e: TransitionEvent): void => {
      if (e.target === grid && e.propertyName === "grid-template-columns") resumeFits();
    };
    grid.addEventListener("transitionend", onEnd);
    grid.addEventListener("transitioncancel", onEnd);
    // In case the track never transitions (a style that skips it): never stay paused.
    const fallback = window.setTimeout(resumeFits, MOTION.slow + 100);
    return () => {
      grid.removeEventListener("transitionend", onEnd);
      grid.removeEventListener("transitioncancel", onEnd);
      window.clearTimeout(fallback);
      resumeFits();
    };
  }, [sidebarCollapsed, isMobileViewport]);

  useEffect(() => {
    try {
      localStorage.setItem(SCALE_KEY, JSON.stringify(scaleSlots));
    } catch {
      // ignore
    }
  }, [scaleSlots]);

  useEffect(() => {
    try {
      localStorage.setItem(CODE_KEY, JSON.stringify(codeSettings));
    } catch {
      // ignore
    }
  }, [codeSettings]);

  useEffect(() => {
    if (!specimenChangedRef.current) {
      specimenChangedRef.current = true;
      return;
    }
    try {
      if (specimenResetRef.current) {
        specimenResetRef.current = false;
        localStorage.removeItem(SPECIMEN_KEY);
        return;
      }
      localStorage.setItem(SPECIMEN_KEY, JSON.stringify(specimen));
    } catch {
      // ignore
    }
  }, [specimen]);

  useEffect(() => {
    if (!sampleEditedRef.current) return undefined;
    try {
      localStorage.setItem(SAMPLE_KEY, sampleText);
    } catch {
      // ignore
    }
  }, [sampleText]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT";
      if (e.key === "/" && !isInput) {
        e.preventDefault();
        // A shortcut-opened sidebar is there at once: no slide, no track animation.
        if (isMobileViewport && !mobileSidebarOpen) {
          openedForSearchRef.current = true;
          openSidebarInstantly();
          setMobileSidebarOpen(true);
        } else {
          if (!isMobileViewport && sidebarCollapsed) {
            openSidebarInstantly();
            setSidebarCollapsed(false);
          }
          window.setTimeout(
            () =>
              (viewModeRef.current === "compare"
                ? addSearchRef
                : searchInputRef
              ).current?.focus(),
            0,
          );
        }
      } else if (e.key === "Escape" && mobileSidebarOpen) {
        setMobileSidebarOpen(false);
      } else if (e.key === "Tab" && isMobileViewport && mobileSidebarOpen) {
        const sidebarEl = document.getElementById("controls-sidebar");
        if (!sidebarEl) return undefined;
        const focusables = Array.from(
          sidebarEl.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return undefined;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileSidebarOpen, isMobileViewport, sidebarCollapsed]);

  const allFonts = useMemo(() => {
    const remote = [
      ...googleFonts,
      ...fontshareFonts,
      ...fontsourceFonts,
      ...programmingFonts,
      ...codeFonts,
      ...collletttivoFonts,
      ...openFoundryFonts,
      ...shownSystemFonts,
    ].toSorted((a, b) => a.familyName.localeCompare(b.familyName));
    // One classification pass over every catalog: providers disagree on category, and a
    // monospaced face must never be listed as sans-serif.
    return [...localFonts, ...remote].map(normalizeFontCategory);
  }, [
    localFonts,
    googleFonts,
    fontshareFonts,
    fontsourceFonts,
    programmingFonts,
    codeFonts,
    collletttivoFonts,
    openFoundryFonts,
    shownSystemFonts,
  ]);

  const fontById = useMemo(() => {
    const map = new Map<string, FontEntry>();
    for (const f of allFonts) map.set(f.id, f);
    return map;
  }, [allFonts]);

  // One card per family: hosted duplicates folded together, device/local fonts kept
  // apart. The URL keeps carrying a font id, so existing links and saved ids still work.
  const { families, byId: familyByFontId } = useMemo(
    () => groupFontFamilies(allFonts),
    [allFonts],
  );

  /** The entry a family's card shows right now: source filter, operator's pick, default.
   *  A favourite's card opens on the source it was starred on; a switch this session
   *  still wins (and moves the star with it). */
  const activeEntryByFamily = useMemo(() => {
    const choices: Record<string, string> = {};
    for (const id of favorites) {
      const family = familyByFontId.get(id);
      if (family && family.variants.length > 1) choices[family.key] = id;
    }
    Object.assign(choices, sourceChoices);
    const map = new Map<string, FontEntry>();
    for (const family of families) {
      map.set(family.key, pickFamilyEntry(family, sourceFilter, choices));
    }
    return map;
  }, [families, familyByFontId, favorites, sourceFilter, sourceChoices]);

  // A link waits for the catalogs it names (a Google id looks unknown until Bunny
  // answers), but never longer than the deadline.
  useEffect(() => {
    if (!pendingShare) return undefined;
    const timer = window.setTimeout(() => {
      shareDeadlineRef.current = true;
      setPendingShare((current) => (current ? { ...current } : current));
    }, SHARE_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [pendingShare]);

  // A link replaces what this browser had saved: a cold profile opening a copied link
  // sees the shared comparison, not the empty one it mounted with.
  useEffect(() => {
    if (!pendingShare || shareAppliedRef.current) return undefined;
    const shared = pendingShare;
    const { known, unknown } = resolveShareFonts(shared.fonts, (id) =>
      fontById.has(id),
    );
    if (unknown.length > 0 && loadingCatalog && !shareDeadlineRef.current) {
      return undefined;
    }
    shareAppliedRef.current = true;
    setPendingShare(null);
    // Applied, so the link leaves the address bar; it would go stale with the first edit.
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}`,
    );

    if (shared.view) setViewMode(shared.view);
    setComparisonMode((mode) => {
      const next = shared.mode ?? mode;
      // Compare has no plain sample line, exactly as when the view is switched by hand.
      const view = shared.view ?? viewModeRef.current;
      return view === "compare" && next === "sample" ? "scale" : next;
    });
    if (shared.layout) {
      setScaleLayout(shared.layout);
      try {
        localStorage.setItem(SCALE_LAYOUT_KEY, shared.layout);
      } catch {
        // Storage blocked: the link still selects the layout for this visit.
      }
    }
    // An explicit empty list is part of the link too: it empties the comparison.
    if (shared.fonts) {
      setCompareIds(oneVariantPerFamily(known, familyByFontId));
    }
    // The link is the whole comparison: roles it does not carry go back to the shipped
    // copy instead of keeping whatever this browser last typed.
    setScaleSlots((prev) =>
      prev.map((slot) => ({
        ...slot,
        text: shared.slotTexts?.[slot.id] ?? defaultSlotText(slot.id),
      })),
    );
    setSpecimen((prev) => ({
      ...prev,
      fontSizePx: shared.size ?? prev.fontSizePx,
      weight: shared.weight ?? prev.weight,
      letterSpacingEm: shared.tracking ?? prev.letterSpacingEm,
      italic: shared.italic ?? prev.italic,
    }));
    if (shared.sample) updateSampleText(shared.sample);
    if (unknown.length > 0) {
      showToast(
        `Skipped ${unknown.length} ${unknown.length === 1 ? "font" : "fonts"} from this link that ${unknown.length === 1 ? "isn’t" : "aren’t"} available here.`,
        undefined,
        6000,
      );
    }
    return undefined;
  }, [
    pendingShare,
    fontById,
    loadingCatalog,
    familyByFontId,
    updateSampleText,
    showToast,
  ]);

  // Lists saved before families were grouped may hold two variants of one family.
  useEffect(() => {
    if (migratedCompareRef.current || pendingShare || loadingCatalog) return;
    migratedCompareRef.current = true;
    setCompareIds((prev) => oneVariantPerFamily(prev, familyByFontId));
  }, [pendingShare, loadingCatalog, familyByFontId]);

  // A link pasted into a tab that already has Typediff open is a hash-only navigation,
  // with no reload; it goes through the same wait-and-apply path as a cold open.
  // Clearing the hash with replaceState does not fire `hashchange`, so this never loops.
  useEffect(() => {
    const onHashChange = (): void => {
      const shared = decodeShareState(window.location.hash);
      if (!shared) return;
      shareAppliedRef.current = false;
      shareDeadlineRef.current = false;
      setPendingShare(shared);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const licenseCounts = useMemo(() => {
    let commercial = 0;
    let nonCommercial = 0;
    let verify = 0;
    let system = 0;
    for (const font of allFonts) {
      const status = getCommercialBadge(font).status;
      if (status === "commercial") commercial += 1;
      else if (status === "non-commercial") nonCommercial += 1;
      else if (status === "system") system += 1;
      else verify += 1;
    }
    return { commercial, nonCommercial, verify, system };
  }, [allFonts]);

  const styleCounts = useMemo(() => countStyleOptions(allFonts), [allFonts]);
  // Tags per font id, built once per catalog change: filtering is a map read per font.
  const codeTagsById = useMemo(
    () =>
      buildCodeTags(
        allFonts,
        programmingData?.tags ?? null,
        programmingData?.widths ?? null,
        nerdLookup,
      ),
    [allFonts, programmingData, nerdLookup],
  );
  const codeCounts = useMemo(
    () => countCodeOptions(allFonts, codeTagsById),
    [allFonts, codeTagsById],
  );
  const codeFiltersActive = hasCodeFilters(codeFilters);
  const languageIndex = useMemo(() => buildLanguageIndex(allFonts), [allFonts]);
  const scriptOptions = useMemo(
    () => countScripts(allFonts, languageIndex),
    [allFonts, languageIndex],
  );

  /* The sidebar's filters, as one test both lists use: Browse with its search, and
     Compare's Add panel with its own search. The panel runs Code's filters itself (it
     shows them only in Code), and in Code it lists monospace first rather than filtering
     by category, so it can leave those two out. Its search runs after this test, so it
     cannot reach past a folded parent ("noto sans jp"): it lists language versions. */
  const passesFilters = useCallback(
    (
      family: FontFamily,
      q: string,
      {
        code = true,
        category = true,
        fold = true,
      }: { code?: boolean; category?: boolean; fold?: boolean } = {},
    ): boolean => {
      if (
        collectionFilter === "favorites" &&
        !family.variants.some((variant) => favorites.has(variant.id))
      ) {
        return false;
      }
      const font = activeEntryByFamily.get(family.key) ?? family.defaultEntry;
      if (
        sourceFilter !== "all" &&
        !family.variants.some((variant) => filterSource(variant) === sourceFilter)
      ) {
        return false;
      }
      if (category && categoryFilter !== "all" && font.category !== categoryFilter)
        return false;
      if (
        licenseFilter !== "all" &&
        getCommercialBadge(font).status !== licenseFilter
      )
        return false;
      if (!matchesStyleFilters(font, weightFilter, italicFilter)) return false;
      if (
        code &&
        codeFiltersActive &&
        !matchesCodeFilters(codeTagsById.get(font.id), codeFilters)
      )
        return false;
      if (q && !matchName(family.name, q)) return false;
      if (
        scriptFilter !== "all" &&
        !languageIndex.scripts.get(font.id)?.has(scriptFilter)
      ) {
        return false;
      }
      // A language filter is a request for those variants, so they are not folded
      // away; neither is a search typed past the parent's name ("noto sans jp").
      if (fold && groupLanguages && scriptFilter === "all") {
        const parentId = languageIndex.parentOf.get(font.id);
        if (parentId && parentId !== expandedFamilyId) {
          const parentLength = fontById.get(parentId)?.familyName.length ?? 0;
          if (q.length <= parentLength) return false;
        }
      }
      return true;
    },
    [
      languageIndex,
      fontById,
      expandedFamilyId,
      scriptFilter,
      groupLanguages,
      activeEntryByFamily,
      collectionFilter,
      favorites,
      sourceFilter,
      categoryFilter,
      licenseFilter,
      weightFilter,
      italicFilter,
      codeFiltersActive,
      codeFilters,
      codeTagsById,
    ],
  );

  const filteredFamilies = useMemo(() => {
    const q = searchQuery.trim();
    const found = families.filter((family) => passesFilters(family, q));
    // Exact name, then prefix, then word prefix, then anywhere in the name.
    return q ? rankByName(found, q, (family) => family.name) : found;
  }, [families, passesFilters, searchQuery]);
  const addPanelFamilies = useMemo(
    () =>
      viewMode === "compare"
        ? families.filter((family) =>
            passesFilters(family, "", {
              code: false,
              category: comparisonMode !== "code",
              fold: false,
            }),
          )
        : families,
    [families, passesFilters, viewMode, comparisonMode],
  );

  const favoriteFamilies = useMemo(
    () =>
      families.filter((family) =>
        family.variants.some((variant) => favorites.has(variant.id)),
      ),
    [families, favorites],
  );
  const filteredFamilyKeys = useMemo(
    () => new Set(filteredFamilies.map((family) => family.key)),
    [filteredFamilies],
  );
  // Says what a Favorites view is hiding instead of leaving the operator to find the
  // leftover query in the chips.
  const hiddenFavoriteCount =
    collectionFilter === "favorites"
      ? favoriteFamilies.filter((family) => !filteredFamilyKeys.has(family.key))
          .length
      : 0;

  const visibleFamilies = useMemo(
    () => filteredFamilies.slice(0, visibleLimit),
    [filteredFamilies, visibleLimit],
  );

  const compareFonts = useMemo(
    () =>
      compareIds
        .map((id) => fontById.get(id))
        .filter((f): f is FontEntry => Boolean(f)),
    [compareIds, fontById],
  );

  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);
  // A family is in the comparison if any of its sources is: one card, one entry.
  const comparedFamilyKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const id of compareIds) {
      const family = familyByFontId.get(id);
      if (family) keys.add(family.key);
    }
    return keys;
  }, [compareIds, familyByFontId]);
  const favoriteFamilyKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const family of favoriteFamilies) keys.add(family.key);
    return keys;
  }, [favoriteFamilies]);
  // Every source of a favourited family, so a Compare card's star agrees with the card
  // it came from whichever variant it is showing.
  const favoriteVariantIds = useMemo(() => {
    const ids = new Set<string>();
    for (const family of favoriteFamilies) {
      for (const variant of family.variants) ids.add(variant.id);
    }
    return ids;
  }, [favoriteFamilies]);
  const ghost = ghostFont && !compareSet.has(ghostFont.id) ? ghostFont : null;
  const compareSystemFonts = useMemo(
    () => compareFonts.filter((f) => f.source === "system"),
    [compareFonts],
  );

  /** The detail drawer: a card's name, a column header or a licence badge. */
  const openFontDetail = useCallback(
    (fontId: string, section: DetailSection = "details"): void => {
      setFontDetail({ id: fontId, section });
    },
    [],
  );
  const detailFont = fontDetail ? (fontById.get(fontDetail.id) ?? null) : null;
  const detailVariants = useMemo(
    () =>
      detailFont
        ? (familyByFontId.get(detailFont.id)?.variants ?? [detailFont])
        : EMPTY_FONTS,
    [detailFont, familyByFontId],
  );

  const copyShareLink = async (): Promise<void> => {
    const shared = {
      view: viewMode,
      mode: comparisonMode,
      layout: scaleLayout,
      fonts: compareIds,
      size: specimen.fontSizePx,
      weight: specimen.weight,
      tracking: specimen.letterSpacingEm,
      italic: specimen.italic,
      sample: sampleText.trim(),
      slotTexts: shareSlotTexts(scaleSlots),
    };
    const hash = encodeShareState(shared);
    const url = `${window.location.origin}${window.location.pathname}#${hash}`;
    // What the link leaves out is said up front, not discovered by the recipient.
    const cuts = shareCuts(shared);
    const notes: string[] = [];
    if (cuts.fontsKept < cuts.fontsTotal) {
      notes.push(`Link includes the first ${cuts.fontsKept} of ${cuts.fontsTotal} fonts.`);
    }
    if (cuts.sampleLimit !== null) {
      notes.push(`Sample text is cut to its first ${cuts.sampleLimit} characters.`);
    }
    if (compareSystemFonts.length > 0) {
      notes.push("System fonts in it show only where they are installed.");
    }
    const result = await copyText(url);
    if (result === "copied") {
      setLinkFallback(null);
      showToast(
        ["Link copied.", ...notes].join(" "),
        undefined,
        notes.length > 0 ? 4000 + 2000 * (notes.length - 1) : 1600,
      );
      return;
    }
    // No clipboard API and the selection command was refused: show the URL itself.
    setLinkFallback(url);
    if (notes.length > 0) showToast(notes.join(" "), undefined, 6000);
  };

  // Browser chrome follows the page background, and the tab title follows the view.
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) meta.content = theme === "dark" ? "#0a0a0a" : "#fcfcfc";
  }, [theme]);
  useEffect(() => {
    document.title =
      viewMode === "compare"
        ? `Compare ${compareIds.length} ${compareIds.length === 1 ? "font" : "fonts"} · Typediff`
        : "Typediff · Search free font libraries";
  }, [viewMode, compareIds.length]);

  const toggleTheme = (): void => {
    const next: Theme = theme === "light" ? "dark" : "light";
    setTheme(next);
    applyThemeWithSuppression(next);
  };

  const switchViewMode = (next: ViewMode): void => {
    if (next === viewMode) return undefined;
    setViewMode(next);
    // Compare has no plain sample line: it compares the type scale or code.
    if (next === "compare") {
      setComparisonMode((mode) => (mode === "sample" ? "scale" : mode));
    }
    setVisibleLimit(PAGE_SIZE);
  };
  // Toast actions run after the render that created them.
  const switchViewModeRef = useRef(switchViewMode);
  useEffect(() => {
    viewModeRef.current = viewMode;
    switchViewModeRef.current = switchViewMode;
  });

  const switchComparisonMode = (next: ComparisonMode): void => {
    if (next === comparisonMode) return undefined;
    setComparisonMode(next);
  };

  const handleToggleSidebar = (): void => {
    if (isMobileViewport) {
      setMobileSidebarOpen((v) => !v);
    } else {
      setSidebarCollapsed((v) => !v);
    }
  };

  // Stable identities: cards are memoised, and a fresh handler per render would
  // re-render every mounted card on every keystroke or slider tick.
  const familyVariantIds = useCallback(
    (fontId: string): string[] => {
      const family = familyByFontId.get(fontId);
      return family ? family.variants.map((variant) => variant.id) : [fontId];
    },
    [familyByFontId],
  );

  // Favourites and comparisons are per family: starring or comparing one source must
  // not leave the other source of the same face behind as a second entry.
  const browseGlideRef = useRef(false);
  const toggleFavorite = useCallback(
    (fontId: string): void => {
      browseGlideRef.current = true;
      setFavorites((prev) => {
        const ids = familyVariantIds(fontId);
        const next = new Set(prev);
        if (ids.some((id) => next.has(id))) {
          for (const id of ids) next.delete(id);
        } else {
          next.add(fontId);
        }
        return next;
      });
    },
    [familyVariantIds],
  );

  const toggleCompare = useCallback(
    (fontId: string): void => {
      setCompareIds((prev) => {
        const ids = familyVariantIds(fontId);
        if (prev.some((id) => ids.includes(id))) {
          return prev.filter((id) => !ids.includes(id));
        }
        return [...prev, fontId];
      });
    },
    [familyVariantIds],
  );

  const chooseSource = useCallback(
    (key: string, fontId: string): void => {
      setSourceChoices((prev) => ({ ...prev, [key]: fontId }));
      // A starred family remembers the source it is shown from.
      setFavorites((prev) => {
        const ids = familyVariantIds(fontId);
        if (prev.has(fontId) || !ids.some((id) => prev.has(id))) return prev;
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        next.add(fontId);
        return next;
      });
    },
    [familyVariantIds],
  );

  // Browse's list/grid switch: remembered on this device, not put in shared links.
  const chooseBrowseLayout = (next: BrowseLayout): void => {
    if (next === browseLayout) return;
    try {
      localStorage.setItem(BROWSE_LAYOUT_KEY, next);
    } catch {
      // Storage blocked: the layout still switches for this visit.
    }
    setBrowseLayout(next);
  };

  // Switching the text layout from the toolbar; the choice is remembered and shared.
  const chooseScaleLayout = (next: ScaleLayout): void => {
    try {
      localStorage.setItem(SCALE_LAYOUT_KEY, next);
    } catch {
      // Storage blocked: the layout still switches for this visit.
    }
    if (comparisonMode !== "scale") {
      switchComparisonMode("scale");
      setScaleLayout(next);
      return;
    }
    if (next === scaleLayout) return;
    setScaleLayout(next);
  };

  // Adding from the Add panel. In Code the new font becomes B, which is what the pane
  // comparison is for; the panel stays open so several can be added in a row.
  const addFromPanel = (fontId: string): void => {
    const ids = familyVariantIds(fontId);
    setCompareIds((prev) =>
      prev.some((id) => ids.includes(id)) ? prev : [...prev, fontId],
    );
    if (comparisonMode === "code") setCodePickedId(fontId);
  };

  /** Reveals the Add panel: the drawer on a phone, the sidebar track on a desktop. */
  const openAddPanel = useCallback((): void => {
    if (isMobileViewport) {
      setMobileSidebarOpen(true);
      return;
    }
    if (sidebarCollapsed) setSidebarCollapsed(false);
    window.setTimeout(() => addSearchRef.current?.focus(), 0);
  }, [isMobileViewport, sidebarCollapsed]);

  // The sortable list hands back its own DOM order, which is the order the operator
  // already sees, so the state only has to agree with it.
  const setCompareOrder = (ids: string[]): void => {
    setCompareIds((prev) => {
      const next = ids.filter((id) => prev.includes(id));
      const missing = prev.filter((id) => !next.includes(id));
      const merged = [...next, ...missing];
      const unchanged =
        merged.length === prev.length &&
        merged.every((id, i) => id === prev[i]);
      return unchanged ? prev : merged;
    });
  };

  const moveCompareFont = (fontId: string, dir: -1 | 1): void => {
    setCompareIds((prev) => {
      const visibleIds = prev.filter((id) => fontById.has(id));
      const idx = visibleIds.indexOf(fontId);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= visibleIds.length) return prev;
      const neighborId = visibleIds[target];
      const rawA = prev.indexOf(fontId);
      const rawB = prev.indexOf(neighborId);
      if (rawA < 0 || rawB < 0) return prev;
      const copy = [...prev];
      copy[rawA] = neighborId;
      copy[rawB] = fontId;
      return copy;
    });
  };

  const mergeLocalEntries = (incoming: FontEntry[]): void => {
    setLocalFonts((prev) => {
      const byId = new Map<string, FontEntry>();
      for (const f of prev) byId.set(f.id, f);
      for (const f of incoming) {
        const existing = byId.get(f.id);
        if (!existing) {
          byId.set(f.id, f);
        } else {
          const weights = Array.from(
            new Set([...existing.weights, ...f.weights]),
          ).sort((a, b) => a - b);
          const styles = Array.from(new Set([...existing.styles, ...f.styles]));
          const features = Array.from(
            new Set([
              ...(existing.detectedFeatures ?? []),
              ...(f.detectedFeatures ?? []),
            ]),
          ).toSorted((a, b) => a.localeCompare(b));
          byId.set(f.id, {
            ...existing,
            ...f,
            weights,
            styles,
            isVariable: existing.isVariable || f.isVariable,
            detectedFeatures: features.length > 0 ? features : undefined,
            fileCount: f.fileCount,
          });
        }
      }
      return Array.from(byId.values()).toSorted((a, b) =>
        a.familyName.localeCompare(b.familyName),
      );
    });
  };

  // The status line lives inside the collapsed Filters panel, so a drop with no other
  // feedback looked like it had done nothing. Every outcome is also toasted.
  const handleFiles = async (files: FileList | File[]): Promise<void> => {
    if (files.length === 0) {
      const message =
        "No font files found. Drop .ttf, .otf, .woff, or .woff2 files or folders.";
      setLocalStatus(message);
      showToast(message);
      return undefined;
    }
    setLocalStatus("Loading local fonts…");
    showToast("Loading local fonts…", undefined, 0);
    const { entries, failed, files: kept } = await ingestLocalFontFiles(files);
    if (entries.length > 0) {
      mergeLocalEntries(entries);
    }
    const { unsaved, quotaExceeded } = await saveFontFiles(kept);
    let message: string;
    if (entries.length === 0 && failed.length === 0) {
      message = "No .ttf, .otf, .woff, or .woff2 files found.";
    } else if (entries.length === 0) {
      message = `Couldn’t read ${failed.length} ${failed.length === 1 ? "file" : "files"}. Check they’re valid font files.`;
    } else if (failed.length > 0) {
      message = `Loaded ${entries.length} local ${entries.length === 1 ? "family" : "families"} (${failed.length} ${failed.length === 1 ? "file" : "files"} failed).`;
    } else {
      message = `Loaded ${entries.length} local ${entries.length === 1 ? "family" : "families"}.`;
    }
    if (unsaved.length > 0) {
      const reason = quotaExceeded
        ? "this browser’s storage is full"
        : "this browser’s storage is unavailable";
      message += ` ${unsaved.length} ${unsaved.length === 1 ? "file" : "files"} couldn’t be saved (${reason}) and will be gone after a reload.`;
    }
    setLocalStatus(message);
    showToast(
      message,
      entries.length > 0
        ? {
            label: "Show",
            run: () => {
              setSourceFilter("local");
              setCollectionFilter("all");
              setVisibleLimit(PAGE_SIZE);
              if (viewModeRef.current !== "browse") switchViewModeRef.current("browse");
              window.scrollTo({ top: 0 });
            },
          }
        : undefined,
      unsaved.length > 0 ? 10000 : undefined,
    );
  };

  const handleSystemImport = async (): Promise<void> => {
    if (!isLocalFontAccessSupported()) {
      setLocalStatus(
        "System font scan requires a Chromium browser on localhost or HTTPS. Drop font files or folders instead.",
      );
      return;
    }
    setImportingSystem(true);
    setLocalStatus("Requesting system fonts…");
    try {
      const { entries, records } = await importSystemFonts();
      mergeLocalEntries(entries);
      setSystemRecords((prev) => {
        const byId = new Map([...prev, ...records].map((r) => [r.fontId, r]));
        return Array.from(byId.values());
      });
      // A refused or dismissed prompt is not an error: the list just comes back empty.
      if (entries.length === 0) {
        setLocalStatus(
          "No fonts were shared. If the browser didn't ask, allow Fonts for this site in its settings and try again.",
        );
        return;
      }
      let status = `Imported ${entries.length} system font ${entries.length === 1 ? "family" : "families"}.`;
      try {
        await saveSystemFonts(records);
      } catch {
        status += " They couldn’t be saved and will be gone after a reload.";
        showToast(status, undefined, 10000);
      }
      setLocalStatus(status);
    } catch (err: unknown) {
      setLocalStatus(
        err instanceof Error ? err.message : "Could not access system fonts.",
      );
    } finally {
      setImportingSystem(false);
    }
  };

  /** The one-click re-grant for system fonts imported on an earlier visit. */
  const reconnectSystemFonts = async (): Promise<void> => {
    setImportingSystem(true);
    try {
      const { entries } = await importSystemFonts(
        new Set(systemRecords.map((r) => r.fontId)),
      );
      mergeLocalEntries(entries);
      const message =
        entries.length > 0
          ? `Reconnected ${entries.length} system font ${entries.length === 1 ? "family" : "families"}.`
          : "No access to those system fonts. Allow font access and try again.";
      setLocalStatus(message);
      showToast(message);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Could not access system fonts.";
      setLocalStatus(message);
      showToast(message);
    } finally {
      setImportingSystem(false);
    }
  };
  const reconnectRef = useRef(reconnectSystemFonts);
  useEffect(() => {
    reconnectRef.current = reconnectSystemFonts;
  });

  /**
   * Takes a local font out of the app and out of this browser's storage. The toast
   * carries an Undo: the delete is one click and the files are otherwise gone.
   */
  const removeStoredFont = async (fontId: string): Promise<void> => {
    const name =
      fontById.get(fontId)?.familyName ??
      systemRecords.find((r) => r.fontId === fontId)?.familyName ??
      "Font";
    // Read the bytes back before they are deleted: they are the one thing an undo
    // cannot reconstruct, and the storage may be unreadable without being unwritable.
    let files: StoredFontFile[] = [];
    let systemRecord: StoredSystemFont | undefined;
    try {
      files = (await readStoredFontFiles()).filter((f) => f.fontId === fontId);
      systemRecord = (await readStoredSystemFonts()).find(
        (r) => r.fontId === fontId,
      );
    } catch {
      // Nothing to restore from; the delete itself reports a storage failure.
    }
    try {
      await deleteStoredFont(fontId);
    } catch {
      showToast(`Couldn’t delete ${name} from this browser’s storage. Try again.`);
      return;
    }
    // What the delete takes with it beyond the family itself.
    const wasCompared = compareIds.includes(fontId);
    const wasFavorite = favorites.has(fontId);
    const overrides = columnOverrides[fontId];
    const record = systemRecord;
    /** Puts the family back in this browser's storage and in the list, as it was. */
    const undo = async (): Promise<void> => {
      try {
        if (files.length > 0) await saveFontFiles(files);
        if (record) await saveSystemFonts([record]);
      } catch {
        showToast(`Couldn’t save ${name} back into this browser’s storage.`);
        return;
      }
      if (files.length > 0) {
        const { entries } = await ingestLocalFontFiles(
          files.map((f) => new File([f.data], f.fileName)),
        );
        mergeLocalEntries(entries);
      }
      if (record) {
        // Its faces come back only while the browser still grants font access; without
        // it the family is listed as disconnected, the state a reload would leave it in.
        try {
          const { entries } = await importSystemFonts(new Set([record.fontId]));
          mergeLocalEntries(entries);
        } catch {
          setSystemRecords((prev) => [...prev, record]);
        }
      }
      if (wasCompared) {
        setCompareIds((prev) => (prev.includes(fontId) ? prev : [...prev, fontId]));
      }
      if (wasFavorite) setFavorites((prev) => new Set(prev).add(fontId));
      if (overrides) setColumnOverrides((prev) => ({ ...prev, [fontId]: overrides }));
      showToast(`Put ${name} back.`);
    };
    // The faces go after the font's exit has played, so it leaves in its own shapes.
    window.setTimeout(releaseLocalFont(fontId), MOTION.slow);
    setLocalFonts((prev) => prev.filter((f) => f.id !== fontId));
    setSystemRecords((prev) => prev.filter((r) => r.fontId !== fontId));
    setCompareIds((prev) => prev.filter((id) => id !== fontId));
    setFavorites((prev) => {
      if (!prev.has(fontId)) return prev;
      const next = new Set(prev);
      next.delete(fontId);
      return next;
    });
    setColumnOverrides((prev) => {
      const next = { ...prev };
      delete next[fontId];
      return next;
    });
    showToast(
      `Removed ${name} from this browser.`,
      { label: "Undo", run: () => void undo() },
      UNDO_TOAST_MS,
    );
  };

  /* ---------- Backup: favourites, local fonts and settings as one JSON file ---------- */

  const [backupDialog, setBackupDialog] = useState<BackupDialogState | null>(null);
  const closeBackupDialog = useCallback(() => setBackupDialog(null), []);

  const writeBackup = async (includeFiles: boolean): Promise<void> => {
    const uploads = localFonts.filter((font) => font.localOrigin === "file");
    let files: StoredFontFile[] = [];
    try {
      files = await readStoredFontFiles();
    } catch {
      // Without storage the uploads are listed by name, as when the files are left out.
    }
    const backup = buildBackup({
      favorites: Array.from(favorites, (id) => ({
        id,
        family:
          fontById.get(id)?.familyName ??
          systemRecords.find((r) => r.fontId === id)?.familyName ??
          readPendingFavoriteNames()[id] ??
          id.split(":").pop() ??
          id,
      })),
      uploads: uploads.map((font) => ({ id: font.id, family: font.familyName })),
      installed: systemRecords,
      files,
      includeFiles,
      storage: localStorage,
    });
    saveBlob(
      new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
      backupFileName(),
    );
    setBackupDialog(null);
    showToast(
      `Exported ${backup.favorites.length} ${backup.favorites.length === 1 ? "favourite" : "favourites"}, ${backup.localFonts.length} local ${backup.localFonts.length === 1 ? "font" : "fonts"} and your settings.`,
    );
  };

  const exportBackup = async (): Promise<void> => {
    let files: StoredFontFile[] = [];
    try {
      files = await readStoredFontFiles();
    } catch {
      // Nothing to offer; export names only.
    }
    if (files.length === 0) {
      await writeBackup(false);
      return;
    }
    setBackupDialog({
      kind: "export",
      uploadCount: new Set(files.map((file) => file.fontId)).size,
      uploadBytes: includedFilesBytes(files),
    });
  };

  const openBackupFile = async (file: File): Promise<void> => {
    if (file.size > MAX_BACKUP_BYTES) {
      showToast("That file is too large to be a Typediff backup.");
      return;
    }
    try {
      const backup = parseBackup(await file.text());
      setBackupDialog({ kind: "import", backup, fileName: file.name });
    } catch (err: unknown) {
      showToast(
        err instanceof BackupError ? err.message : "Couldn’t read that file.",
        undefined,
        8000,
      );
    }
  };

  const localIds = useMemo(
    () =>
      new Set([
        ...localFonts.map((font) => font.id),
        ...systemRecords.map((record) => record.fontId),
      ]),
    [localFonts, systemRecords],
  );
  const previewImport = (mode: ImportMode, withSettings: boolean): ImportPlan | null => {
    if (backupDialog?.kind !== "import") return null;
    return planImport(backupDialog.backup, mode, withSettings, {
      favorites: Array.from(favorites),
      familyKeyOf: (id) => familyByFontId.get(id)?.key,
      keyOfName: familyKey,
      localIds,
    });
  };

  /* Everything is written to storage and the page reloads: each setting is read by its
     own component on mount, so a reload applies them all the way a visit would. */
  const applyImport = async (mode: ImportMode, withSettings: boolean): Promise<void> => {
    const plan = previewImport(mode, withSettings);
    if (!plan) return;
    const notes: string[] = [];
    if (plan.files.length > 0) {
      try {
        const { unsaved, quotaExceeded } = await saveFontFiles(plan.files);
        if (unsaved.length > 0) {
          notes.push(
            quotaExceeded
              ? `${unsaved.length} font files didn’t fit in this browser’s storage`
              : `${unsaved.length} font files couldn’t be saved`,
          );
        }
      } catch {
        notes.push("the uploaded fonts couldn’t be saved");
      }
    }
    if (plan.installed.length > 0) {
      try {
        await saveSystemFonts(plan.installed);
      } catch {
        notes.push("the installed fonts couldn’t be saved");
      }
    }
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(plan.favorites));
      writePendingFavoriteNames({ ...readPendingFavoriteNames(), ...plan.favoriteNames });
      if (plan.settings) {
        if (mode === "replace") {
          for (const key of SETTINGS_KEYS) localStorage.removeItem(key);
        }
        for (const [key, value] of Object.entries(plan.settings)) {
          localStorage.setItem(key, value);
        }
      }
    } catch {
      showToast("Couldn’t write to this browser’s storage, so nothing was imported.", undefined, 8000);
      return;
    }
    const parts = [
      mode === "replace"
        ? `Favourites replaced (${plan.favorites.length})`
        : `${plan.addedFavorites} ${plan.addedFavorites === 1 ? "favourite" : "favourites"} added`,
    ];
    if (plan.installed.length > 0) parts.push(`${plan.installed.length} to reconnect`);
    if (plan.needsUpload.length > 0) parts.push(`${plan.needsUpload.length} to upload again`);
    if (plan.settings) parts.push("settings restored");
    try {
      sessionStorage.setItem(
        BACKUP_NOTICE_KEY,
        `Backup imported: ${parts.join(" · ")}.${notes.length > 0 ? ` Note: ${notes.join("; ")}.` : ""}`,
      );
    } catch {
      // The import still happened; only the note after the reload is lost.
    }
    // A link still waiting for its catalogs would be applied again after the reload,
    // over the settings just restored; drop it so the import is what loads.
    if (plan.settings) {
      history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
    window.location.reload();
  };

  // The note an import left before its reload.
  useEffect(() => {
    try {
      const notice = sessionStorage.getItem(BACKUP_NOTICE_KEY);
      if (!notice) return;
      sessionStorage.removeItem(BACKUP_NOTICE_KEY);
      showToast(notice, undefined, 10000);
    } catch {
      // No session storage: nothing to say.
    }
  }, [showToast]);

  const mergeLocalRef = useRef(mergeLocalEntries);
  useEffect(() => {
    let alive = true;
    const timeout = window.setTimeout(() => setRestoringLocal(false), RESTORE_TIMEOUT_MS);
    void restoreLocalFonts()
      .then(({ entries, system, failed }) => {
        if (!alive) return;
        if (entries.length > 0) mergeLocalRef.current(entries);
        setSystemRecords(system);
        if (failed.length > 0) {
          showToast(
            `Couldn’t reload ${failed.length} saved font ${failed.length === 1 ? "file" : "files"}.`,
          );
        }
        // Only worth interrupting for when the comparison is missing one of them.
        const connected = new Set(entries.map((f) => f.id));
        const saved = new Set(readSavedStringList(COMPARE_KEY, []));
        if (system.some((r) => saved.has(r.fontId) && !connected.has(r.fontId))) {
          showToast(
            "System fonts in your comparison need reconnecting.",
            { label: "Reconnect", run: () => void reconnectRef.current() },
            10000,
          );
        }
      })
      .catch(() => {
        // No storage here (blocked or private browsing): local fonts last one visit.
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (alive) setRestoringLocal(false);
      });
    return () => {
      alive = false;
      window.clearTimeout(timeout);
    };
  }, [showToast]);

  /** Edits a text role: its copy, or its size and weight, in every font at once. */
  const handleSlotChange = useCallback(
    (slotId: string, patch: Partial<ScaleSlot>): void => {
      setScaleSlots((prev) =>
        prev.map((slot) => (slot.id === slotId ? { ...slot, ...patch } : slot)),
      );
    },
    [],
  );

  // Expands a grouped family: lists it with all its language versions.
  const showVariants = useCallback(
    (fontId: string): void => {
      const parent = fontById.get(fontId);
      if (!parent) return;
      setExpandedFamilyId(parent.id);
      setScriptFilter("all");
      setSearchQuery(parent.familyName);
      setVisibleLimit(PAGE_SIZE);
      window.scrollTo({ top: 0 });
    },
    [fontById],
  );

  const connectedIds = new Set(localFonts.map((f) => f.id));
  const localFontList = [
    ...localFonts.map((f) => ({
      id: f.id,
      name: f.familyName,
      detail:
        f.localOrigin === "system"
          ? "System"
          : `${f.fileCount ?? 1} ${(f.fileCount ?? 1) === 1 ? "file" : "files"}`,
      disconnected: false,
    })),
    ...systemRecords
      .filter((r) => !connectedIds.has(r.fontId))
      .map((r) => ({
        id: r.fontId,
        name: r.familyName,
        detail: "Reconnect",
        disconnected: true,
      })),
  ];
  // A saved comparison with local fonts waits for them, or it would show without them
  // first and then reshuffle.
  const awaitingLocal =
    restoringLocal && compareIds.some((id) => id.startsWith("local:"));

  const isSidebarExpanded = isMobileViewport
    ? mobileSidebarOpen
    : !sidebarCollapsed;

  const errorPresence = usePresence(Boolean(catalogError), MOTION.exitUnmount);
  // Remembered so the closing banner keeps its text; writing during render is a
  // side effect React and Preact both tolerate but neither guarantees.
  const [lastError, setLastError] = useState<string | null>(null);
  useEffect(() => {
    if (catalogError) setLastError(catalogError);
  }, [catalogError]);

  const toastPresence = usePresence(toast !== null, MOTION.exitUnmount);
  // Kept after dismissal so the closing toast still has its text.
  const [shownToast, setShownToast] = useState<Toast | null>(null);
  useEffect(() => {
    if (toast) setShownToast(toast);
  }, [toast]);

  // The manual link field: a real modal, so the field is reachable with Tab, the page
  // behind it is inert, Escape closes it and focus goes back to Copy link.
  const linkFallbackRef = useRef<HTMLInputElement>(null);
  const closeLinkFallback = useCallback((): void => setLinkFallback(null), []);
  const linkFallbackDialogRef = useModalDialog(
    linkFallback !== null,
    closeLinkFallback,
  );
  useBackdropClose(linkFallbackDialogRef, closeLinkFallback);
  useEffect(() => {
    if (!linkFallback) return;
    linkFallbackRef.current?.focus();
    linkFallbackRef.current?.select();
    // Selecting moves the field's own scroll to the end; show the start of the link.
    linkFallbackRef.current?.scrollTo(0, 0);
  }, [linkFallback]);

  const retryCopyFallback = async (): Promise<void> => {
    if (!linkFallback) return;
    const result = await copyText(linkFallback);
    if (result === "copied") {
      setLinkFallback(null);
      showToast("Link copied", undefined, 1600);
      return;
    }
    showToast("Couldn’t copy automatically — select the link and copy it.");
    linkFallbackRef.current?.focus();
    linkFallbackRef.current?.select();
  };

  const dockActive = viewMode === "browse" && compareFonts.length > 0;
  const dockPresence = usePresence(dockActive, MOTION.exitUnmount);
  const getFontKey = useCallback((f: FontEntry) => f.id, []);
  // Longer than the 150ms chip fade: the chip fades, then the gap finishes closing.
  const animatedDockFonts = useAnimatedList(
    compareFonts,
    getFontKey,
    MOTION.slowExit + 20,
  );
  const dockChipsRef = useRef<HTMLDivElement>(null);
  // The dock is fit-content: chips must give up their width as they fade, or the dock
  // snaps narrower the moment a removed chip unmounts.
  useWidthPresence(dockChipsRef, ".dock-chip", animatedDockFonts, {
    exitMs: MOTION.slowExit,
  });
  // The first visit used to jump: the catalogue arrives in parts, each re-sorting the
  // list, and every face rewraps its sample when it lands. So the list waits, hidden
  // behind placeholder cards, until the catalogue is whole and the first screens of
  // faces are ready, then appears once. Capped, so a slow source never blanks the page.
  const catalogSettled =
    !loadingCatalog && programmingData !== null && systemProbed && !restoringLocal;

  // Places imported favourites once every catalog has answered: an id the catalogs
  // know is done; a hosted id they don't falls back to the same family from another
  // source. Local and system ids wait for their font (an upload, a reconnect, another
  // device), so their names stay for the next export.
  useEffect(() => {
    if (!catalogSettled || catalogError) return;
    const pending = readPendingFavoriteNames();
    if (Object.keys(pending).length === 0) return;
    const keyed = new Map(families.map((family) => [family.key, family]));
    const swaps = new Map<string, string>();
    const left: Record<string, string> = {};
    for (const [id, name] of Object.entries(pending)) {
      if (fontById.has(id)) continue;
      if (id.startsWith("local:") || id.startsWith("system:")) {
        left[id] = name;
        continue;
      }
      const family = keyed.get(familyKey(name));
      if (family) swaps.set(id, family.defaultEntry.id);
    }
    try {
      writePendingFavoriteNames(left);
    } catch {
      return;
    }
    if (swaps.size === 0) return;
    setFavorites((prev) => {
      const next = new Set(prev);
      for (const [from, to] of swaps) {
        if (!next.delete(from)) continue;
        if (!familyVariantIds(to).some((id) => next.has(id))) next.add(to);
      }
      return next;
    });
  }, [catalogSettled, catalogError, families, fontById, familyVariantIds]);
  const [listRevealed, setListRevealed] = useState(false);
  useEffect(() => {
    if (listRevealed) return undefined;
    let done = false;
    const reveal = (): void => {
      if (done) return;
      done = true;
      setListRevealed(true);
    };
    const cap = window.setTimeout(
      reveal,
      catalogSettled ? FIRST_REVEAL_FONT_MS : FIRST_REVEAL_CATALOG_MS,
    );
    // A beat for the cards to mount and the observer to start their loads.
    const start = catalogSettled
      ? window.setTimeout(() => void whenFontsSettle().then(reveal), 120)
      : undefined;
    return () => {
      done = true;
      window.clearTimeout(cap);
      window.clearTimeout(start);
    };
  }, [catalogSettled, listRevealed]);
  const listFamilies =
    catalogSettled || listRevealed ? visibleFamilies : EMPTY_FAMILIES;
  // The list itself changes instantly: a search keystroke, a filter or a sort is too
  // frequent to fade cards out and in or glide the rest. The one glide kept is the
  // cards below an unstarred favourite closing its gap (in the Favorites view), set
  // up by toggleFavorite for the commit it causes.
  const fontListRef = useRef<HTMLDivElement>(null);
  const activeFiltersRef = useRef<HTMLUListElement>(null);
  const activeFiltersLatestRef = useRef<
    Array<{ key: string; label: string; clear: () => void }>
  >([]);
  useFlipList(fontListRef, ".font-card", listFamilies, undefined, {
    shouldGlide: () => browseGlideRef.current,
  });
  // After the flip effect above: whatever that commit was, the next starts instant.
  useLayoutEffect(() => {
    browseGlideRef.current = false;
  });
  // State, not a ref: the dock label reads it during render, and refs must not be
  // read there. It holds the last non-zero count so the closing dock keeps its number.
  const [dockCount, setDockCount] = useState(0);
  useEffect(() => {
    if (compareFonts.length > 0) setDockCount(compareFonts.length);
  }, [compareFonts.length]);

  // A depth counter instead of `relatedTarget === null`: Safari reports null on every
  // dragleave and Chrome does when crossing some elements, so the overlay flickered and
  // could stick. Each dragenter is matched by a dragleave; zero means the pointer left.
  const handleFilesRef = useRef(handleFiles);
  useEffect(() => {
    handleFilesRef.current = handleFiles;
  });
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent): boolean =>
      Boolean(e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes("Files"));
    const reset = (): void => {
      depth = 0;
      setIsDraggingFiles(false);
    };
    const onDragEnter = (e: DragEvent): void => {
      if (!hasFiles(e)) return undefined;
      e.preventDefault();
      depth += 1;
      setIsDraggingFiles(true);
    };
    const onDragOver = (e: DragEvent): void => {
      if (!hasFiles(e)) return undefined;
      // Required on every dragover, or the browser treats the page as a non-target and
      // opens the file in the tab on drop.
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const onDragLeave = (e: DragEvent): void => {
      if (!hasFiles(e)) return undefined;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setIsDraggingFiles(false);
    };
    const onDrop = (e: DragEvent): void => {
      if (!hasFiles(e)) return undefined;
      e.preventDefault();
      reset();
      if (!e.dataTransfer) return undefined;
      // Entries must be taken synchronously; the DataTransfer is emptied after this task.
      void collectDroppedFontFiles(e.dataTransfer).then((files) =>
        handleFilesRef.current(files),
      );
    };
    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    window.addEventListener("dragend", reset);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("dragend", reset);
      window.removeEventListener("blur", reset);
    };
  }, []);

  const resetPaging = (): void => setVisibleLimit(PAGE_SIZE);
  const clearAllFilters = (): void => {
    setSearchQuery("");
    setExpandedFamilyId(null);
    setCollectionFilter("all");
    setSourceFilter("all");
    setCategoryFilter("all");
    setLicenseFilter("all");
    setWeightFilter("all");
    setItalicFilter("all");
    setScriptFilter("all");
    setCodeFilters(DEFAULT_CODE_FILTERS);
    resetPaging();
  };

  // Keeps the Favorites view: clears what hides it, not the collection itself.
  const showAllFavorites = (): void => {
    setSearchQuery("");
    setExpandedFamilyId(null);
    setSourceFilter("all");
    setCategoryFilter("all");
    setLicenseFilter("all");
    setWeightFilter("all");
    setItalicFilter("all");
    setScriptFilter("all");
    setCodeFilters(DEFAULT_CODE_FILTERS);
    resetPaging();
  };

  const activeFilters: Array<{ key: string; label: string; clear: () => void }> =
    [];
  if (searchQuery.trim()) {
    activeFilters.push({
      key: "search",
      label: `“${searchQuery.trim()}”`,
      clear: () => {
        setSearchQuery("");
        setExpandedFamilyId(null);
        resetPaging();
      },
    });
  }
  if (collectionFilter === "favorites") {
    activeFilters.push({
      key: "collection",
      label: "Favorites",
      clear: () => {
        setCollectionFilter("all");
        resetPaging();
      },
    });
  }
  if (sourceFilter !== "all") {
    activeFilters.push({
      key: "source",
      label: SOURCE_LABELS[sourceFilter],
      clear: () => {
        setSourceFilter("all");
        resetPaging();
      },
    });
  }
  if (categoryFilter !== "all") {
    activeFilters.push({
      key: "category",
      label:
        CATEGORY_OPTIONS.find((c) => c.id === categoryFilter)?.label ??
        categoryFilter,
      clear: () => {
        setCategoryFilter("all");
        resetPaging();
      },
    });
  }
  if (licenseFilter !== "all") {
    activeFilters.push({
      key: "license",
      label: LICENSE_LABELS[licenseFilter],
      clear: () => {
        setLicenseFilter("all");
        resetPaging();
      },
    });
  }
  if (weightFilter !== "all") {
    activeFilters.push({
      key: "weight",
      label: WEIGHT_LABELS[weightFilter],
      clear: () => {
        setWeightFilter("all");
        resetPaging();
      },
    });
  }
  if (scriptFilter !== "all") {
    activeFilters.push({
      key: "script",
      label: scriptLabel(scriptFilter),
      clear: () => {
        setScriptFilter("all");
        resetPaging();
      },
    });
  }
  if (italicFilter !== "all") {
    activeFilters.push({
      key: "italic",
      label: italicFilter === "has" ? "Has italic" : "No italic",
      clear: () => {
        setItalicFilter("all");
        resetPaging();
      },
    });
  }

  for (const key of Object.keys(CODE_FILTER_LABELS) as Array<keyof CodeFilters>) {
    const value = codeFilters[key];
    if (value === "all") continue;
    activeFilters.push({
      key: `code-${key}`,
      label: (CODE_FILTER_LABELS[key] as Record<string, string>)[value],
      clear: () => {
        setCodeFilters((prev) => ({ ...prev, [key]: "all" }));
        resetPaging();
      },
    });
  }

  // Chips leave as well as arrive. The list is rebuilt every render, so it is keyed by
  // its visible content; clicks go through the ref so they always run the current clear.
  useLayoutEffect(() => {
    activeFiltersLatestRef.current = activeFilters;
  });
  const filterChipSignature = activeFilters
    .map((f) => `${f.key}=${f.label}`)
    .concat(activeFilters.length > 1 ? [CLEAR_ALL_CHIP] : [])
    .join("\u0000");
  const filterChips = useMemo(
    () =>
      filterChipSignature === ""
        ? []
        : filterChipSignature.split("\u0000").map((entry) => {
            const at = entry.indexOf("=");
            return at === -1
              ? { key: entry, label: "" }
              : { key: entry.slice(0, at), label: entry.slice(at + 1) };
          }),
    [filterChipSignature],
  );
  const animatedFilterChips = useAnimatedList(
    filterChips,
    getChipKey,
    MOTION.exitUnmount,
  );
  useWidthPresence(activeFiltersRef, ".active-filters__item", animatedFilterChips, {
    exitMs: MOTION.exit,
  });
  const clearFilterByKey = (key: string): void => {
    activeFiltersLatestRef.current.find((f) => f.key === key)?.clear();
  };

  const hiddenFavoritesNote: JSX.Element | null =
    collectionFilter === "favorites" && hiddenFavoriteCount > 0 ? (
      <p className="hidden-note">
        <span>
          {hiddenFavoriteCount}{" "}
          {hiddenFavoriteCount === 1 ? "favorite is" : "favorites are"} hidden by
          your search or filters.
        </span>
        <button type="button" className="link-btn" onClick={showAllFavorites}>
          Show all {favoriteFamilies.length}
        </button>
      </p>
    ) : null;

  const renderBrowseBody = (): JSX.Element => {
    if (
      !loadingCatalog &&
      filteredFamilies.length === 0 &&
      listFamilies.length === 0
    ) {
      // Every favourite filtered out: the note (and its way back) is the whole story.
      if (hiddenFavoritesNote) {
        return (
          <div className="empty-state">
            <h2>Your favorites are hidden</h2>
            {hiddenFavoritesNote}
          </div>
        );
      }
      return (
        <div className="empty-state">
          <h2>No matching fonts</h2>
          <p>Try another search, or clear a filter.</p>
          {activeFilters.length > 0 && (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={clearAllFilters}
            >
              Clear filters
            </button>
          )}
        </div>
      );
    }

    return (
      <>
        {hiddenFavoritesNote}

        <div
          className="font-list-stage"
          style={
            browseGrid
              ? { "--grid-sample-size": `${specimen.fontSizePx}px` }
              : undefined
          }
        >
        {!listRevealed && (
          <div
            className={`font-list-placeholder ${browseGrid ? "font-list--grid" : ""}`}
            aria-hidden="true"
          >
            {[0, 1, 2, 3, 4].map((index) => (
              <div key={index} className="font-card font-card--placeholder">
                <span className="font-card__placeholder-name" />
                <SpecimenSkeleton sizePx={specimen.fontSizePx} />
              </div>
            ))}
          </div>
        )}
        <div
          ref={fontListRef}
          className={`font-list ${browseGrid ? "font-list--grid" : ""} ${listRevealed ? "" : "is-settling"}`}

          aria-busy={!listRevealed || undefined}
        >
          {listFamilies.map((family) => {
            const font = activeEntryByFamily.get(family.key) ?? family.defaultEntry;
            return (
              <BrowseCard
                key={`${family.key}:${font.id}`}
                family={family}
                font={font}
                mode={comparisonMode}
                sampleText={sampleText}
                onSampleChange={updateSampleText}
                specimen={specimen}
                scaleSlots={scaleSlots}
                onSlotChange={handleSlotChange}
                codeSettings={codeSettings}
                codeTags={codeTagsById.get(font.id)}
                searchQuery={searchQuery}
                isFavorite={favoriteFamilyKeys.has(family.key)}
                isCompared={comparedFamilyKeys.has(family.key)}
                onToggleFavorite={toggleFavorite}
                onToggleCompare={toggleCompare}
                onChooseSource={chooseSource}
                onOpenFontDetail={openFontDetail}
                script={
                  scriptFilter !== "all" && scriptFilter !== "latin"
                    ? scriptFilter
                    : languageIndex.primaryScript.get(font.id)
                }
                variantCount={
                  groupLanguages &&
                  scriptFilter === "all" &&
                  font.id !== expandedFamilyId
                    ? (languageIndex.variantCount.get(font.id) ?? 0)
                    : 0
                }
                onShowVariants={showVariants}
              />
            );
          })}
        </div>
        </div>

        {listRevealed && visibleLimit < filteredFamilies.length && (
          <div className="load-more-wrap">
            <button
              type="button"
              className="btn btn--secondary tabular"
              onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
            >
              Show more ({filteredFamilies.length - visibleLimit} remaining)
            </button>
          </div>
        )}
      </>
    );
  };

  const drawerModalActive = isMobileViewport && mobileSidebarOpen;

  return (
    <div className="app-shell">
      <a href="#main-workspace" className="skip-link" inert={drawerModalActive}>
        Skip to workspace
      </a>

      <header ref={topbarRef} className="topbar" inert={drawerModalActive}>
        <div className="topbar__left">
          <button
            ref={sidebarToggleBtnRef}
            type="button"
            className="icon-btn sidebar-toggle-btn"
            aria-label="Toggle sidebar"
            aria-controls="controls-sidebar"
            aria-expanded={isSidebarExpanded}
            onClick={handleToggleSidebar}
          >
            <MenuIcon size={16} />
          </button>
          <div className="brand">
            <LogoMark size={20} className="brand__mark" />
            <h1 className="brand__name">Typediff</h1>
          </div>
        </div>

        <nav className="topbar__center" aria-label="Primary workspace views">
          <div className="topbar-switches">
            <fieldset className="segmented">
              <legend className="sr-only">Workspace view</legend>
              <button
                type="button"
                className={`segmented__btn ${viewMode === "browse" ? "is-active" : ""}`}
                aria-pressed={viewMode === "browse"}
                onClick={() => switchViewMode("browse")}
              >
                Browse
              </button>
              <button
                type="button"
                className={`segmented__btn ${viewMode === "compare" ? "is-active" : ""}`}
                aria-pressed={viewMode === "compare"}
                onClick={() => switchViewMode("compare")}
              >
                <ColumnsIcon size={16} />
                <span>Compare</span>
                <span className="count-pill tabular">{compareFonts.length}</span>
              </button>
            </fieldset>

          </div>

        </nav>

        <div className="topbar__right">
          <button
            type="button"
            className="icon-btn theme-toggle"
            aria-label={
              theme === "light"
                ? "Switch to dark theme"
                : "Switch to light theme"
            }
            title={theme === "light" ? "Dark theme" : "Light theme"}
            onClick={toggleTheme}
          >
            {theme === "light" ? <MoonIcon size={16} /> : <SunIcon size={16} />}
          </button>
        </div>
      </header>

      <div
        ref={workspaceGridRef}
        className={`workspace-grid ${sidebarCollapsed ? "is-collapsed" : ""}`}
      >
        <div
          className={`sidebar-backdrop ${mobileSidebarOpen ? "is-open" : ""}`}
          aria-hidden="true"
          onClick={() => setMobileSidebarOpen(false)}
        />

        <Sidebar
          catalogPending={!catalogSettled}
          isMobileViewport={isMobileViewport}
          desktopCollapsed={sidebarCollapsed}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          closeBtnRef={sidebarCloseBtnRef}
          searchInputRef={searchInputRef}
          searchQuery={searchQuery}
          onSearchChange={(val) => {
            setSearchQuery(val);
            setExpandedFamilyId(null);
            setVisibleLimit(PAGE_SIZE);
          }}
          collectionFilter={collectionFilter}
          onCollectionChange={(val) => {
            setCollectionFilter(val);
            setVisibleLimit(PAGE_SIZE);
          }}
          favoritesCount={favoriteFamilies.length}
          sourceFilter={sourceFilter}
          onSourceChange={(val) => {
            setSourceFilter(val);
            setVisibleLimit(PAGE_SIZE);
          }}
          googleCount={googleFonts.length}
          fontshareCount={fontshareFonts.length}
          fontsourceCount={fontsourceFonts.length}
          programmingfontsCount={programmingFonts.length}
          codefontsCount={codeFonts.length}
          collletttivoCount={collletttivoFonts.length}
          openfoundryCount={openFoundryFonts.length}
          systemCount={shownSystemFonts.length + importedSystemCount}
          localCount={localFonts.length - importedSystemCount}
          categoryFilter={categoryFilter}
          onCategoryChange={(val) => {
            setCategoryFilter(val);
            setVisibleLimit(PAGE_SIZE);
          }}
          licenseFilter={licenseFilter}
          weightFilter={weightFilter}
          onWeightChange={(val) => {
            setWeightFilter(val);
            resetPaging();
          }}
          italicFilter={italicFilter}
          onItalicChange={(val) => {
            setItalicFilter(val);
            resetPaging();
          }}
          scriptFilter={scriptFilter}
          scriptOptions={scriptOptions}
          onScriptChange={(val) => {
            setScriptFilter(val);
            resetPaging();
          }}
          groupLanguages={groupLanguages}
          groupedVariantCount={languageIndex.parentOf.size}
          onGroupLanguagesChange={(val) => {
            setGroupLanguages(val);
            resetPaging();
          }}
          onClearFilters={() => {
            setScriptFilter("all");
            setSourceFilter("all");
            setCategoryFilter("all");
            setLicenseFilter("all");
            setWeightFilter("all");
            setItalicFilter("all");
            setCodeFilters(DEFAULT_CODE_FILTERS);
            setVisibleLimit(PAGE_SIZE);
          }}
          codeFilters={codeFilters}
          onCodeFiltersChange={(patch) => {
            setCodeFilters((prev) => ({ ...prev, ...patch }));
            // Asking for Nerd Fonts is asking to see them: the previews switch to the
            // patched faces, visibly, through the same toggle the toolbar shows.
            if (patch.nerd === "preview") updateCodeSettings({ nerdGlyphs: true });
            resetPaging();
          }}
          codeCounts={codeCounts}
          styleCounts={styleCounts}
          onLicenseChange={(val) => {
            setLicenseFilter(val);
            setVisibleLimit(PAGE_SIZE);
          }}
          commercialCount={licenseCounts.commercial}
          nonCommercialCount={licenseCounts.nonCommercial}
          verifyCount={licenseCounts.verify}
          systemLicenseCount={licenseCounts.system}
          fileInputRef={fileInputRef}
          folderInputRef={folderInputRef}
          onFilesSelected={(files) => void handleFiles(files)}
          importingSystem={importingSystem}
          onSystemImport={() => void handleSystemImport()}
          localStatus={localStatus}
          localFontList={localFontList}
          onRemoveLocalFont={(id) => void removeStoredFont(id)}
          onReconnectSystemFonts={() => void reconnectSystemFonts()}
          onExportBackup={() => void exportBackup()}
          onImportBackup={(file) => void openBackupFile(file)}
          onShowOnboarding={() => setOnboardingOpen(true)}
          comparisonMode={comparisonMode}
          specimen={specimen}
          onSpecimenChange={setSpecimen}
          onSpecimenReset={resetSpecimen}
          scaleSlots={scaleSlots}
          onScaleSlotsReset={() => setScaleSlots(freshScaleSlots())}
          addPanel={
            viewMode === "compare"
              ? {
                  families: addPanelFamilies,
                  comparedFamilies: comparedFamilyKeys,
                  sampleText,
                  sampleWeight: specimen.weight,
                  codeTags: codeTagsById,
                  searchRef: addSearchRef,
                  onAdd: addFromPanel,
                  onRemove: toggleCompare,
                  onPreview: setGhostFont,
                }
              : undefined
          }
        />

        <main
          id="main-workspace"
          className="main-workspace"
          inert={drawerModalActive}
        >
          {errorPresence.mounted && (
            <div
              className={`error-banner ${errorPresence.visible ? "is-open" : "is-closing"}`}
              role="alert"
            >
              <span>{catalogError ?? lastError}</span>
              <div className="error-banner__actions">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => void loadRemoteCatalogs(true)}
                >
                  Retry
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Dismiss catalog error"
                  onClick={() => setCatalogError(null)}
                >
                  <CloseIcon size={16} />
                </button>
              </div>
            </div>
          )}

          <div className="view-panel" key={viewMode}>
            {viewMode === "browse" ? (
              <>
                {/* Under 60em the sidebar is a drawer, so the search rides at the top of
                    the list: finding a font never starts with discovering a hamburger. */}
                <div className="browse-search-bar">
                  <div className="search-field">
                    <SearchIcon size={16} className="search-field__icon" />
                    <input
                      type="search"
                      name="q"
                      className="text-input search-field__input"
                      placeholder={`Search ${filteredFamilies.length.toLocaleString()} families…`}
                      aria-label="Search fonts by name"
                      autocomplete="off"
                      spellcheck={false}
                      value={searchQuery}
                      onInput={(e) => {
                        setSearchQuery((e.target as HTMLInputElement).value);
                        setExpandedFamilyId(null);
                        setVisibleLimit(PAGE_SIZE);
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn--secondary btn--icon-left"
                    onClick={() => setMobileSidebarOpen(true)}
                    aria-controls="controls-sidebar"
                    aria-expanded={isSidebarExpanded}
                  >
                    <SlidersIcon size={16} />
                    <span>Filters</span>
                  </button>
                </div>

                <div className="workspace-bar">
                  {/* How each card draws its font. In the content, not the top bar, the
                      same as Compare's layouts: the top bar only switches views. */}
                  <fieldset className="segmented segmented--sm view-style-switch">
                    <legend className="sr-only">Preview style</legend>
                    {BROWSE_STYLES.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        className={`segmented__btn ${comparisonMode === entry.id ? "is-active" : ""}`}
                        aria-pressed={comparisonMode === entry.id}
                        onClick={() => switchComparisonMode(entry.id)}
                      >
                        {entry.icon}
                        {entry.short ? (
                          <>
                            <span className="label-full">{entry.label}</span>
                            <span className="label-short">{entry.short}</span>
                          </>
                        ) : (
                          <span>{entry.label}</span>
                        )}
                      </button>
                    ))}
                  </fieldset>
                  <output className="result-count tabular">
                    {loadingCatalog
                      ? `Loading catalogs… (${filteredFamilies.length.toLocaleString()} ready)`
                      : `${filteredFamilies.length.toLocaleString()} ${filteredFamilies.length === 1 ? "family" : "families"}`}
                  </output>

                  {animatedFilterChips.length > 0 && (
                    <ul
                      ref={activeFiltersRef}
                      className="active-filters"
                      aria-label="Active filters"
                    >
                      {animatedFilterChips.map(({ item: chip, exiting }) => (
                        <li
                          key={chip.key}
                          className={`active-filters__item ${exiting ? "is-exiting" : ""}`}
                        >
                          {chip.key === CLEAR_ALL_CHIP ? (
                            <button
                              type="button"
                              className="active-filters__clear"
                              onClick={clearAllFilters}
                              tabIndex={exiting ? -1 : undefined}
                            >
                              Clear All
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="active-filter"
                              aria-label={`Remove filter ${chip.label}`}
                              onClick={() => clearFilterByKey(chip.key)}
                              tabIndex={exiting ? -1 : undefined}
                            >
                              <span className="active-filter__label">
                                {chip.label}
                              </span>
                              <CloseIcon size={12} />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="workspace-bar__right">
                    {comparisonMode === "sample" && (
                      <fieldset className="segmented segmented--sm browse-layout-switch">
                        <legend className="sr-only">Card layout</legend>
                        {(
                          [
                            { id: "list", label: "List", icon: <ListIcon size={16} /> },
                            { id: "grid", label: "Grid", icon: <GridIcon size={16} /> },
                          ] as const
                        ).map((entry) => (
                          <button
                            key={entry.id}
                            type="button"
                            className={`segmented__btn ${browseLayout === entry.id ? "is-active" : ""}`}
                            aria-pressed={browseLayout === entry.id}
                            aria-label={`${entry.label} layout`}
                            title={`${entry.label} layout`}
                            onClick={() => chooseBrowseLayout(entry.id)}
                          >
                            {entry.icon}
                          </button>
                        ))}
                      </fieldset>
                    )}
                    {comparisonMode === "code" && (
                      <LazyCodeControls
                        settings={codeSettings}
                        onChange={updateCodeSettings}
                        compact
                      />
                    )}
                  </div>
                </div>

                {renderBrowseBody()}
              </>
            ) : awaitingLocal ? (
              <output className="local-restoring">Loading your saved fonts…</output>
            ) : (
              <>
                {compareSystemFonts.length > 0 && (
                  <p className="system-font-note" role="note">
                    {compareSystemFonts.map((f) => f.familyName).join(", ")}{" "}
                    {compareSystemFonts.length === 1 ? "is a font" : "are fonts"} on
                    this device, not hosted: a shared link shows a fallback for
                    anyone who does not have {compareSystemFonts.length === 1 ? "it" : "them"} installed.
                  </p>
                )}
                <CompareView
                  fonts={compareFonts}
                  favorites={favoriteVariantIds}
                  mode={comparisonMode}
                  layout={scaleLayout}
                  onLayoutChange={chooseScaleLayout}
                  scaleSlots={scaleSlots}
                  overrides={columnOverrides}
                  onSlotChange={handleSlotChange}
                  onToggleFavorite={toggleFavorite}
                  onRemoveFont={toggleCompare}
                  onMoveFont={moveCompareFont}
                  onReorderOrder={setCompareOrder}
                  onUpdateOverride={(id, patch) =>
                    setColumnOverrides((prev) => ({
                      ...prev,
                      [id]: { ...prev[id], ...patch },
                    }))
                  }
                  onModeChange={switchComparisonMode}
                  onOpenAddPanel={openAddPanel}
                  onOpenMetrics={() => setMetricsOpen(true)}
                  onCopyLink={() => void copyShareLink()}
                  onOpenFontDetail={openFontDetail}
                  ghost={ghost}
                  codeView={
                    comparisonMode === "code" ? (
                      <LazyCodeCompare
                        fonts={compareFonts}
                        codeTags={codeTagsById}
                        settings={codeSettings}
                        onSettingsChange={updateCodeSettings}
                        ghost={ghost}
                        pickedId={codePickedId}
                        onPickedApplied={clearCodePicked}
                        onRemoveFont={toggleCompare}
                        onOpenFontDetail={openFontDetail}
                      />
                    ) : undefined
                  }
                />
              </>
            )}
          </div>
        </main>
      </div>

      {dockPresence.mounted && (
        <aside
          className={`compare-dock ${dockPresence.visible ? "is-open" : "is-closing"} ${dockTucked ? "is-tucked" : ""} ${!isMobileViewport && !sidebarCollapsed ? "is-offset" : ""}`}
          aria-label="Selected fonts for comparison"
          inert={drawerModalActive || !dockActive || dockTucked}
        >
          {/* A phone has no room for chips: one line of names, and Compare. */}
          <p className="compare-dock__summary">
            {compareFonts.map((f) => f.familyName).join(", ")}
          </p>
          <div ref={dockChipsRef} className="compare-dock__chips">
            {animatedDockFonts.map(({ item: f, exiting }) => (
              <span
                key={f.id}
                className={`dock-chip ${exiting ? "is-exiting" : ""}`}
              >
                <span title={f.familyName}>{f.familyName}</span>
                <button
                  type="button"
                  className="dock-chip__remove"
                  aria-label={`Remove ${f.familyName} from comparison`}
                  onClick={() => toggleCompare(f.id)}
                >
                  <CloseIcon size={12} />
                </button>
              </span>
            ))}
          </div>
          <button
            type="button"
            className="btn btn--primary btn--sm btn--icon-left tabular"
            onClick={() => switchViewMode("compare")}
          >
            <ColumnsIcon size={16} />
            <span>
              Compare{" "}
              {compareFonts.length > 0 ? compareFonts.length : dockCount}
            </span>
          </button>
        </aside>
      )}

      <div
        className={`drop-overlay ${isDraggingFiles ? "is-active" : ""}`}
        aria-hidden="true"
      >
        <div className="drop-overlay__card">
          <UploadIcon size={24} />
          <p>Drop font files or folders to load locally</p>
        </div>
      </div>

      <BackupDialog
        state={backupDialog}
        onClose={closeBackupDialog}
        onExport={(includeFiles) => void writeBackup(includeFiles)}
        previewImport={previewImport}
        onImport={(mode, withSettings) => void applyImport(mode, withSettings)}
      />
      <OnboardingDialog
        open={onboardingOpen}
        onClose={closeOnboarding}
        mode={comparisonMode}
        onModeChange={(next) => {
          // Compare has no plain sample line: reading text is set in Browse.
          if (next === "sample" && viewMode === "compare") setViewMode("browse");
          setComparisonMode(next);
        }}
        systemFontsSupported={isLocalFontAccessSupported()}
        importingSystem={importingSystem}
        localStatus={localStatus}
        onSystemImport={() => void handleSystemImport()}
        onFilesSelected={(files) => void handleFiles(files)}
      />
      <MetricsDialog
        open={metricsOpen}
        onClose={() => setMetricsOpen(false)}
        fonts={compareFonts}
        overrides={columnOverrides}
        specimenWeight={specimen.weight}
        specimenItalic={specimen.italic}
      />

      <FontDetailDrawer
        open={fontDetail !== null && detailFont !== null}
        font={detailFont}
        variants={detailVariants}
        section={fontDetail?.section ?? "details"}
        sampleText={sampleText}
        onSampleChange={updateSampleText}
        nerd={nerdLookup}
        onClose={() => setFontDetail(null)}
        onToast={showToast}
      />



      {/* Always mounted so screen readers announce changes (aria-live). */}
      <div className="toast-region" aria-live="polite">
        {toastPresence.mounted && shownToast && (
          <div
            className={`copy-toast ${toastPresence.visible ? "is-open" : "is-closing"}`}
          >
            <span>{shownToast.message}</span>
            {shownToast.action && (
              <button
                type="button"
                className="copy-toast__action"
                onClick={() => {
                  shownToast.action?.run();
                  setToast(null);
                }}
              >
                {shownToast.action.label}
              </button>
            )}
          </div>
        )}
      </div>

      <dialog
        ref={linkFallbackDialogRef}
        className="link-fallback"
        aria-modal="true"
        aria-labelledby="link-fallback-title"
      >
        {linkFallback && (
          <>
            <p id="link-fallback-title" className="link-fallback__title">
              This browser blocked the clipboard. The link is selected below — copy it
              with <kbd>⌘&nbsp;C</kbd> or <kbd>Ctrl&nbsp;C</kbd>.
            </p>
            <input
              ref={linkFallbackRef}
              className="text-input link-fallback__input"
              readOnly
              value={linkFallback}
              aria-label="Shareable comparison link"
              onFocus={(e) => e.currentTarget.select()}
            />
            <div className="link-fallback__actions">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => void retryCopyFallback()}
              >
                Copy
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={closeLinkFallback}
              >
                Close
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
