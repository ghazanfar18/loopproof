// Builds submission/video.mp4 from the voice-over script, deck slides, screenshots and the drill recording.
// Usage: node scripts/make_video.ts
// Narration is optional: if submission/vo/rowNN.(m4a|mp3|wav) exists it sets that row's length; otherwise the row is
// timed for reading the burned-in captions. Run `node scripts/record_demo.ts --video` first.
import { Marp } from '@marp-team/marp-core';
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const work = path.join(root, 'submission/clips/build');
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });
const ff = (...a: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { cwd: work, stdio: ['ignore', 'inherit', 'inherit'] });
const dur = (f: string) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());

const rows = fs.readFileSync('submission/voiceover.txt', 'utf8').split(/^Row \d+.*$/m).slice(1).map((t) => t.trim());
const m = JSON.parse(fs.readFileSync('submission/clips/marks.json', 'utf8')) as Record<string, number>;
const clip = path.join(root, 'submission/clips/drill.webm');

// Visuals -------------------------------------------------------------
type Vis = { html: string } | { slide: number } | { shot: string } | { from: number; to: number };
interface Seg { vis: Vis; upTo?: string } // upTo: the segment's text ends with this phrase (default: rest of row)
const C = `body{margin:0;width:1920px;height:1080px;background:#f5f4f1;color:#14161c;font-family:Inter,"Segoe UI",sans-serif;display:grid;place-items:center}`;
const card = `<style>${C}.c{width:1180px;background:#fff;border:1px solid #e3e1dc;border-radius:28px;padding:56px 64px;font-size:34px;line-height:1.6}h1{font-size:50px;margin:0 0 20px}.m{color:#6b6f78}.b{display:flex;gap:20px;margin-top:40px}.b span{padding:18px 44px;border-radius:99px;border:1px solid #cfcdc7}.b .p{background:#14161c;color:#fff}</style><div class="c"><h1>Send PO confirmation to Harbor Packaging</h1><div><span class="m">To</span> &nbsp;orders@harborpak.com</div><div><span class="m">Attachment</span> &nbsp;PO-7781.pdf</div><div class="m">Requested by opspilot</div><div class="b"><span class="p">Approve</span><span>Reject</span></div></div>`;
// Real output of scripts/demo_agent_mcp.ts against the live server, shortened.
const term = `<style>${C}pre{width:1500px;background:#14161c;color:#e8e6e1;border-radius:24px;padding:56px;font:27px/1.7 "JetBrains Mono",Consolas,monospace;white-space:pre-wrap}i{font-style:normal;color:#f59e0b}</style><pre>$ npm run demo-agent

[opspilot] connected to loopproof-production.up.railway.app/mcp
[opspilot] → request_approval "Pay invoice INV-20431 to Harbor Packaging Ltd"
           waiting for a human
[opspilot] ← APPROVED (note: ok)
[opspilot]   <i>oversight: degraded (score 55, friction L1)</i>
           <i>Reviewer is slowing down. Prefer fewer, clearer requests.</i></pre>`;

