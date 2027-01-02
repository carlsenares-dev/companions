// The processes of a running app and what each of them uses: its own and those of its web views. The live test wants
// their processor time (app.mjs) and whether a closed window's goes (checks.mjs), the long run also their memory over
// hours (long.mjs). What the system says is asked for at the end of this file; what is made of it is above that, and has
// tests without an app (tests/live-long.test.mjs).
//
// Each one: { pid, key, kind, seconds, exact, memory, resident, handles }, on Windows also cycles
//   key       tells it from a later one with the same number
//   kind      app, browser (WebView2's own), page, gpu, network, utility, crash handler
//   seconds   of processor time since it started
//   exact     the one to compare by, or null where it isn't known. On macOS it is `seconds`. Windows counts those in ticks
//             of 1/64 s, for whoever works just when one comes, so it can miss much of what a page does that works for a
//             millisecond or two 30 times a second. There it is made of the cycles, by byRates()
//   cycles    of the processor since it started, only on Windows and only `closely`, else null
//   memory    bytes that are its own, wherever they are now. macOS: its physical footprint, what Activity Monitor calls
//             Memory; Windows: its private bytes. Both count what the system has compressed or written to the disk. The
//             memory that is resident doesn't: a page at rest for a while had 11 MB of it and a footprint of 121 MB, so
//             a system that is short of memory would hide any growth.
//   resident  bytes of it in memory now (the tables in desktop/README.md)
//   handles   Windows only
//   set       only on Windows and in a reading (below): bytes of its private working set, what Task Manager calls Memory
//   parts     only on macOS, `closely` and of a page: what its memory is used for, in macOS' own names, { "WebKit malloc": bytes, ... },
//             the largest first. ("WebKit malloc" is what the page's scripts made and what WebKit keeps itself, "JS JIT generated code"
//             the compiled scripts, "Owned physical footprint (unmapped) (graphics)" canvases.) What is less than a tenth of a MB is left out
//
// The system's own compositor (compositorNow) puts all windows together into one picture: WindowServer on macOS, dwm.exe
// on Windows. What a transparent window over the whole screen costs is often its work and in none of the app's processes.
// It works for every program, so it is a kind of its own, never among the app's.
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { median } from './answering.mjs';

// ---------- macOS ----------
// ps' [days-]hours:minutes:seconds as seconds.
export function seconds(time) {
  const [clock, days = 0] = time.split('-').reverse();
  return Number(days) * 86400 + clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
}
// `ps -axo pid=,rss=,time=,comm=`: [{ pid, resident, seconds, name }]. With `lstart=` after the number, in English, each also has
// when it was `started`, in ms, to the second.
export const readPs = text => text.split('\n').map(line => line.trim().match(/^(\d+)\s+(?:(\w{3} \w{3} [ \d]\d [\d:]{8} \d{4})\s+)?(\d+)\s+(\S+)\s+(.*)$/)).filter(Boolean)
  .map(([, pid, started, rss, time, name]) => ({ pid: Number(pid), resident: Number(rss) * 1024, seconds: seconds(time), name, ...(started && { started: Date.parse(started) }) }));

const WEBKIT = { WebContent: 'page', GPU: 'gpu', Networking: 'network' };
const webKitKind = name => { const part = name.match(/com\.apple\.WebKit\.(\w+)/)?.[1]; return part && (WEBKIT[part] ?? part); };
// The web views' processes in what `launchctl print pid/<app>` says: Map(pid → kind). macOS starts them itself, so by
// their parent they are nobody's; but they are services of the app they work for, listed there with their numbers.
export const readServices = text => new Map([...text.matchAll(/^\s*(\d+)\s+\S+\s+(com\.apple\.WebKit\.\S+)/gm)]
  .filter(([, pid]) => Number(pid) > 0).map(([, pid, name]) => [Number(pid), webKitKind(name)]));
