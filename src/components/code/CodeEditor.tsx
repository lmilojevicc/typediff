import type { JSX, Ref } from "preact";
import type { Highlighted } from "../../lib/code/highlight";
import { CodeBlock } from "./CodeParts";

/** The indent a Tab inserts: the snippet's own smallest indent, two spaces otherwise. */
function indentUnit(code: string): string {
  let smallest = 0;
  for (const line of code.split("\n")) {
    if (line.startsWith("\t")) return "\t";
    const spaces = line.length - line.trimStart().length;
    if (spaces > 0 && line.trim() && (smallest === 0 || spaces < smallest)) smallest = spaces;
  }
  return " ".repeat(smallest === 0 || smallest > 8 ? 2 : smallest);
}

/* execCommand keeps the edit on the textarea's own undo stack; setRangeText does not.
   It is deprecated but still the only way to do that, so it is tried first. */
function insert(el: HTMLTextAreaElement, text: string): void {
  if (document.execCommand?.("insertText", false, text)) return;
  el.setRangeText(text, el.selectionStart, el.selectionEnd, "end");
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

interface CodeEditorProps {
  code: string;
  /** The highlight of the code; null while the first one loads. */
  result: Highlighted | null;
  /** Whether `result` is the highlight of `code` itself, not of an earlier keystroke. */
  current: boolean;
  /** The first highlight is on its way: keep the gutter it will draw, so it lands in place. */
  pending?: boolean;
  wrap: boolean;
  label: string;
  editorRef?: Ref<HTMLTextAreaElement>;
  onChange: (code: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** Escape leaves the editor; the caller decides where focus goes. */
  onEscape?: (el: HTMLTextAreaElement) => void;
}

/**
 * An editor that keeps its colours: a real textarea, its text transparent, laid exactly
 * over the highlighted code (the technique small web editors use, without one). Caret,
 * selection, undo and IME are the browser's own; the highlight underneath follows each
 * keystroke. Until it has caught up, the textarea shows its own text so nothing typed is
 * ever invisible.
 */
export function CodeEditor({
  code,
  result,
  current,
  pending = false,
  wrap,
  label,
  editorRef,
  onChange,
  onFocus,
  onBlur,
  onEscape,
}: CodeEditorProps): JSX.Element {
  const overlay = Boolean(result) && current;
  return (
    <div
      className={`code-editor ${overlay ? "is-highlighted" : ""} ${pending ? "is-highlight-pending" : ""} ${wrap ? "is-wrap" : ""}`}
    >
      {result ? (
        <div className="code-editor__highlight" aria-hidden="true">
          <CodeBlock html={result.html} />
        </div>
      ) : (
        <pre className="code-editor__highlight code-editor__plain" aria-hidden="true">
          {code}
        </pre>
      )}
      <textarea
        ref={editorRef}
        className="code-editor__input"
        aria-label={label}
        spellcheck={false}
        autocapitalize="off"
        autocomplete="off"
        wrap={wrap ? "soft" : "off"}
        value={code}
        onInput={(e) => onChange((e.target as HTMLTextAreaElement).value)}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={(e) => {
          const el = e.currentTarget;
          if (e.key === "Escape") {
            e.stopPropagation();
            onEscape?.(el);
            return;
          }
          if (e.altKey || e.ctrlKey || e.metaKey) return;
          if (e.key === "Tab" && !e.shiftKey && el.selectionStart === el.selectionEnd) {
            e.preventDefault();
            insert(el, indentUnit(el.value));
          } else if (e.key === "Enter" && !e.shiftKey) {
            // A new line starts at the indent of the one it breaks.
            const start = el.value.lastIndexOf("\n", el.selectionStart - 1) + 1;
            const indent = /^[ \t]*/.exec(el.value.slice(start, el.selectionStart))?.[0] ?? "";
            if (!indent) return;
            e.preventDefault();
            insert(el, `\n${indent}`);
          }
        }}
      />
    </div>
  );
}
