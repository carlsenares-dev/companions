// A skin of one's own on the page of the fights, as a person does it, with files this check makes itself: chosen with the button, dropped on the page,
// ones that aren't skins, kept after the page is opened again. And the keys, Slow and Pause.
//   node tools/page-own-skin.mjs [phone]
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { encodePng } from '../maker/skin/png.js';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { launchBrowser, openTarget, sleep } from '../web/test/harness.mjs';

const dir = mkdtempSync(join(tmpdir(), 'own-')), page1 = join(dir, 'fights.html');
const made = spawnSync(process.execPath, ['tools/fights/page.mjs', '--out', page1], { stdio: 'inherit' });
if (made.status) process.exit(made.status);

// ---------- the files ----------
// (The colors change places, so that it is a skin nobody has here yet.)
const other = ({ width, height, data }) => { const out = new Uint8ClampedArray(data); for (let i = 0; i < out.length; i += 4) [out[i], out[i + 1], out[i + 2]] = [data[i + 2], data[i], data[i + 1]]; return { width, height, data: out }; };
const twice = ({ width, height, data }) => {
  const out = new Uint8ClampedArray(width * height * 16);
  for (let y = 0; y < height * 2; y++) for (let x = 0; x < width * 2; x++) for (let k = 0; k < 4; k++) out[(y * width * 2 + x) * 4 + k] = data[((y >> 1) * width + (x >> 1)) * 4 + k];
  return { width: width * 2, height: height * 2, data: out };
};
const colorful = (width, height) => { const data = new Uint8ClampedArray(width * height * 4); for (let i = 0; i < data.length; i++) data[i] = i % 4 === 3 ? 255 : (i * 7919) % 251; return { width, height, data }; };
const file = (name, bytes) => { const at = join(dir, name); writeFileSync(at, bytes); return at; };
const png = async (name, picture) => file(name, await encodePng(picture));
const mine = await png('mine.png', other(TEST_SKINS.gardener.draw())), old = await png('a-very-long-name-of-an-old-one.png', other(TEST_SKINS.keeper.draw())), large = await png('large.png', twice(other(TEST_SKINS.courier.draw())));
const whole = await encodePng(TEST_SKINS.knight.draw());
const BAD = [
  [await png('size.png', colorful(50, 50)), /size of a skin/],
  [await png('drawing.png', colorful(64, 64)), /not a player skin/],
  [file('words.png', 'These are only words.'), /isn't a PNG/],
  [file('half.png', whole.slice(0, whole.length >> 1)), /damaged/],
  [file('nothing.png', new Uint8Array(0)), /isn't a PNG/],
  [file('big.png', new Uint8Array(1024 * 1024 + 9)), /too big/],
];

let wrong = 0;
const holds = (what, is, more = '') => { if (!is) { wrong++; process.exitCode = 1; } console.log(`${is ? 'ok   ' : 'WRONG'} ${what}${more === '' ? '' : `: ${more}`}`); };

const browser = await launchBrowser();
try {
  const page = await openTarget(browser.cdp), asked = [], choosers = [];
  page.on((method, p) => {
    if (method === 'Network.requestWillBeSent' && !/^(file|data|blob|about):/.test(p.request.url)) asked.push(p.request.url);
    if (method === 'Page.fileChooserOpened') choosers.push(p);
  });
  for (const domain of ['Network', 'DOM']) await page.send(`${domain}.enable`);
  await page.send('Page.setInterceptFileChooserDialog', { enabled: true });
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 800, deviceScaleFactor: 1.5, mobile: false });
  const call = async expression => {
    const r = await page.send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const until = async (what, most = 60000) => { for (let t = 0; !(await call(`return !!(${what});`)); t += 50) { if (t > most) return false; await sleep(50); } return true; };
  const must = async (what, most) => { if (!(await until(what, most))) throw new Error(`Never: ${what}`); };
  async function shot(name) {
    const { data } = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 82, captureBeyondViewport: false });
    console.log(`@@ ${name}.jpg`);
    for (let i = 0; i < data.length; i += 4000) console.log(data.slice(i, i + 4000));
    console.log('@@');
  }
  // A real click with the mouse, and a real key.
  async function click(what) {
    const [x, y] = await call(`const n = document.querySelector(${JSON.stringify(what)}); n.scrollIntoView({ block: 'nearest' }); const r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];`);
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
    await sleep(200);
  }
  const KEYS = { Enter: ['Enter', 13, '\r'], n: ['KeyN', 78, 'n'], s: ['KeyS', 83, 's'], ' ': ['Space', 32, ' '] };
  async function key(k) {
    const [code, windowsVirtualKeyCode, text] = KEYS[k];
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode, text });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode });
  }
  async function choose(at, side) {
    await click(`#${side}`); await must("document.getElementById('everybody').open", 3000);
    const n = choosers.length;
    await click('#add');
    for (let t = 0; choosers.length === n; t += 50) { if (t > 5000) throw new Error('No window to choose a file came'); await sleep(50); }
    await page.send('DOM.setFileInputFiles', { files: [at], backendNodeId: choosers.at(-1).backendNodeId });
  }
  const now = () => call('return { ...fights.choice };'), said = () => call("const w = document.getElementById('wrong'), r = w.getBoundingClientRect(); return w.hidden || !r.width ? '' : w.textContent;");
  const opens = async () => { await page.send('Page.navigate', { url: pathToFileURL(page1).href }); await must('window.fights?.choice'); await sleep(800); };

  // ---------- files ----------
  await opens();
  await choose(mine, 'left');
  holds('a chosen skin stands on the left', await until("fights.choice.left.startsWith('my-')", 10000), (await now()).left);
  holds('the list is closed then', !(await call("return document.getElementById('everybody').open;")));
  const first = (await now()).left;
  await choose(old, 'right');
  holds('a second one, 64 by 32, on the right', await until("fights.choice.right.startsWith('my-')", 10000) && (await now()).left === first, (await now()).right);
  await sleep(800); await shot('own-two');
  for (const [at, text] of BAD) {
    const before = JSON.stringify(await now());
    await choose(at, 'left');
    await until("!document.getElementById('wrong').hidden", 5000);
    holds(`${at.split('/').pop()} says what is wrong`, text.test(await said()), await said());
    if (at === BAD[0][0]) await shot('own-wrong');
    holds('and changes nothing', JSON.stringify(await now()) === before);
    await click('#close');
    await call("document.getElementById('wrong').hidden = true;");
  }
  const drop = { items: [], files: [large], dragOperationsMask: 1 }, second = (await now()).right;
  for (const type of ['dragEnter', 'dragOver', 'drop']) { await page.send('Input.dispatchDragEvent', { type, x: 1300, y: 300, data: drop }); await sleep(100); }
  holds('one dropped on the right half, 128 by 128, stands there', await until(`fights.choice.right.startsWith('my-') && fights.choice.right !== ${JSON.stringify(second)}`, 10000), (await now()).right);
  await choose(mine, 'right');
  await sleep(800);
  const both = await now();
  holds('the one from the left chosen again changes sides', both.right === first && both.left !== first, `${both.left} ${both.right}`);
  await page.send('Page.reload'); await sleep(500); await must('window.fights?.choice'); await sleep(800);
  holds('they are still there when the page is opened again', JSON.stringify(await now()) === JSON.stringify(both), JSON.stringify(await now()));
  await click('#left'); await sleep(800);
  holds('and stand in the list', await call("return [...document.querySelectorAll('#list .who > span')].filter(s => ['mine', 'large', 'a very long name of an o'].includes(s.textContent)).length;") === 3);
  await shot('own-list');
  await click('#close');

  // ---------- a fight, and the keys ----------
  await call(`location.hash = 'left=${first}&right=skin-knight&do=big&by=left&on=floor&seed=3';`); await sleep(800);
  await key('Enter');
  holds('Enter starts it', await until('fights.desk.began && fights.desk.ms > 100', 5000));
  // (How fast its time goes, for each second here.)
  const pace = () => call('const t = performance.now(), m = fights.desk.ms; await new Promise(done => setTimeout(done, 1200)); return (fights.desk.ms - m) / (performance.now() - t);');
  const usual = await pace();
  await key('s');
  const slow = await pace();
  holds('S makes it half as fast', usual > 0.6 && slow / usual > 0.35 && slow / usual < 0.65, `${usual.toFixed(2)}, then ${slow.toFixed(2)}`);
  holds('and the button shows it', await call("return document.getElementById('slow').getAttribute('aria-pressed') === 'true';"));
  await key('s');
  holds('S again: as before', await call('return !fights.desk.slow;'));
  await key(' '); await sleep(300);
  const look = () => call("return [fights.desk.ms, document.getElementById('stage').toDataURL()].join();"), held = await look();
  await sleep(900);
  holds('Space stops it, picture and all', held === await look());
  await key(' '); await sleep(500);
  holds('Space again: it goes on', held !== await look());
  holds('the big attack comes', await until('fights.desk.duel?.ultra', 30000));
  await sleep(3000); await shot('own-big');
  holds('and it goes on to its end', await until('fights.desk.over', 120000), `${Math.round(await call('return fights.desk.ms;'))} ms`);
  const seed = (await now()).seed;
  await key('n');
  holds('N: another one', await until('fights.desk.began && !fights.desk.over', 5000) && (await now()).seed !== seed && (await now()).left === first);
  // (A button that was clicked: space still pauses, and doesn't press it once more.)
  await click('#go'); await until('fights.desk.ms > 100', 5000);
  await key(' '); await sleep(200);
  holds('Space pauses after a click on Start too', await call('return fights.desk.paused;'));
  await click('#right'); await click('#name');
  const before = JSON.stringify(await now());
  await key('n');
  holds('in the list a letter is a letter', JSON.stringify(await now()) === before && await call("return document.getElementById('name').value;") === 'n');
  await call("const n = document.getElementById('name'); n.value = 'Neko'; n.dispatchEvent(new Event('input'));");
  await key('Enter'); await sleep(500);
  holds('Enter takes the first in the list', (await now()).right === 'neko' && !(await call("return document.getElementById('everybody').open;")), (await now()).right);
  await key('Enter');
  holds('and Enter then starts it', await until('fights.desk.began && fights.desk.ms > 100', 5000));

  holds('nothing was asked of any server', asked.length === 0, asked.slice(0, 3).join(' '));
  const failed = await call('return fights.failed;'), errors = page.logs.filter(l => l.level === 'error').map(l => l.text);
  holds('no errors', !failed.length && !errors.length, [...failed, ...errors].join('\n').slice(0, 600));
} catch (e) { holds('to the end', false, e.stack); } finally { await browser.close(); }
console.log(`RESULT own skin: ${wrong} wrong`);
// (More to look at afterwards: page-look.mjs.)
for (const one of process.argv.slice(2)) if (spawnSync(process.execPath, ['tools/page-look.mjs', one], { stdio: 'inherit' }).status) process.exitCode = 1;
