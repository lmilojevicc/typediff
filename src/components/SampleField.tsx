import type { CSSProperties, JSX } from "preact";
import { useEffect, useRef } from "preact/hooks";

interface SampleFieldProps {
  value: string;
  onInput: (value: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * The shared sample line, editable in place.
 *
 * A <textarea> rather than a contenteditable because it is natively focusable, plain
 * text on paste, and caret-safe without imperative DOM writes. It must look like type,
 * not like a form control, so every UA affordance is stripped and the box is resized to
 * its content — a one-row textarea clips the line it is meant to show.
 */
export function SampleField({
  value,
  onInput,
  label,
  placeholder,
  className,
  style,
}: SampleFieldProps): JSX.Element {
  const ref = useRef<HTMLTextAreaElement>(null);

  const fit = (el: HTMLTextAreaElement | null): void => {
    if (!el) return;
    el.style.height = "auto";
    const next = `${el.scrollHeight}px`;
    if (el.style.height !== next) el.style.height = next;
  };

  useEffect(() => {
    fit(ref.current);
  }, [value, style]);

  // Refit after every render: the rendered size also changes from the sidebar sliders, the
  // Match control and the face itself, none of which touch `value`. Without this the box
  // keeps its old height and `overflow: hidden` silently eats the wrapped lines.
  useEffect(() => {
    fit(ref.current);
  });

  // Wrapping changes as the webfont swaps in and as the container resizes; measuring once
  // on mount leaves the last line clipped. Observe the container, not the field, so the
  // height write cannot re-trigger the observer.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => fit(el));
    observer.observe(el.parentElement ?? el);
    void document.fonts.ready.then(() => fit(el));
    return () => observer.disconnect();
  }, []);

  return (
    <textarea
      ref={ref}
      className={className ? `sample-field ${className}` : "sample-field"}
      style={style}
      rows={1}
      value={value}
      aria-label={label}
      placeholder={placeholder}
      spellcheck={false}
      onInput={(e) => {
        fit(e.currentTarget);
        onInput(e.currentTarget.value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.preventDefault();
      }}
    />
  );
}
