// A made-up desktop for tests/live-checks.test.mjs, live-long.test.mjs and live-many.test.mjs: a screen, windows, the app with its companions and
// its debug log, all as numbers on a clock that jumps from one event to the next. It does what the
// app should do, except for what `wrong` names (each is something the live test has to notice, or must
// not blame on the app). With `hours` everyone has a life of their own, and the app has processes that use something.
// Asked to measure (COMPANIONS_DEBUG=measure) it also says what its frames cost, more with everyone who is there.
import { STRINGS } from '../../ui/strings.js';
import { Log } from './live/log.mjs';

const W = 1200, H = 800, TALL = 39;
export const CAST = { players: ['bit', 'robot'], four: ['bit', 'robot', 'byte', 'qubit'],
  ways: ['bit', 'robot'].flatMap(id => ['jetpack', 'hook', 'wormhole', 'parachute'].map(key => ({ id, key }))) };
const OWN = { key: 'win:5e7', x: 300, y: 200, width: 500, height: 400 };   // the settings window
// A skin's file, and what comes of it.
const SKIN = { file: '/made-up/Nova.png', name: 'Nova', looks: 'c0ffee00' }, MADE = 'my-000000000001';

export function desktop({ wrong = [], system = 'macOS', hours = false } = {}) {
  const is = what => wrong.includes(what);
  // ---------- the clock ----------
  let time = 0, order = 0;
  const due = [];
  const at = (ms, fn) => { due.push({ t: time + ms, n: ++order, fn }); due.sort((a, b) => a.t - b.t || a.n - b.n); };
  const clock = { now: () => time, async sleep(ms) {
    for (const end = time + ms; ;) {
      if (!due.length || due[0].t > end) { time = end; return; }
      const next = due.shift();
      time = next.t;
      next.fn();
    }
  } };

  // The system's own clock: another beginning, and other units on each system.
  const ticks = (t = time) => Math.round((t + 5000) * (system === 'macOS' ? 1e6 : 1e4));

  // ---------- windows ----------
  const open = new Map();   // key -> frame
  let stack = [], wholeScreen = null, keyboard = null;   // every window's key, the front one last; the full-screen one's; the one that is typed in
  const front = key => { stack = [...stack.filter(k => k !== key), key]; };
  // On macOS a full-screen window is on a Space of its own: either it is on the screen, or all others are.
  const onScreen = key => system !== 'macOS' || !wholeScreen || (stack.at(-1) === wholeScreen) === (key === wholeScreen);
  let app = null, next = 30;
  const changed = () => at(20, () => app?.changed());
  if (is('another window')) { open.set('win:7', { x: 700, y: 200, width: 400, height: 300 }); front('win:7'); }
  const held = new Set();
  let watched = null;
  const windows = {
    async open(frame) { const id = ++next, w = { id, key: `win:${id.toString(16)}`, frame }; open.set(w.key, frame); held.add(w); if (is('a new window opens behind')) stack.unshift(w.key); else front(w.key); if (!is("the test's window never gets the keyboard")) keyboard = w.key; changed(); return w; },
    async hasKeyboard(w) { return keyboard === w.key; },
    async place(w, frame) { w.frame = frame; open.set(w.key, frame); changed(); return w; },
    async clock() { return ticks(); },
    async drag(w, { x, y }) { w.frame = { ...w.frame, x, y }; open.set(w.key, w.frame); changed(); return ticks(); },
    async pointer(x, y) { app?.pointed?.(x, y); return ticks(); },
    async watch(w) { if (!held.has(w)) throw new Error('no such window'); watched = { from: ticks(), begun: time }; },
    // (Its turn comes 1 ms late, and drawing waits for whoever is on the screen.)
    async watched() { const n = app?.exit === null ? app.drawn() : 0; return { from: watched.from, to: ticks(), late: Array.from({ length: Math.floor((time - watched.begun) / 33) }, (_, i) => [1, 4 + n / 2 + (i % 300 ? 0 : n)]) }; },
    async minimize(w) { open.delete(w.key); changed(); },
    async restore(w) { open.set(w.key, w.frame); front(w.key); changed(); return w; },
    async close(w) { if (held.delete(w)) { open.delete(w.key); if (wholeScreen === w.key) wholeScreen = null; changed(); } },
    async closeAll() { for (const w of [...held]) await windows.close(w); app?.full(false); },
    async fullScreen(w) {
      if (is('full screen refused')) return { frame: w.frame, full: false, why: 'made up' };
      if (w.before) { w.frame = w.before; w.before = null; wholeScreen = null; app.full(false); } else {
        wholeScreen = w.key;
        w.before = w.frame;
        w.frame = system === 'macOS' ? { x: 0, y: 33, width: W, height: H - 33 } : { x: 0, y: 0, width: W, height: H };
        at(300, () => app.full(true));
      }
      open.set(w.key, w.frame);
      front(w.key);
      if (is('a full-screen window never comes in front')) front(OWN.key);
      changed();
      return { frame: w.frame, full: Boolean(w.before) };
    },
  };

  // ---------- the app ----------
  // What it keeps on the disk, for each part: a later start finds what the one before left.
  const disks = new Map();
  function startApp(part, { settings, env = {}, flags = '', start = 1 }) {
    if (start === 1) disks.set(part, { cast: ['bit'], made: new Map(), values: { ...settings } });
    const disk = disks.get(part);
    if (start > 1 && is('gone after a restart')) { disk.made.clear(); disk.cast = ['bit']; }
    if (start > 1 && is('off the screen after a restart')) disk.cast = ['bit'];
    if (start > 1 && is('looks different after a restart')) for (const c of disk.made.values()) c.looks = 'bad';
    if (start === 4 && is('back after a restart')) { disk.made.set(MADE, { name: 'Ada', looks: SKIN.looks }); disk.cast = ['bit', MADE]; }
    const t0 = time, log = new Log(null);
    log.read = () => log.entries.length;
    const label = 'overlay-0', FLOOR = { id: 'floor', ownerId: null, kind: 'edge', x1: 0, x2: W, y: 780 };
    const say = e => log.entries.push(JSON.parse(JSON.stringify({ t: time - t0, qpc: ticks(), overlay: label, ...e })));
    const measures = flags.split(',').includes('measure') && !is('knows nothing of measuring');
    const ids = (env.COMPANIONS_DEBUG_COMPANIONS?.split(',') ?? [...disk.cast]).filter(id => !(is('one never comes') && id === 'robot'));
    const placed = (id, i) => ({ id, on: 'floor', dx: 200 + i * 60, x: 200 + i * 60, y: 780, trip: 0, ...disk.made.get(id) }), cast = ids.map(placed);
    // Its processes: the app, the web views' shared ones, the overlay's page, and one for each settings window, which
    // macOS keeps for half an hour after that is closed. Memory goes up in minutes and comes down at once, as a page's does.
    const pages = [], MB = 1e6, HOUR = 3600000;
    function processes() {
      const t = time - t0, hour = t / HOUR, used = share => (t - (is('works on while paused') ? 0 : rested + (halted ? time - haltedAt : 0))) / 1000 * share;
      // (Windows' own count misses four fifths of it.)
      const counted = seconds => (system === 'Windows' ? { seconds: seconds / 5, exact: seconds } : { seconds, exact: null });
      const of = (kind, memory, seconds, key = kind) => ({ pid: 1, key, kind, ...counted(seconds), memory: Math.round(memory * MB), resident: 0, handles: system === 'Windows' ? 300 : null });
      const saw = (t / 47000 % 5) * 2 + Math.sin(t / 97000) * 3, more = is('memory grows') ? 20 * hour : is('memory grows in the second hour') ? Math.max(0, hour - 1) * 60 : 0;
      const crashed = is('its page crashes') && hour > 1;
      return [of('app', 60, used(0.01)), of('gpu', 80 + Math.sin(t / 61000) * 2, used(0.03)), of('network', 10, 1),
        of('page', 130 + saw + more + (measures ? cast.length : 0), crashed ? used(0.05) : used(is('it works more and more') ? 0.1 + 0.04 * hour : measures ? 0.02 * cast.length : 0.1) + 2, crashed ? 'page again' : 'page'),
        ...pages.filter(p => p.closed === null || is('closed windows stay') || (system === 'macOS' && time - p.closed < HOUR / 2)).map((p, i) => of('page', 90, 3, `settings ${pages.indexOf(p)}`))];
    }
    const the = { log, exit: null, processes, async end() {}, cpuSeconds: () => time / 1000 * (is('busy at rest') ? 0.9 : 0.05),
      settings: () => ({ ...disk.values }), made: () => [...disk.made].map(([id, c]) => ({ id, ...c })) };
    let world, own = null, ghost = null, full = false, paused = false, halted = false, haltedAt = 0, rested = 0, tickets = 0, silent = false, asks = 0;
    let minimized = false, refuses = false, sent = 0;
    the.refuseCompanions = on => { refuses = on; };

    const surface = id => (id === 'floor' ? FLOOR : world.surfaces.find(s => s.id === id));
    function where() {
      if (silent) return;
      say({ kind: 'where', width: W, height: H, paused, companions: cast.map(c => {
        const s = c.on && surface(c.on), body = { l: c.x - 20, t: c.y - TALL, r: c.x + 20, b: c.y };
        return { id: c.id, x: c.x, y: c.y, size: 3, body, outside: Math.max(0, -body.t), on: c.on, owner: c.on?.startsWith('win:') ? c.on.replace(':top', '') : null,
          rest: 'stand', edge: s ? { x1: s.x1, x2: s.x2, y: s.y } : null, moving: !c.on, to: c.to ?? null, shown: true, held: false,
          ...(c.looks && { name: c.name, looks: c.looks }) };
      }) });
    }
    // It sets off, is in the air half-way, and lands (a newer trip or a fall ends it).
    function trip(c, to, { up = 40, sideways = 30, ms = 800, then = () => {} } = {}) {
      const mine = ++c.trip, y = c.y;
      Object.assign(c, { on: null, to: to.id });
      where();
      // (While everyone is paused nothing goes on.)
      const later = (wait, fn) => at(wait, () => (halted && !is('Pause stops nobody') ? later(100, fn) : fn()));
      later(ms / 2, () => {
        if (c.trip === mine) { c.y = Math.min(y, to.y) - up; c.x += sideways; where(); }
        later(ms / 2, () => {
          if (c.trip === mine) {
            const s = surface(to.id) ?? FLOOR;
            c.dx = 100 + 37 * (++asks % 5) + (c.id === 'bit' ? 0 : 60);
            Object.assign(c, { on: s.id, to: null, x: s.x1 + c.dx, y: s.y });
            where();
          }
          then();
        });
      });
    }
    the.changed = () => {
      const all = [...open].map(([key, f]) => ({ key, f }));
      if (((own && !minimized) || ghost) && !is('settings left out')) all.push({ key: own || ghost, f: OWN });
      all.splice(0, all.length, ...all.filter(({ key }) => onScreen(key)));
      world = { occluders: all.map(({ key, f }) => ({ id: key, l: f.x, t: f.y, r: f.x + f.width, b: f.y + f.height, z: stack.indexOf(key) + 1 })),
        surfaces: all.filter(({ f }) => f.y >= (is('no room above') ? 27 : 45)).map(({ key, f }) => ({ id: `${key}:top`, ownerId: key, kind: 'edge', x1: f.x + 4, x2: f.x + f.width - 4, y: f.y })) };
      say({ kind: 'world', world });
      heard('worlds', [++sent]);
      for (const c of cast) {
        const s = c.on && surface(c.on);
        if (s) { if (!is('left behind')) { c.x = s.x1 + c.dx; c.y = s.y; } } else if (c.on && !is('stays in the air')) trip(c, FLOOR, { up: 0, sideways: 0 });
      }
      where();
      dark = Boolean(own) && (dark || (is('never drawn again') && !inView()));
      if (inView() && !dark) for (const fn of pictures.splice(0)) at(16, fn);
    };
    the.full = on => {
      if (on === full) return;
      full = on;
      if (is('full screen not noticed')) return;
      paused = on && system === 'Windows';
      say({ kind: 'fullscreen', on });
      if (on && is('one vanishes')) cast.splice(1, 1);
      if (on && is('silent in full screen')) silent = true;
      where();
    };

    function show({ id, key, fromSettings }) {
      const c = cast.find(x => x.id === id), ticket = ++tickets, high = world.surfaces;
      const over = (played, reason = null) => {
        say({ kind: 'shown', ticket: is('answers another') ? ticket + 100 : ticket, played, reason });
        say({ kind: 'shown', id, key, played, reason });
        if (fromSettings && !is('settings hear nothing')) say({ kind: 'settings_shown', id, key, played, overlay: 'settings' });
      };
      say({ kind: 'show_me', ticket, id, key });
      if (!c) return at(100, () => over(false));
      const played = () => (is('moves but says no') ? over(false, 'room') : over(true));
      // By chance: with another window there, the first ones go to that.
      const to = high.length && !is('never a window') ? high[key === 'far' && ++asks < 4 ? 0 : high.length - 1] : FLOOR, air = ['jetpack', 'parachute'].includes(key);
      if (to === FLOOR && air && is('nothing happens')) return at(100, () => over(true));
      if (is('says no and stays') || (is('no room on the floor') && to === FLOOR && key !== 'far')) return at(100, () => over(false, 'room'));
      trip(c, to, { up: air || to !== FLOOR ? 60 : 0, then: played });
    }
    // The settings window while nobody can see it: the system draws it no more, and its next picture waits.
    const pictures = [];
    const covers = f => f.x <= OWN.x && f.y <= OWN.y && f.x + f.width >= OWN.x + OWN.width && f.y + f.height >= OWN.y + OWN.height;
    const inView = () => Boolean(own) && !minimized && onScreen(own) && ![...open].some(([key, f]) => stack.indexOf(key) > stack.indexOf(own) && covers(f));
    let dark = false;                        // (nobody could see this window once, and it is never drawn again)
    const drawn = () => (inView() && !dark) || is('the system goes on drawing it');
    // Asked for from the tray, with the keyboard.
    function comeForward() {
      minimized = false;
      front(own);
      keyboard = own;
      if (system === 'macOS') the.full(false);   // (its Space is the one on the screen now)
      the.changed();
    }
    // With something to say: without the keyboard, and right behind a full-screen window.
    function comeForwardQuietly() {
      if (wholeScreen && is('pulls everyone out of full screen to say something')) { comeForward(); return; }
      minimized = false;
      front(own);
      if (wholeScreen) front(wholeScreen);
      if (is('takes the keyboard to say something')) keyboard = own;
      the.changed();
    }
    // The settings window's page: whose page is open, the name typed there, and what a person can press.
    const shown = { id: 'bit', typed: null, undo: null, says: [], kept: false };
    const keep = (id, companion, ms = 60) => at(ms, () => {
      disk.made.set(id, companion);
      say({ kind: 'made', event: 'saved', id });
      const c = cast.find(x => x.id === id);
      if (c) Object.assign(c, companion);
    });
    const comes = id => { disk.cast.push(id); cast.push(placed(id, cast.length)); where(); };
    const hands = {
      drop() {
        if (is('a drop does nothing')) return;
        keep(MADE, { name: SKIN.name, looks: is('drawn differently') ? 'bad' : SKIN.looks });
        if (is('stays off the screen')) return;
        at(80, () => { shown.id = MADE; comes(MADE); });
      },
      press({ on }) {
        const [what, which] = on.split(':');
        if (what === 'roster') shown.id = which;
        if (what === 'onscreen') {
          const i = cast.findIndex(c => c.id === which);
          if (is('a switch does nothing') && time - t0 > HOUR) return;
          at(300, () => { if (i < 0) { if (!(is('one does not come back') && time - t0 > HOUR && which === ids[1])) comes(which); } else { cast.splice(i, 1); where(); } });
        }
        if (on === 'made:delete') {
          const id = shown.id;
          const undo = { ...disk.made.get(id) };
          shown.undo = null;
          at(400, () => { shown.undo = undo; });   // (its list is drawn again a moment later)
          if (!is('its file stays')) disk.made.delete(id);
          if (is('stays on the screen when deleted')) return;
          cast.splice(cast.findIndex(c => c.id === id), 1);
          disk.cast = disk.cast.filter(x => x !== id);
          where();
        }
        if (what === 'undo') {
          if (!shown.undo || is('no Undo')) throw new Error(`there is no ${on}`);
          keep(which, { ...shown.undo, ...(is('comes back different') && { looks: 'bad' }) }, 0);
          at(20, () => comes(which));
        }
        if (what === 'size') {
          at(5, () => say({ kind: 'host', event: 'stored', key: 'companion.bit' }));
          if (!is('a change is lost on Quit')) (the.last ??= []).push(() => { disk.values['companion.bit'] = JSON.stringify({ size: Number(which) }); });
        }
      },
      type({ text }) { shown.typed = text; },
      look: () => ({ title: shown.id === MADE ? disk.made.get(MADE)?.name : 'Bit', notices: shown.says, hidden: !drawn() }),
    };
    function closeSettings() {
      if (shown.typed && refuses && !shown.kept && !is('closes though it can not save')) {
        shown.kept = true;
        const what = is('does not name what is not saved') ? '' : `${disk.made.get(shown.id).name}: ${STRINGS['made.no.write-failed']} `;
        if (!is('does not say that something is not saved')) shown.says = [...shown.says, what + STRINGS['closing.again']];
        say({ kind: 'panel', says_first: 1, raised: true });
        if (!is('stays away though it has something to say')) comeForwardQuietly();
        return;
      }
      if (shown.typed && !refuses) {
        const lost = is('a typed name is lost') || (!drawn() && is('a name typed before nobody saw it is lost'));
        const late = is('a typed name comes late') || (!drawn() && is('a name typed before nobody saw it comes late'));
        if (!lost) keep(shown.id, { ...disk.made.get(shown.id), name: shown.typed }, late ? 2700 : 60);
      }
      Object.assign(shown, { typed: null, kept: false });
      if (is('settings stay open')) return;
      if (is('settings stay in the world')) ghost = own;
      own = null;
      minimized = false;
      if (hours) pages.at(-1).closed = time;
      say({ kind: 'panel', closed: true });
      the.changed();
    }
    the.command = (...list) => list.forEach(what => at(60, () => {
      if (the.exit) return;
      if (hands[what.do]) {
        const act = () => {
          let answer;
          try { answer = { done: true, ...hands[what.do](what) }; } catch (e) { answer = { done: false, why: e.message }; }
          say({ kind: 'settings_did', overlay: 'settings', does: what.do, ...(what.drawn && { drawn: true }), ...answer });
        };
        if (!what.drawn) act(); else if (drawn()) at(16, act); else pictures.push(act);
      }
      if (what.do === 'minimizeSettings' && !is('is never minimized')) { minimized = true; the.changed(); }
      if (what.do === 'pause') {
        if (halted) rested += time - haltedAt;
        paused = halted = !(halted && !is('stays paused'));
        haltedAt = time;
        say({ kind: 'paused', paused });
        if (!is(paused ? 'the settings miss the pause' : 'the settings miss the end of the pause') && !(is('misses what changes while nobody sees it') && !drawn())) shown.says = paused ? [STRINGS[system === 'macOS' ? 'pausedMac' : 'pausedWindows']] : [];
        where();
      }
      const c = cast.find(x => x.id === what.id);
      if (what.do === 'go' && c) {
        const s = what.to === 'floor' ? FLOOR : world.surfaces.find(x => x.ownerId === what.to);
        say({ kind: 'go', id: what.id, to: what.to, found: Boolean(s) });
        if (s && !is('ignores go')) trip(c, s, { ms: is('takes its time') ? 40000 : 800 });
      }
      if (what.do === 'showMe') show(what);
      if (what.do === 'openSettings' && own) { if (!is('stays behind when opened from the tray')) comeForward(); }
      else if (what.do === 'openSettings') {
        own = keyboard = OWN.key;
        if (hours) pages.push({ closed: null });
        front(own);
        say({ kind: 'panel', window: own });
        if (is('settings left out')) open.set('win:99', { x: 100, y: 300, width: 300, height: 200 });   // another new window, at the same moment
        the.changed();
        at(500, () => say({ kind: 'panel', cast: ids, overlay: 'settings' }));
        if (hours) at(600, () => say({ kind: 'started', companions: ids, overlay: 'settings' }));
      }
      if (what.do === 'closeSettings') closeSettings();
      if (what.do === 'quit') {
        if (shown.typed && !is('a name typed at Quit is lost')) disk.made.set(shown.id, { ...disk.made.get(shown.id), name: shown.typed });
        for (const save of the.last ?? []) save();
        say({ kind: 'quit' });
        silent = true;
        the.exit = is('crashes on quit') ? { code: 3, why: 'exit code 3' } : { code: 0, why: 'exit code 0' };
      }
      say({ kind: 'command', line: JSON.stringify(what), error: null });
    }));

    // Its page's own clock began 700 ms after the app. What came is noted 3 ms later, and told every 2 s; that takes a while.
    const pageNow = () => time - t0 - 700;
    let noted = { at: [], levels: '', ms: { moving: [], drawing: [], regions: [], acting: [], pacing: [] }, worlds: [], pointer: [] };
    function heard(what, [first, ...rest]) { if (measures) at(3, () => noted[what].push(what === 'worlds' ? [first, pageNow()] : [pageNow(), first, ...rest])); }
    the.pointed = (x, y) => { if (!(is('some moves are not heard') && x % 3 === 0)) heard('pointer', [x, y]); };
    the.drawn = () => cast.length;
    // A frame costs a millisecond and a quarter more for each; 30 a second are wanted, and no more than there is time for.
    function frame() {
      if (the.exit) return;
      const n = cast.length, ms = { moving: 0.1 * n, drawing: 1 + 0.1 * n, regions: 0.02 * n, acting: 0.02 * n, pacing: 0.01 * n };
      noted.at.push(pageNow());
      noted.levels += 'a';
      for (const [part, took] of Object.entries(ms)) noted.ms[part].push(took);
      at(Math.max(1000 / 30, 1 + 0.25 * n), frame);
    }
    function tells() {
      if (the.exit) return;
      const now = pageNow(), lines = noted;
      noted = { at: [], levels: '', ms: { moving: [], drawing: [], regions: [], acting: [], pacing: [] }, worlds: [], pointer: [] };
      at(1 + tickets % 7, () => say({ kind: 'timing', now, ...lines }));
      at(2000, tells);
    }

    say({ kind: 'overlay', primary: true, bounds: { left: 0, top: 0, right: W, bottom: H } });
    say({ kind: 'page', config: { unit: 1 } });
    say({ kind: 'attach' });
    app = the;
    the.changed();
    say({ kind: 'started', companions: ids });
    const beat = () => { if (!the.exit) { where(); at(1000, beat); } };
    at(1000, beat);
    if (measures) {
      at(800, frame);
      at(2000, tells);
      if (ids.length === (env.COMPANIONS_DEBUG_COMPANIONS?.split(',').length ?? 0)) at(1000 + 10 * ids.length, () => say({ kind: 'everyone' }));
      if (ids.length > 3) at(100000, () => {
        if (is('it is gone with many')) the.exit = { code: null, why: 'signal SIGSEGV' };
        if (is('its page starts again with many')) say({ kind: 'started', companions: ids });
        if (is('one fails with many')) say({ kind: 'failed', id: ids[1], text: 'TypeError: oops' });
      });
    }
    if (!settings) at(3000, () => say({ kind: 'hint', id: 'bit', text: 'Click me' }));
    if (settings?.activity === 'lively') at(9000, () => { if (!is('never a window')) trip(cast[0], world.surfaces.at(-1) ?? FLOOR); });
    if (hours) {
      // Everyone goes somewhere every now and then, one after the other.
      const life = n => at(3700, () => {
        const c = cast[n % cast.length], hour = (time - t0) / HOUR;
        if (the.exit) return;
        if (c && !paused && c.on && !(is('one gets stuck') && c === cast[0] && hour > 1)) trip(c, world.surfaces.at(n % (world.surfaces.length + 1)) ?? FLOOR);
        life(n + 1);
      });
      life(0);
      const frames = () => at(10000, () => { if (!the.exit) { say({ kind: 'frames', ms: 10000, still: 10, calm: 0, active: 220, fast: 20 }); frames(); } });
      frames();
      at(HOUR, () => {
        if (is('an error after an hour')) say({ kind: 'error', message: 'Error: oops\n  at somewhere' });
        if (is('its page crashes')) say({ kind: 'started', companions: ids });
        if (is('one is lost')) { cast.splice(2, 1); where(); }
        if (is('it falls silent')) silent = true;
        if (is('it is gone')) the.exit = { code: null, why: 'signal SIGSEGV' };
      });
    }
    return the;
  }
  // The system's compositor: 2 % of a core by itself, 3 more for the app's window and a tenth for each on it.
  let composedAt = 0, composed = 50;
  function compositor() {
    const n = app?.exit === null ? app.drawn() : 0, seconds = composed += (time - composedAt) / 1000 * (0.02 + (n && 0.03 + 0.001 * n));
    composedAt = time;
    if (is('the compositor says nothing')) throw new Error('made up\n  and more');
    return { pid: 2, key: 'compositor', kind: 'compositor', seconds, exact: system === 'Windows' ? seconds : null, memory: system === 'Windows' ? 9e7 + n * 1e5 : null, resident: 9e7 + n * 1e5, handles: null };
  }
  return { system, compositor, cast: CAST, skin: SKIN, clock, windows, startApp, screen: { width: W, height: H, scale: 1, work: { x: 0, y: 25, width: W, height: 755 } }, cpuLimit: 20,
    picture: () => {}, tryPicture: () => 'made up' };
}
