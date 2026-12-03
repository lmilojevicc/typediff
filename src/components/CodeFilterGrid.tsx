import type { JSX } from "preact";
import type { CodeFilterRow, CodeFilters } from "../lib/codeTags";

interface CodeFilterGridProps {
  rows: CodeFilterRow[];
  filters: CodeFilters;
  onChange: (patch: Partial<CodeFilters>) => void;
  /** The Add panel keeps the caret in its search field while a filter is clicked. */
  onButtonMouseDown?: (e: MouseEvent) => void;
}

/**
 * The coding-font filters, the same in the Browse sidebar and the Add panel: one row per
 * tag, the name in a fixed column and the choices as one segmented control, "Any" first.
 */
export function CodeFilterGrid({
  rows,
  filters,
  onChange,
  onButtonMouseDown,
}: CodeFilterGridProps): JSX.Element {
  return (
    <div className="code-filter-grid">
      {rows.map((row) => {
        const value = filters[row.key];
        const choices = [{ id: "all", label: "Any", count: null }, ...row.options];
        return (
          <fieldset key={row.key} className="code-filter">
            <legend className="code-filter__label">{row.label}</legend>
            <div className="code-filter__options">
              {choices.map((choice) => {
                const on = value === choice.id;
                const empty = choice.count === 0 && !on;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    className={`code-filter__btn ${on ? "is-active" : ""}`}
                    aria-pressed={on}
                    disabled={empty}
                    title={
                      choice.count === null
                        ? `${row.label}: any`
                        : `${row.label}: ${choice.label}, ${choice.count} fonts`
                    }
                    onMouseDown={onButtonMouseDown}
                    onClick={() =>
                      onChange({ [row.key]: choice.id } as Partial<CodeFilters>)
                    }
                  >
                    <span>{choice.label}</span>
                    {choice.count !== null && (
                      <span className="code-filter__count tabular">{choice.count}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
