// What happens in an hour on somebody's screen, today: the real runtime on a pretend clock (tools/lib/hour.mjs says on what kind of screen), and what it comes to.
//   node tools/hour.mjs                                            an hour at Normal: Clawd, Chromie, Bit and Ares, somebody works
//   node tools/hour.mjs --level normal,chill --person active,idle  one after the other: the levels (all: every one), and the person:
//                                                                  active works (types, moves the mouse, clicks, reads), idle only looks on, away has touched nothing for long
//   node tools/hour.mjs --with clawd,bit --minutes 600 --seed 3    who is on the screen (skin-knight: a companion made from a player skin), for how long, by which chance
//   node tools/hour.mjs --lines ...                                ... and everything it heard, a line for each hour ("@hour {...}"), for
//   node tools/hour.mjs --tell a.log b.log                         what several of these found, together
//   node tools/hour.mjs --trace [--deaf]                           one number for all that was seen in it and every random number; --deaf: without listening
// How large something is (small, medium, big) stands in tools/lib/hour-sizes.mjs until the abilities say it themselves.
import { readFileSync } from 'node:fs';
import { readOptions, refuse } from './soak/options.mjs';

const USAGE = 'node tools/hour.mjs [--level normal] [--seed 1] [--minutes 60] [--with id,id,...] [--person active|idle|away] [--lines] | --tell <logs>';
const { names, level = ['normal'], seed = 1, minutes = 60, with: who = ['clawd', 'chrome', 'bit', 'ares'], person = ['active'], lines, tell, trace, deaf } = readOptions(USAGE,
  { level: 'list', seed: 'seed', minutes: 'count', with: 'list', person: 'list', lines: 'flag', tell: 'flag', trace: 'flag', deaf: 'flag' }, process.argv.slice(2), { names: true });

if (tell) {
  const { tables } = await import('./lib/hour-tables.mjs');
  if (!names.length) refuse('--tell takes the files to read.', USAGE);
  const heard = names.flatMap(name => readFileSync(name, 'utf8').split('\n')).filter(line => line.includes('@hour {')).map(line => JSON.parse(line.slice(line.indexOf('@hour {') + 6)));
  if (!heard.length) refuse('Nothing was heard in there.', USAGE);
  console.log(tables(heard));
} else {
  const { hour, LEVELS, PERSONS } = await import('./lib/hour.mjs'), levels = level.includes('all') ? LEVELS : level;
  if (names.length) refuse(`${names.join(', ')}: what is that?`, USAGE);
  for (const [list, all] of [[levels, LEVELS], [person, PERSONS]]) for (const one of list) if (!all.includes(one)) refuse(`${one}: it takes ${all.join(', ')}.`, USAGE);
  const { tables, linesOf } = await import('./lib/hour-tables.mjs');
  for (const p of person) for (const l of levels) {
    const it = await hour({ who, level: l, seed, minutes, person: p, deaf });
    if (it.errors.length || it.on !== who.length) { process.exitCode = 1; console.error(`${it.errors.length} errors, ${it.on} of ${who.length} still there`, it.errors[0] ?? ''); }
    if (trace) { console.log(`${it.trace} after ${it.frames} frames and ${it.draws} random numbers`); continue; }
    if (deaf) continue;
    const told = linesOf(it.heard, { level: l, person: p, who, seed });
    if (lines) for (const one of told) console.log(`@hour ${JSON.stringify(one)}`); else console.log(tables(told));
  }
}
