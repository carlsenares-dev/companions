// The long run: the built app over hours. Does it stay as small, as quick and as lively as in its first minutes? It
// lives through a person's day in quick motion (day.mjs), once a minute its memory and its processor time are read, and
// at the end growth.mjs says whether anything grew, got stuck or went missing.
//
//   node desktop/tests/live/long.mjs --app <Companions.app | companions.exe> [--for <minutes>] [--seed <number>] [--weather] [--out <folder>] --take-the-screen
//
// The app has to be built as for the live test (`--config tests/live/build.json`). --for: 120 minutes unless said
// otherwise, in rounds of ten; under 50 there is too little to compare, and only the rest is looked at. The same --seed
// (1) plays the same day. --weather: it snows again and again. The report, all numbers and what matters of the log go to --out.
//
// All that time it opens and closes windows and takes the keyboard focus, so on a computer in use it only runs with
// --take-the-screen (a CI runner has CI=true). At GitHub: Actions > Long random runs, the kind app.
// Exit code 1 with a finding, or when it couldn't run to the end.
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { startApp } from './app.mjs';
import { allDesigns } from './cast.mjs';
import { dayOf, liveDay, ROUND, SETTINGS, SNOWY } from './day.mjs';
import { cut, judge, report } from './growth.mjs';
import { begin, computer, end, system } from './unattended.mjs';
import { openHelper } from './windows.mjs';

const MINUTES = 120;
const run = begin({ name: 'companions-long', takes: { for: 'count', seed: 'seed', weather: 'flag' },
  usage: 'node desktop/tests/live/long.mjs --app <the built app> [--for <minutes>] [--seed <number>] [--weather] [--out <folder>] --take-the-screen',
  does: ({ for: minutes = MINUTES }) => `opens and closes windows and takes the focus for ${minutes} minutes` });
const { options: { seed = 1, weather = false }, program, tmp } = run, about = [...run.about, `Seed ${seed}`, ...(weather ? ['It snows again and again'] : [])], rounds = Math.max(1, Math.floor((run.options.for ?? MINUTES) * 60000 / ROUND)), minutes = rounds * ROUND / 60000;

let windows, day, ran = { samples: [], stretches: [], expected: [], problems: [], entries: [], text: { window: null, scrolled: [] }, rates: [], broke: 'it never started' };
try {
  windows = await openHelper(tmp);
  const { width, height, scale, work } = await windows.screen();
  day = dayOf({ seed, rounds, designs: allDesigns(), work });
  about.push(`A screen of ${width} x ${height} (scale ${scale}); ${day.cast.regulars.join(', ')}, and now and then ${day.cast.visitors.join(' and ')}`);
  for (const line of about) console.log(line);
  computer();
  ran = await liveDay({ day, windows, settings: weather ? SNOWY : SETTINGS, clock: { now: Date.now, sleep }, computer, tell: text => console.log(text),
    startApp: how => startApp({ program, folder: tmp, ...how }) });
} catch (e) { ran.broke = e.stack || String(e); } finally { await windows?.quit(); }

const judged = judge({ ...ran, regulars: day?.cast.regulars ?? [], system });
end(run, { title: `The app over hours on ${system}`, broke: ran.broke, findings: judged.findings.map(f => f.what),
  text: report({ title: `The app over ${minutes} minutes on ${system}`, about, ...judged, broke: ran.broke }),
  files: {
    'results.json': JSON.stringify({ system, about, seed, minutes, broke: ran.broke, ...judged, rates: ran.rates, stretches: ran.stretches, samples: ran.samples, day }, null, 1),
    'log.jsonl': cut(ran.entries, judged.findings, { shown: judged.rounds.flatMap(r => r.shown) }).map(e => JSON.stringify(e) + '\n').join(''),
  },
  outputs: { 'output.txt': path.join(tmp, 'output.txt') } });
