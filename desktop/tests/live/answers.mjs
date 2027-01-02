// Measures the settings window before and after a change, on one computer: how long the companions on the screen stand still
// while it opens (opening.mjs), and how fast it answers a click on an entry of its companion list (answering.mjs says what is
// clicked, answers-page.js what counts as answered). Not a check: it fails only when something didn't come about at all. At
// GitHub: Actions > Long random runs, the kind settings.
//
//   node desktop/tests/live/answers.mjs --into <checkout>
//   node desktop/tests/live/answers.mjs --before <app> --after <app> [--rounds 4] [--out <folder>] [--note <text>] --take-the-screen
//
// Each state is a checkout of its own (`git worktree add`). --into puts the page's measuring script into its settings
// window, so the app itself has nothing for it; never into this checkout. Then it is built as the live test's
// app is (`--config tests/live/build.json`), and the second line measures both, by turns. That opens the settings
// window in front, about half an hour long, so on a computer in use it runs only with --take-the-screen (a CI runner
// has CI=true).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { freshFolder } from '../../../tools/lib/out-folder.mjs';
import { measure, STATES, table } from './answering.mjs';
import { programOf, startApp } from './app.mjs';
import { allDesigns, mix, smallOf, writeSkin } from './cast.mjs';
import { findingsOf, measureOpening, openingTable } from './opening.mjs';

const PAGE = 'answers-page.js', HERE = path.resolve(import.meta.dirname, '../../..');
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const stop = why => { console.error(why); process.exit(2); };

if (arg('--into')) {
  const root = fs.realpathSync(arg('--into')), app = path.join(root, 'desktop/app'), page = path.join(app, 'settings.html');
  if (root === fs.realpathSync(HERE)) stop('Not into this checkout: the script would be in the app people install. Give a checkout made for it (git worktree add).');
  const html = fs.readFileSync(page, 'utf8'), tag = `<script src="${PAGE}"></script>\n  `, first = html.indexOf('<script ');
  if (first < 0) stop(`${page} has no script`);
  if (!html.includes(tag)) fs.writeFileSync(page, html.slice(0, first) + tag + html.slice(first));
  fs.copyFileSync(path.join(import.meta.dirname, PAGE), path.join(app, PAGE));
  console.log(`${page} measures now.`);
  process.exit(0);
}

if (!STATES.every(state => arg(`--${state}`))) stop('Usage: node desktop/tests/live/answers.mjs --before <the built app> --after <the built app> [--rounds 4] [--out <folder>] --take-the-screen');
if (!process.env.CI && !process.argv.includes('--take-the-screen')) stop('This opens the settings window in front again and again for about half an hour. Add --take-the-screen to run it on this computer.');
const rounds = Number(arg('--rounds') ?? 4);
if (!Number.isInteger(rounds) || rounds < 2 || rounds % 2) stop('--rounds is an even number, so that each state goes first equally often');
let programs, out;
try {
  programs = Object.fromEntries(STATES.map(state => [state, programOf(arg(`--${state}`))]));
  out = freshFolder(arg('--out') || path.join(os.tmpdir(), 'companions-answers'));
} catch (e) { stop(e.message); }

const system = process.platform === 'darwin' ? 'macOS' : 'Windows', skin = await writeSkin(out), { id, name } = smallOf(allDesigns());
const about = [`${system} ${os.release()}, ${os.cpus().length} cores (${os.cpus()[0]?.model.trim()}), ${rounds} rounds`, ...(arg('--note') ? [arg('--note')] : [])];
// Measures one of the two with apps in folders of its own, as far as it gets: { found, notes, broke }.
async function measured(name, doing, says, notes) {
  const its = { found: [], notes: [...about, ...notes], broke: null };
  try {
    await doing({ rounds, clock: { now: Date.now, sleep }, note: text => its.notes.push(text),
      startApp(state, options) {
        const folder = path.join(out, name, state);
        fs.mkdirSync(folder, { recursive: true });
        return startApp({ program: programs[state], folder, ...options });
      },
      tell(one) { its.found.push(one); console.log(`round ${one.round}, ${one.state}, ${says(one)}`); } });
  } catch (e) {
    its.broke = e.message;
    its.notes.push(`**Not measured to the end:** ${e.message}`);
    console.error(process.env.GITHUB_ACTIONS ? `::error title=Not measured to the end on ${system}::${e.message.replaceAll('\n', ' ')}` : e.message);
  }
  return its;
}
// (First how it opens: what the system loads for the very first time then is part of that.)
const ids = mix(allDesigns().map(d => d.id), 5);
const opening = await measured('opening', given => measureOpening({ ...given, ids }),
  one => `the longest gap between two frames: ${one.calm} ms while nothing opens, ${one.first} ms while the window opens, ${one.second} ms while it opens again, ${one.busy} ms while its page works`,
  [`On the screen, all of them awake: ${ids.join(', ')}.`]);
const answering = await measured('answering', given => measure({ ...given, skin, small: { id, name } }),
  one => `${one.page} page, opening ${one.opening}: ${one.ms} ms (drawn after ${one.drawn} ms)`,
  ['From the click until the page is there with its name and picture, has been drawn, and nothing holds the window up any more.']);
for (const what of findingsOf(opening.found)) console.log(process.env.GITHUB_ACTIONS ? `::warning title=The companions stand still on ${system}::${what}` : what);
const broke = opening.broke ?? answering.broke;
const report = [openingTable(opening.found, { title: `Whether the companions stand still while the settings window opens on ${system}`, notes: opening.notes }),
  table(answering.found, { title: `How fast the settings window answers on ${system}`, names: { big: skin.name, small: name }, notes: answering.notes })].join('\n');
fs.writeFileSync(path.join(out, 'report.md'), report);
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ system, opening, answering }, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n');
console.log(`\n${report}\n${out}`);
process.exitCode = broke ? 1 : 0;
