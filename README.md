# typediff

Minimalist monochrome font comparison web app powered by Preact, Vite, Bunny CDN, Fontshare, and Fontsource.

## Run

```bash
bun install
bun run dev
```

## Checks & Build

```bash
bun fmt --check     # oxfmt
bun check           # tsc --noEmit (strict, noImplicitReturns)
bun test            # bun test
bun run lint        # oxlint: react, jsx-a11y, typescript, unicorn, import
bun run lint:types  # oxlint --type-aware (tsgolint)
bun run dead        # knip: unused files, exports, dependencies
bun run idioms      # ast-grep rules in rules/
bun run check:all   # all of the above except fmt
bun run build
bun run preview
```

Pinned tooling: `oxlint@1.94.0`, `oxlint-tsgolint@7.0.2009`, `knip@6.48.0`, and
`@ast-grep/cli@0.51.3` (invoked through `bunx`, so nothing is installed globally).

Two deliberate deviations, both documented here rather than as scattered comments:

- `typescript/consistent-return` is off in oxlint because `tsconfig` sets
  `noImplicitReturns`. The compiler owns that check and its message is better.
- `typescript/no-unsafe-type-assertion` is off: narrowing `event.target` to an
  element type is the idiomatic DOM pattern, and the rule flagged it 64 times
  without a single real defect.

The ast-grep rules cover what no plugin owns: `as any`, `@ts-ignore`,
leftover `console.*`, and Preact's `onChange`-versus-`onInput` trap on text
fields (in Preact `onChange` is the native blur-time event).

## Features

- **Google Fonts via Bunny CDN**: privacy-first catalog from `fonts.bunny.net` (zero tracking, 24h `localStorage` catalog cache, lazy per-face CSS loading).
- **Fontshare**: curated Indian Type Foundry & independent typefaces via `api.fontshare.com` / `cdn.fontshare.com`.
- **Fontsource Community**: non-Google open-source fonts with persistent variant caching and Cache Storage binary caching.
- **Programming Fonts & Code fonts**: programmingfonts.org's collection with its tags (zero style, ligatures, Nerd Font patching, measured widths) plus a few code faces neither CDN carries.
- **Local fonts**: `.ttf`/`.otf`/`.woff`/`.woff2` drag-and-drop, folder import, and Chromium System Font Access. Dropped files live in IndexedDB and survive reloads.
- **One card per family**: a face carried by two sources (Lora on Google and Fontshare) is listed once, with a source switch; provider category mistakes are corrected (monospace faces are never labelled sans-serif).
- **Browse**: relevance-ranked name search with the matched run highlighted, filters, favorites, and a note when a search or filter hides part of the favorites list.
- **Compare**: `Columns · By Style · List` text layouts plus a `Code` comparison, an Add fonts panel with live ghost previews, and inline-editable copy shared across every font and layout.
- **Code bar**: language, theme, size and leading, plus switches for ligatures, soft **Wrap** (off scrolls the panes sideways, in step with each other, with an edge shadow saying what is cut off) and **Slashed zero** (`font-feature-settings: "zero" 1`; panes say when a face already draws a slashed or dotted zero, or provably has no such feature). The Nerd Font strip is one scrolling row of fixed cells with the codepoint under each glyph, and icons drawn by a fallback font are dimmed.
- **Shareable comparisons**: the address bar always holds the current view, layout, fonts and copy; opening such a link restores it (fonts this browser cannot load are skipped with a toast), and copying it confirms with a toast or falls back to a selectable field when the clipboard is blocked.
- **Font details, licence and download**: clicking a font's name (in Browse, every Compare layout, or a Code tab's menu) opens a drawer with a specimen, every weight, the source pages, the licence each source publishes with a plain-language statement and its terms, a copyable `@font-face`/`@import` snippet, and a download — a ready-made zip from Fontsource/Fontshare, or the face files packed in the browser; Nerd Fonts builds link to their release zip. Licence badges are buttons that open the same drawer at its licence section.
- **Phones and slow loads**: under 40em the view and specimen-mode switchers become native selects and the compare toolbar wraps instead of clipping; Browse keeps a sticky search field and a Filters button, coarse pointers get 44px hit areas and touch wording instead of keyboard hints, and the compare dock tucks away while scrolling down. A specimen waits for its own face behind a shimmer placeholder sized to the specimen, so a card never paints a fallback face first; compare columns share one header height and fold extra tags into a “+N”.
- **Persistence**: favorites, comparison, text, scale and code settings survive reloads; motion respects `prefers-reduced-motion`.
