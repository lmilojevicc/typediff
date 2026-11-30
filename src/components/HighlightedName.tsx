import type { JSX } from "preact";
import { splitName } from "../lib/search";

/** The family name with the searched run marked, so a match is visible, not inferred. */
export function HighlightedName({
  name,
  query,
}: {
  name: string;
  query: string;
}): JSX.Element {
  const parts = splitName(name, query);
  return (
    <>
      {parts.map((part, index) =>
        part.match ? (
          <mark key={index} className="search-mark">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  );
}
