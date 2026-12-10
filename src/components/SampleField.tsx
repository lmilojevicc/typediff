import type { CSSProperties, JSX } from "preact";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import { cancelFit, scheduleFit } from "../lib/fitScheduler";

const NATIVE_FIELD_SIZING =
  typeof CSS !== "undefined" && CSS.supports("field-sizing", "content");

function fit(el: HTMLTextAreaElement | null): void {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
  // A box that was briefly too short can keep a scroll offset and hide the first line.
  el.scrollTop = 0;
}

interface SampleFieldProps {
  value: string;
  onInput: (value: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
  style?: CSSProperties;
  /** A preview's sample is shown, not typed into. */
  readOnly?: boolean;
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
  readOnly = false,
}: SampleFieldProps): JSX.Element {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Where `field-sizing: content` exists the browser sizes the box, including when a
  // lazily loaded face swaps in. Measuring in JS on every render was a forced reflow per
  // card, and with hundreds of cards it dominated every keystroke and slider tick.
  useLayoutEffect(() => {
    if (NATIVE_FIELD_SIZING) return;
    fit(ref.current);
  }, [value, style]);

  // Fallback path: wrapping also changes as the container resizes and as the webfont
  // arrives. Observe the container, not the field, so the height write cannot re-trigger
  // the observer. The fit runs in a shared frame with every other field (one layout for
  // all of them), and waits out the sidebar's track animation (lib/fitScheduler).
  useEffect(() => {
    if (NATIVE_FIELD_SIZING) return undefined;
    const el = ref.current;
    if (!el) return undefined;
    const schedule = (): void => scheduleFit(el);
    const observer = new ResizeObserver(schedule);
    observer.observe(el.parentElement ?? el);
    document.fonts.addEventListener("loadingdone", schedule);
    return () => {
      cancelFit(el);
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", schedule);
    };
  }, []);

  return (
    <textarea
      ref={ref}
      name="sample"
      className={className ? `sample-field ${className}` : "sample-field"}
      style={style}
      rows={1}
      value={value}
      aria-label={label}
      placeholder={placeholder}
      readOnly={readOnly}
      spellcheck={false}
      onInput={(e) => {
        if (!NATIVE_FIELD_SIZING) fit(e.currentTarget);
        onInput(e.currentTarget.value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.preventDefault();
      }}
    />
  );
}
