// The run with many: what the built app needs with 1, 5, 20, 50 and all companions, and whether somebody at the
// computer would notice it. For each number the app is started anew; it lives for three minutes while nobody does
// anything and for one while the pointer moves about and a window is dragged around (steps.mjs), and lag.mjs turns
// what was noted into one table.
//
//   node desktop/tests/live/many.mjs --app <Companions.app | companions.exe> [--steps 1,5,20,50,all | weather] [--out <folder>] --take-the-screen
//   node desktop/tests/live/many.mjs --app <the later one> --against <the earlier one> [--from <their checkouts>] [--steps 5,20,50,all] [--note <text>] [--out <folder>] --take-the-screen
//
// With --steps weather: five of them all the time, and what it needs while it snows and while the snow lies, in turns with
// no weather (snow.mjs, snowcost.mjs). That takes an hour and a quarter. On a machine of GitHub's, and only there, it
// switches Windows' animations on meanwhile and saves a picture of the screen in the first turn with falling snow.
//
// With --against, another build of the app: both live with each number of companions in turns, earlier, later, later,
// earlier, and the report says what differs by more than what two turns of the same one differ by (pairs.mjs). About a
// quarter of an hour for each number. --from: the folders of the checkouts the apps were built from, with a comma
// between them, so that only companions take part that both know (without it, those of this checkout).
//
// The apps have to be built as for the live test (`--config tests/live/build.json`). About five minutes for each number
// and three before the first. The same number is always the same companions (cast.mjs mix()). The report, all numbers and
// what matters of each log go to --out.
//
// All that time it moves the pointer and its own window and takes the keyboard focus, so on a computer in use it only
// runs with --take-the-screen (a CI runner has CI=true). At GitHub: Actions > Long random runs, the kind many.
// Exit code 1 with a finding, or when it couldn't run to the end. No number of companions is too much for it yet, and no
// difference between two versions; what snow may cost has limits.
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { refuse } from '../../../tools/soak/options.mjs';
import { programOf, startApp } from './app.mjs';
import { allDesigns, knownIn, mix } from './cast.mjs';
import { cut } from './growth.mjs';
import * as lag from './lag.mjs';
import * as pairs from './pairs.mjs';
import { take } from './picture.mjs';
import { compositorNow } from './processes.mjs';
import { liveSnow, MANY } from './snow.mjs';
import * as snowcost from './snowcost.mjs';
import { countsOf, inWords, liveSteps, stepName, TURNS } from './steps.mjs';
import { begin, computer, end, lentOut, system } from './unattended.mjs';
import { openHelper } from './windows.mjs';

const usage = 'node desktop/tests/live/many.mjs --app <the built app> [--against <an earlier one>] [--from <checkouts>] [--steps 1,5,20,50,all | weather] [--note <text>] [--out <folder>] --take-the-screen';
const run = begin({ name: 'companions-many', usage, takes: { steps: 'list', against: 'path', from: 'list', note: 'text' },
  does: ({ steps, against }) => (steps?.[0] === 'weather' ? 'opens windows and takes the focus, for an hour and a quarter' : `moves the pointer and a window of its own and takes the focus, for about ${against ? 'a quarter of an hour' : 'five minutes'} for each number of companions`) });
const { steps: asked, against, from, note } = run.options, { program, tmp } = run, about = [...run.about, ...(note ? [note] : [])];
const snows = asked?.join() === 'weather';
if (snows && against) refuse('The snow is not measured with two versions: --against goes with numbers of companions.', usage);
let counts = [MANY], earlier = null, ids;
try {
  if (against) earlier = programOf(against);
  ids = from ? knownIn(from) : allDesigns().map(d => d.id);
  if (!snows) counts = countsOf(asked ?? [...(against ? [] : ['1']), '5', '20', '50', 'all'], ids.length);
} catch (e) { refuse(e.message, usage); }
// How it is played, judged and told, what each start of the app is called in what is written, and in words.
const listed = counts.join(', ').replace(/, (\d+)$/, ' and $1');
const { live, judge, report, nameOf, says, title } = snows
  ? { live: liveSnow, ...snowcost, nameOf: step => step.run, says: step => step.run, title: `The app with ${MANY} companions while it snows, on ${system}` }
  : against
    ? { live: given => liveSteps({ ...given, turns: TURNS }), ...pairs, nameOf: stepName, says: inWords, title: `Two versions of the app in turns, with ${listed} companions on ${system}` }
    : { live: liveSteps, ...lag, nameOf: stepName, says: inWords, title: `The app with ${listed} companions on ${system}` };

const folder = step => path.join(tmp, `with-${step}`), PICTURE = 'falling-snow.png';
let windows, ran = { desk: null, zero: null, steps: [], motion: null, picture: null, rates: [], broke: 'it never started' };
try {
  windows = await openHelper(tmp);
  const { width, height, scale, work } = await windows.screen();
  about.push(`A screen of ${width} x ${height} (scale ${scale})`, ...counts.filter(n => n <= 20).map(n => `The ${n}: ${mix(ids, n).join(', ')}`));
  for (const line of about) console.log(line);
  ran = await live({ ids, counts, windows, work, clock: { now: Date.now, sleep }, computer, compositor: compositorNow, tell: text => console.log(text),
    ...(snows && { lent: lentOut(), picture: system === 'Windows' ? () => take(path.join(run.out, PICTURE)) ?? PICTURE : null }),
    startApp: ({ step, version, ...how }) => startApp({ program: version === 'before' ? earlier : program, folder: folder(step), ...how }) });
} catch (e) { ran.broke = e.stack || String(e); } finally { await windows?.quit(); }

const judged = judge({ ...ran, system });
end(run, { title, broke: ran.broke, findings: judged.findings.map(f => `${says(f)}: ${f.what}`),
  text: report({ title, about, all: ids.length, ...judged, broke: ran.broke, system }),
  files: {
    'results.json': JSON.stringify({ system, about, who: Object.fromEntries(counts.map(n => [n, mix(ids, n)])), rates: ran.rates, broke: ran.broke, ...judged }, null, 1),
    ...Object.fromEntries(ran.steps.flatMap(({ entries, ...step }) => [
      [`with-${nameOf(step)}.json`, JSON.stringify(step)],
      [`with-${nameOf(step)}.log.jsonl`, cut(entries, judged.findings.filter(f => nameOf(f) === nameOf(step)), { keep: ['frames'] }).map(e => JSON.stringify(e) + '\n').join('')],
    ])),
    ...(ran.zero && { 'without.json': JSON.stringify(ran.zero) }),
  },
  outputs: Object.fromEntries(fs.readdirSync(tmp).filter(n => n.startsWith('with-')).map(n => [`${n}.output.txt`, path.join(tmp, n, 'output.txt')])) });
