// Renders card.html to the link-preview card (public/og.png), the README cover in both
// themes (assets/cover-light.png, assets/cover-dark.png), GitHub's social preview
// (assets/social-preview.png, uploaded by hand in the repo's Settings) and the Apple
// touch icon.
// Needs Playwright: `bunx playwright install chromium` once, then `node scripts/og/render.mjs`.
// Set CHROMIUM to a browser binary to use that one instead.
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);

async function card(theme, scale, out, width = 1200, height = 630) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
  });
  await page.goto(`file://${here}/card.html?theme=${theme}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${root}/${out}` });
  await page.close();
}

// Link previews are shown small, so 1x keeps the file light; GitHub shows the cover
// across the README, where 2x stays sharp on high-density screens.
await card("light", 1, "public/og.png");
await card("light", 2, "assets/cover-light.png");
await card("dark", 2, "assets/cover-dark.png");
await card("light", 1, "assets/social-preview.png", 1280, 640);

const icon = await browser.newPage({ viewport: { width: 180, height: 180 } });
await icon.setContent(
  `<body style="margin:0;width:180px;height:180px;background:#fcfcfc;display:grid;place-items:center">
   <img src="file://${root}/public/favicon.svg" style="width:116px;height:116px"></body>`,
);
await icon.waitForLoadState("networkidle");
await icon.screenshot({ path: `${root}/public/apple-touch-icon.png` });
await browser.close();
