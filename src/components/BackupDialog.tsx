import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { Backup, ImportMode, ImportPlan } from "../lib/backup";
import { MOTION } from "../lib/motion";
import { useBackdropClose } from "../lib/useBackdropClose";
import { useModalDialog } from "../lib/useModalDialog";
import { usePresence } from "../lib/usePresence";
import { CloseIcon } from "./Icons";

export type BackupDialogState =
  | { kind: "export"; uploadCount: number; uploadBytes: number }
  | { kind: "import"; backup: Backup; fileName: string };

interface BackupDialogProps {
  state: BackupDialogState | null;
  onClose: () => void;
  onExport: (includeFiles: boolean) => void;
  /** What an import would change, for the summary; nothing is written. */
  previewImport: (mode: ImportMode, withSettings: boolean) => ImportPlan | null;
  onImport: (mode: ImportMode, withSettings: boolean) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const plural = (n: number, one: string, many: string): string =>
  `${n} ${n === 1 ? one : many}`;

function ImportSummary({
  backup,
  plan,
  mode,
}: {
  backup: Backup;
  plan: ImportPlan;
  mode: ImportMode;
}): JSX.Element {
  const uploaded = new Set(plan.files.map((f) => f.fontId)).size;
  return (
    <ul className="backup-summary">
      <li>
        {mode === "merge"
          ? `${plural(plan.addedFavorites, "favourite", "favourites")} added`
          : plural(backup.favorites.length, "favourite", "favourites")}
        {mode === "merge" && plan.keptFavorites > 0 && (
          <span className="backup-summary__note"> · {plan.keptFavorites} already starred</span>
        )}
      </li>
      {uploaded > 0 && <li>{plural(uploaded, "uploaded font", "uploaded fonts")}</li>}
      {plan.installed.length > 0 && (
        <li>
          {plural(plan.installed.length, "installed font", "installed fonts")}
          <span className="backup-summary__note"> · reconnect to use</span>
        </li>
      )}
      {plan.needsUpload.length > 0 && (
        <li>
          {plural(plan.needsUpload.length, "font", "fonts")} to upload again
          <span className="backup-summary__note"> · {plan.needsUpload.join(", ")}</span>
        </li>
      )}
    </ul>
  );
}

interface Choices {
  includeFiles: boolean;
  withSettings: boolean;
  confirmReplace: boolean;
}
const DEFAULT_CHOICES: Choices = {
  includeFiles: false,
  withSettings: false,
  confirmReplace: false,
};

/** The last value that was not null: what a closing dialog keeps showing. */
function useLastOpened<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}

/**
 * Choices belong to the opening they were made in, so each opening starts from the
 * defaults, from its first frame.
 */
function useChoices(
  opening: BackupDialogState | null,
): Choices & { choose: (patch: Partial<Choices>) => void } {
  const [choices, setChoices] = useState({ for: opening, ...DEFAULT_CHOICES });
  const current: Choices = choices.for === opening ? choices : DEFAULT_CHOICES;
  const choose = (patch: Partial<Choices>): void =>
    setChoices({ ...current, ...patch, for: opening });
  return { ...current, choose };
}

export function BackupDialog({
  state,
  onClose,
  onExport,
  previewImport,
  onImport,
}: BackupDialogProps): JSX.Element {
  const open = state !== null;
  const dialogRef = useModalDialog(open, onClose);
  const presence = usePresence(open, MOTION.exitUnmount);
  useBackdropClose(dialogRef, onClose);

  // Keeps the last state on screen while the dialog plays its exit.
  const shown = useLastOpened(state);
  const { includeFiles, withSettings, confirmReplace, choose } = useChoices(shown);
  const setIncludeFiles = (next: boolean): void => choose({ includeFiles: next });
  const setWithSettings = (next: boolean): void => choose({ withSettings: next });
  const setConfirmReplace = (next: boolean): void => choose({ confirmReplace: next });

  const mode: ImportMode = confirmReplace ? "replace" : "merge";
  // Replace takes the backup's settings too: the browser ends up as the backup was.
  const plan =
    shown?.kind === "import" ? previewImport(mode, confirmReplace || withSettings) : null;

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog backup-dialog"
      aria-modal="true"
      aria-labelledby="backup-dialog-title"
    >
      {presence.mounted && shown && (
        <div className="modal-panel">
          <div className="modal-header">
            <div>
              <h2 id="backup-dialog-title" className="modal-title">
                {shown.kind === "export" ? "Export backup" : "Import backup"}
              </h2>
              {shown.kind === "import" && (
                <p className="modal-subtitle">{shown.fileName}</p>
              )}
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
            {shown.kind === "export" ? (
              <label className="backup-check">
                <input
                  type="checkbox"
                  checked={includeFiles}
                  onChange={(e) =>
                    setIncludeFiles((e.target as HTMLInputElement).checked)
                  }
                />
                <span>
                  Include uploaded fonts{" "}
                  <span className="backup-summary__note">
                    · {plural(shown.uploadCount, "font", "fonts")},{" "}
                    {formatBytes(shown.uploadBytes)}
                  </span>
                </span>
              </label>
            ) : (
              plan && (
                <>
                  <ImportSummary backup={shown.backup} plan={plan} mode={mode} />
                  {!confirmReplace && Object.keys(shown.backup.settings).length > 0 && (
                    <label className="backup-check">
                      <input
                        type="checkbox"
                        checked={withSettings}
                        onChange={(e) =>
                          setWithSettings((e.target as HTMLInputElement).checked)
                        }
                      />
                      <span>Restore settings</span>
                    </label>
                  )}
                  {confirmReplace && (
                    <p className="backup-warning" role="alert">
                      Your favourites and settings will be replaced.
                    </p>
                  )}
                </>
              )
            )}
          </div>

          <div className="modal-footer">
            {shown.kind === "export" ? (
              <>
                <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => onExport(includeFiles)}
                >
                  Export
                </button>
              </>
            ) : confirmReplace ? (
              <>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setConfirmReplace(false)}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => onImport("replace", true)}
                >
                  Replace
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setConfirmReplace(true)}
                >
                  Replace…
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => onImport("merge", withSettings)}
                >
                  Merge
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