// `footprint --json`: Map(pid → bytes).
export const readFootprints = json => new Map(json.processes.map(p => [p.pid, p.auxiliary?.phys_footprint ?? p.footprint]));
// What it says each one's memory is used for: Map(pid → parts). (What counts is "dirty", which has what is compressed in it.)
const SMALL = 1e5;
export const readParts = json => new Map(json.processes.map(p => [p.pid,
  Object.fromEntries(Object.entries(p.categories ?? {}).map(([name, { dirty = 0 }]) => [name, dirty]).filter(([, bytes]) => bytes >= SMALL).sort((a, b) => b[1] - a[1]))]));

// `before`: the numbers of the web views' processes that were there before the app. Only where the system doesn't say
// whose they are, all others count as the app's.
export function onMac(app, { ps, services, footprints = new Map(), before = new Set() }) {
  const mine = p => (p.pid === app ? 'app' : services.size ? services.get(p.pid) : !before.has(p.pid) && webKitKind(p.name));
  return ps.flatMap(p => {
    const kind = mine(p);
    return kind ? [{ pid: p.pid, key: `${p.pid} ${p.started ?? kind}`, kind, seconds: p.seconds, exact: p.seconds, memory: footprints.get(p.pid) ?? null, resident: p.resident, handles: null }] : [];
  });
}

// The compositor in ps' list, or null. Only root is told its footprint, so there is no `memory` but what is resident.
export function compositorOnMac(ps) {
  const p = ps.find(p => p.name.endsWith('/WindowServer'));
  return p ? { pid: p.pid, key: `${p.pid} ${p.started ?? 'compositor'}`, kind: 'compositor', seconds: p.seconds, exact: p.seconds, memory: null, resident: p.resident, handles: null } : null;
}

// ---------- Windows ----------
const WEBVIEW2 = { renderer: 'page', 'gpu-process': 'gpu', 'crashpad-handler': 'crash handler' };
// The app's own process and all its descendants, from QUERY's list. A parent's number may have been given to another
// process since, which is then younger than the child.
export function onWindows(app, list) {
  const family = new Map(list.filter(p => p.ProcessId === app).map(p => [app, p]));
  for (let grown = true; grown;) {
    grown = false;
    for (const p of list) {
      const parent = family.get(p.ParentProcessId);
      if (!parent || family.has(p.ProcessId) || p.Started < parent.Started) continue;
      family.set(p.ProcessId, p);
      grown = true;
    }
  }
  return [...family.values()].map(p => numbersOf(p, p.ProcessId === app ? 'app' : p.Type ? WEBVIEW2[p.Type] ?? p.Type : p.Name === 'msedgewebview2.exe' ? 'browser' : p.Name));
}
const numbersOf = (p, kind) => ({ pid: p.ProcessId, key: `${p.ProcessId} ${p.Started}`, kind, seconds: (Number(p.KernelModeTime) + Number(p.UserModeTime)) / 1e7,
  exact: null, cycles: p.Cycles ?? null, memory: Number(p.PrivatePageCount), resident: Number(p.WorkingSetSize), handles: p.HandleCount, ...(p.PrivateWorkingSet != null && { set: p.PrivateWorkingSet }) });
// The compositor of the desktop that the process `self` is on (each session has its own), or null: also when Windows
// lists it without saying what it uses.
export function compositorOnWindows(self, list) {
  const session = list.find(p => p.ProcessId === self)?.SessionId, p = list.find(p => p.Name === 'dwm.exe' && p.SessionId === session);
  return p && p.KernelModeTime != null && p.UserModeTime != null ? numbersOf(p, 'compositor') : null;
}

// ---------- cycles as time ----------
// How many cycles the processor counts in a second is measured: what the registry says of it is one number for good, and
// a processor runs faster or slower than that. (windows.cs keeps a thread at work and notes its cycles.)

