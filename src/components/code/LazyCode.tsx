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

function PaneSkeleton(): JSX.Element {
  return (
    <div className="code-skeleton code-skeleton--block" aria-hidden="true">
      {[62, 40, 75, 55, 30, 68].map((w) => (
        <span key={w} className="code-skeleton__bar" style={{ width: `${w}%` }} />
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
    <Suspense fallback={<PaneSkeleton />}>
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
    <Suspense fallback={<PaneSkeleton />}>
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
