// The processes of a running app and what each of them uses: its own and those of its web views. The live test wants
// their processor time (app.mjs), the long run also their memory (long.mjs). What the system says is asked for at the
// end of this file; what is made of it is above that, and has tests without an app (tests/live-long.test.mjs).
//
// Each one: { pid, key, kind, seconds, exact, memory, resident, handles }
//   key       tells it from a later one with the same number
//   kind      app, browser (WebView2's own), page, gpu, network, utility, crash handler
//   seconds   of processor time since it started
//   exact     the same from the processor's cycles, only on Windows and only `closely`, else null. Windows counts
//             `seconds` in ticks of 1/64 s, for whoever works just when one comes, so it can miss much of what a
//             page does that works for a millisecond or two 30 times a second.
//   memory    bytes that are its own, wherever they are now. macOS: its physical footprint, what Activity Monitor calls
//             Memory; Windows: its private bytes. Both count what the system has compressed or written to the disk. The
//             memory that is resident doesn't: a page at rest for a while had 11 MB of it and a footprint of 121 MB, so
//             a system that is short of memory would hide any growth.
//   resident  bytes of it in memory now (the tables in desktop/README.md)
//   handles   Windows only
//
// The system's own compositor (compositorNow) puts all windows together into one picture: WindowServer on macOS, dwm.exe
// on Windows. What a transparent window over the whole screen costs is often its work and in none of the app's processes.
// It works for every program, so it is a kind of its own, never among the app's.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// ---------- macOS ----------
// ps' [days-]hours:minutes:seconds as seconds.
export function seconds(time) {
  const [clock, days = 0] = time.split('-').reverse();
  return Number(days) * 86400 + clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
}
// `ps -axo pid=,rss=,time=,comm=`: [{ pid, resident, seconds, name }].
export const readPs = text => text.split('\n').map(line => line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/)).filter(Boolean)
  .map(([, pid, rss, time, name]) => ({ pid: Number(pid), resident: Number(rss) * 1024, seconds: seconds(time), name }));

const WEBKIT = { WebContent: 'page', GPU: 'gpu', Networking: 'network' };
const webKitKind = name => { const part = name.match(/com\.apple\.WebKit\.(\w+)/)?.[1]; return part && (WEBKIT[part] ?? part); };
// The web views' processes in what `launchctl print pid/<app>` says: Map(pid → kind). macOS starts them itself, so by
// their parent they are nobody's; but they are services of the app they work for, listed there with their numbers.
export const readServices = text => new Map([...text.matchAll(/^\s*(\d+)\s+\S+\s+(com\.apple\.WebKit\.\S+)/gm)]
  .filter(([, pid]) => Number(pid) > 0).map(([, pid, name]) => [Number(pid), webKitKind(name)]));
// `footprint --json`: Map(pid → bytes).
export const readFootprints = json => new Map(json.processes.map(p => [p.pid, p.auxiliary?.phys_footprint ?? p.footprint]));

// `before`: the numbers of the web views' processes that were there before the app. Only where the system doesn't say
// whose they are, all others count as the app's.
export function onMac(app, { ps, services, footprints = new Map(), before = new Set() }) {
  const mine = p => (p.pid === app ? 'app' : services.size ? services.get(p.pid) : !before.has(p.pid) && webKitKind(p.name));
  return ps.flatMap(p => {
    const kind = mine(p);
    return kind ? [{ pid: p.pid, key: `${p.pid} ${kind}`, kind, seconds: p.seconds, exact: null, memory: footprints.get(p.pid) ?? null, resident: p.resident, handles: null }] : [];
  });
}

// The compositor in ps' list, or null. Only root is told its footprint, so there is no `memory` but what is resident.
export function compositorOnMac(ps) {
  const p = ps.find(p => p.name.endsWith('/WindowServer'));
  return p ? { pid: p.pid, key: `${p.pid} compositor`, kind: 'compositor', seconds: p.seconds, exact: null, memory: null, resident: p.resident, handles: null } : null;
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
  exact: p.Cycles && p.MHz ? p.Cycles / (p.MHz * 1e6) : null, memory: Number(p.PrivatePageCount), resident: Number(p.WorkingSetSize), handles: p.HandleCount });
// The compositor of the desktop that the process `self` is on (each session has its own), or null: also when Windows
// lists it without saying what it uses.
export function compositorOnWindows(self, list) {
  const session = list.find(p => p.ProcessId === self)?.SessionId, p = list.find(p => p.Name === 'dwm.exe' && p.SessionId === session);
  return p && p.KernelModeTime != null && p.UserModeTime != null ? numbersOf(p, 'compositor') : null;
}

// ---------- asking the system ----------
// (Of a command line only which part of a browser it is.)
const query = (before, which = '') => `$cycles = @{}; $mhz = $null; ${before}
Get-CimInstance Win32_Process ${which} | Select-Object ProcessId, ParentProcessId, SessionId, Name, KernelModeTime, UserModeTime, PrivatePageCount, WorkingSetSize, HandleCount,
  @{ n = 'Started'; e = { if ($_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } else { 0 } } },
  @{ n = 'Type'; e = { if ($_.CommandLine -match ' --type=([a-z-]+)') { $Matches[1] } else { '' } } },
  @{ n = 'Cycles'; e = { $cycles[[int]$_.ProcessId] } }, @{ n = 'MHz'; e = { $mhz } } | ConvertTo-Json -Compress`;
// The processor's cycles each process has used, of those that let themselves be asked (this user's own), and how many
// millions there are in a second. `of`: which processes.
const cycles = (of = '') => `
Add-Type -Namespace LongRun -Name Cycles -MemberDefinition '[DllImport("kernel32.dll")] public static extern bool QueryProcessCycleTime(IntPtr process, out ulong cycles);'
$mhz = (Get-ItemProperty 'HKLM:\\HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0').'~MHz'
foreach ($p in Get-Process ${of}) { try { $n = [uint64]0; if ([LongRun.Cycles]::QueryProcessCycleTime($p.Handle, [ref]$n)) { $cycles[$p.Id] = $n } } catch { } }`;
// (The compositor belongs to the system, which tells an administrator's program that asks as a debugger.)
const COMPOSITOR = `try { [Diagnostics.Process]::EnterDebugMode() } catch { }${cycles('dwm -ErrorAction SilentlyContinue')}`;
const says = (program, args) => execFileSync(program, args, { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] });
const ps = () => readPs(says('ps', ['-axo', 'pid=,rss=,time=,comm=']));

function footprints(pids) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-footprint-')), file = path.join(folder, 'footprint.json');
  try {
    says('footprint', ['--json', file, '--noCategories', ...pids.flatMap(pid => ['--pid', String(pid)])]);
    return readFootprints(JSON.parse(fs.readFileSync(file, 'utf8')));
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
// Windows with the exact processor time (each takes the system a second or so).
export function processesOf(app, { before, closely = false } = {}) {
  if (process.platform !== 'darwin') return onWindows(app, askWindows(query(closely ? cycles() : '')));
  let services = new Map();
  try { services = readServices(says('launchctl', ['print', `pid/${app}`])); } catch { /* then by who was there before */ }
  const found = onMac(app, { ps: ps(), services, before });
  if (!closely || !found.length) return found;
  const sizes = footprints(found.map(p => p.pid));
  return found.map(p => ({ ...p, memory: sizes.get(p.pid) ?? null }));
}
