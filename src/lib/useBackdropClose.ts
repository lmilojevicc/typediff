import type { RefObject } from "preact";
import { useEffect } from "preact/hooks";

/**
 * Closes a modal <dialog> when its backdrop is clicked.
 *
 * Attached natively rather than as a JSX handler: the backdrop is part of the dialog
 * element itself, and a pointer listener there reads as an interaction on a
 * non-interactive element (jsx-a11y). Escape and the close button remain the
 * keyboard-accessible paths; this is pointer convenience only.
 */
export function useBackdropClose(
  dialogRef: RefObject<HTMLDialogElement | null>,
  onClose: () => void,
): void {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const onPointerDown = (event: MouseEvent): void => {
      if (event.target === dialog) onClose();
    };
    dialog.addEventListener("mousedown", onPointerDown);
    return () => dialog.removeEventListener("mousedown", onPointerDown);
  }, [dialogRef, onClose]);
}
