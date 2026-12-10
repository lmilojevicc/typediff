import type { JSX } from "preact";
import { Suspense, lazy } from "preact/compat";
import type { CodeTags } from "../../lib/codeTags";
import type { CodeSettings, FontEntry } from "../../types";

/* Code mode is a separate chunk, and Shiki a further one behind it, so neither costs
   anything until the Code specimen mode is opened. */
const CodeCompareChunk = lazy(() =>
  import("./CodeCompare").then((m) => ({ default: m.CodeCompare })),
);
const CodeSampleChunk = lazy(() =>
  import("./CodeSample").then((m) => ({ default: m.CodeSample })),
);
const CodeControlsChunk = lazy(() =>
  import("./CodeParts").then((m) => ({ default: m.CodeControls })),
);

/** Lines the Browse card shows (CodeSample's CARD_LINES); every default snippet has more. */
const CARD_LINES = 9;
/** The default snippet's length (TypeScript), for a Code view whose snippet is untouched;
    the samples stay in the lazy chunk, so this is the one number copied out of them. */
const DEFAULT_SNIPPET_LINES = 16;

function snippetLines(settings: CodeSettings): number {
  return settings.snippets[settings.language]?.split("\n").length ?? DEFAULT_SNIPPET_LINES;
}

/** One row per code line in the code's own size and line-height, so the chunk lands on
    a box of the same height instead of a fixed six bars. */
function PaneSkeleton({
  settings,
  lines,
}: {
  settings: CodeSettings;
  lines: number;
}): JSX.Element {
  return (
    <div
      className="code-skeleton code-skeleton--block"
      style={{ fontSize: `${settings.fontSizePx}px`, lineHeight: String(settings.lineHeight) }}
      aria-hidden="true"
    >
      {Array.from({ length: lines }, (_, i) => (
        <span
          key={i}
          className="code-skeleton__bar"
          style={{ width: `${30 + ((i * 37) % 55)}%` }}
        />
      ))}
    </div>
  );
}

export function LazyCodeCompare(props: {
  fonts: FontEntry[];
  codeTags: Map<string, CodeTags>;
  settings: CodeSettings;
  onSettingsChange: (patch: Partial<CodeSettings>) => void;
  ghost: FontEntry | null;
  pickedId: string | null;
  onPickedApplied: () => void;
  onRemoveFont: (fontId: string) => void;
  onOpenFontDetail: (fontId: string) => void;
}): JSX.Element {
  return (
    <Suspense
      fallback={<PaneSkeleton settings={props.settings} lines={snippetLines(props.settings)} />}
    >
      <CodeCompareChunk {...props} />
    </Suspense>
  );
}

export function LazyCodeSample(props: {
  font: FontEntry;
  settings: CodeSettings;
  tags?: CodeTags;
}): JSX.Element {
  return (
    <Suspense
      fallback={
        <PaneSkeleton
          settings={props.settings}
          lines={Math.min(CARD_LINES, snippetLines(props.settings))}
        />
      }
    >
      <CodeSampleChunk {...props} />
    </Suspense>
  );
}

export function LazyCodeControls(props: {
  settings: CodeSettings;
  onChange: (patch: Partial<CodeSettings>) => void;
  compact?: boolean;
}): JSX.Element {
  return (
    <Suspense fallback={null}>
      <CodeControlsChunk {...props} />
    </Suspense>
  );
}
