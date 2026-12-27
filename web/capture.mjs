import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const url = new URL(process.env.URL_LOCAL || "http://127.0.0.1:8732");
if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
  throw new Error(
    "Use an isolated local workspace for documentation screenshots.",
  );
}
const out = resolve(process.env.SHOTS || "docs");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 922 },
    deviceScaleFactor: 1.25,
    reducedMotion: "reduce",
  });
  await page.goto(url.href);
  await page.locator(".sculpture canvas").waitFor();
  await page.evaluate(() => document.fonts.ready);
  const hero = await page.locator(".welcome").boundingBox();
  if (!hero) throw new Error("Homepage missing");
  await page.screenshot({
    path: resolve(out, "homepage.png"),
    clip: { x: 0, y: 0, width: 1440, height: Math.ceil(hero.y + hero.height) },
    animations: "disabled",
  });
} finally {
  await browser.close();
}
