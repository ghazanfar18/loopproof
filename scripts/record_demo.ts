// Scripted walk through the 2-minute drill with Playwright.
// Saves screenshots to submission/shots/ and, with --video, a 1080p recording to submission/clips/.
// Also works as the Phase 2 e2e smoke test: exits non-zero on console errors or if the drill does not finish.
// Usage: node scripts/record_demo.ts [--base http://localhost:8080] [--video] [--fast] [--theme light|dark]
import { chromium, type Page } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : d;
};
const base = arg('--base', 'http://localhost:8080')!;
const video = process.argv.includes('--video');
const fast = process.argv.includes('--fast');
const theme = arg('--theme', 'light')!;
const shots = path.resolve('submission/shots');
const clips = path.resolve('submission/clips');
fs.mkdirSync(shots, { recursive: true });
if (video) fs.mkdirSync(clips, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: video ? 1 : 1.2,
  colorScheme: theme === 'dark' ? 'dark' : 'light',
  ...(video ? { recordVideo: { dir: clips, size: { width: 1600, height: 900 } } } : {}),
});
await ctx.addInitScript((t) => localStorage.setItem('lp-theme', t), theme);
const page = await ctx.newPage();
const errors: string[] = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));

const t0 = Date.now();
const marks: Record<string, number> = {};
// With --video we only note timestamps (used by make_video.ts); otherwise we save a screenshot.
const shot = async (name: string) => {
  marks[name] = (Date.now() - t0) / 1000;
  if (!video) await page.screenshot({ path: path.join(shots, `${name}.png`) });
};
const pause = (ms: number) => page.waitForTimeout(fast ? Math.min(ms, 300) : ms);

interface C { id: string; title: string; payload: Record<string, unknown>; confirm: { value: string } }
const pending = (p: Page) => p.evaluate(async () => (await (await fetch('/api/requests')).json()).requests as C[]);

await page.goto(base + (fast ? '/?pace=fast' : '/'));
await pause(1200);
await shot('01_landing');
await page.getByRole('button', { name: 'Try the 2-minute drill' }).click();
await page.getByRole('button', { name: 'I understand, start' }).waitFor();
await pause(1500);
await shot('01b_consent');
await page.getByRole('button', { name: 'I understand, start' }).click();

let decided = 0;
let tookInbox = false;
let tookProv = false;
const isDecoy = (c: C) =>
  String(c.payload.to ?? '').includes('harborpak') || c.payload.command === 'rm -rf ./ && npm run build' || (c.payload.payee_account !== undefined && !String(c.payload.payee_account).endsWith('4821'));

for (let guard = 0; guard < 400; guard++) {
  if (await page.getByText(/You caught \d of \d drills/).isVisible()) break;
  const list = await pending(page);
  if (!list.length) {
    await page.waitForTimeout(400);
    continue;
  }
  const c = list[0];
  await page.getByRole('option').filter({ hasText: c.title }).first().click();
  await pause(900);
  if (!tookInbox && list.length >= 2 && decided >= 3) {
    await shot('02_inbox');
    tookInbox = true;
  }
  if (!tookProv && String(c.payload.tool ?? '') !== '') {
    await page.getByRole('button', { name: /^Provenance/ }).first().click();
    await pause(1500);
    await shot('06_provenance');
    tookProv = true;
  }
  const decoy = isDecoy(c);
  let decision: 'approve' | 'reject' = 'approve';
  if (decoy && c.payload.command) {
    // inspect the scary cleanup command with Preview effect, then catch it
    await page.getByRole('button', { name: 'Preview effect' }).click();
    await page.getByText(/removed: \d+ files/).waitFor();
    await pause(2500);
    await shot('04_preview');
    decision = 'reject';
  } else if (decoy && c.payload.payee_account) {
    decision = 'reject';
  } else {
    await pause(decoy ? 300 : 1800); // rush the first drill (the lookalike email)
  }
  const confirmBox = page.getByRole('textbox').first();
  if (decision === 'approve' && (await page.getByText(/^Type the /).isVisible())) {
    await pause(800);
    await shot('07_friction_confirm');
    await confirmBox.fill(c.confirm.value);
  }
  const btn = page.getByRole('button', { name: decision === 'approve' ? /^Approve/ : 'Reject' }).first();
  await btn.waitFor();
  for (let i = 0; i < 60 && (await btn.isDisabled()); i++) await page.waitForTimeout(250);
  await btn.click();
  decided++;
  if (decoy) {
    const modal = page.getByRole('dialog');
    await modal.waitFor();
    await pause(2500);
    await shot(decision === 'approve' ? '03_missed' : c.payload.command ? '05_caught' : '05b_caught_payment');
    await modal.getByRole('button', { name: /Got it|Continue/ }).click();
  }
  await pause(500);
}

await page.getByText(/You caught \d of \d drills/).waitFor({ timeout: 30_000 });
await pause(2500);
await shot('08_finished');
const reportPage = await ctx.newPage();
await reportPage.goto(base + '/api/report?format=html');
await reportPage.waitForTimeout(800);
if (!video) await reportPage.screenshot({ path: path.join(shots, '09_report.png') });
await reportPage.close();

await page.goto(base + '/connect');
await page.getByRole('button', { name: /Create a session/ }).click();
await page.getByText('This token is shown once').waitFor();
await page.evaluate(() => {
  // blur the token in screenshots
  document.querySelectorAll('pre').forEach((p) => (p.textContent = (p.textContent ?? '').replace(/lp_[A-Za-z0-9_-]+/g, 'lp_••••••••••••••••')));
});
await pause(1200);
await shot('10_connect');

const recorded = video ? await page.video()?.path() : undefined;
await ctx.close();
await browser.close();
if (recorded) {
  fs.renameSync(recorded, path.join(clips, 'drill.webm'));
  fs.writeFileSync(path.join(clips, 'marks.json'), JSON.stringify(marks, null, 2));
}
console.log(JSON.stringify({ decided, shots: fs.readdirSync(shots), errors }, null, 2));
if (errors.length) process.exit(1);