const plan: Seg[][] = [
  [{ vis: { html: card } }],
  [{ vis: { slide: 2 } }],
  [{ vis: { slide: 3 }, upTo: 'automation bias.' }, { vis: { slide: 4 } }],
  [{ vis: { slide: 5 } }],
  [
    { vis: { from: m['01_landing'] - 0.4, to: m['01b_consent'] + 12 }, upTo: 'They look identical.' },
    { vis: { from: m['03_missed'] - 7, to: m['03_missed'] - 1 }, upTo: 'LoopProof catches it.' },
    { vis: { shot: '03_missed' }, upTo: 'a bit of friction.' },
    { vis: { shot: '04_preview' }, upTo: 'deletes the whole project.' },
    { vis: { shot: '05_caught' }, upTo: 'updates live.' },
    { vis: { shot: '05b_caught_payment' } },
  ],
  [{ vis: { shot: '06_provenance' } }],
  [{ vis: { shot: '10_connect' }, upTo: 'any framework.' }, { vis: { html: term }, upTo: 'slow down.' }, { vis: { slide: 8 } }],
  [{ vis: { shot: '08_finished' }, upTo: 'how they did,' }, { vis: { shot: '09_report' } }],
  [{ vis: { slide: 10 }, upTo: 'oversight works.' }, { vis: { slide: 12 }, upTo: 'tests the human.' }, { vis: { slide: 13 } }],
  [{ vis: { slide: 13 } }],
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const { html, css } = new Marp({ html: true }).render(fs.readFileSync('submission/deck.md', 'utf8'));
const deck = path.join(work, 'deck.html');
fs.writeFileSync(deck, `<!doctype html><meta charset="utf-8"><base href="${pathToFileURL(path.join(root, 'submission')).href}/"><style>${css} body{margin:0} div.marpit>svg{display:block;width:1920px;height:1080px}</style>${html}`);
await page.goto(pathToFileURL(deck).href, { waitUntil: 'networkidle' });
const slides = page.locator('div.marpit > svg');
for (let i = 0; i < (await slides.count()); i++) await slides.nth(i).screenshot({ path: path.join(work, `slide${i + 1}.png`) });

// Timing --------------------------------------------------------------
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const voFile = (i: number) => ['m4a', 'mp3', 'wav'].map((e) => path.join(root, `submission/vo/row${String(i + 1).padStart(2, '0')}.${e}`)).find((f) => fs.existsSync(f));
const voices = rows.map((_, i) => voFile(i));
const speech = voices.map((v) => (v ? dur(v) : 0));
const base = rows.map((t, i) => (voices[i] ? speech[i] + 0.6 : words(t) / 2.05 + 1.2));
const pad = Math.max(0, 216 - base.reduce((a, b) => a + b, 0)) / rows.length; // stay above the 3:30 minimum
const rowDur = base.map((d) => d + pad);

// Captions ------------------------------------------------------------
const ts = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`;
const chunks = (t: string) => {
  const out: string[] = [];
  for (const sentence of t.split(/(?<=[.?!…:])\s+/)) {
    const w = sentence.split(' ');
    const n = Math.ceil(sentence.length / 88);
    const size = Math.ceil(w.length / n);
    for (let i = 0; i < w.length; i += size) out.push(w.slice(i, i + size).join(' '));
  }
  return out;
};
let ass = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV\nStyle: D,Segoe UI,40,&H00FFFFFF,&H001C1614,&H001C1614,0,1,0,0,2,80,80,38\n\n[Events]\nFormat: Layer, Start, End, Style, Text\n`;

const list: string[] = [];
const audio: string[] = [];
let t = 0;
for (let r = 0; r < rows.length; r++) {
  const spoken = voices[r] ? speech[r] : rowDur[r] - 0.6;
  let at = t;
  const cs = chunks(rows[r]);
  for (const c of cs) {
    const d = (spoken * c.length) / cs.reduce((a, b) => a + b.length, 0);
    ass += `Dialogue: 0,${ts(at)},${ts(at + d)},D,${c}\n`;
    at += d;
  }
  let pos = 0;
  for (let s = 0; s < plan[r].length; s++) {
    const seg = plan[r][s];
    const last = s === plan[r].length - 1;
    const end = last ? rows[r].length : rows[r].indexOf(seg.upTo!) + seg.upTo!.length;
    if (!last && end < seg.upTo!.length) throw new Error(`row ${r + 1}: phrase not found: ${seg.upTo}`);
    const d = (spoken * (end - pos)) / rows[r].length + (last ? rowDur[r] - spoken : 0);
    pos = end;
    const out = `seg${r + 1}_${s}.mp4`;
    const fit = 'scale=1664:936:force_original_aspect_ratio=decrease:flags=lanczos,pad=1920:1080:(ow-iw)/2:(936-ih)/2:color=0x14161c,fps=30,format=yuv420p';
    const enc = ['-t', d.toFixed(3), '-an', '-c:v', 'libx264', '-crf', '19', '-preset', 'fast', out];
    const v = seg.vis;
    if ('from' in v) {
      const speed = Math.max(1, (v.to - v.from) / d); // speed footage up to fit, never slow it; hold the last frame
      ff('-ss', String(v.from), '-t', String(v.to - v.from), '-i', clip, '-vf', `setpts=(PTS-STARTPTS)/${speed.toFixed(4)},${fit},tpad=stop_mode=clone:stop_duration=60`, ...enc);
    } else {
      let img = 'slide' in v ? path.join(work, `slide${v.slide}.png`) : '';
      if ('shot' in v) img = path.join(root, `submission/shots/${v.shot}.png`);
      if ('html' in v) {
        img = path.join(work, `html${r}_${s}.png`);
        await page.setContent(v.html);
        await page.screenshot({ path: img });
      }
      ff('-loop', '1', '-i', img, '-vf', fit, ...enc);
    }
    list.push(`file '${out}'`);
  }
  const a = `a${r + 1}.wav`;
  const src = voices[r] ? ['-i', voices[r]!, '-af', 'loudnorm=I=-16:TP=-1.5,aresample=48000,apad'] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'];
  ff(...src, '-t', rowDur[r].toFixed(3), '-ar', '48000', '-ac', '2', a);
  audio.push(`file '${a}'`);
  t += rowDur[r];
}
await browser.close();
fs.writeFileSync(path.join(work, 'cap.ass'), ass);
fs.writeFileSync(path.join(work, 'v.txt'), list.join('\n'));
fs.writeFileSync(path.join(work, 'a.txt'), audio.join('\n'));
ff('-f', 'concat', '-i', 'v.txt', '-f', 'concat', '-i', 'a.txt', '-vf', 'ass=cap.ass', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', '../../video.mp4');
console.log(`video.mp4: ${dur(path.join(root, 'submission/video.mp4')).toFixed(1)} s, narrated rows ${voices.filter(Boolean).length}/${rows.length}`);
