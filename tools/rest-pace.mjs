#!/usr/bin/env node
// How often the desktop app draws while companions rest, and how much of that shows anything new: each companion alone on
// a pretend screen, asleep and then awake without doing anything of its own, a minute each, and some together.
//   node tools/rest-pace.mjs                  everybody (three to four minutes)
//   node tools/rest-pace.mjs bit,hades        only these
//   node tools/rest-pace.mjs --check          whether what companions have with them changes no more often than it says (or --check <ids>)
//   node tools/rest-pace.mjs --together bit,sloth,origami,ferris,hades      only them on one screen: all asleep, all awake, one awake
// The columns: the frames of that minute, how many of them showed anything new, the levels they were drawn at and why
// (desktop/app/pacing.js), and how what is on screen really changes when it's drawn 30 times a second: how often, the
// shortest time between two changes, and in a fifth of a second at most how many steps, squares of its drawing and shades.
import { everyone, design, overlooked, watch } from './lib/rest-watch.mjs';

const SECONDS = 60, STEADY = 30;
const args = process.argv.slice(2), mode = args[0]?.startsWith('--') ? args.shift() : null, together = mode === '--together', ids = args[0]?.split(',') ?? everyone;
for (const id of ids) if (!everyone.includes(id)) { console.error(`No companion called ${id}.\nUsage: node tools/rest-pace.mjs [--together | --check] [<id>,<id>...]`); process.exit(2); }
const designs = Object.fromEntries(ids.map(id => [id, design(id)]));

const count = (list, keyOf) => { const out = new Map(); for (const one of list) for (const key of [keyOf(one)].flat()) out.set(key, (out.get(key) ?? 0) + 1); return [...out].sort((a, b) => b[1] - a[1]); };
const told = pairs => pairs.map(([key, n]) => `${key} ${n}`).join(', ') || '-';
const nameOf = part => part.kind ?? part;

// How much of it showed anything new, and anything besides z's a little further up.
function drawn(frames) {
  return { frames: frames.length, changed: frames.filter(f => f.parts.size).length, besides: frames.filter(f => [...f.parts.keys()].some(part => part !== 'z')).length,
    levels: count(frames, f => f.level), reasons: count(frames.filter(f => f.why), f => f.why), raising: [...new Set(frames.filter(f => f.why === 'props').flatMap(f => f.props.map(nameOf)))] };
}
// How each thing on screen changes. (Squares of its drawing: SIZE screen pixels. Shades: of 255.)
const SIZE = 5, WINDOW = STEADY / 5;
function ways(frames) {
  const parts = new Map();
  frames.forEach((f, i) => { for (const [part, change] of f.parts) { const name = nameOf(part); if (!parts.has(name)) parts.set(name, []); parts.get(name).push({ i, ...change }); } });
  for (const f of frames) for (const p of f.props) if (!parts.has(nameOf(p))) parts.set(nameOf(p), []);
  return [...parts].map(([name, list]) => {
    let moved = 0, faded = 0, shapes = 0, soonest = Infinity;
    list.forEach((one, k) => {
      if (k) soonest = Math.min(soonest, one.i - list[k - 1].i);
      let m = 0, d = 0, s = 0;
      for (let j = k; j >= 0 && one.i - list[j].i < WINDOW; j--) { m += list[j].moved; d += list[j].faded; s += list[j].shape ? 1 : 0; }
      moved = Math.max(moved, m); faded = Math.max(faded, d); shapes = Math.max(shapes, s);
    });
    return { name, times: list.length, shapes, soonest: soonest * 1000 / STEADY, moved: moved / SIZE, faded };
  }).sort((a, b) => b.times - a.times);
}
const howTold = ({ name, times, shapes, soonest, moved, faded }) => (times ? `${name} ${times} times (${[soonest < Infinity && `${Math.round(soonest)} ms`, shapes && `${shapes} steps`, moved && `${moved.toFixed(1)} squares`, faded && `${Math.round(faded)}/255`].filter(Boolean).join(', ')})` : `${name} never`);

async function measure(how) {
  const paced = await watch({ designs, seconds: SECONDS, ...how }), steady = await watch({ designs, seconds: SECONDS, steady: true, ...how });
  for (const e of [...paced.errors, ...steady.errors]) console.error(e);
  return { ...drawn(paced.frames), rests: paced.rest, ways: ways(steady.frames) };
}
const row = (name, m) => `| ${name} | ${m.frames} | ${m.besides} | ${m.changed - m.besides} | ${told(m.levels)} | ${told(m.reasons)} | ${m.raising.join(', ') || '-'} | ${m.ways.map(howTold).join('; ')} |`;
const HEAD = '| Who | Frames | showed something new | only the z’s moved | Levels | Why faster than still | Things that asked for it | How it changes, seen 30 times a second |\n|---|---|---|---|---|---|---|---|';
const sum = rows => { const all = key => rows.reduce((n, [, m]) => n + m[key], 0); const share = key => `${all(key)} (${Math.round(100 * all(key) / (all('frames') || 1))} %)`;
  return `Of ${all('frames')} frames (${(all('frames') / rows.length / SECONDS).toFixed(1)} a second) ${share('changed')} showed another picture than the one before, ${share('besides')} without counting the z's.`; };

function table(title, rows) {
  console.log(`\n## ${title}\n\n${sum(rows)}\n\n${HEAD}`);
  for (const [name, m] of [...rows].sort((a, b) => (b[1].frames - b[1].besides) - (a[1].frames - a[1].besides))) console.log(row(name, m));
}

if (mode === '--check') {
  let bad = 0;
  for (const id of ids) {
    const { missed, errors } = await overlooked(designs[id]);
    for (const e of errors) console.error(e);
    for (const [kind, list] of missed) { bad++; console.log(`${id}: ${kind} changed ${list.length} times more than it says (first ${Math.round(list[0].t)} ms, ${list[0].level})`); }
  }
  console.log(bad ? `${bad} say less than they show.` : `What ${ids.length} companions have with them changes no more often than it says.`);
  process.exitCode = bad ? 1 : 0;
} else if (together) {
  const rows = [['all asleep', { asleep: ids }], ['all awake at rest', { awake: ids }], ...ids.map(id => [`${id} awake, the others asleep`, { awake: [id], asleep: ids.filter(o => o !== id) }])];
  const measured = [];
  for (const [name, how] of rows) measured.push([name, await measure(how)]);
  table(`${ids.join(', ')} on one screen`, measured);
} else {
  const asleep = [], awake = [];
  for (const id of ids) {
    asleep.push([`${id} (${designs[id].moves?.sleep ?? 'as usual'})`, await measure({ asleep: [id] })]);
    awake.push([id, await measure({ awake: [id] })]);
    process.stderr.write(`${id}\n`);
  }
  table('Asleep', asleep);
  table('Awake at rest', awake);
}
