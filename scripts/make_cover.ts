// Renders submission/cover.png (1920x1080) from an inline HTML layout + a real UI screenshot.
// Usage: node scripts/make_cover.ts   (run record_demo.ts first so submission/shots/03_missed.png exists)
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const shot = fs.readFileSync(path.resolve('submission/shots/03_missed.png')).toString('base64');
const html = `<!doctype html><html><head><style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&family=JetBrains+Mono:wght@500&display=swap');
*{box-sizing:border-box;margin:0}
body{width:1920px;height:1080px;background:#f5f4f1;color:#14161c;font-family:Inter,system-ui,sans-serif;display:grid;grid-template-columns:820px 1fr;overflow:hidden}
.l{padding:120px 0 100px 120px;display:flex;flex-direction:column}
.logo{display:flex;align-items:center;gap:16px;font-weight:600;font-size:34px}
.mark{width:52px;height:52px;border-radius:14px;background:#14161c;display:grid;place-items:center}
.eye{margin-top:120px;font-family:'JetBrains Mono',monospace;font-size:22px;letter-spacing:.14em;color:#6b6f78}
h1{margin-top:24px;font-size:112px;line-height:.98;font-weight:800;letter-spacing:-.035em}
.hl{background:linear-gradient(transparent 62%,#f59e0b 62%,#f59e0b 90%,transparent 90%)}
p{margin-top:40px;font-size:32px;line-height:1.4;color:#3b3f48;max-width:620px}
.foot{margin-top:auto;font-size:22px;color:#6b6f78;font-family:'JetBrains Mono',monospace}
.r{position:relative}
.r img{position:absolute;left:40px;top:150px;width:1240px;border-radius:24px;border:1px solid #e3e1dc;box-shadow:0 40px 80px -30px rgb(20 22 28 / .35)}
</style></head><body>
<div class="l">
 <div class="logo"><div class="mark"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg></div>LoopProof</div>
 <div class="eye">HUMAN OVERSIGHT FOR AI AGENTS</div>
 <h1>Can you spot<br>the <span class="hl">fake?</span></h1>
 <p>Fire drills for the humans who approve AI agents. Near-miss decoys that never run.</p>
 <div class="foot">MCP · Sandcovery · Wellknown · Gemini</div>
</div>
<div class="r"><img src="data:image/png;base64,${shot}"></div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.screenshot({ path: path.resolve('submission/cover.png') });
await browser.close();
console.log('wrote submission/cover.png');
