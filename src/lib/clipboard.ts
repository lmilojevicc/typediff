export type CopyResult = "copied" | "failed";

/**
 * Copies through the async clipboard API when the page is allowed to (https or
 * localhost), and falls back to the selection-based command when it is not. The app is
 * served over plain http on a LAN/Tailscale address, where navigator.clipboard is
 * undefined, so "Copy link" used to do nothing at all there.
 */
export async function copyText(text: string): Promise<CopyResult> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return "copied";
    } catch {
      // Denied or unavailable: try the command below instead of giving up.
    }
  }
  const active = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.setAttribute("aria-hidden", "true");
  field.style.position = "fixed";
  field.style.insetBlockStart = "0";
  field.style.insetInlineStart = "0";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  field.remove();
  if (active instanceof HTMLElement) active.focus();
  return copied ? "copied" : "failed";
}
