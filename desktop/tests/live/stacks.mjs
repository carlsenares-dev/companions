// What a process did while it was looked at: what macOS' own tools `sample` and `spindump` write, read, and told again in functions and
// numbers only. Text in, answers out (tests/live-standstill.test.mjs).
//
// `sample` counts how often each call stack was met. `spindump -timeline` also says when, for several processes at once, whether a thread
// ran, and for whom it waited. Both are read into threads:
//   { who, name, looks, stacks: [{ frames: [function, ...], count, at, state }] }
//     looks    how often the thread was looked at
//     frames   from the outermost function to the one it was in
//     at       in which look, from 1 (spindump), or null (sample)
//     state    'running', 'runnable' (it would run, and has to wait for a processor), 'waiting', or null where that isn't told
//     waitsFor the process that holds what it waits for, in OURS' words
// Neither paths, addresses nor the list of what is loaded get into them.

// ---------- names ----------
// A function without its parameters and without what stands in for types, which in C++ can fill a page.
export function short(name) {
  let text = name.replace(/::h[0-9a-f]{16}$/, '');
  if (!/[-+]\[|^</.test(text)) {
    for (let was = ''; was !== text;) { was = text; text = text.replace(/<[^<>]*>/g, '\u2026'); }
    text = text.replace(/\u2026+/g, '<\u2026>').replace(/(?<=[\w>~])\(.*$/, '');
  }
  return text.length > 110 ? `${text.slice(0, 109)}\u2026` : text;
}
const library = name => (/^[\w.+ -]{1,60}$/.test(name) ? name : 'a library');
const named = (name, from) => (name.startsWith('???') ? `??? in ${library(from)}` : short(name));
// Who it is that a thread waits for.
const OURS = [[/^com\.apple\.WebKit\.GPU/, 'the graphics process'], [/^com\.apple\.WebKit\.WebContent/, 'a page'], [/^com\.apple\.WebKit/, 'another process of WebKit'], [/^WindowServer/, 'the window server'], [/^this process/, 'itself']];

// ---------- sample ----------
// The text of `sample <pid>`.
export function readSample(text, who) {
  const threads = [], lines = text.split('\n'), from = lines.findIndex(line => line.startsWith('Call graph:'));
  if (from < 0) return threads;
  let open = [];                         // the functions on the way to the line before: { depth, name, left }
  const close = depth => {
    while (open.length && open.at(-1).depth >= depth) {
      if (open.at(-1).left > 0) threads.at(-1).stacks.push({ frames: open.slice(1).map(one => one.name), count: open.at(-1).left, at: null, state: null, waitsFor: null });
      open.pop();
    }
  };
  for (const line of lines.slice(from + 1)) {
    const found = line.match(/^([ +!:|]*)(\d+) (.*)$/);
    if (!found) { if (/^\S/.test(line)) break; continue; }
    const depth = found[1].length, count = Number(found[2]), [, function_, its] = found[3].match(/^(.*?) {2}\(in ([^)]*)\)/) ?? [null, found[3], ''];
    close(depth);
    if (!open.length) threads.push({ who, name: threadName(function_), looks: count, stacks: [] });
    else open.at(-1).left -= count;
    open.push({ depth, name: named(function_, its), left: count });
  }
  close(0);
  return threads;
}
// "Thread_12   DispatchQueue_1: com.apple.main-thread  (serial)", "Thread_13: JavaScriptCore libpas scavenger"
function threadName(text) {
  const name = text.match(/^Thread_\w+(?:: | +DispatchQueue_\d+: )(.*?)(?: {2}\(.*)?$/)?.[1].trim();
  return !name ? 'a thread' : name === 'com.apple.main-thread' ? 'main' : name;
}

// ---------- spindump ----------
// The text of `spindump ... -timeline`, as { from, to, looks, threads }: `from` and `to` are ms on the computer's clock. `whose({ pid, name })`
// says whose process it is, or null for one that isn't asked for. Null when the text has no times.
export function readSpindump(text, whose) {
  const head = key => text.match(new RegExp(`^${key}: +(.*)$`, 'm'))?.[1] ?? '', from = clock(head('Date/Time')), to = clock(head('End time')), looks = Number(head('Steps').match(/^\d+/)?.[0]);
  if (!from || !looks) return null;
  const threads = [], ms = Number(head('Steps').match(/\((\d+)ms/)?.[1] ?? 10);
  let who = null, thread = null, open = [];
  for (const line of text.split('\n')) {
    const process = line.match(/^Process: +(.*?) \[(\d+)\]/);
    if (process) { who = whose({ name: process[1], pid: Number(process[2]) }); thread = null; continue; }
    if (line.startsWith('Binary Images:')) { thread = null; continue; }
    if (!who) continue;
    const begins = line.match(/^ {2}Thread 0x[0-9a-f]+ *(.*?) *(\d+) samples? \((\d+)(?:-(\d+))?\)/);
    if (begins) {
      const [, about, count] = begins, name = about.match(/"(.*?)"/)?.[1];
      thread = { who, name: !name ? 'a thread' : name === 'com.apple.main-thread' ? 'main' : name, looks: Number(count), stacks: [] };
      threads.push(thread); open = [];
      continue;
    }
    const found = thread && line.match(/^( *)(\*?)(\d+) +(.*?)(?: (\d+)(?:-(\d+))?)?$/);
    if (!found?.[5]) continue;
    // (A star stands where a space would.)
    const depth = found[1].length + found[2].length, first = Number(found[5]), last = Number(found[6] ?? first);
    const [, function_, its, , how] = found[4].match(/^(.*?)(?: \+ \d+)? \(([^()]*?)( \+ \d+)?\) \[0x[0-9a-f]+\](?: \((.*)\))?$/) ?? [null, found[4], ''];
    while (open.length && open.at(-1).depth >= depth) open.pop();
    // What is the system's own (a star) has no names here: only what it says of the thread counts.
    open.push({ depth, name: found[2] ? null : named(function_, its) });
    const frames = open.map(one => one.name).filter(Boolean), state = stateOf(how);
    for (let at = first; at <= last; at++) thread.stacks[at] = { frames, count: 1, at, ...state };
  }
  // (Each look ends up with the innermost line that has it, as those come later.)
  for (const one of threads) one.stacks = one.stacks.filter(Boolean);
  return { from, to: to > from ? to : from + looks * ms, looks, threads };
}
function stateOf(how = '') {
  if (/^(running|runnable)\b/.test(how)) return { state: how.startsWith('running') ? 'running' : 'runnable', waitsFor: null };
  const other = how.match(/(?:waiting for|owned by|on) ([^"[\]]+?)(?= \[\d+\]|$| after )/)?.[1];
  return { state: 'waiting', waitsFor: !other ? null : OURS.find(([is]) => is.test(other))?.[1] ?? 'another program' };
}
// "2030-01-02 10:00:00.250 +0100" in ms.
function clock(text) {
  const [, day, time, zone] = text.match(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d(?:\.\d+)?) ([+-]\d{4})/) ?? [];
  return day ? Date.parse(`${day}T${time.slice(0, 12)}${zone.slice(0, 3)}:${zone.slice(3)}`) : null;
}

// How the lines of a text look that couldn't be read, without what is in them: its first ones, and the first ones of a thread.
export function shape(text, most = 12) {
  const lines = text.split('\n').filter(line => line.trim()), thread = lines.findIndex(line => /^ *Thread /.test(line));
  const masked = line => line.slice(0, 160).replace(/[A-Za-z_][\w.$-]*/g, 'x').replace(/\d+/g, '0');
  return [...lines.slice(0, most).map(line => { const key = line.match(/^(Date\/Time|End time|Steps|Duration|Process)\b/)?.[0]; return key ? key + masked(line.slice(key.length)) : masked(line); }),
    ...(thread < 0 ? [] : lines.slice(thread, thread + most).map(masked))].join(' \u23ce ') || 'nothing';
}

// The stacks from one time to another (ms on the computer's clock), of what readSpindump() gave.
export function between({ from, to, looks, threads }, a, b) {
  const at = time => (time - from) / (to - from) * looks + 1, [first, last] = [Math.floor(at(a)), Math.ceil(at(b))];
  return threads.map(thread => { const stacks = thread.stacks.filter(one => one.at >= first && one.at <= last); return { ...thread, looks: stacks.length, stacks }; }).filter(thread => thread.looks);
}

// ---------- what it did ----------
// Where a thread is that waits; what any program has between that and whoever wanted it; and the places where one waits that has nothing to do.
const TRAP = /^(mach_msg|_*psynch_|_*ulock_wait|semaphore_|_*semwait|kevent|_*select|poll$|_*workq_kernreturn|_*recv|read$|_*wait4|_*sigwait|swtch|_*nanosleep)/;
const BETWEEN = /^(mach_msg|_*pthread_|_*os_unfair|_*os_semaphore|_*dispatch_|_*DISPATCH_|std::|WTF::|_*NSThread|__CFRunLoopServiceMachPort|\?\?\?)/;
const AT_REST = /^(__CFRunLoopServiceMachPort|_*pthread_wqthread|start_wqthread|_dispatch_mgr)/;

// 'works', 'held back' (it would work, and another one has the processor), 'waits' (for somebody), 'at rest' (nothing to do).
export function doing({ frames, state }) {
  if (!frames.length) return 'at rest';
  if (state === 'running') return 'works';
  if (state === 'runnable') return 'held back';
  let i = frames.length - 1;
  if (state === null && !TRAP.test(frames[i] ?? '')) return 'works';
  while (i >= 0 && TRAP.test(frames[i])) i--;
  return i < 0 || AT_REST.test(frames[i]) ? 'at rest' : 'waits';
}
// The function that waits: the innermost that isn't the system's or a language's own way to do so.
export const waitsIn = ({ frames }) => frames.findLast(name => !TRAP.test(name) && !BETWEEN.test(name)) ?? frames.at(-1) ?? 'nothing told';

// One thread in shares of its looks: { looks, works, 'held back', waits, 'at rest', places: [{ name, share, waitsFor }] }, the places where it
// waited for somebody, the longest first.
export function sharesOf({ looks, stacks }) {
  const all = { works: 0, 'held back': 0, waits: 0, 'at rest': 0 }, places = new Map();
  for (const stack of stacks) {
    const what = doing(stack);
    all[what] += stack.count;
    if (what !== 'waits') continue;
    const name = waitsIn(stack), place = places.get(name) ?? { name, count: 0, waitsFor: null };
    place.count += stack.count; place.waitsFor ??= stack.waitsFor ?? null;
    places.set(name, place);
  }
  return { looks, ...Object.fromEntries(Object.entries(all).map(([what, count]) => [what, count / looks])),
    places: [...places.values()].sort((a, b) => b.count - a.count).map(({ name, count, waitsFor }) => ({ name, share: count / looks, waitsFor })) };
}

// ---------- the tree ----------
// What every program does before it gets to its own work.
const USUAL = /^(start|main|_*xpc_|xpc_main|NSApplicationMain|-\[NSApplication |_DPS|_BlockUntil|ReceiveNext|RunCurrentEvent|CFRunLoopRun|_CFRunLoopRun|__CFRunLoop|__CFRUNLOOP|-\[NSRunLoop|_*dispatch_|_*DISPATCH_|_*pthread_|thread_start|start_wqthread|WTF::Function<|std::)/;

// The thread's stacks as lines: how many of a hundred looks met a function, and below it, further in, what that called. What took less than
// `least` of the looks is left out, and `most` lines are enough.
export function tree({ looks, stacks }, { least = 0.04, most = 70 } = {}) {
  const root = { count: 0, inner: new Map() }, lines = [];
  for (const { frames, count } of stacks) {
    let at = root;
    const own = frames.filter(name => !USUAL.test(name));
    for (const name of own.length ? own : frames.slice(-1)) {
      if (!at.inner.has(name)) at.inner.set(name, { count: 0, inner: new Map() });
      at = at.inner.get(name);
      at.count += count;
    }
  }
  const share = count => `${Math.round(100 * count / looks)}`.padStart(3);
  (function draw(node, deep, before) {
    for (const [name, one] of [...node.inner].filter(([, { count }]) => count / looks >= least).sort(([, a], [, b]) => b.count - a.count)) {
      // (As long as one only calls one other, they stand under each other.)
      const same = one.count === before;
      lines.push(`${same ? '   ' : share(one.count)} ${'  '.repeat(same ? deep - 1 : deep)}${name}`);
      draw(one, same ? deep : deep + 1, one.count);
    }
  })(root, 0, null);
  return lines.length > most ? [...lines.slice(0, most), `    (and ${lines.length - most} lines more)`] : lines;
}
