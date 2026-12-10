import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { MOTION } from "../lib/motion";
import { useModalDialog } from "../lib/useModalDialog";
import { usePresence } from "../lib/usePresence";
import type { ComparisonMode } from "../types";
import {
  CloseIcon,
  CopyIcon,
  ScaleIcon,
  StarIcon,
  TerminalIcon,
  TypeIcon,
  UploadIcon,
} from "./Icons";

const PURPOSES: {
  mode: ComparisonMode;
  label: string;
  hint: string;
  icon: JSX.Element;
}[] = [
  {
    mode: "sample",
    label: "Reading text",
    hint: "Articles, books and long passages",
    icon: <TypeIcon size={18} />,
  },
  {
    mode: "scale",
    label: "Headings and interfaces",
    hint: "A type scale from H1 down to body",
    icon: <ScaleIcon size={18} />,
  },
  {
    mode: "code",
    label: "Code",
    hint: "Editors and terminals, in monospace",
    icon: <TerminalIcon size={18} />,
  },
];

const STEPS = ["purpose", "fonts", "tips"] as const;

interface OnboardingDialogProps {
  open: boolean;
  onClose: () => void;
  mode: ComparisonMode;
  onModeChange: (mode: ComparisonMode) => void;
  /** The Local Font Access API exists (Chromium, on HTTPS or localhost). */
  systemFontsSupported: boolean;
  importingSystem: boolean;
  /** The last import's outcome, the same line the sidebar's Your fonts shows. */
  localStatus: string | null;
  onSystemImport: () => void;
  onFilesSelected: (files: FileList) => void;
}

/**
 * A first visit's three questions: what the fonts are for (which starts the app in the
 * matching specimen mode), whether to bring in the fonts already on this computer, and
 * the few things that aren't visible until you know them. Every step can be skipped;
 * the sidebar's "Show welcome again" brings it back.
 */
export function OnboardingDialog({
  open,
  onClose,
  mode,
  onModeChange,
  systemFontsSupported,
  importingSystem,
  localStatus,
  onSystemImport,
  onFilesSelected,
}: OnboardingDialogProps): JSX.Element {
  const dialogRef = useModalDialog(open, onClose);
  const presence = usePresence(open, MOTION.exitUnmount);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  // Only a status from an import started here; an older sidebar message stays there.
  const [askedHere, setAskedHere] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    setStep(0);
    setAskedHere(false);
    // showModal() puts focus on the close button, which then wears a focus ring as if
    // it were the suggested action. The dialog itself takes it instead: nothing looks
    // preselected, and Tab still walks every control.
    const frame = requestAnimationFrame(() => dialogRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, dialogRef]);

  const current = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog onboarding-dialog"
      tabIndex={-1}
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      {presence.mounted && (
        <div className="modal-panel">
          <div className="modal-header">
            <div>
              <p className="onboarding__step tabular">
                Welcome to Typediff · {step + 1} of {STEPS.length}
              </p>
              <h2 id="onboarding-title" className="modal-title">
                {current === "purpose"
                  ? "What are you choosing a font for?"
                  : current === "fonts"
                    ? "Bring your own fonts"
                    : "A few things worth knowing"}
              </h2>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Close"
              onClick={onClose}
            >
              <CloseIcon size={16} />
            </button>
          </div>

          <div className="modal-body">
            {current === "purpose" && (
              <>
                <p className="onboarding__lead">
                  Every font is shown the way you'll use it. You can switch any time
                  from the toolbar.
                </p>
                <fieldset className="onboarding__choices">
                  <legend className="sr-only">Starting specimen</legend>
                  {PURPOSES.map((purpose) => (
                    <button
                      key={purpose.mode}
                      type="button"
                      className={`onboarding__choice ${mode === purpose.mode ? "is-active" : ""}`}
                      aria-pressed={mode === purpose.mode}
                      onClick={() => onModeChange(purpose.mode)}
                    >
                      <span className="onboarding__choice-icon" aria-hidden="true">
                        {purpose.icon}
                      </span>
                      <span className="onboarding__choice-text">
                        <span className="onboarding__choice-label">{purpose.label}</span>
                        <span className="onboarding__choice-hint">{purpose.hint}</span>
                      </span>
                    </button>
                  ))}
                </fieldset>
              </>
            )}

            {current === "fonts" && (
              <>
                <p className="onboarding__lead">
                  {systemFontsSupported
                    ? "Compare the fonts installed on this computer with the free libraries. Your browser asks for permission first, and the fonts never leave this device."
                    : "This browser doesn't let websites list installed fonts (Chrome and Edge do). You can still add font files: they're read and kept only in this browser."}
                </p>
                <div className="onboarding__actions">
                  {systemFontsSupported && (
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      disabled={importingSystem}
                      onClick={() => {
                        setAskedHere(true);
                        onSystemImport();
                      }}
                    >
                      {importingSystem ? "Waiting for permission…" : "Allow installed fonts"}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn btn--sm btn--icon-left ${systemFontsSupported ? "btn--secondary" : "btn--primary"}`}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UploadIcon size={16} />
                    <span>Upload font files</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".ttf,.otf,.woff,.woff2"
                    hidden
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={(e) => {
                      const input = e.target as HTMLInputElement;
                      if (input.files) {
                        setAskedHere(true);
                        onFilesSelected(input.files);
                      }
                      input.value = "";
                    }}
                  />
                </div>
                <output className="onboarding__status">
                  {askedHere ? (localStatus ?? "") : ""}
                </output>
                <p className="onboarding__note">
                  Both live under <strong>Your fonts</strong> in the Browse sidebar, and
                  you can drop files or folders anywhere on the page.
                </p>
              </>
            )}

            {current === "tips" && (
              <ul className="onboarding__tips">
                <li>
                  <kbd className="onboarding__kbd">/</kbd>
                  <span>Search from anywhere.</span>
                </li>
                <li>
                  <span className="onboarding__tip-icon" aria-hidden="true">
                    <StarIcon size={16} />
                  </span>
                  <span>Star fonts to keep a shortlist under Favorites.</span>
                </li>
                <li>
                  <kbd className="onboarding__kbd">↑↓</kbd>
                  <span>
                    In Compare, hover or arrow through the Add fonts list to try a font
                    in place before adding it.
                  </span>
                </li>
                <li>
                  <span className="onboarding__tip-icon onboarding__tip-icon--text" aria-hidden="true">
                    Aa
                  </span>
                  <span>Type into any specimen to set your own sample text everywhere.</span>
                </li>
                <li>
                  <span className="onboarding__tip-icon" aria-hidden="true">
                    <CopyIcon size={14} />
                  </span>
                  <span>Copy link shares the exact comparison you're looking at.</span>
                </li>
              </ul>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
              Skip
            </button>
            <div className="onboarding__nav">
              {step > 0 && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setStep((s) => s - 1)}
                >
                  Back
                </button>
              )}
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => (last ? onClose() : setStep((s) => s + 1))}
              >
                {last ? "Start exploring" : "Next"}
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
