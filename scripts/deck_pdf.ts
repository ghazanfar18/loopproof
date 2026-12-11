// Renders submission/deck.md with marp-core and prints it to submission/deck.pdf with Playwright.
// Usage: node scripts/deck_pdf.ts
import { Marp } from '@marp-team/marp-core';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const md = fs.readFileSync(path.resolve('submission/deck.md'), 'utf8');
const { html, css } = new Marp({ html: true }).render(md);
const doc = `<!doctype html><html><head><meta charset="utf-8"><base href="${pathToFileURL(path.resolve('submission')).href}/">
<style>${css}
@page{size:1280px 720px;margin:0} html,body{margin:0;padding:0}
div.marpit>svg{display:block;width:1280px;height:720px;page-break-after:always;break-after:page}</style></head><body>${html}</body></html>`;
const out = path.resolve('submission/deck.html');
fs.writeFileSync(out, doc);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(pathToFileURL(out).href, { waitUntil: 'networkidle' });
await page.pdf({ path: path.resolve('submission/deck.pdf'), width: '1280px', height: '720px', printBackground: true });
const slides = await page.locator('div.marpit > svg').count();
await browser.close();
fs.rmSync(out);
console.log(`wrote submission/deck.pdf (${slides} slides)`);
