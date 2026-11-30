# Font Sources & Commercial Licensing

`typediff` surfaces a scannable commercial-use badge on every font card and comparison column so you can tell at a glance whether a typeface is cleared for commercial use or needs a license check:

- **`Commercial OK`**: Cleared for personal and commercial use under an open-source license or free commercial license (hover the badge for the specific license name).
- **`Non-Commercial`**: Restricted to personal/non-commercial use — verify terms before commercial use.
- **`Check License`**: Local or system font loaded from your device — verify your desktop/web license before shipping.

Always verify the exact license text before redistributing font binaries or embedding them in software products.

## 1. Google Fonts (via Bunny CDN)

- **Endpoint**: `https://fonts.bunny.net/list`, `https://fonts.bunny.net/css`
- **Badge**: `Commercial OK`
- **Underlying licenses**: Open-source (`OFL-1.1`, `Apache-2.0`, `UFL-1.0`).
- **Privacy**: Served via `fonts.bunny.net` (BunnyWay d.o.o., zero-logging CDN mirror).

## 2. Fontshare

- **Endpoint**: `https://api.fontshare.com/v2/css` (`cdn.fontshare.com`)
- **Badge**: `Commercial OK` (100 of 100 fonts allow free personal & commercial use; the badge tooltip identifies whether the specific family uses `ITF Free Font License` or `SIL Open Font License`).
- **Underlying licenses**:
  - **`ITF-FFL` (64 fonts)**: Indian Type Foundry Free Font License — free for personal and commercial use (web, print, apps, client projects), closed-source proprietary freeware.
  - **`SIL OFL` (36 fonts)**: Open-source SIL Open Font License.

## 3. Fontsource Community

- **Endpoint**: `https://api.fontsource.org/v1/fonts`, `https://cdn.jsdelivr.net/fontsource/`
- **Badge**: `Commercial OK`, `Non-Commercial`, or `Check License` classified from the upstream `license` field (`OFL-1.1`, `Apache-2.0`, `MIT`, `CC0-1.0`, `Unlicense`, etc.; exact license appears in the badge tooltip).

## 4. Local & System Fonts

- **Origin**: Files/folders dropped by the user or imported via `window.queryLocalFonts()`.
- **Badge**: `Check License` (local fonts never leave your browser, and their rights depend on your existing license).
- **Storage**: dropped files are kept in this origin's IndexedDB so they survive a reload; for system fonts only their names are kept. Deleting a font in the Local Fonts list removes it from storage.

## Code mode sample lines

The `NUMERALS`, `SIMILAR` and `DIACRITICS_ETC` test lines in `src/lib/code/samples.ts` come from [programmingfonts.org](https://github.com/braver/programmingfonts) (`modules/samples.js`, MIT License). The code samples around them are typediff's own.
