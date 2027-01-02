// What a run of figures.mjs owns on a computer that somebody uses: the app it started, the helper that watches the computer and a temporary folder. Nothing
// else is ever ended or deleted, and these surely are: at its end, and by the next run when this one was killed or the computer went off. For that each run
// keeps a record in its folder: { tool, run: the folder's own name, by, app }, those two { pid, started, program } as the system itself tells them
// (processes.mjs instancesNow()). While an app is being started its record has only nulls: of such a one nobody knows which it is, so it is never ended.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { Told } from './figures-table.mjs';
import { instanceNow, instancesNow, isCompanions } from './processes.mjs';

export const TOOL = 'companions-figures', NOTE = 'running.json';
const GONE_IN = 5000, LEFT_IN = 15000, UNKNOWN = { pid: null, started: null, program: null };
// (Windows makes no difference between large and small letters.)
const sameFile = (a, b) => a === b || (/^[a-z]:\\/i.test(a) && a.toLowerCase() === b?.toLowerCase());
const sameOne = (a, b) => Boolean(a && b) && a.started !== null && a.pid === b.pid && a.started === b.started;

// A file is there whole or not at all. (One that lies where it is written first goes, if that is a link then only the link.)
export function writeWhole(file, text) {
  const first = `${file}.tmp`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.rmSync(first, { force: true });
  try { fs.writeFileSync(first, text, { flag: 'wx' }); } catch (e) { fs.rmSync(first, { force: true }); throw e; }   // (the drive is full)
  fs.renameSync(first, file);
}

// ---------- the app ----------
// From which commit it was built: what was named, or what the build wrote beside it about this very program (`sha256`). Null when neither says so in a commit's digits:
// whatever else stands there is told nowhere.
export function commitOf(named, built, sha256) {
  const commit = named ?? (built?.sha256 === sha256 ? built.commit : null);
  return typeof commit === 'string' && /^[0-9a-f]{7,40}$/.test(commit) ? commit : null;
}
// Whether a program that lies alone is one built for tests, which has settings and a web view profile of its own. (A macOS bundle says so in its Info.plist: app.mjs programOf().)
const { identifier: OF_TESTS } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'build.json'), 'utf8'));
export const isForTests = (program, bytes) => /\.app[\\/]/.test(program) || bytes.includes(OF_TESTS);

