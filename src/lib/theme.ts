export type Theme = "light" | "dark";

const STORAGE_KEY = "typediff:theme";

export function getInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore storage errors
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function applyThemeWithSuppression(next: Theme): void {
  const style = document.createElement("style");
  style.append(
    document.createTextNode("*,*::before,*::after{transition:none !important}"),
  );
  document.head.appendChild(style);

  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // ignore storage errors
  }

  // Commit the recalculated theme while transitions are suppressed. Reading a cheap
  // element is enough: the invalidation above is already document-wide.
  // Forced synchronous reflow. The read has no other purpose, which is exactly why the
  // `void` is needed here and why the rule cannot tell it from a useless statement.
  // oxlint-disable-next-line typescript/no-meaningless-void-operator
  void document.documentElement.offsetWidth;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => style.remove());
  });
}
