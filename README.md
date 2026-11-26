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

- **Google Fonts via Bunny CDN**: Privacy-first catalog from `fonts.bunny.net` (zero tracking, 24h `localStorage` catalog cache, 100ms scroll-dwell lazy CSS loading).
- **Fontshare**: 100 curated Indian Type Foundry & independent typefaces via `api.fontshare.com` / `cdn.fontshare.com` with shipped OpenType feature tag metadata.
- **Fontsource Community**: 119 non-Google open-source fonts (`Commit Mono`, `Apfel Grotezk`, `Bluu Next`, `Adwaita Sans`, etc.) with persistent 7-day `localStorage` variant caching and `Cache Storage API` binary caching.
- **Local Fonts**: `.ttf`/`.otf`/`.woff`/`.woff2` drag-and-drop, folder import, and Chromium System Font Access (`queryLocalFonts`).
- **Two Comparison Modes**: **Glyphs & Characters** (`A–Z`, `a–z`, `0–9`, symbols, confusable pairs, custom text) and configurable **Scale & Paragraphs** (H1–H3, weight ramp, body copy).
- **Side-by-Side Comparison & Favorites**: Collapsible sidebar, favorites filter, and multi-font side-by-side comparison columns.
- **OpenType Editor**: Toggle standard features, stylistic sets `ss01`–`ss20`, character variants `cv01`–`cv10`, and custom tags, with SFNT `GSUB`/`GPOS` tag detection for local `.ttf`/`.otf` files.
