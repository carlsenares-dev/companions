// A picture of every page of the menu, in the order somebody meets them.
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('./look-out-jobs.mjs', import.meta.url), 'utf8');
const index = JSON.parse(readFileSync(`${process.cwd()}/companions/index.json`, 'utf8')), ids = (Array.isArray(index) ? index : index.companions).map(one => one.id ?? one);
const twenty = ['clawd', 'chrome', 'terminal', 'explorer', 'bit', 'spark', 'robot', 'byte', 'cursor', 'usb', 'dog', 'cat', 'otter', 'capybara', 'tux', 'baby-dragon', 'ghost', 'santa', 'zeus', 'unicorn'].filter(id => ids.includes(id)), fresh = ids.slice(-5);
const on = list => `if (!localStorage.getItem('onScreen')) localStorage.setItem('onScreen', ${JSON.stringify(JSON.stringify(list))});`;
const months = on(twenty) + `if (!localStorage.getItem('panel.known')) localStorage.setItem('panel.known', ${JSON.stringify(JSON.stringify(ids.filter(id => !fresh.includes(id))))});`;
const ownOnes = source.match(/const ownOnes = `([\s\S]*?)`;/)[1], keep = source.match(/ownOnes \+ `([\s\S]*?)`\)\);/)[1];
const dark = [{ name: 'prefers-color-scheme', value: 'dark' }], contrast = [{ name: 'forced-colors', value: 'active' }, { name: 'prefers-contrast', value: 'more' }];
const down = async ({ wheel }, by, at = [640, 520]) => wheel(...at, by, 700);
const round = (pre, { phone = false, ...more } = {}) => ({ name: pre, ...more, steps: async tools => {
  const { click, shot } = tools, back = async () => { if (phone) await click('#back', 700); };
  if (phone) { await shot(`=${pre}-0-the-list`); await click('Everyone', 900); } await shot(`=${pre}-1-everyone`); await back(); await click('#add', 900); await shot(`=${pre}-2-add`); await back(); await click('Clawd', 1300); await shot(`=${pre}-3-looks`); await click('#tab:moves', 1500); await shot(`=${pre}-4-moves`); await back();
  await click('#makeentry', 1000); await shot(`=${pre}-5-make`); await back(); await click('#appentry', 800); await shot(`=${pre}-6-settings`);
} });
export const jobs = [
{ name: 'first', before: on(['bit']), steps: async tools => {
  const { click, shot, write } = tools;
  await shot('=01-opens-the-first-time'); await click('#add', 900); await shot('=02-add-companions'); await down(tools, 900); await shot('=03-add-companions-further-down'); await down(tools, -3000);
  await click('Search', 300); await write('cat'); await shot('=04-add-somebody-searches'); await write('xyzq'); await shot('=05-add-nobody-found');
} },
{ name: 'one', before: on(['bit', 'clawd']), steps: async tools => {
  const { click, point, shot } = tools;
  await click('#roster:clawd', 1300); await shot('=06-a-companions-looks'); await click('#hero:about', 600); await shot('=07-looks-what-it-is'); await click('#hero:about', 500); await point('Crown', 900); await shot('=08-looks-a-hat-tried-on');
  await down(tools, 4000); await shot('=09-looks-the-end'); await click('#tab:moves', 1500); await shot('=10-moves'); await down(tools, 4000); await shot('=11-moves-the-end'); await click('#moves:basics', 700); await down(tools, 4000); await shot('=12-moves-the-basics-open');
} },
{ name: 'sets', steps: async tools => {
  const { click, shot } = tools;
  await shot('=15-everyone'); await click('#weather', 500); await shot('=16-everyone-how-often-it-snows'); await click('Sometimes', 2500); await click('#weather.fold', 700); await down(tools, 4000); await shot('=17-everyone-it-snows'); await down(tools, -4000);
  await click('Hide everyone', 900); await shot('=18-everybody-hidden'); await click('Show everyone', 900);
  await click('#appentry', 800); await shot('=36-settings'); await click('#apps', 700); await shot('=37-settings-which-apps'); await down(tools, -3000); await click('#clicks', 900); await shot('=38-settings-whose-click-opens-this-menu');
} },
{ name: 'none', before: on([]), steps: async ({ shot }) => { await shot('=19-nobody-on-the-screen'); } },
{ name: 'make', steps: async tools => {
  const { click, shot, run, pause, mouse } = tools;
  await click('#makeentry', 1000); await shot('=20-make-your-own'); await click('#make:companion', 1200); await shot('=21-a-new-companion-how-to-start'); await click('#make:copy', 1000); await shot('=22-a-new-companion-whom-to-copy'); await click('#makeentry', 900);
  await click('#make:skin', 1000); await shot('=23-a-new-skin-for-whom'); await click('#makeentry', 900); await click('#make:animation', 1000); await shot('=24-a-new-animation-for-whom'); await click('#makeentry', 900);
  await run(ownOnes + keep); await pause(900); await shot('=26-make-your-own-with-some'); await click('#make:yours', 1000); await shot('=27-yours'); await click('More for Nova', 500); await shot('=28-yours-what-can-be-done'); await click('Delete', 900); await shot('=29-yours-one-deleted');
  await click('#makeentry', 900); await mouse('mouseMoved', 900, 700); await pause(14000); await shot('=30-make-your-own-one-was-deleted'); await click('#made:bin', 900); await shot('=31-recently-deleted');
} },
{ name: 'editors', steps: async tools => {
  const { click, shot } = tools;
  await click('#makeentry', 1000); await click('#make:companion', 1200); await click('From scratch', 2500); await shot('=25-a-new-companion-its-editor');
} },
{ name: 'months', before: months, steps: async tools => {
  const { click, shot, wheel, pause } = tools;
  await pause(4000); await shot('=40-months-later-twenty-on-the-screen'); await wheel(100, 400, 900); await shot('=41-months-later-the-lists-end'); await click('#add', 900); await shot('=42-months-later-five-new-ones');
} },
round('50-dark', { emulate: dark }), round('60-small', { size: [760, 532] }), round('61-small-dark', { size: [760, 532], emulate: dark, before: months }),
round('70-right-to-left', { size: [760, 532], before: `addEventListener('DOMContentLoaded', () => { document.documentElement.dir = 'rtl'; });` }), round('71-high-contrast', { emulate: contrast }), round('72-phone', { size: [390, 700], phone: true }),
];
// The page with the apps' icons, which only a computer's app has: with made-up apps.
const mount = `const { mountSettings } = await import('/preview/menu-here.js'), { createIconsMenu } = await import('/ui/app-icons.js'), { readIcon } = await import('/maker/app-icon/reader.js');
const { createDrawingMenu } = await import('/ui/drawing.js'), { createEditor } = await import('/maker/editor/editor.js'), { checkDesign } = await import('/maker/stage-check.js'), { build } = await import('/maker/plans/free.js');
const { APPS, hasIcon, iconOf } = await import('/tools/webkit/made-up-apps.js'), { runtime, made, drafts } = window.__companion;
const apps = { list: async () => APPS, async picture(id, size) { if (!hasIcon(id)) throw new Error('it has none'); return { width: size, height: size, data: iconOf(id, size) }; }, named: async file => APPS.find(({ files }) => files.includes(file)) ?? null };
document.querySelector('#settings').remove(); const root = document.createElement('div'); root.id = 'settings'; root.style.cssText = 'position: fixed; inset: 0; z-index: 9999'; document.body.append(root);
window.__mine = mountSettings({ root, runtime, made, apps, appIcons: { menu: createIconsMenu, read: readIcon }, dropOn: root, drawing: { menu: createDrawingMenu, drafts, open: createEditor, check: checkDesign, build } }); return 1;`;

const icons = (pre, more = {}) => ({ name: pre, full: false, ...more, steps: async ({ run, click, shot, pause }) => {
  await run(mount); await pause(900);
  await click('#makeentry', 900); await click('#make:companion', 1200); await shot(`=${pre}-1-new-companion`); await click('#made:app', 1800); await shot(`=${pre}-2-which-app`);
  await run(`const b = document.querySelector('#settings [data-focus^="apps:app:"]'); b.click(); return 1`); await pause(2500); await shot(`=${pre}-3-which-one`);
} });
jobs.push(icons('32-an-apps-icon'), icons('33-an-apps-icon-dark', { emulate: dark }));
