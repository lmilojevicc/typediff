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
  MenuIcon,
  MoonIcon,
  SunIcon,
  UploadIcon,
} from "./components/Icons";
import { FitChecker } from "./components/FitChecker";
import { OpenTypeEditor } from "./components/OpenTypeEditor";
import { MetricsDialog } from "./components/MetricsDialog";
import { ReflowDiff } from "./components/ReflowDiff";
import { ScaleConfigurator } from "./components/ScaleConfigurator";
import { Sidebar } from "./components/Sidebar";
import { fetchBunnyCatalog } from "./lib/bunny";
import {
  CATEGORY_OPTIONS,
  DEFAULT_COMPARE_IDS,
  DEFAULT_OPENTYPE_STATE,
  DEFAULT_SAMPLE_TEXT,
  DEFAULT_SCALE_SLOTS,
  DEFAULT_SPECIMEN_SETTINGS,
} from "./lib/defaults";
import { countStyleOptions, matchesStyleFilters } from "./lib/filters";
import { getFontshareCatalog } from "./lib/fontshare";
import { getCommercialBadge } from "./lib/fontLoader";
import { buildLanguageIndex, countScripts, scriptLabel } from "./lib/languages";
import { fetchFontsourceCommunityCatalog } from "./lib/fontsource";
import {
  collectDroppedFontFiles,
  importSystemFonts,
  ingestLocalFontFiles,
  inspectSystemFontFeatures,
  isLocalFontAccessSupported,
} from "./lib/localFonts";
import {
  applyThemeWithSuppression,
  getInitialTheme,
  type Theme,
} from "./lib/theme";
import type { MetricNormalization } from "./lib/metrics";
import {
  useAnimatedList,
  usePresence,
  useWidthPresence,
} from "./lib/usePresence";
import { decodeShareState, encodeShareState } from "./lib/urlState";
import { MOTION } from "./lib/motion";
import { useFlipList } from "./lib/useFlip";
import { runViewTransition, supportsViewTransitions } from "./lib/viewTransition";
import type {
  CategoryFilter,
  CollectionFilter,
  CompareColumnOverride,
  ComparisonMode,
  FontEntry,
  SpecimenSettings,
  WeightFilter,
  ItalicFilter,
  LicenseFilter,
  OpenTypeFeatureState,
  ScaleSlot,
  SourceFilter,
  ViewMode,
} from "./types";

const CLEAR_ALL_CHIP = "__clear-all";
const getChipKey = (chip: { key: string }): string => chip.key;
const FAVORITES_KEY = "typediff:favorites-v1";
const COMPARE_KEY = "typediff:compare-v1";
const SCALE_KEY = "typediff:scale-slots-v2";
const SAMPLE_KEY = "typediff:sample-text-v2";
const SPECIMEN_KEY = "typediff:specimen-v1";
const SIDEBAR_KEY = "typediff:sidebar-collapsed-v1";
const GROUP_LANGUAGES_KEY = "typediff:group-languages-v1";
const PAGE_SIZE = 40;
const SOURCE_LABELS: Record<Exclude<SourceFilter, "all">, string> = {
  google: "Google Fonts",
  fontshare: "Fontshare",
  fontsource: "Fontsource",
  local: "Local",
};
const LICENSE_LABELS: Record<Exclude<LicenseFilter, "all">, string> = {
  commercial: "Commercial OK",
  "non-commercial": "Non-Commercial",
  verify: "Check License",
};
const WEIGHT_LABELS: Record<Exclude<WeightFilter, "all">, string> = {
  single: "Single weight",
  multiple: "2+ weights",
  variable: "Variable",
};
const MOBILE_QUERY = "(max-width: 60em)";
const SCALE_BODY_DEFAULT =
  DEFAULT_SCALE_SLOTS.find((slot) => slot.id === "body")?.text ?? "";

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

