// Renders card.html to public/og.png and the favicon to public/apple-touch-icon.png.
// Needs Playwright: `bunx playwright install chromium` once, then `node scripts/og/render.mjs`.
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(`file://${here}/card.html`, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: `${root}/public/og.png` });

await page.setViewportSize({ width: 180, height: 180 });
await page.setContent(
  `<body style="margin:0;width:180px;height:180px;background:#fcfcfc;display:grid;place-items:center">
   <img src="file://${root}/public/favicon.svg" style="width:116px;height:116px"></body>`,
);
await page.waitForLoadState("networkidle");
await page.screenshot({ path: `${root}/public/apple-touch-icon.png` });
await browser.close();
