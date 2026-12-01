// Full-page screenshot: node screenshot.mjs <url> [label]
// Saves to "./temporary screenshots/screenshot-N[-label].png" (N auto-increments, never overwrites).
import puppeteer from 'puppeteer';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(ROOT, 'temporary screenshots');

const [url, label] = process.argv.slice(2);
if (!url) {
  console.error('Usage: node screenshot.mjs <url> [label]');
  process.exit(1);
}
if (url.startsWith('file:')) {
  console.error('Refusing file:// URL. Start the server (node serve.mjs) and use http://localhost:3000');
  process.exit(1);
}

await fs.mkdir(OUT_DIR, { recursive: true });
const taken = (await fs.readdir(OUT_DIR))
  .map((f) => f.match(/^screenshot-(\d+)/)?.[1])
  .filter(Boolean)
  .map(Number);
const n = (taken.length ? Math.max(...taken) : 0) + 1;
const safeLabel = label ? '-' + label.replace(/[^a-z0-9_-]+/gi, '-') : '';
const outFile = path.join(OUT_DIR, `screenshot-${n}${safeLabel}.png`);

const browser = await puppeteer.launch();
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: 'networkidle0', timeout: 60000 });
  await page.screenshot({ path: outFile, fullPage: true });
  console.log(outFile);
} finally {
  await browser.close();
}