// ---------- the folder ----------
// The record in the folder of an earlier run, or null when nothing proves that the folder is one: it is a link, or its record is somebody else's, can't be read
// or doesn't say whose run it is (that one may still go on).
const isOne = one => Number.isInteger(one?.pid) && one.started !== null && one.started !== undefined && typeof one.program === 'string';
export function recordIn(folder) {
  try {
    if (!fs.lstatSync(folder).isDirectory() || !fs.lstatSync(path.join(folder, NOTE)).isFile()) return null;
    const record = JSON.parse(fs.readFileSync(path.join(folder, NOTE), 'utf8'));
    return record?.tool === TOOL && record.run === path.basename(folder) && isOne(record.by) ? record : null;
  } catch { return null; }
}
// Deletes such a folder, its record last: whatever could not be deleted is found again by the next run. `lives`: its app still does, so the record stays in
// any case. Says whether all of it is gone.
export function deleteRun(folder, { lives = false } = {}) {
  const others = () => fs.readdirSync(folder).filter(name => name !== NOTE);
  try {
    for (const name of others()) try { fs.rmSync(path.join(folder, name), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* somebody still has it open */ }
    if (lives || others().length) return false;
    fs.rmSync(path.join(folder, NOTE), { force: true });
    fs.rmdirSync(folder);
    return true;
  } catch { return false; }
}

// ---------- what an earlier run left behind ----------
// Of the records of earlier runs and every process there is now (instancesNow()):
//   busy     another such run goes on
//   end      the test apps that were left behind: the same number, started at the very same time, from the same file
export function leftBehind(records, instances) {
  const now = one => instances.find(p => sameOne(one, p));
  return { busy: records.some(r => now(r.by)), end: records.filter(r => !now(r.by)).flatMap(r => { const p = now(r.app); return p && isCompanions(p.name) && sameFile(p.name, r.app.program) ? [p] : []; }) };
}
// Ends that one. The system is asked again right before, as its number may belong to somebody else by now. Says whether it is gone.
export async function endLeft(one, { look = instanceNow, kill = pid => process.kill(pid, 'SIGKILL') } = {}) {
  const same = async () => { const now = await look(one.pid); return sameOne(one, now) && sameFile(now.name, one.name); };
  if (!await same()) return true;
  try { kill(one.pid); } catch { /* it has gone by itself */ }
  for (const end = Date.now() + GONE_IN; await same();) { if (Date.now() > end) return false; await sleep(100); }
  return true;
}
// Ends and deletes what earlier runs left in the folder `among`, `own` is this one's. Returns { busy, others: how many other Companions run: somebody's own, which
// nothing here ever ends }.
export async function clearUp({ own, among = os.tmpdir(), processes = instancesNow, tell = () => {}, ...how }) {
  const folders = fs.readdirSync(among).filter(name => name.startsWith(`${TOOL}-run-`) && name !== path.basename(own)).map(name => path.join(among, name)), runs = folders.map(folder => ({ folder, record: recordIn(folder) })).filter(r => r.record);
  const instances = processes();   // (after the records: a run that has just begun has its record, and so is among these, too)
  const { busy, end } = leftBehind(runs.map(r => r.record), instances), gone = [];
  if (busy) return { busy, others: 0 };
  for (const one of end) if (await endLeft(one, how)) gone.push(one);
  const others = instances.filter(p => isCompanions(p.name) && !gone.includes(p));
  // (Of an app nobody knows, or that is still there, the record stays as long as any runs.)
  for (const { folder, record: { app } } of runs) if (!others.length || !app || (app.started !== null && !others.some(p => sameOne(app, p)))) deleteRun(folder);
  const stay = folders.filter(folder => fs.existsSync(folder)).length;
  if (stay) tell(`· ${stay === 1 ? 'A folder' : `${stay} folders`} named ${TOOL}-run-… in the temporary folder ${stay === 1 ? 'stays: nothing proves that it is' : 'stay: nothing proves that they are'} this program's, or something still uses it.`);
  return { busy, others: others.length };
}

// ---------- this run ----------
// startApp(how): app.mjs startApp() for the program that is measured; exit(code) ends this process; `within`: how long leave() may take. The folder and the helper come later, with begin() and
// helper(): unattended.mjs begin() makes the folder, and wants leave() and clear() before.
export function ownRun({ startApp, look = instanceNow, exit = code => process.exit(code), within = LEFT_IN }) {
  let folder = null, by = null, app = null, windows = null, leaving = null, starts = 0;
  const note = one => writeWhole(path.join(folder, NOTE), JSON.stringify({ tool: TOOL, run: path.basename(folder), by, app: one }));
  const recorded = ({ pid, started, name }) => ({ pid, started, program: name });
  // What the web views keep is in the run's folder, the same for all its starts, and goes with it. What else this computer's own variables want of WebView2 doesn't
  // count: a profile of somebody's, another browser. (Windows leaves all of these aside for whoever runs as administrator; then it is the profile of the test app.)
  const webViews = () => ({ ...Object.fromEntries(Object.keys(process.env).filter(name => /^WEBVIEW2_/i.test(name)).map(name => [name, undefined])), WEBVIEW2_USER_DATA_FOLDER: path.join(folder, 'profile') });
  return {
    // `self`: this process, of instancesNow().
    begin(at, self) { folder = at; by = self ? recorded(self) : UNKNOWN; note(null); },
    // (windows.mjs openHelper())
    helper(opened) { windows = opened; },
    // Each start has a folder of its own, and the one of the start before goes.
    start(how) {
      if (leaving) throw new Told('nothing is started any more, as this run is being ended');
      fs.rmSync(path.join(folder, `start-${starts}`), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      note(UNKNOWN);
      const own = app = startApp({ folder: path.join(folder, `start-${++starts}`), ...how, env: { ...how.env, ...webViews() } });
      own.recorded = look(own.pid).then(one => { if (one && app === own && !own.exit) note(recorded(one)); });
      return own;
    },
    isLeaving: () => leaving !== null,
    // Ends the app and then the helper, waits until both are really gone, as what they have open can't be deleted, and then ends this process. Once only, whatever
    // else goes wrong or is asked for meanwhile.
    leave(code) {
      leaving ??= (async () => {
        const most = setTimeout(() => exit(code), within);
        for (const end of [() => app?.end(), () => windows?.quit()]) try { await end(); } catch { /* the folder's record stays then */ }
        clearTimeout(most);
        exit(code);
      })();
      return leaving;
    },
    clear: at => deleteRun(at, { lives: app !== null && !app.exit }),
  };
}