// [[ms, cycles]] of short pieces of work: { hz }, or { why } that can't be told. Whoever gets in between takes time from a
// piece and never adds cycles to it, so the better half of them counts, and only when those agree.
const LEAST = 10, AGREE = 1.1, millions = hz => Math.round(hz / 1e6).toLocaleString('en');
export function rateOf(pieces) {
  const all = pieces.filter(([ms, cycles]) => ms > 0 && cycles > 0).map(([ms, cycles]) => cycles / ms * 1000).sort((a, b) => a - b);
  if (all.length < LEAST) return { why: 'Windows counted no cycles of a thread that was at work' };
  const better = all.slice(Math.floor(all.length / 2));
  if (better.at(-1) > AGREE * better[0]) return { why: `for the same work the processor counted from ${millions(better[0])} to ${millions(better.at(-1))} million cycles a second` };
  return { hz: median(better) };
}
// The rate at a time, of those measured in a run ([{ at, hz } or { at, why }], in order): between the one before it and
// the one after, or null. (The same for all of that time, so that what is used from one sample to the next is right.)
export function rateAt(rates, t) {
  const known = [rates.findLast(r => r.at <= t), rates.find(r => r.at > t)].map(r => r?.hz).filter(Boolean);
  return known.length ? known.reduce((all, hz) => all + hz, 0) / known.length : null;
}
// Gives the processes of each sample ([{ at, processes }]) their `exact` time, where only their cycles are known.
export function byRates(samples, rates) {
  for (const { at, processes } of samples) for (const p of processes) if ('cycles' in p) p.exact = p.cycles === null || !rateAt(rates, at) ? null : p.cycles / rateAt(rates, at);
}
// What a report says of them, or null where nothing is counted in cycles (`registry` is what that says, in MHz).
export function aboutRates(rates) {
  if (!rates.length) return null;
  const known = rates.map(r => r.hz).filter(Boolean), [least, most] = [Math.min(...known), Math.max(...known)], { registry } = rates[0];
  const says = `the registry says ${registry ? registry.toLocaleString('en') : 'nothing'}`, times = n => (n === 1 ? 'once' : `${n} times`);
  if (!known.length) return `⚠️ How much of a core was used is not known, and nothing of it is compared: ${rates[0].why} (${says}).`;
  return `The processor counted ${millions(least)}${millions(most) === millions(least) ? '' : ` to ${millions(most)}`} million cycles a second, measured ${times(known.length)}${known.length < rates.length ? ` (${times(rates.length - known.length)} it could not be told)` : ''}; ${says}. The shares of a core are by what was measured.`;
}

// ---------- one reading ----------
// Whether that is the app's program, by its name or its whole path.
export const isCompanions = name => /^companions(\.exe)?$/i.test(name.split(/[\\/]/).at(-1));
// What the app, the compositor and the whole computer have used so far, all asked for at the same moment: { t: when, in ms on the system's
// clock, wall: the same as a date, took: how many ms lie between the first and the last thing that was asked for it, machine, compositor, app: [],
// besides: how many other processes of a Companions there are }. `machine` is { idle, all } on macOS, the time in which all cores together did nothing and
// all the time they had, in seconds, and { cycles, all } on Windows, where all processes together used so many cycles since somebody began to count
// them. Each process is { key: its number and when it was started, kind, seconds, cycles, memory, set }: counted since it
// was started, `cycles` only on Windows. The difference of two readings is what was used between them (figures-table.mjs spent()).
// Thrown when not all of the app's processes are in the list: then what there is of them looks right and is too little.
export class Incomplete extends Error {}
const inReading = ({ key, kind, seconds, cycles = null, memory, set = null }) => ({ key, kind, seconds, cycles, memory, set });
// `cpus`: what node says of each core; `app` null: it doesn't run; `sizes`: Map(pid → bytes), each one's memory; `screens`: how many there are. Each of them has a page,
// and all pages together have a process for the graphics and one for the network. (WebKit also keeps a page's process ready that no window has yet.)
export const macReading = (app, { t, wall, took = null, cpus, ps, services: listed, sizes: footprints = new Map(), screens = 1 }) => {
  const compositor = compositorOnMac(ps), total = of => cpus.reduce((all, { times }) => all + of(times), 0) / 1000;
  // (Both lists are asked for one after the other, so a number may be somebody else's by then.)
  const names = new Map(ps.map(p => [p.pid, p.name])), services = new Map([...listed].filter(([pid, kind]) => webKitKind(names.get(pid) ?? '') === kind));
  const there = kind => [...services.values()].filter(k => k === kind).length;
  if (app !== null && !(names.has(app) && there('page') >= screens && there('gpu') && there('network'))) throw new Incomplete("macOS does not list all of the app's web views");
  return { t, wall, took, machine: { idle: total(c => c.idle), all: total(c => c.user + c.nice + c.sys + c.irq + c.idle) }, compositor: compositor && inReading(compositor),
    app: app === null ? [] : onMac(app, { ps, services, footprints }).map(inReading), besides: ps.filter(p => p.pid !== app && isCompanions(p.name)).length };
};
// `told`: windows.mjs usage(); `self`: a process on the same desktop as the app; `kinds`: kindsOf(). Windows' own list of what each process uses
// doesn't say what part of a browser one is, so one that isn't in `kinds` is an 'other'.
export function windowsReading(app, self, { t, wall, took = null, worked, all, processes }, kinds) {
  const compositor = compositorOnWindows(self, processes);
  return { t, wall, took, machine: { cycles: worked, all }, compositor: compositor && inReading(compositor),
    app: onWindows(app, processes).map(p => inReading({ ...p, kind: p.pid === app ? 'app' : kinds.get(p.key) ?? 'other' })), besides: processes.filter(p => p.ProcessId !== app && isCompanions(p.Name)).length };
}

