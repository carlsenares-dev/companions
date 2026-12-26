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
const round = (pre, more = {}) => ({ name: pre, ...more, steps: async tools => {
  const { click, shot } = tools, at = more.size ? [500, 420] : [640, 520];
  await shot(`=${pre}-1-everyone`); await click('#add', 900); await shot(`=${pre}-2-add`); await click('Clawd', 1300); await shot(`=${pre}-3-looks`); await click('#tab:moves', 1500); await shot(`=${pre}-4-moves`);
  await click('#makeentry', 1000); await shot(`=${pre}-5-make`); await click('#appentry', 800); await shot(`=${pre}-6-settings`);
} });
export const jobs = [
{ name: 'first', before: on(['bit']), steps: async tools => {
  const { click, point, shot, write } = tools;
  await shot('=01-opens-the-first-time'); await click('#add', 900); await shot('=02-add-companions'); await down(tools, 900); await shot('=03-add-companions-further-down'); await down(tools, -3000);
  await click('Search', 300); await write('cat'); await shot('=04-add-search'); await write('xyzq'); await shot('=05-add-nobody-found');
} },
{ name: 'one', before: on(['bit', 'dog']), steps: async tools => {
  const { click, point, shot, drag } = tools;
  await click('#roster:dog', 1300); await shot('=06-a-companions-looks'); await click('#hero:about', 600); await shot('=07-looks-the-whole-description'); await click('#hero:about', 500); await point('Crown', 900); await shot('=08-looks-a-hat-tried-on');
  await down(tools, 500); await shot('=09-looks-clothes-and-skins'); await down(tools, 900); await shot('=10-looks-parachute-and-size'); await down(tools, 3000); await shot('=11-looks-the-end');
  await click('#tab:moves', 1500); await shot('=12-moves'); await down(tools, 450); await shot('=13-moves-further-down'); await down(tools, 900); await shot('=14-moves-further'); await down(tools, 4000); await shot('=15-moves-the-end');
} },
{ name: 'sets', steps: async tools => {
  const { click, shot, pause } = tools;
  await shot('=16-everyone'); await down(tools, 500); await shot('=17-everyone-further-down'); await down(tools, 3000); await shot('=18-everyone-the-end'); await down(tools, -4000);
  await click('#weather', 500); await shot('=19-everyone-how-often-it-snows'); await click('Sometimes', 2500); await shot('=20-everyone-it-snows');
  await down(tools, -4000); await click('Hide everyone', 900); await shot('=21-everybody-hidden'); await click('Show everyone', 900);
  await click('#appentry', 800); await shot('=36-settings'); await down(tools, 3000); await shot('=37-settings-the-end'); await down(tools, -3000); await click('#clicks', 900); await shot('=38-settings-whose-click-opens-this-menu');
} },
{ name: 'none', before: on([]), steps: async ({ shot }) => { await shot('=22-nobody-on-the-screen'); } },
{ name: 'make', steps: async tools => {
  const { click, shot, run, pause } = tools;
  await click('#makeentry', 1000); await shot('=23-make-your-own'); await click('#make:yours', 900); await shot('=24-yours-still-empty'); await click('#back', 700); await click('#make:copy', 900); await shot('=25-whom-to-copy');
  await run(ownOnes + keep); await pause(900); await click('#back', 700); await shot('=26-make-your-own-with-some'); await click('#make:yours', 1000); await shot('=27-yours'); await click('More for Nova', 500); await shot('=28-yours-what-can-be-done'); await click('Delete', 900); await shot('=29-yours-one-deleted');
  await down(tools, 2000); await click('#made:bin', 700); await down(tools, 2000); await shot('=30-yours-recently-deleted');
} },
{ name: 'editors', steps: async tools => {
  const { click, shot } = tools;
  await click('#makeentry', 1000); await click('Companion', 1200); await shot('=31-a-new-companion-how-to-start'); await click('From scratch', 2500); await shot('=32-a-new-companion-its-editor');
} },
{ name: 'months', before: months, steps: async tools => {
  const { click, shot, wheel } = tools;
  await shot('=40-months-later-twenty-on-the-screen'); await wheel(100, 400, 900); await shot('=41-months-later-the-lists-end'); await click('#add', 900); await shot('=42-months-later-five-new-ones');
} },
round('50-dark', { emulate: dark }), round('60-small', { size: [760, 532] }), round('61-small-dark', { size: [760, 532], emulate: dark, before: months }),
round('70-right-to-left', { before: `addEventListener('DOMContentLoaded', () => { document.documentElement.dir = 'rtl'; });` }), round('71-high-contrast', { emulate: contrast }), round('72-phone', { size: [390, 700] }),
];
