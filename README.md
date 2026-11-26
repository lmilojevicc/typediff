# typediff

Minimalist monochrome font comparison web app powered by Preact, Vite, Bunny CDN, Fontshare, and Fontsource.

## Run

```bash
bun install
bun run dev
```

## Checks & Build

```bash
bun fmt --check
bun check
bun test
bun run build
bun run preview
```

## Features

- **Google Fonts via Bunny CDN**: Privacy-first catalog from `fonts.bunny.net` (zero tracking, 24h `localStorage` catalog cache, 100ms scroll-dwell lazy CSS loading).
- **Fontshare**: 100 curated Indian Type Foundry & independent typefaces via `api.fontshare.com` / `cdn.fontshare.com` with shipped OpenType feature tag metadata.
- **Fontsource Community**: 119 non-Google open-source fonts (`Commit Mono`, `Apfel Grotezk`, `Bluu Next`, `Adwaita Sans`, etc.) with persistent 7-day `localStorage` variant caching and `Cache Storage API` binary caching.
- **Local Fonts**: `.ttf`/`.otf`/`.woff`/`.woff2` drag-and-drop, folder import, and Chromium System Font Access (`queryLocalFonts`).
- **Two Comparison Modes**: **Glyphs & Characters** (`A–Z`, `a–z`, `0–9`, symbols, confusable pairs, custom text) and configurable **Scale & Paragraphs** (H1–H3, weight ramp, body copy).
- **Side-by-Side Comparison & Favorites**: Collapsible sidebar, favorites filter, and multi-font side-by-side comparison columns.
- **OpenType Editor**: Toggle standard features, stylistic sets `ss01`–`ss20`, character variants `cv01`–`cv10`, and custom tags, with SFNT `GSUB`/`GPOS` tag detection for local `.ttf`/`.otf` files.
