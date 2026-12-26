// Which of the menu's colors a companion is hard to see on: for everybody, in every skin all of them can have, how much of its outline is hardly
// to be told from the ground. Lost is one of whose outline that is more than a third.
//   node ground.mjs            on each of the ten lists: the big picture, a cloud, under a small picture, the side bar, and its filled row
//   node ground.mjs try        the big picture's color and the one under a small picture, a little lighter, darker, stronger and weaker
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
const TREE = resolve(process.env.TREE ?? new URL('../../', import.meta.url).pathname), from = file => import(pathToFileURL(join(TREE, file)).href);
const { launchBrowser, openTarget, serve } = await from('web/test/harness.mjs'), { COLORS } = await from('ui/menu/css/look.js'), { apart, labOf, moved, partsOf } = await from('tools/look-colors/oklab.js');
const NEAR = 0.09, isTry = process.argv.includes('try');

async function outlines() {
  const server = await serve({ csp: "default-src 'self' 'unsafe-inline' data: blob:", root: TREE }), browser = await launchBrowser();
  try {
    const page = await openTarget(browser.cdp);
    await page.send('Page.navigate', { url: `${server.base}/tools/webkit/scene.html` });
    const { result, exceptionDetails: e } = await page.send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => {
      for (let i = 0; i < 1200 && !window.ready; i++) await new Promise(done => setTimeout(done, 50));
      const { sprites } = await import('/ui/portrait.js'), { lookFor, SKINS } = await import('/engine/skins.js'), out = {};
      for (const skin of Object.keys(SKINS)) for (const [id, design] of Object.entries(designs)) {
        const { canvas } = sprites([[design, lookFor(design, skin), { head: 'none', body: 'none' }]])[0], { width: W, height: H } = canvas, d = canvas.getContext('2d').getImageData(0, 0, W, H).data;
        const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] > 127, edge = {};
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(x, y) && !(on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1))) { const at = (y * W + x) * 4, key = d[at] + ',' + d[at + 1] + ',' + d[at + 2]; edge[key] = (edge[key] ?? 0) + 1; }
        (out[skin] ??= {})[id] = edge;
      }
      return out; })()` });
    if (e) throw new Error(e.exception?.description || e.text);
    return result.value;
  } finally { await browser.close(); server.close(); }
}
const all = Object.fromEntries(Object.entries(await outlines()).map(([skin, them]) => [skin, Object.entries(them).map(([id, edge]) => [id, Object.entries(edge).map(([rgb, n]) => [labOf(rgb.split(',').map(v => v / 255)), n])])]));
const many = all.original.length;
// skin -> { lost: who, share: of all their outlines }
function on(hex) {
  const g = labOf(partsOf(hex));
  return Object.fromEntries(Object.entries(all).map(([skin, them]) => {
    let share = 0;
    const lost = them.filter(([, edge]) => { let near = 0, sum = 0; for (const [c, n] of edge) { sum += n; if (Math.hypot(c[0] - g[0], c[1] - g[1], c[2] - g[2]) < NEAR) near += n; } share += near / sum; return near / sum > 1 / 3; }).map(([id]) => id);
    return [skin, { lost, share: share / them.length }];
  }));
}
const percent = v => `${(v * 100).toFixed(1)}%`, light = hex => (labOf(partsOf(hex))[0] * 100).toFixed(0);
function say(what, hex, short = false) {
  const its = on(hex), hard = Object.entries(its).filter(([skin, { lost }]) => !['original', 'white', 'black'].includes(skin) && lost.length > many / 5).map(([skin, { lost }]) => `${skin} ${lost.length}`), every = Object.values(its).reduce((sum, { share }) => sum + share, 0) / Object.keys(its).length;
  console.log(`${what} ${hex} L ${light(hex)}: ${['original', 'white', 'black'].map(skin => `${skin} ${its[skin].lost.length} (${percent(its[skin].share)})`).join(', ')}, all skins ${percent(every)}; other skins hard to see: ${hard.join(', ') || 'none'}${short ? '' : `\n    lost as they are: ${its.original.lost.join(' ') || 'nobody'}`}`);
}
console.log(`${many} companions, ${Object.keys(all).length} skins`);
for (const [what, hex] of [['the gray before, light', '#D2D2D2'], ['the gray before, dark', '#424242']]) say(what, hex);
for (const [color, its] of Object.entries(COLORS)) for (const [mode, list] of Object.entries(its)) {
  console.log(`\n== ${color}, ${mode}`);
  if (!isTry) { for (const name of ['stage', 'cloud', 'plate', 'list', 'set']) say(name, list[name]); continue; }
  for (const [name, marks] of [['stage', ['stage-ink', 'floor', 'off', 'focus']], ['plate', ['plate-ink', 'check-on-plate', 'play-on-plate', 'focus']]]) for (const step of [-0.06, -0.04, -0.02, 0, 0.02, 0.04, 0.06]) for (const much of [0.7, 1, 1.3]) {
    const hex = moved(list[name], { light: step, much });
    say(`${name} ${step} x${much} [${marks.map(mark => apart(list[mark], hex).toFixed(1)).join(' ')}]`, hex, true);
  }
}
