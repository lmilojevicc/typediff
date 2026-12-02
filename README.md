<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logotype-dark.svg">
    <img src="assets/logotype-light.svg" width="254" height="48" alt="typediff">
  </picture>
</p>

<p align="center">
  <strong>Choose a typeface by setting it, not by scrolling past it.</strong><br>
  Put a handful of fonts side by side at real sizes, in your own words,<br>
  and keep the one that fits.
</p>

<p align="center">
  <a href="https://lmilojevicc.github.io/typediff/"><strong>Open typediff</strong></a> ·
  <a href="#run-it">Run it</a> ·
  <a href="#where-the-fonts-come-from">Font sources</a> ·
  <a href="LICENSES.md">Licences</a>
</p>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/bystyle-dark.webp">
  <img src="assets/screenshots/bystyle-light.webp" alt="Four typefaces, Inter, Fraunces, Satoshi and IBM Plex Serif, setting the same display heading one under another">
</picture>

<br>
<br>

A specimen page shows one font at a time, at its best, with words picked to flatter it.
That is not how a choice gets made. You choose *between* fonts: the same headline at the
same size, the same paragraph at the same measure, until one of them is plainly right
for the job.

typediff is a workbench for that moment. It draws on over two thousand free families
and the fonts already on your machine, and every specimen shows your text, which you
can edit in place.

## Same words, every font

Type over any specimen and every font in the comparison retypes with you. Click a
style's label to change its size, weight, line height or tracking, for all of them at
once. Three layouts answer three questions:

- **By Style** stacks the fonts under each text style, for judging one role at a time.
- **List** gives each font a row, for narrowing ten candidates down to three. Pin a
  reference, mark the rest keep or drop, and drag to reorder.
- **Columns** sets each font as a complete page, for the final round.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/list-dark.webp">
  <img src="assets/screenshots/list-light.webp" alt="List layout: each font is a row with its heading, paragraph and numerals">
</picture>

## Try a font before you add it

The sidebar in Compare is a font picker. Hover a result and it joins the comparison as
a dashed preview, set against the fonts already there. Click to keep it, move on to
drop it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/preview-dark.webp">
  <img src="assets/screenshots/preview-light.webp" alt="Young Serif previewed under Inter and Satoshi while the pointer rests on it in the picker">
</picture>

## Code fonts get code

Monospaced faces are judged in a real editor view: syntax-highlighted samples in 27
languages and 28 editor themes, with the characters that cause bugs up front
(`0O`, `1lI`, `{}[]()`). Put two fonts side by side with synchronised scrolling, or pin
one and flip to the other with <kbd>F</kbd>. Ligatures, wrapping, slashed zero and Nerd
Font glyphs are one switch away.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/code-dark.webp">
  <img src="assets/screenshots/code-light.webp" alt="JetBrains Mono and Fira Code side by side on the same TypeScript sample">
</picture>

## From choice to project

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/browse-dark.webp">
        <img src="assets/screenshots/browse-light.webp" alt="Browse: a search for grotesk returns Cabinet, Clash, Familjen, Hanken and Host Grotesk">
      </picture>
      <p><strong>Browse</strong> the whole catalogue as live samples. Filter by
      category, writing system, source and licence, and star the ones worth a
      second look.</p>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/detail-dark.webp">
        <img src="assets/screenshots/detail-light.webp" alt="Font details for Fraunces: weights, sources, licence in plain language and CSS">
      </picture>
      <p><strong>Take it with you.</strong> Every font opens a details drawer: its
      weights, what its licence allows in plain words, the CSS to paste, and a
      download.</p>
    </td>
  </tr>
</table>

A few things that come along:

- **Shareable.** The address bar always holds the fonts, layout and text on screen.
  Copy it and the other person sees the same comparison.
- **Private.** Google Fonts load through Bunny's mirror, which logs nothing. Fonts you
  drop in stay in your browser.
- **Nothing to sign up for.** Your favourites, comparison and settings are kept in the
  browser.
- **Light and dark, desktop and phone.** Motion follows your system's reduced-motion
  setting.

<details>
<summary>One more layout: Columns</summary>
<br>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/columns-dark.webp">
  <img src="assets/screenshots/columns-light.webp" alt="Columns layout: Inter, Fraunces and Satoshi as three full pages">
</picture>
</details>

## Where the fonts come from

| Source | What it adds |
| --- | --- |
| [Google Fonts](https://fonts.google.com), via [Bunny Fonts](https://fonts.bunny.net) | The open-source catalogue, served without tracking |
| [Fontshare](https://www.fontshare.com) | Indian Type Foundry's free commercial families |
| [Fontsource](https://fontsource.org) | Open-source families that aren't on Google Fonts |
| [Programming Fonts](https://www.programmingfonts.org) | Coding fonts, tagged by zero style, ligatures and Nerd Font builds |
| [Collletttivo](https://www.collletttivo.it) | An Italian type collective's OFL families, each width as a family of its own |
| [Open Foundry](https://www.open-foundry.com) | A curated libre foundry's open families |
| Your computer | Drop in `.ttf`, `.otf`, `.woff` or `.woff2` files, or use fonts already installed (Chromium) |

Each font keeps the licence its source publishes. [LICENSES.md](LICENSES.md) explains
how typediff reads them.

## Run it

You need [Bun](https://bun.sh).

```bash
bun install
bun run dev
```

`bun run build` makes a static site in `dist/`, which any static host can serve. Before
sending a change, run `bun run check:all && bun test` (types, lint, dead code, house
rules and tests).

Built with [Preact](https://preactjs.com), [Vite](https://vite.dev) and plain CSS.
Code is highlighted with [Shiki](https://shiki.style), and the interface is set in
[Geist](https://vercel.com/font).

## Contributing

Bug reports, ideas and pull requests are welcome. Start with
[CONTRIBUTING.md](CONTRIBUTING.md); for anything larger than a small fix, open an issue
first so we can agree on the approach.

## Licence

typediff is free software under the [GNU General Public License v3.0 or later](LICENSE).
The fonts it shows are not part of typediff and keep their own licences; see
[LICENSES.md](LICENSES.md).
