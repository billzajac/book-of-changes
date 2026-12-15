// Dev only: drive a headless Chromium browser (Brave, Chromium, Chrome) over CDP at phone size. Usage:
//   node scripts/dev/drive.mjs <url> <outdir> '<json steps>' [width]
// width: CSS pixels, default 390 (an iPhone); 320 checks the narrowest phones.
// steps: [{"eval":"js"}, {"wait":ms}, {"shot":"name"}, {"tap":"css selector"}, {"assert":"js", "msg":"..."},
//         {"swipe":[x0, y0, x1, y1, ms, n]}]
// tap: a real (trusted) touch at the centre of the first match, scrolled into view first when it is off screen.
// assert: a js expression that must be true; a false or a throw prints FAIL and the run exits 1.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';

const [url, out, stepsJson, widthArg] = process.argv.slice(2);
const W = Number(widthArg) || 390;
const steps = JSON.parse(stepsJson || '[]');
mkdirSync(out, { recursive: true });
// A Chromium browser: BROWSER_BIN, else the first one installed.
const CHROME = process.env.BROWSER_BIN || [
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => existsSync(p));
if (!CHROME) { console.error('drive.mjs: no Chromium browser found. Set BROWSER_BIN to the browser path.'); process.exit(1); }
const port = 9300 + Math.floor(Math.random() * 500);
// Listen checks press play from a script: no user gesture is needed, and nothing is heard.
const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, '--disable-gpu', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', '--mute-audio',
  `--user-data-dir=/tmp/boc-chrome-${port}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 50; i++) {
  try { const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); const pg = list.find((t) => t.type === 'page'); if (pg) { ws = new WebSocket(pg.webSocketDebuggerUrl); break; } } catch { /* starting */ }
  await sleep(200);
}
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); const logs = [];
ws.addEventListener('message', (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') logs.push(`EXCEPTION ${d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text}`);
  if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) logs.push(`console.${d.params.type}: ${d.params.args.map((a) => a.value ?? a.description).join(' ')}`);
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
await send('Page.enable');
await send('Page.navigate', { url });
await sleep(1500);
let failed = 0;
for (const s of steps) {
  if (s.wait) await sleep(s.wait);
  if (s.tap) {
    const sel = JSON.stringify(s.tap);
    const r = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => { const el = document.querySelector(${sel}); if (!el) return null;
      let b = el.getBoundingClientRect(); if (b.top < 60 || b.bottom > innerHeight - 10) { el.scrollIntoView({ block: 'center' }); b = el.getBoundingClientRect(); }
      return { x: b.left + Math.min(b.width / 2, 12), y: b.top + b.height / 2 }; })()` });
    const pt = r.result?.result?.value;
    if (!pt) { console.log('tap: no element', s.tap); failed++; } else {
      await sleep(50);
      const tp = [{ x: pt.x, y: pt.y, id: 1 }];
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp });
      await sleep(40);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      console.log('tap', s.tap);
    }
  }
  if (s.swipe) {
    // A real (trusted) finger move: start, n moves (default 10), end, over ms (default 200).
    const [x0, y0, x1, y1, ms = 200, n = 10] = s.swipe;
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
    for (let k = 1; k <= n; k++) {
      await sleep(ms / n);
      await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * k) / n, y: y0 + ((y1 - y0) * k) / n, id: 1 }] });
    }
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    console.log('swipe', JSON.stringify(s.swipe));
  }
  if (s.assert) {
    const r = await send('Runtime.evaluate', { expression: s.assert, awaitPromise: true, returnByValue: true });
    const ok = r.result?.result?.value === true;
    if (!ok) { failed++; console.log('FAIL', s.msg || s.assert, r.result?.exceptionDetails?.exception?.description || JSON.stringify(r.result?.result?.value)); }
    else console.log('ok', s.msg || s.assert);
  }
  if (s.eval) { const r = await send('Runtime.evaluate', { expression: s.eval, awaitPromise: true, returnByValue: true }); if (r.result?.result?.value !== undefined) console.log('eval →', JSON.stringify(r.result.result.value)); if (r.result?.exceptionDetails) console.log('eval error', r.result.exceptionDetails.exception?.description); }
  if (s.shot) {
    const full = s.full !== false;
    let clip;
    if (full) { const m = await send('Page.getLayoutMetrics'); const h = Math.min(6000, Math.ceil(m.result.cssContentSize.height)); clip = { x: 0, y: 0, width: W, height: h, scale: 1 }; }
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full, ...(clip ? { clip } : {}) });
    writeFileSync(`${out}/${s.shot}.png`, Buffer.from(r.result.data, 'base64'));
    console.log('shot', s.shot);
  }
}
const ov = await send('Runtime.evaluate', { expression: 'document.documentElement.scrollWidth', returnByValue: true });
console.log('scrollWidth', ov.result.result.value, `(viewport ${W})`);
if (logs.length) console.log(logs.join('\n'));
ws.close(); proc.kill();
if (failed) process.exit(1);