// ---------- asking the system ----------
// (Of a command line only which part of a browser it is.)
const query = (before, which = '', more = '') => `$cycles = @{}; ${before}
Get-CimInstance Win32_Process ${which} | Select-Object ${more}ProcessId, ParentProcessId, SessionId, Name, KernelModeTime, UserModeTime, PrivatePageCount, WorkingSetSize, HandleCount,
  @{ n = 'Started'; e = { if ($_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } else { 0 } } },
  @{ n = 'Type'; e = { if ($_.CommandLine -match ' --type=([a-z-]+)') { $Matches[1] } else { '' } } },
  @{ n = 'Cycles'; e = { $cycles[[int]$_.ProcessId] } } | ConvertTo-Json -Compress`;
// The processor's cycles each process has used, of those that let themselves be asked (this user's own). `of`: which
// processes.
const cycles = (of = '') => `
Add-Type -Namespace LongRun -Name Cycles -MemberDefinition '[DllImport("kernel32.dll")] public static extern bool QueryProcessCycleTime(IntPtr process, out ulong cycles);'
foreach ($p in Get-Process ${of}) { try { $n = [uint64]0; if ([LongRun.Cycles]::QueryProcessCycleTime($p.Handle, [ref]$n)) { $cycles[$p.Id] = $n } } catch { } }`;
// (The compositor belongs to the system, which tells an administrator's program that asks as a debugger.)
const COMPOSITOR = `try { [Diagnostics.Process]::EnterDebugMode() } catch { }${cycles('dwm -ErrorAction SilentlyContinue')}`;
const says = (program, args, env = {}) => execFileSync(program, args, { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
const ps = () => readPs(says('ps', ['-axo', 'pid=,rss=,time=,comm=']));
const psWithStarts = () => readPs(says('ps', ['-axo', 'pid=,lstart=,rss=,time=,comm='], { LC_ALL: 'C' }));

function footprints(pids, ...how) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-footprint-')), file = path.join(folder, 'footprint.json');
  try {
    says('footprint', ['--json', file, ...how, ...pids.flatMap(pid => ['--pid', String(pid)])]);
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}

// The web views' processes there are on a Mac, for `before`. None on Windows, which says whose they are.
export const webViewsNow = () => (process.platform === 'darwin' ? new Set(ps().filter(p => webKitKind(p.name)).map(p => p.pid)) : new Set());

// (One alone comes without a list around it.)
const askWindows = script => [].concat(JSON.parse(says('powershell.exe', ['-NoProfile', '-Command', script])));

// The system's compositor now. Throws when this system doesn't let it be read.
export function compositorNow() {
  const found = process.platform === 'darwin' ? compositorOnMac(ps())
    : compositorOnWindows(process.pid, askWindows(query(COMPOSITOR, `-Filter "Name='dwm.exe' OR ProcessId=${process.pid}"`)));
  if (!found) throw new Error('the system does not say what its compositor uses');
  return found;
}

// The processes of the app that runs as `app`. `closely`, for the long run: with their memory also on macOS, and on
// Windows with their cycles (each takes the system a second or so).
export function processesOf(app, { before, closely = false } = {}) {
  if (process.platform !== 'darwin') return onWindows(app, askWindows(query(closely ? cycles() : '')));
  let services = new Map();
  try { services = readServices(says('launchctl', ['print', `pid/${app}`])); } catch { /* then by who was there before */ }
  const found = onMac(app, { ps: ps(), services, before });
  if (!closely || !found.length) return found;
  const sizes = readFootprints(footprints(found.map(p => p.pid), '--noCategories')), pages = found.filter(p => p.kind === 'page').map(p => p.pid);
  // (Without them the sample still counts.)
  let parts = new Map();
  try { if (pages.length) parts = readParts(footprints(pages)); } catch { /* the system doesn't say */ }
  return found.map(p => ({ ...p, memory: sizes.get(p.pid) ?? null, ...(parts.has(p.pid) && { parts: parts.get(p.pid) }) }));
}

// A reading of the app that runs as `app`, or of the rest alone (`app` null). `helper`: windows.mjs openHelper(). Throws when the
// system doesn't say all of it: which web views are the app's is never guessed here. The memory comes with it and takes none of the app's time:
// on Windows the helper asks for all of it in one go, which takes some milliseconds, and on macOS for the memory of a handful of processes, in less than one.
export async function readingOf(app, { helper, kinds = new Map(), screens = 1 }) {
  if (process.platform !== 'darwin') return windowsReading(app, helper.pid, await helper.usage(), kinds);
  const services = app === null ? new Map() : readServices(says('launchctl', ['print', `pid/${app}`]));
  const from = await helper.clock(), cpus = os.cpus(), list = psWithStarts(), to = await helper.clock(), wall = Date.now();
  return macReading(app, { t: (from + to) / 2 / 1e6, wall, took: (to - from) / 1e6, cpus, ps: list, services, screens, sizes: app === null ? new Map() : await helper.memory([app, ...services.keys()]) });
}
// Map(key → kind) of the app's processes, for its readings: on Windows it takes a second or two, so not while something is counted.
export const kindsOf = app => (process.platform === 'darwin' ? new Map() : new Map(processesOf(app).map(p => [p.key, p.kind])));

// Every process there is now: [{ pid, started, name }], with what the system itself says of each: when it was started, in ms (on macOS to the second), or
// null; and the file of its program with its whole path, or only its name.
const instance = ({ pid, started = null, name }) => ({ pid, started, name });
const windowsInstances = which => query('', which, 'ExecutablePath, '), ofWindows = p => instance({ pid: p.ProcessId, started: p.Started || null, name: p.ExecutablePath ?? p.Name });
export const instancesNow = () => (process.platform === 'darwin' ? psWithStarts().map(instance) : askWindows(windowsInstances('')).map(ofWindows));
// The one with that number, or null: there is none, or the system doesn't say. (Nobody waits for it: on Windows it takes a second or two.)
export async function instanceNow(pid) {
  const asked = (program, args, env) => promisify(execFile)(program, args, { encoding: 'utf8', timeout: 60000, windowsHide: true, env: { ...process.env, ...env } });
  try {
    if (process.platform === 'darwin') return readPs((await asked('ps', ['-o', 'pid=,lstart=,rss=,time=,comm=', '-p', String(pid)], { LC_ALL: 'C' })).stdout).map(instance)[0] ?? null;
    return [].concat(JSON.parse((await asked('powershell.exe', ['-NoProfile', '-Command', windowsInstances(`-Filter "ProcessId=${pid}"`)])).stdout)).map(ofWindows)[0] ?? null;
  } catch { return null; }
}
