#!/usr/bin/env node
// How often and how long companions stand over each other on a pretend screen (lib/apart-watch.mjs), and how often they
// travel and rest meanwhile.
//   node tools/apart.mjs                              5, 12 and 30 companions on a desktop, 5 and 12 on a small screen
//   node tools/apart.mjs 12 desktop 30 1,2,3          how many (or their ids), the screen, minutes, seeds
//   node tools/apart.mjs 12 desktop 30 1 background   and the screen's activity level
//   node tools/apart.mjs 12 desktop 30 1 normal nobody   nobody at the computer: they nap
import { watch } from './lib/apart-watch.mjs';

const MANY = ['clawd', 'lisp-alien', 'docker', 'santa', 'loose-shadow', 'ferris', 'anansi', 'chrome', 'cat', 'ghost', 'duck', 'elf',
  'spider', 'almost', 'camelia', 'kitsune', 'terminal', 'bit', 'clippy', 'hades', 'cerberus', 'sheep', 'capybara', 'tux', 'gopher', 'snail', 'cursor', 'neko', 'zeus', 'bat'];
const [many = null, screen = 'desktop', minutes = '30', seeds = '1,2,3', activity = 'normal', nobody = ''] = process.argv.slice(2);
const runs = many ? [[many, screen]] : [['5', 'desktop'], ['12', 'desktop'], ['30', 'desktop'], ['5', 'tight'], ['12', 'tight']];

const sum = (list, of) => list.reduce((n, one) => n + of(one), 0), s = ms => (ms / 1000).toFixed(0);
console.log(`${minutes} minutes for each seed (${seeds}), activity ${activity}. Overlaps of two at rest that last longer than 2 s and longer than 4 s, for an hour of the screen.\n`);
console.log('| Companions | Screen | > 2 s | seconds | > 4 s | seconds | longest | napping, seconds | together on purpose, seconds | trips an hour, each | walks | steps aside | at rest |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|');
const causes = new Map(), worst = [];
for (const [n, where] of runs) {
  const who = /^\d+$/.test(n) ? MANY.slice(0, Number(n)) : n.split(','), all = [];
  for (const seed of seeds.split(',')) {
    const seen = await watch({ who, screen: where, minutes: Number(minutes), seed, active: !nobody, options: { activity } });
    for (const e of seen.errors) console.error(e);
    if (seen.left.length) console.error(`gone: ${seen.left}`);
    all.push(seen);
  }
  const hours = sum(all, a => a.hours), each = key => (sum(all, a => a[key]) / hours / who.length).toFixed(1);
  const long = (kind, ms) => all.flatMap(a => a.overlaps).filter(o => o.kind === kind && o.ms > ms), secs = list => s(sum(list, o => o.ms) / hours);
  const two = long('rest', 2000), four = long('rest', 4000);
  for (const o of four) { const c = causes.get(o.cause) ?? { n: 0, ms: 0 }; causes.set(o.cause, { n: c.n + 1, ms: c.ms + o.ms }); worst.push(o); }
  console.log(`| ${who.length} | ${where} | ${(two.length / hours).toFixed(1)} | ${secs(two)} | ${(four.length / hours).toFixed(1)} | ${secs(four)} | ${s(Math.max(0, ...two.map(o => o.ms)))} | ${secs(long('nap', 2000))} | ${secs(long('game', 2000))} | ${each('trips')} | ${each('walks')} | ${each('asides')} | ${(100 * sum(all, a => a.resting) / all.length).toFixed(1)} % |`);
}
console.log(`\nWhat brought the one that came last, of those longer than 4 s: ${[...causes].sort((a, b) => b[1].ms - a[1].ms).map(([cause, c]) => `${cause} ${c.n} (${s(c.ms)} s)`).join(', ') || 'none'}.`);
console.log(`The longest: ${worst.sort((a, b) => b.ms - a.ms).slice(0, 12).map(o => `${o.who.join(' + ')} ${s(o.ms)} s (${o.cause})`).join(', ') || 'none'}.`);
