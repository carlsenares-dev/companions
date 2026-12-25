// Pictures of the editor with a dance. node shots.mjs <root> [out]: without out they go to the output as text.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = resolve(process.argv[2] ?? '.'), out = process.argv[3];
if (out) mkdirSync(out, { recursive: true });
const { browserHere } = await import(pathToFileURL(join(root, 'web/test/browser.mjs')).href);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body style="margin:0"><div id="place"></div><script type="module">
const { createEditor } = await import('/maker/editor/editor.js'), { checkDesign } = await import('/maker/stage-check.js'), { applyTheme, THEME_CSS } = await import('/ui/theme.js'), { addStyles } = await import('/ui/styles.js'), { tr } = await import('/engine/i18n.js'), { cleanSource } = await import('/maker/source.js');
const place = document.getElementById('place'), all = await (await fetch('/i18n/de.json')).json(), MORE = { 'when.idle': 'Ab und zu', 'when.walk': 'Wenn es geht', 'when.sleep': 'Wenn es schläft', 'when.attack': 'Wenn ein Käfer auftaucht', 'when.hop': 'Wenn es hüpft', 'when.travel': 'Wenn es weit reist', 'when.pointer': 'Mit dem Mauszeiger' };
const flat = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !('one' in v || 'other' in v) ? flat(v, at + k + '.') : [[k.startsWith('menu.') ? k : at + k, v]])), DE = Object.fromEntries(flat(all));
const german = (key, text, vars) => tr(key + '?', MORE[key.replace('menu.editor.', '')] ?? DE[key] ?? text, vars);
addStyles(document.body, THEME_CSS); applyTheme(place, { theme: 'light', colors: 'blue', density: 'comfortable' });
const source = cleanSource({ ...(await (await fetch('/tools/maker/bit.json')).json()), picks: {} }), pause = ms => new Promise(done => setTimeout(done, ms));
window.one = what => place.querySelector(what); window.until = async done => { for (let i = 0; i < 1500 && !done(); i++) await pause(20); if (!done()) throw new Error('never: ' + done); return true; };
window.press = async key => { await until(() => one('[data-focus="' + key + '"]')); const el = one('[data-focus="' + key + '"]'); el.scrollIntoView({ block: 'nearest' }); el.click(); await pause(60); };
window.begin = (w, h, lang) => { window.editor?.destroy(); Object.assign(place.style, { width: w + 'px', height: h + 'px' }); window.editor = createEditor(place, { source, name: 'Bo', check: checkDesign, onChange: async () => {}, onDone() {}, onBack() {}, ...(lang === 'de' && { tr: german }) }); };
window.dab = async (hex, n) => { await until(() => one('.ed-paper')); one('[data-color="' + hex + '"]').click(); await pause(50); const p = one('.ed-paper'), b = p.getBoundingClientRect(), sq = parseFloat(p.style.getPropertyValue('--sq')), cols = Math.round(b.width / sq), rows = Math.round(b.height / sq);
  for (const c of n) { const spot = { clientX: b.left + (Math.floor(cols / 2) + c + .5) * sq, clientY: b.top + (rows - 4.5) * sq, pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true, cancelable: true }; p.dispatchEvent(new PointerEvent('pointerdown', { ...spot, button: 0, buttons: 1 })); p.dispatchEvent(new PointerEvent('pointerup', { ...spot, button: 0, buttons: 0 })); await pause(60); } };
window.pause = pause; window.isReady = true;
</script></body></html>`;
const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (path === '/shots.html') return response.writeHead(200, { 'Content-Type': 'text/html' }).end(PAGE);
  try { const body = await readFile(join(root, path)); response.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body); } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const child = spawn(process.env.CHROME || browserHere(), ['--headless=new', '--mute-audio', '--disable-audio-output', '--disable-gpu', '--no-first-run', '--no-default-browser-check', ...(process.env.COMPANIONS_NO_SANDBOX || process.env.CI ? ['--no-sandbox'] : []), `--user-data-dir=${mkdtempSync(join(tmpdir(), 'shots-'))}`, '--window-size=1040,840', '--remote-debugging-pipe', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const giveUp = setTimeout(() => { console.log('time over'); child.kill(); process.exit(2); }, 240000);
const [, , , to, back] = child.stdio, waiting = new Map(); let n = 0, text = '';
back.setEncoding('utf8').on('data', part => { const all = (text + part).split('\0'); text = all.pop(); for (const one of all) { const { id, result, error } = JSON.parse(one), [done, fail] = waiting.get(id) ?? []; waiting.delete(id); if (error) fail?.(new Error(error.message)); else done?.(result); } });
const ask = (method, params = {}, sessionId) => new Promise((done, fail) => { waiting.set(++n, [done, fail]); to.write(`${JSON.stringify({ id: n, method, params, sessionId })}\0`); });
let tab; while (!tab) tab = (await ask('Target.getTargets')).targetInfos.find(({ type }) => type === 'page');
const { sessionId } = await ask('Target.attachToTarget', { targetId: tab.targetId, flatten: true }), use = (method, params) => ask(method, params, sessionId);
const ev = async code => { const { result, exceptionDetails } = await use('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true }); if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text); return result.value; };
await use('Emulation.setFocusEmulationEnabled', { enabled: true });
await use('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/shots.html` });
for (let i = 0; i < 300; i++) { if (await ev('return window.isReady === true').catch(() => false)) break; await new Promise(done => setTimeout(done, 100)); }
async function shot(name) {
  const { data } = await use('Page.captureScreenshot', { format: 'png' });
  if (out) writeFileSync(join(out, `${name}.png`), Buffer.from(data, 'base64')); else { console.log(`PICTURE ${name}.png`); for (const line of data.match(/.{1,2000}/g)) console.log(`P:${line}`); }
}
let bad = 0;
for (const [w, h] of [[1040, 782], [760, 520]]) for (const lang of ['en', 'de']) {
  const name = what => `${w}-${lang}-${what}`;
  try {
    await use('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await ev(`begin(${w}, ${h}, '${lang}'); await press('tab:moves'); await press('own:make'); await until(() => one('.ed-begin')); await pause(900);`); await shot(name('1-moment'));
    await ev(`await press('when:dance'); await pause(700);`); await shot(name('2-begin'));
    await ev(`await press('begin:hop'); await dab('#e5484d', [-1, 0]); await until(() => one('.ed-cover')?.hidden !== false); await pause(2600);`); await shot(name('3-pictures'));
    await ev(`await until(() => one('[data-focus="use"]').getAttribute('aria-disabled') !== 'true'); await press('use'); await until(() => one('[data-focus^="own:my-"].on')); await pause(1800);`); await shot(name('4-row'));
  } catch (error) { bad++; console.log(`${name('')} ${error.message}`); await shot(name('failed')); }
}
clearTimeout(giveUp); child.kill(); server.close(); server.closeAllConnections(); console.log('done', bad); process.exit(bad ? 1 : 0);
