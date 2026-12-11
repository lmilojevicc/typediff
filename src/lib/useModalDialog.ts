import type { RefObject } from "preact";
import { useEffect, useRef } from "preact/hooks";

/**
 * Drives a native modal `<dialog>`: `showModal()` puts it in the top layer (so the rest
 * of the page is inert), the browser keeps Tab inside it and reports the element as
 * `role="dialog"` with `aria-modal`, and focus goes back to whatever opened it.
 *
 * Escape is routed through the caller's state instead of the browser's close, so the
 * element and the state that renders it never disagree.
 */
export function useModalDialog(
  open: boolean,
  onClose: () => void,
): RefObject<HTMLDialogElement | null> {
  const ref = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      // Caught before showModal() moves focus into the dialog.
      triggerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // The focus timer below is cleared in the cleanup; the rule misses an id assigned in a
  // listener.
  // react-doctor-disable-next-line react-doctor/effect-needs-cleanup
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;
    let focusTimer: number | undefined;
    const onCancel = (event: Event): void => {
      event.preventDefault();
      onCloseRef.current();
    };
    const onNativeClose = (): void => {
      const trigger = triggerRef.current;
      triggerRef.current = null;
      // After the closing render, so focus never lands inside a hidden subtree.
      focusTimer = window.setTimeout(() => trigger?.focus(), 0);
    };
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("close", onNativeClose);
    return () => {
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("close", onNativeClose);
      window.clearTimeout(focusTimer);
    };
  }, []);

  return ref;
}
