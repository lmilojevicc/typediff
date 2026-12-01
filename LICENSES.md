# Font Sources & Commercial Licensing

`typediff` reads the licence each source publishes and files every family under one of four statuses. Browse can filter by them, and the font details drawer explains each in plain language with a link to the full terms. Cards only carry a badge for the exceptions, since almost every family is free for commercial work:

- **Commercial** (no badge): cleared for personal and commercial use under an open-source licence or a free commercial licence.
- **`Non-commercial`**: restricted to personal or non-commercial use. Read the terms before using it in client or product work.
- **`Check licence`** (filter: *Verify*): a font from your own device, or one whose licence the source does not state. Check your own licence before shipping.
- **`System`**: installed with the operating system. It cannot be hosted, so a shared link may show a fallback for others.

Always verify the exact license text before redistributing font binaries or embedding them in software products.

## 1. Google Fonts (via Bunny CDN)

- **Endpoint**: `https://fonts.bunny.net/list`, `https://fonts.bunny.net/css`
- **Status**: Commercial
- **Underlying licenses**: Open-source (`OFL-1.1`, `Apache-2.0`, `UFL-1.0`).
- **Privacy**: Served via `fonts.bunny.net` (BunnyWay d.o.o., zero-logging CDN mirror).

## 2. Fontshare

- **Endpoint**: `https://api.fontshare.com/v2/css` (`cdn.fontshare.com`)
- **Status**: Commercial (100 of 100 fonts allow free personal & commercial use; the details drawer names whether the specific family uses `ITF Free Font License` or `SIL Open Font License`).
- **Underlying licenses**:
  - **`ITF-FFL` (64 fonts)**: Indian Type Foundry Free Font License — free for personal and commercial use (web, print, apps, client projects), closed-source proprietary freeware.
  - **`SIL OFL` (36 fonts)**: Open-source SIL Open Font License.

## 3. Fontsource Community

- **Endpoint**: `https://api.fontsource.org/v1/fonts`, `https://cdn.jsdelivr.net/fontsource/`
- **Status**: Commercial, Non-commercial or Check licence, classified from the upstream `license` field (`OFL-1.1`, `Apache-2.0`, `MIT`, `CC0-1.0`, `Unlicense`, etc.; the details drawer names the exact licence).

## 4. Local & System Fonts

- **Origin**: Files/folders dropped by the user or imported via `window.queryLocalFonts()`.
- **Status**: Check licence (local fonts never leave your browser, and their rights depend on your existing license).
- **Storage**: dropped files are kept in this origin's IndexedDB so they survive a reload; for system fonts only their names are kept. Deleting a font in the Local Fonts list removes it from storage.

## Code mode sample lines

The `NUMERALS`, `SIMILAR` and `DIACRITICS_ETC` test lines in `src/lib/code/samples.ts` come from [programmingfonts.org](https://github.com/braver/programmingfonts) (`modules/samples.js`, MIT License). The code samples around them are typediff's own.