function readSavedScaleSlots(): ScaleSlot[] {
  try {
    const raw = localStorage.getItem(SCALE_KEY);
    if (!raw) return DEFAULT_SCALE_SLOTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as ScaleSlot[])
      : DEFAULT_SCALE_SLOTS;
  } catch {
    return DEFAULT_SCALE_SLOTS;
  }
}

function countActiveOpenType(state: OpenTypeFeatureState): number {
  let count = 0;
  if (!state.liga) count++;
  if (state.dlig) count++;
  if (!state.calt) count++;
  if (!state.kern) count++;
  if (state.tnum) count++;
  if (state.pnum) count++;
  if (state.onum) count++;
  if (state.lnum) count++;
  if (state.zero) count++;
  if (state.frac) count++;
  if (state.smcp) count++;
  if (state.c2sc) count++;
  if (state.swsh) count++;
  count +=
    state.stylisticSets.length +
    state.characterVariants.length +
    state.customTags.length;
  return count;
}

export function App(): JSX.Element {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [googleFonts, setGoogleFonts] = useState<FontEntry[]>([]);
  const fontshareFonts = useMemo(() => getFontshareCatalog(), []);
  const [fontsourceFonts, setFontsourceFonts] = useState<FontEntry[]>([]);
  const [localFonts, setLocalFonts] = useState<FontEntry[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>("browse");
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>("rows");
  const [collectionFilter, setCollectionFilter] =
    useState<CollectionFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [licenseFilter, setLicenseFilter] = useState<LicenseFilter>("all");
  const [weightFilter, setWeightFilter] = useState<WeightFilter>("all");
  const [italicFilter, setItalicFilter] = useState<ItalicFilter>("all");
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
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    readSavedStringList(COMPARE_KEY, DEFAULT_COMPARE_IDS),
  );
  const [columnOverrides, setColumnOverrides] = useState<
    Record<string, CompareColumnOverride>
  >({});

  const [specimen, setSpecimen] = useState(() => {
    try {
      const raw = localStorage.getItem(SPECIMEN_KEY);
      if (!raw) return DEFAULT_SPECIMEN_SETTINGS;
      const parsed = JSON.parse(raw) as Partial<SpecimenSettings>;
      return {
        fontSizePx:
          typeof parsed.fontSizePx === "number"
            ? Math.min(160, Math.max(8, parsed.fontSizePx))
            : DEFAULT_SPECIMEN_SETTINGS.fontSizePx,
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
      return DEFAULT_SPECIMEN_SETTINGS;
    }
  });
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
  const [globalOpenType, setGlobalOpenType] = useState<OpenTypeFeatureState>(
    DEFAULT_OPENTYPE_STATE,
  );

  const [openTypeTargetFontId, setOpenTypeTargetFontId] = useState<
    string | null
  >(null);
  const [openTypeTargetColumnId, setOpenTypeTargetColumnId] = useState<
    string | null
  >(null);
  const [openTypeOpen, setOpenTypeOpen] = useState(false);
  const [scaleConfigOpen, setScaleConfigOpen] = useState(false);
  const [fitOpen, setFitOpen] = useState(false);
  const [reflowOpen, setReflowOpen] = useState(false);
  const [normalization, setNormalization] =
    useState<MetricNormalization>("none");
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
  const pendingShareRef = useRef<Partial<
    ReturnType<typeof decodeShareState>
  > | null>(null);

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window === "undefined"
      ? false
      : window.matchMedia(MOBILE_QUERY).matches,
  );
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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const topbarRef = useRef<HTMLElement>(null);
  const sidebarToggleBtnRef = useRef<HTMLButtonElement>(null);
  const sidebarCloseBtnRef = useRef<HTMLButtonElement>(null);
  const prevMobileOpenRef = useRef(false);
  const openedForSearchRef = useRef(false);
  const failedProvidersRef = useRef<{ google: boolean; fontsource: boolean }>({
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
        window.setTimeout(() => searchInputRef.current?.focus(), 0);
      } else {
        window.setTimeout(() => sidebarCloseBtnRef.current?.focus(), 0);
      }
    } else if (!mobileSidebarOpen && prevMobileOpenRef.current) {
      window.setTimeout(() => sidebarToggleBtnRef.current?.focus(), 0);
    }
    prevMobileOpenRef.current = mobileSidebarOpen;
  }, [mobileSidebarOpen, isMobileViewport]);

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
      localStorage.setItem(
        FAVORITES_KEY,
        JSON.stringify(
          Array.from(favorites).filter((id) => !id.startsWith("local:")),
        ),
      );
    } catch {
      // ignore
    }
  }, [favorites]);

  useEffect(() => {
    try {
      // Persist remote font comparison picks across reloads (local files are session-only).
      const persistable = compareIds.filter((id) => !id.startsWith("local:"));
      localStorage.setItem(COMPARE_KEY, JSON.stringify(persistable));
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

  useEffect(() => {
    try {
      localStorage.setItem(SCALE_KEY, JSON.stringify(scaleSlots));
    } catch {
      // ignore
    }
  }, [scaleSlots]);

  useEffect(() => {
    try {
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
      if (e.key === "/" && !isInput && !openTypeOpen && !scaleConfigOpen) {
        e.preventDefault();
        if (isMobileViewport && !mobileSidebarOpen) {
          openedForSearchRef.current = true;
          setMobileSidebarOpen(true);
        } else {
          if (!isMobileViewport && sidebarCollapsed) {
            setSidebarCollapsed(false);
          }
          window.setTimeout(() => searchInputRef.current?.focus(), 0);
        }
      } else if (
        e.key === "Escape" &&
        mobileSidebarOpen &&
        !openTypeOpen &&
        !scaleConfigOpen
      ) {
        setMobileSidebarOpen(false);
      } else if (
        e.key === "Tab" &&
        isMobileViewport &&
        mobileSidebarOpen &&
        !openTypeOpen &&
        !scaleConfigOpen
      ) {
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
  }, [
    openTypeOpen,
    scaleConfigOpen,
    mobileSidebarOpen,
    isMobileViewport,
    sidebarCollapsed,
  ]);

  const allFonts = useMemo(() => {
    const remote = [
      ...googleFonts,
      ...fontshareFonts,
      ...fontsourceFonts,
    ].toSorted((a, b) => a.familyName.localeCompare(b.familyName));
    return [...localFonts, ...remote];
  }, [localFonts, googleFonts, fontshareFonts, fontsourceFonts]);

  const fontById = useMemo(() => {
    const map = new Map<string, FontEntry>();
    for (const f of allFonts) map.set(f.id, f);
    return map;
  }, [allFonts]);

  useEffect(() => {
    const shared = pendingShareRef.current;
    if (!shared || allFonts.length === 0) return undefined;
    pendingShareRef.current = null;

    if (shared.view) setViewMode(shared.view);
    if (shared.mode) setComparisonMode(shared.mode);
    if (shared.norm) setNormalization(shared.norm);
    if (shared.fonts && shared.fonts.length > 0) {
      const known = shared.fonts.filter((id) => fontById.has(id));
      if (known.length > 0) setCompareIds(known);
    }
    setSpecimen((prev) => ({
      ...prev,
      fontSizePx: shared.size ?? prev.fontSizePx,
      weight: shared.weight ?? prev.weight,
      letterSpacingEm: shared.tracking ?? prev.letterSpacingEm,
      italic: shared.italic ?? prev.italic,
    }));
    if (shared.sample) updateSampleText(shared.sample);
  }, [allFonts, fontById, updateSampleText]);

  // Keep the address bar shareable without adding history entries per keystroke.
  useEffect(() => {
    if (pendingShareRef.current) return undefined;
    const timer = window.setTimeout(() => {
      const hash = encodeShareState({
        view: viewMode,
        mode: comparisonMode,
        fonts: compareIds,
        size: specimen.fontSizePx,
        weight: specimen.weight,
        tracking: specimen.letterSpacingEm,
        italic: specimen.italic,
        norm: normalization,
        sample: sampleText.trim(),
      });
      window.history.replaceState(null, "", `#${hash}`);
    }, 400);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    viewMode,
    comparisonMode,
    compareIds,
    normalization,
    specimen.fontSizePx,
    specimen.weight,
    specimen.letterSpacingEm,
    specimen.italic,
    sampleText,
  ]);

  const licenseCounts = useMemo(() => {
    let commercial = 0;
    let nonCommercial = 0;
    let verify = 0;
    for (const font of allFonts) {
      const status = getCommercialBadge(font).status;
      if (status === "commercial") commercial += 1;
      else if (status === "non-commercial") nonCommercial += 1;
      else verify += 1;
    }
    return { commercial, nonCommercial, verify };
  }, [allFonts]);

  const styleCounts = useMemo(() => countStyleOptions(allFonts), [allFonts]);
  const languageIndex = useMemo(() => buildLanguageIndex(allFonts), [allFonts]);
  const scriptOptions = useMemo(
    () => countScripts(allFonts, languageIndex),
    [allFonts, languageIndex],
  );

  const filteredFonts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allFonts.filter((font) => {
      if (collectionFilter === "favorites" && !favorites.has(font.id))
        return false;
      if (sourceFilter !== "all" && font.source !== sourceFilter) return false;
      if (categoryFilter !== "all" && font.category !== categoryFilter)
        return false;
      if (
        licenseFilter !== "all" &&
        getCommercialBadge(font).status !== licenseFilter
      )
        return false;
      if (!matchesStyleFilters(font, weightFilter, italicFilter)) return false;
      if (q && !font.familyName.toLowerCase().includes(q)) return false;
      if (
        scriptFilter !== "all" &&
        !languageIndex.scripts.get(font.id)?.has(scriptFilter)
      )
        return false;
      // A language filter is a request for those variants, so they are not folded
      // away; neither is a search typed past the parent's name ("noto sans jp").
      if (groupLanguages && scriptFilter === "all") {
        const parentId = languageIndex.parentOf.get(font.id);
        if (parentId && parentId !== expandedFamilyId) {
          const parentLength = fontById.get(parentId)?.familyName.length ?? 0;
          if (q.length <= parentLength) return false;
        }
      }
      return true;
    });
  }, [
    languageIndex,
    fontById,
    expandedFamilyId,
    scriptFilter,
    groupLanguages,
    allFonts,
    collectionFilter,
    favorites,
    sourceFilter,
    categoryFilter,
    licenseFilter,
    weightFilter,
    italicFilter,
    searchQuery,
  ]);

  const visibleFonts = useMemo(
    () => filteredFonts.slice(0, visibleLimit),
    [filteredFonts, visibleLimit],
  );

  const compareFonts = useMemo(
    () =>
      compareIds
        .map((id) => fontById.get(id))
        .filter((f): f is FontEntry => Boolean(f)),
    [compareIds, fontById],
  );

  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);

  const otSelectableFonts = useMemo(() => {
    const merged = new Map<string, FontEntry>();
    for (const f of compareFonts) merged.set(f.id, f);
    for (const f of localFonts) merged.set(f.id, f);
    for (const f of fontshareFonts) {
      if (f.detectedFeatures && f.detectedFeatures.length > 0) {
        merged.set(f.id, f);
      }
    }
    for (const f of visibleFonts) merged.set(f.id, f);
    return Array.from(merged.values());
  }, [compareFonts, localFonts, fontshareFonts, visibleFonts]);

  const copyShareLink = async (): Promise<void> => {
    const hash = encodeShareState({
      view: viewMode,
      mode: comparisonMode,
      fonts: compareIds,
      size: specimen.fontSizePx,
      weight: specimen.weight,
      tracking: specimen.letterSpacingEm,
      italic: specimen.italic,
      norm: normalization,
      sample: sampleText.trim(),
    });
    const url = `${window.location.origin}${window.location.pathname}#${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Link copied", undefined, 1600);
    } catch {
      window.history.replaceState(null, "", `#${hash}`);
    }
  };

  // Browser chrome follows the page background, and the tab title follows the view.
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) meta.content = theme === "dark" ? "#0a0a0a" : "#fcfcfc";
  }, [theme]);
  useEffect(() => {
    document.title =
      viewMode === "compare"
        ? `Compare ${compareIds.length} ${compareIds.length === 1 ? "Font" : "Fonts"} — typediff`
        : "Browse Fonts — typediff";
  }, [viewMode, compareIds.length]);

  const toggleTheme = (): void => {
    const next: Theme = theme === "light" ? "dark" : "light";
    setTheme(next);
    applyThemeWithSuppression(next);
  };

  const switchViewMode = (next: ViewMode): void => {
    if (next === viewMode) return undefined;
    runViewTransition(() => {
      setViewMode(next);
      setVisibleLimit(PAGE_SIZE);
    });
  };
  // Toast actions run after the render that created them.
  const viewModeRef = useRef(viewMode);
  const switchViewModeRef = useRef(switchViewMode);
  useEffect(() => {
    viewModeRef.current = viewMode;
    switchViewModeRef.current = switchViewMode;
  });

  const modeSwapTimerRef = useRef<number | undefined>(undefined);
  const switchComparisonMode = (next: ComparisonMode): void => {
    if (next === comparisonMode) return undefined;
    // The old specimens cross-fade into the new ones (the view panel is the captured
    // element). Without the API, the class makes only the incoming previews fade, so
    // previews that merely mount later (scrolling, filtering) do not fade twice.
    if (!supportsViewTransitions()) {
      const root = document.documentElement;
      root.classList.add("is-mode-swap");
      window.clearTimeout(modeSwapTimerRef.current);
      modeSwapTimerRef.current = window.setTimeout(
        () => root.classList.remove("is-mode-swap"),
        MOTION.enter + 100,
      );
    }
    runViewTransition(() => setComparisonMode(next));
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
  const toggleFavorite = useCallback((fontId: string): void => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(fontId)) next.delete(fontId);
      else next.add(fontId);
      return next;
    });
  }, []);

  const toggleCompare = useCallback((fontId: string): void => {
    setCompareIds((prev) =>
      prev.includes(fontId)
        ? prev.filter((id) => id !== fontId)
        : [...prev, fontId],
    );
  }, []);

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
            fileCount: (existing.fileCount ?? 0) + (f.fileCount ?? 0),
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
    const { entries, failed } = await ingestLocalFontFiles(files);
    if (entries.length > 0) {
      mergeLocalEntries(entries);
    }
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
      const entries = await importSystemFonts();
      mergeLocalEntries(entries);
      setLocalStatus(`Imported ${entries.length} system font families.`);
    } catch (err: unknown) {
      setLocalStatus(
        err instanceof Error ? err.message : "Could not access system fonts.",
      );
    } finally {
      setImportingSystem(false);
    }
  };

  const openOpenTypeModal = async (
    fontId: string | null,
    columnFontId: string | null,
  ): Promise<void> => {
    const resolvedId =
      fontId ?? compareFonts[0]?.id ?? visibleFonts[0]?.id ?? null;
    setOpenTypeTargetFontId(resolvedId);
    setOpenTypeTargetColumnId(columnFontId);
    setOpenTypeOpen(true);

    if (resolvedId && resolvedId.startsWith("local:sys:")) {
      const target = fontById.get(resolvedId);
      if (target && !target.detectedFeatures) {
        const feats = await inspectSystemFontFeatures(resolvedId);
        if (feats) {
          setLocalFonts((prev) =>
            prev.map((f) =>
              f.id === resolvedId ? { ...f, detectedFeatures: feats } : f,
            ),
          );
        }
      }
    }
  };

  const openOpenTypeRef = useRef(openOpenTypeModal);
  useEffect(() => {
    openOpenTypeRef.current = openOpenTypeModal;
  });
  const openCardOpenType = useCallback((id: string): void => {
    void openOpenTypeRef.current(id, id);
  }, []);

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

  const activeOpenTypeCount = countActiveOpenType(globalOpenType);
  const activePreviewFont =
    (openTypeTargetFontId ? fontById.get(openTypeTargetFontId) : undefined) ??
    compareFonts[0] ??
    visibleFonts[0] ??
    null;

  const activeOpenTypeValue = openTypeTargetColumnId
    ? (columnOverrides[openTypeTargetColumnId]?.openType ?? globalOpenType)
    : globalOpenType;

  const clearOpenTypeOverride = (fontId: string): void => {
    setColumnOverrides((prev) => {
      if (!prev[fontId]) return prev;
      const next = { ...prev };
      const entry = { ...next[fontId] };
      delete entry.openType;
      if (entry.weight === undefined && entry.italic === undefined) {
        delete next[fontId];
      } else {
        next[fontId] = entry;
      }
      return next;
    });
  };

  const handleOpenTypeChange = (next: OpenTypeFeatureState): void => {
    if (openTypeTargetColumnId) {
      setColumnOverrides((prev) => ({
        ...prev,
        [openTypeTargetColumnId]: {
          ...prev[openTypeTargetColumnId],
          openType: next,
        },
      }));
    } else {
      setGlobalOpenType(next);
    }
  };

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
  // Filtering used to drop dozens of cards in a single frame, so nothing faded out.
  const animatedFonts = useAnimatedList(visibleFonts, getFontKey, MOTION.exitUnmount);
  // Cards below a removed one slide up into its gap instead of jumping.
  const fontListRef = useRef<HTMLDivElement>(null);
  const activeFiltersRef = useRef<HTMLUListElement>(null);
  const activeFiltersLatestRef = useRef<
    Array<{ key: string; label: string; clear: () => void }>
  >([]);
  useFlipList(fontListRef, ".font-card", animatedFonts);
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

  const renderBrowseBody = (): JSX.Element => {
    // Wait for the exiting cards to finish fading before replacing the grid with the
    // empty state, otherwise the whole list unmounts in one frame.
    if (
      !loadingCatalog &&
      filteredFonts.length === 0 &&
      animatedFonts.length === 0
    ) {
      return (
        <div className="empty-state">
          <h2>No matching fonts</h2>
          <p>
            Try clearing a category filter, switching source, or adjusting your
            search query.
          </p>
          {activeFilters.length > 0 && (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={clearAllFilters}
            >
              Clear All Filters
            </button>
          )}
        </div>
      );
    }

    return (
      <>
        <div ref={fontListRef} className="font-list">
          {animatedFonts.map(({ item: font, exiting }) => (
            <BrowseCard
              key={font.id}
              exiting={exiting}
              font={font}
              mode={comparisonMode}
              sampleText={sampleText}
              onSampleChange={updateSampleText}
              specimen={specimen}
              scaleSlots={scaleSlots}
              openType={columnOverrides[font.id]?.openType ?? globalOpenType}
              hasCustomOpenType={Boolean(columnOverrides[font.id]?.openType)}
              isFavorite={favorites.has(font.id)}
              isCompared={compareSet.has(font.id)}
              onToggleFavorite={toggleFavorite}
              onToggleCompare={toggleCompare}
              onOpenOpenType={openCardOpenType}
              script={
                scriptFilter !== "all" && scriptFilter !== "latin"
                  ? scriptFilter
                  : languageIndex.primaryScript.get(font.id)
              }
              variantCount={
                groupLanguages && scriptFilter === "all" && font.id !== expandedFamilyId
                  ? (languageIndex.variantCount.get(font.id) ?? 0)
                  : 0
              }
              onShowVariants={showVariants}
            />
          ))}
        </div>

        {visibleLimit < filteredFonts.length && (
          <div className="load-more-wrap">
            <button
              type="button"
              className="btn btn--secondary tabular"
              onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
            >
              Show more ({filteredFonts.length - visibleLimit} remaining)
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
            <MenuIcon size={18} />
          </button>
          <div className="brand">
            <h1 className="brand__name">typediff</h1>
            <span className="brand__tag">
              Bunny · Fontshare · Fontsource · Local
            </span>
          </div>
        </div>

        <nav className="topbar__center" aria-label="Primary workspace views">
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
              <ColumnsIcon size={14} />
              <span>Compare</span>
              <span className="count-pill tabular">{compareFonts.length}</span>
            </button>
          </fieldset>

          <fieldset className="segmented">
            <legend className="sr-only">Specimen mode</legend>
            <button
              type="button"
              className={`segmented__btn ${comparisonMode === "rows" ? "is-active" : ""}`}
              aria-pressed={comparisonMode === "rows"}
              onClick={() => switchComparisonMode("rows")}
            >
              Rows
            </button>
            <button
              type="button"
              className={`segmented__btn ${comparisonMode === "scale" ? "is-active" : ""}`}
              aria-pressed={comparisonMode === "scale"}
              onClick={() => switchComparisonMode("scale")}
            >
              Scale &amp; Paragraphs
            </button>
          </fieldset>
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
            {theme === "light" ? <MoonIcon size={17} /> : <SunIcon size={17} />}
          </button>
        </div>
      </header>

      <div
        className={`workspace-grid ${sidebarCollapsed ? "is-collapsed" : ""}`}
      >
        <div
          className={`sidebar-backdrop ${mobileSidebarOpen ? "is-open" : ""}`}
          aria-hidden="true"
          onClick={() => setMobileSidebarOpen(false)}
        />

        <Sidebar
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
          favoritesCount={favorites.size}
          sourceFilter={sourceFilter}
          onSourceChange={(val) => {
            setSourceFilter(val);
            setVisibleLimit(PAGE_SIZE);
          }}
          googleCount={googleFonts.length}
          fontshareCount={fontshareFonts.length}
          fontsourceCount={fontsourceFonts.length}
          localCount={localFonts.length}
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
            setVisibleLimit(PAGE_SIZE);
          }}
          styleCounts={styleCounts}
          onLicenseChange={(val) => {
            setLicenseFilter(val);
            setVisibleLimit(PAGE_SIZE);
          }}
          commercialCount={licenseCounts.commercial}
          nonCommercialCount={licenseCounts.nonCommercial}
          verifyCount={licenseCounts.verify}
          fileInputRef={fileInputRef}
          folderInputRef={folderInputRef}
          onFilesSelected={(files) => void handleFiles(files)}
          importingSystem={importingSystem}
          onSystemImport={() => void handleSystemImport()}
          localStatus={localStatus}
          comparisonMode={comparisonMode}
          specimen={specimen}
          onSpecimenChange={setSpecimen}
          scaleSlots={scaleSlots}
          onScaleSlotsReset={setScaleSlots}
          onOpenScaleConfig={() => setScaleConfigOpen(true)}
          activeOpenTypeCount={activeOpenTypeCount}
          onOpenOpenType={() => void openOpenTypeModal(null, null)}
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
                  <CloseIcon size={14} />
                </button>
              </div>
            </div>
          )}

          <div className="view-panel" key={viewMode}>
            {viewMode === "browse" ? (
              <>
                <div className="workspace-bar">
                  <output className="result-count tabular">
                    {loadingCatalog
                      ? `Loading catalogs… (${allFonts.length} ready)`
                      : `${filteredFonts.length} ${filteredFonts.length === 1 ? "font" : "fonts"}`}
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
                              <CloseIcon size={12} strokeWidth={2} />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="workspace-bar__right">
                    {comparisonMode === "scale" && (
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => setScaleConfigOpen(true)}
                      >
                        Configure scale
                      </button>
                    )}
                  </div>
                </div>

                {renderBrowseBody()}
              </>
            ) : (
              <CompareView
                fonts={compareFonts}
                allFonts={allFonts}
                favorites={favorites}
                mode={comparisonMode}
                specimen={specimen}
                sampleText={sampleText}
                onSampleChange={updateSampleText}
                scaleSlots={scaleSlots}
                globalOpenType={globalOpenType}
                overrides={columnOverrides}
                onToggleFavorite={toggleFavorite}
                onAddFont={(fontId) =>
                  setCompareIds((prev) =>
                    prev.includes(fontId) ? prev : [...prev, fontId],
                  )
                }
                onRemoveFont={toggleCompare}
                onMoveFont={moveCompareFont}
                onReorderOrder={setCompareOrder}
                onUpdateOverride={(id, patch) =>
                  setColumnOverrides((prev) => ({
                    ...prev,
                    [id]: { ...prev[id], ...patch },
                  }))
                }
                onOpenFontOpenType={(id) => void openOpenTypeModal(id, id)}
                onClearAll={() => setCompareIds([])}
                onRestore={(ids) => setCompareIds(ids)}
                onBackToBrowse={() => switchViewMode("browse")}
                normalization={normalization}
                onNormalizationChange={setNormalization}
                onOpenFit={() => setFitOpen(true)}
                onOpenReflow={() => setReflowOpen(true)}
                onOpenMetrics={() => setMetricsOpen(true)}
                onCopyLink={() => void copyShareLink()}
              />
            )}
          </div>
        </main>
      </div>

      {dockPresence.mounted && (
        <aside
          className={`compare-dock ${dockPresence.visible ? "is-open" : "is-closing"} ${!isMobileViewport && !sidebarCollapsed ? "is-offset" : ""}`}
          aria-label="Selected fonts for comparison"
          inert={drawerModalActive || !dockActive}
        >
          <div ref={dockChipsRef} className="compare-dock__chips">
            {animatedDockFonts.map(({ item: f, exiting }) => (
              <span
                key={f.id}
                className={`dock-chip ${exiting ? "is-exiting" : ""}`}
              >
                <span>{f.familyName}</span>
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
            <ColumnsIcon size={14} strokeWidth={2} />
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

      <OpenTypeEditor
        open={openTypeOpen}
        value={activeOpenTypeValue}
        onChange={handleOpenTypeChange}
        onClose={() => {
          setOpenTypeOpen(false);
          setOpenTypeTargetColumnId(null);
        }}
        previewFont={activePreviewFont}
        availableFonts={otSelectableFonts}
        onSelectPreviewFont={(id) => setOpenTypeTargetFontId(id)}
        isCompared={
          activePreviewFont ? compareSet.has(activePreviewFont.id) : false
        }
        onToggleCompare={(id) => toggleCompare(id)}
        onUseGlobal={
          openTypeTargetColumnId
            ? () => clearOpenTypeOverride(openTypeTargetColumnId)
            : undefined
        }
        title={
          openTypeTargetColumnId && activePreviewFont
            ? `OpenType — ${activePreviewFont.familyName}`
            : "Global OpenType Features"
        }
      />

      <ScaleConfigurator
        open={scaleConfigOpen}
        slots={scaleSlots}
        onChange={setScaleSlots}
        onClose={() => setScaleConfigOpen(false)}
      />

      <MetricsDialog
        open={metricsOpen}
        onClose={() => setMetricsOpen(false)}
        fonts={compareFonts}
        overrides={columnOverrides}
        specimenWeight={specimen.weight}
        specimenItalic={specimen.italic}
      />

      <FitChecker
        open={fitOpen}
        onClose={() => setFitOpen(false)}
        fonts={compareFonts}
        weight={specimen.weight}
        italic={specimen.italic}
        trackingEm={specimen.letterSpacingEm}
        initialText={sampleText}
      />

      <ReflowDiff
        open={reflowOpen}
        onClose={() => setReflowOpen(false)}
        fonts={compareFonts}
        weight={specimen.weight}
        italic={specimen.italic}
        trackingEm={specimen.letterSpacingEm}
        initialText={sampleText.trim() || SCALE_BODY_DEFAULT}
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
    </div>
  );
}
