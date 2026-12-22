// The run with many: what the built app needs with 1, 5, 20, 50 and all companions, and whether somebody at the
// computer would notice it. For each number the app is started anew; it lives for three minutes while nobody does
// anything and for one while the pointer moves about and a window is dragged around (steps.mjs), and lag.mjs turns
// what was noted into one table.
//
//   node desktop/tests/live/many.mjs --app <Companions.app | companions.exe> [--steps 1,5,20,50,all] [--out <folder>] --take-the-screen
//
// The app has to be built as for the live test (`--config tests/live/build.json`). About five minutes for each number
// and three before the first. The same number is always the same companions (cast.mjs mix()). The report, all numbers and
// what matters of each log go to --out.
//
// All that time it moves the pointer and its own window and takes the keyboard focus, so on a computer in use it only
// runs with --take-the-screen (a CI runner has CI=true). At GitHub: Actions > Long random runs, the kind many.
// Exit code 1 with a finding, or when it couldn't run to the end. No number is too much for it yet.
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { refuse } from '../../../tools/soak/options.mjs';
import { startApp } from './app.mjs';
import { allDesigns, mix } from './cast.mjs';
import { cut } from './growth.mjs';
import { judge, report } from './lag.mjs';
import { compositorNow } from './processes.mjs';
import { countsOf, liveSteps } from './steps.mjs';
import { begin, computer, end, system } from './unattended.mjs';
import { openHelper } from './windows.mjs';

const usage = 'node desktop/tests/live/many.mjs --app <the built app> [--steps 1,5,20,50,all] [--out <folder>] --take-the-screen';
const run = begin({ name: 'companions-many', usage, takes: { steps: 'list' },
  does: () => 'moves the pointer and a window of its own and takes the focus, for about five minutes for each number of companions' });
const { program, tmp } = run, about = [run.computer], ids = allDesigns().map(d => d.id);
let counts;
try { counts = countsOf(run.options.steps ?? ['1', '5', '20', '50', 'all'], ids.length); } catch (e) { refuse(e.message, usage); }

const folder = step => path.join(tmp, `with-${step}`);
let windows, ran = { desk: null, zero: null, steps: [], broke: 'it never started' };
try {
  windows = await openHelper(tmp);
  const { width, height, scale, work } = await windows.screen();
  about.push(`A screen of ${width} x ${height} (scale ${scale})`, ...counts.filter(n => n <= 20).map(n => `The ${n}: ${mix(ids, n).join(', ')}`));
  for (const line of about) console.log(line);
  ran = await liveSteps({ ids, counts, windows, work, clock: { now: Date.now, sleep }, computer, compositor: compositorNow, tell: text => console.log(text),
    startApp: ({ step, ...how }) => startApp({ program, folder: folder(step), ...how }) });
} catch (e) { ran.broke = e.stack || String(e); } finally { await windows?.quit(); }

const judged = judge({ ...ran, system }), title = `The app with ${counts.join(', ').replace(/, (\d+)$/, ' and $1')} companions on ${system}`;
end(run, { title, broke: ran.broke, findings: judged.findings.map(f => `with ${f.count}: ${f.what}`),
  text: report({ title, about, all: ids.length, ...judged, broke: ran.broke, system }),
  files: {
    'results.json': JSON.stringify({ system, about, who: Object.fromEntries(counts.map(n => [n, mix(ids, n)])), broke: ran.broke, ...judged }, null, 1),
    ...Object.fromEntries(ran.steps.flatMap(({ entries, ...step }) => [
      [`with-${step.count}.json`, JSON.stringify(step)],
      [`with-${step.count}.log.jsonl`, cut(entries, judged.findings.filter(f => f.count === step.count)).map(e => JSON.stringify(e) + '\n').join('')],
    ])),
    'without.json': JSON.stringify(ran.zero),
  },
  outputs: Object.fromEntries(counts.map(n => [`with-${n}.output.txt`, path.join(folder(n), 'output.txt')])) });
