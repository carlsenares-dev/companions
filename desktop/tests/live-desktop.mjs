// A made-up desktop for tests/live-checks.test.mjs, live-long.test.mjs and live-many.test.mjs: a screen, windows, the
// pointer, the app with its companions and its debug log, all as numbers on a clock that jumps from one event to the next.
// It does what the app should do, except for what `wrong` names (each is something the live test has to notice, or must
// not blame on the app). With `hours` everyone has a life of their own, and the app has processes that use something.
// Asked to measure (COMPANIONS_DEBUG=measure) it also says what its frames cost, more with everyone who is there. It
// snows when that is switched on, for as long as in the app, and `begins` is the wall clock's time at the start.
// `versions`: { its name: what is different in that version of the app }, for a run with two (`work`: it takes so many times
// the usual; `older`: its page doesn't note everything yet; `wrong`: more that only it does).
import { readFileSync } from 'node:fs';
import { hatWork, readKept, withId, writeDraft } from '../../engine/made-file.js';
import { blockChoice, EVERYONE } from '../../engine/made-name.js';
import { writeColor, writeHat } from '../../engine/own-file.js';
import { shaken } from '../../engine/shake.js';
import { colorChoice } from '../../engine/skins.js';
import { showerAt } from '../../engine/weather/showers.js';
import { STARTS } from '../../maker/editor/hat-starts.js';
import { STRINGS } from '../../ui/strings.js';
import { LEVELS, rateOf } from '../app/pacing.js';
import { appOf, CORNERS, looks, RIBBONS, STRIPE } from './live/cast.mjs';
import { NotTested } from './live/driving.mjs';
import { Log } from './live/log.mjs';
import { judgePainted, NO_PAINTED } from './live/painted.mjs';
import { NOTHING_OF_IT } from './live/windows.mjs';

// What the control says of a picture with its element and its canvas (at 20 and 80 on a page that lies at 40, 230), and no text.
function onlyCanvas() {
  const width = 500, height = 400, data = new Uint8Array(width * height * 4).fill(255);
  for (const from of [60, 120]) for (let y = 250; y < 290; y++) for (let x = from; x < from + 40; x++) data.set([255, 128, 0], (y * width + x) * 4);
  return judgePainted({ width, height, data }, { left: 40, top: 230, screen: 500 });
}

const W = 1200, H = 800, TALL = 39, HZ = 2e9;   // (HZ: cycles the processor counts in a second)
export const CAST = { players: ['bit', 'robot'], four: ['bit', 'robot', 'byte', 'qubit'],
  ways: ['bit', 'robot'].flatMap(id => ['jetpack', 'hook', 'wormhole', 'parachute'].map(key => ({ id, key }))) };
const OWN = { key: 'win:5e7', x: 300, y: 200, width: 500, height: 400 };   // the settings window
// The two companions the pointer clicks at: where they stand, how wide and tall they are, and their parts that take
// clicks ([left, top, right, bottom] from the feet), all in pixels. Everyone else takes them on all of the body.
const SHAPES = {
  [CORNERS.id]: { x: 300, half: 72, tall: 147, parts: [[-76, -154, -56, -128], [56, -154, 76, -128], [-76, -22, -56, 4], [56, -22, 76, 4]] },
  [RIBBONS.id]: { x: 800, half: 48, tall: 60, parts: [[-52, -64, 52, 4]] },
};
// Where the two of the part `snow` stand on the floor, and how large a ball is.
const IN_SNOW = { bit: 300, robot: 800 }, R = 12;
// A skin's file, and what comes of it.
const SKIN = { file: '/made-up/Nova.png', name: 'Nova', looks: 'c0ffee00' }, MADE = 'my-000000000001';
// One made in the editor, by what it does now and then: that is part of its looks.
const THIRD = 'my-000000000003', SECOND = 'my-000000000002', DRAWING = 'the second one, unfinished', BY_ITSELF = ['peekaboo', 'topple', 'colorcycle'], picked = (idle, picks = idle) => ({ name: 'Moss', looks: idle.join(), moves: { idle }, picks: { idle: picks } });
const OWN_PLAYER = 'my-000000000004', OWN_PICTURE = 'my-000000000005', HAT = 'my-000000000006', COLOR = 'my-000000000007',
  HALF = 'my-000000000008', PICTURE = '/made-up/Fig.png';
const stripeText = readFileSync(STRIPE, 'utf8'), stripe = readKept(stripeText).block.id;
function ownCompanion(file, id, name) {
  const text = withId(readFileSync(new URL(`../../tools/fixtures/made/${file}.json`, import.meta.url), 'utf8'), id);
  return { text, name, looks: looks(readKept(text).design) };
}
const ownPlayer = ownCompanion('player-skin-with-paint', OWN_PLAYER, SKIN.name), ownPicture = ownCompanion('picture-front', OWN_PICTURE, 'Fig');
// The cap to begin with, with the square in the middle of the grid in red.
const START = STARTS.find(({ key }) => key === 'cap'), cap = id => ({ id, name: 'Cap', colors: START.colors, rows: START.art.map((row, y) => (y === 2 ? `${row.slice(0, 6)}b${row.slice(7)}` : row)) });
const capDraft = id => writeDraft({ source: hatWork({ for: EVERYONE, hat: cap(id), start: 'cap', over: 'bit' }) });

export function desktop({ wrong = [], system = 'macOS', hours = false, begins = 0, versions = {} } = {}) {
  let version = {};                                               // (of the app that runs)
  const is = what => wrong.includes(what) || Boolean(version.wrong?.includes(what));
  // ---------- the clock ----------
  let time = 0, order = 0;
  const due = [];
  const at = (ms, fn) => { due.push({ t: time + ms, n: ++order, fn }); due.sort((a, b) => a.t - b.t || a.n - b.n); };
  const clock = { now: () => begins + time, async sleep(ms) {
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
  const open = new Map(), openedAt = new Map(), texts = new Map();   // key -> frame, when it was opened, and the text in it: { lines, top: the first that shows, scrolls }
  let stack = [], wholeScreen = null, keyboard = null;   // every window's key, the front one last; the full-screen one's; the one that is typed in
  const front = key => { stack = [...stack.filter(k => k !== key), key]; };
  // On macOS a full-screen window is on a Space of its own: either it is on the screen, or all others are. With Stage Manager only
  // the windows of the app in front are: the settings window, or the test's.
  let stage = false;
  const isAside = key => stage && (stack.at(-1) === OWN.key) !== (key === OWN.key) && !(key === OWN.key && is('Stage Manager leaves the settings window'));
  const onScreen = key => system !== 'macOS' || (!isAside(key) && (!wholeScreen || (stack.at(-1) === wholeScreen) === (key === wholeScreen)));
  let app = null, next = 30;
  const changed = () => at(20, () => { if (app?.exit === null) app.changed(); });
  if (is('another window')) { open.set('win:7', { x: 700, y: 200, width: 400, height: 300 }); front('win:7'); }
  let looked = 0;                            // how often a question of the system's was looked at
  const held = new Set(), pointer = { x: 600, y: 100, down: false }, clicks = new Map();
  const got = w => { if (!clicks.has(w)) clicks.set(w, { down: 0, up: 0 }); return clicks.get(w); };
  const inside = (f, { x, y }) => x >= f.x && x < f.x + f.width && y >= f.y && y < f.y + f.height;
  // Another program's window over the right half of Corners.
  const covered = ({ x, y }) => is('another window is in front there') && inside({ x: 310, y: 600, width: 90, height: 170 }, { x, y });
  // Whether the system shows animations, what the test switched of that, and when somebody last touched the mouse: hours ago.
  const switched = [];
  // The folders that files are saved in, each { name: text }, those that take none, the system's windows for saving, the front
  // one first, and what macOS asks in front of everything. A window for saving: `name` as proposed, the `place` typed into it,
  // what the system `asks` there, and `chosen(place)`, which tells the app; null for none.
  const DOCUMENTS = '/documents', folders = new Map([[DOCUMENTS, new Map()]]), locked = new Set(), savers = [];
  let question = null;
  const places = {
    documents: system === 'macOS' ? { folder: DOCUMENTS, name: 'test.companion.json' } : null,
    fresh(name) { const folder = `/saved/${name}`; if (folders.has(folder)) throw new Error(`${folder} is there already`); folders.set(folder, new Map()); return folder; },
    names: folder => [...folders.get(folder).keys()].sort(),
    read: (folder, name) => folders.get(folder).get(name) ?? null,
    write(folder, name, text) { folders.get(folder).set(name, text); },
    lock(folder) { if (is('every folder can be written to')) return false; locked.add(folder); return true; },
    unlock(folder) { locked.delete(folder); },
    clearDocuments() { folders.get(DOCUMENTS).clear(); },
    // (On macOS nobody looks into somebody's folders.)
    opensIn() {},
    lookedIn: () => (system === 'macOS' ? [] : [DOCUMENTS]),
    strays: starts => places.lookedIn().flatMap(folder => places.names(folder).filter(name => starts.some(start => name.startsWith(start))).map(name => ({ folder, name }))),
    clearStrays: starts => places.strays(starts).map(({ folder, name }) => { folders.get(folder).delete(name); return `${folder}/${name}`; }),
  };
  function choose(one, place) { savers.splice(savers.indexOf(one), 1); at(50, () => one.chosen(place)); }
  let watched = null, animations = !is('the system shows no animations'), touched = -200 * 60000;
  // Windows' scale; whether its taskbar hides itself, and is out then; the window somebody has by its title bar: { w, x, y: where, is: how it goes }.
  let scaled = 1, hides = false, isOut = false, turned = 0, grabbed = null, dragStalled = false;   // (turned: when it came out or went)
  let barReadStalled = false;
  const barMovesAgain = () => is('the taskbar moves again before the companion settles');
  const stopsOnly = () => is('they come along only when the moving window stops');
  function dragged() {
    const out = hides && pointer.y >= (isOut ? 780 : H - 1) && !is('the taskbar does not come out');
    if (out !== isOut) {
      isOut = out; turned = time; changed();
      if (out && barMovesAgain()) at(900, changed);
    }
    if (!grabbed) return;
    const { w, x, y } = grabbed, far = Math.abs(pointer.x - pointer.from), to = { ...w.frame, x: pointer.x - x, y: pointer.y - y };
    const goes = () => {
      open.set(w.key, to); changed();
      if (stopsOnly() && grabbed?.w === w) {
        const moved = grabbed.moved = time;
        at(100, () => { if (grabbed?.moved === moved) changed(); });
      }
    };
    grabbed.is = shaken(grabbed.is, { at: time, x: to.x, y: to.y, w: to.width, h: to.height });
    if (is('a dragged window comes along a moment later')) at(200, goes); else goes();
    if ((grabbed.is.thrown && !is('nobody is shaken off')) || (is('any drag throws them off') && far > 100)) at(30, () => app.throwsOff(w.key));
  }
  // How far above its edge the picture shows a companion.
  const tryPicture = async () => {
    if (is('there is no picture of the screen')) return { why: 'no picture: made up' };
    const missing = ['the companion is not in the picture', 'nothing painted is shown', 'the control shows no text', 'the control can not tell'].find(is), seen = { window: true, companion: !missing, text: `the companion ${missing ? 'is MISSING' : 'is there'}` };
    const painted = { 'nothing painted is shown': { shown: false, why: NO_PAINTED }, 'the control shows no text': onlyCanvas(), 'the control can not tell': { shown: null, why: 'made up' } }[missing] ?? { shown: true };
    return missing && system === 'macOS' ? { ...seen, painted } : seen;
  };
  const underFeet = ({ body, edge }) => (is('the picture can not tell') ? { why: 'made up' } : { rows: edge - body.b + (is('a gap at a larger scale') && scaled > 1 ? 2 : is('a gap above the taskbar') && edge >= 780 ? 3 : 0) });
  const windows = {
    pid: 9,
    async open(frame) { const id = ++next, w = { id, key: `win:${id.toString(16)}`, frame }; open.set(w.key, frame); openedAt.set(w.key, time); held.add(w); if (is('a new window opens behind')) stack.unshift(w.key); else front(w.key); if (!is("the test's window never gets the keyboard")) keyboard = w.key; changed(); return w; },
    async hasKeyboard(w) { return keyboard === w.key; },
    // What the app is to macOS, and all windows, the one in front first.
    async app() { return app.toSystem(); },
    async who() {
      const ids = stack.filter(key => open.has(key) && onScreen(key)).map(key => ({ key, id: parseInt(key.slice(4), 16), pid: windows.pid, layer: 0 })), its = app.onScreen();
      const order = [...ids, ...its.filter(w => w.layer === 0)].sort((a, b) => stack.indexOf(b.key) - stack.indexOf(a.key));
      return { front: keyboard === OWN.key ? app.pid : keyboard === 'finder' ? 100 : windows.pid, name: keyboard === 'finder' ? 'Finder' : '', order: [...its.filter(w => w.layer), ...order] };
    },
    async hide() { app.hidden(); },
    async reopen() { app.command({ do: 'openSettings' }); },
    async dock(pid, what) {
      if (is('other programs can not be looked at')) return { icons: 0, why: 'made up' };
      if (what !== 'look' && is('it has no icon in the Dock')) throw new Error('it has no icon in the Dock');
      if (what === 'quit' && is('there is no Quit in its menu in the Dock')) throw new Error('there is no Quit in its menu in the Dock');
      return { icons: app.icon(what), why: null };
    },
    async stageManager(on) {
      if (is('Stage Manager can not be switched on')) return 'made up';
      stage = on && !is('Stage Manager does nothing here');
      changed();
      return null;
    },
    // The pointer: what is under it is the app's overlay where that takes clicks, else the front window there.
    async point({ x, y, moves }) {
      if (is('the pointer can not be moved')) return;
      if (grabbed && is('the machine stalls during the drag') && !dragStalled && Math.abs(x - pointer.from) > 100) {
        dragStalled = true;
        await clock.sleep(1600);
      }
      Object.assign(pointer, { x, y: y + (moves ? 1 : 0) }); dragged(); app.pointed();
    },
    async pointer() { return { ...pointer, ...((is('the pointer can not be moved') || is('its button can not be pressed')) && { why: 'made up' }) }; },
    async button(down) {
      if (is('its button can not be pressed')) return;
      Object.assign(pointer, { down, from: pointer.x });
      const mine = [...held].findLast(w => stack.includes(w.key) && inside(open.get(w.key), pointer)), over = app.pressed(down);
      if (mine && over !== true && !covered(pointer)) got(mine)[down ? 'down' : 'up']++;
      const f = mine && open.get(mine.key);
      grabbed = down && f && pointer.y < f.y + 30 && !is('a title bar can not be taken') ? { w: mine, x: pointer.x - f.x, y: pointer.y - f.y, is: null } : null;
      if (!down && is('they come along only once the window is let go')) changed();
    },
    async frame(w) { w.frame = open.get(w.key) ?? w.frame; return { ...w.frame, dpi: 96 * scaled }; },
    async screen() { return { width: W, height: H, scale: 1, work: { x: 0, y: 25, width: W, height: (hides ? H : 780) - 25 } }; },
    async scale(steps) {
      if (is('the scale can not be changed')) return 'made up';
      scaled = 1 + Math.min(steps, is('the scale stays as it is') ? 0 : is('only two larger scales') ? 2 : 3) / 4;
      if (!is('the app misses another scale')) at(500, () => app?.scaled());
      return null;
    },
    async hideTaskbar(on) {
      if (is('the taskbar can not be hidden')) return 'made up';
      hides = on;
      changed();
      return null;
    },
    // (It is on its way for a moment.)
    async taskbar() {
      if (!hides) return 780;
      if (!isOut) return H - 2;
      if (is('a look at the taskbar stalls') && !barReadStalled && time - turned >= 400) {
        barReadStalled = true;
        await clock.sleep(1600);
      }
      const age = time - turned;
      if (is('the taskbar never stands still') || (is('the taskbar moves past the deadline') && age <= 5000)) return 777 + Math.floor(age / 100) % 2;
      if (age < 150) return 786;
      return barMovesAgain() && age < 650 ? 777 : 780;
    },
    async clicks(w) { return { ...got(w) }; },
    async got(w) { return { down: got(w).down }; },
    async over(w, at) { return covered(at) ? 'a window of somebody' : inside(open.get(w.key), at) ? null : NOTHING_OF_IT; },
    async place(w, frame) { w.frame = frame; open.set(w.key, frame); changed(); return w; },
    async clock() { return ticks(); },
    async write(w, lines) { texts.set(w.key, { lines, top: 0, scrolls: 0 }); changed(); },
    async scroll(w, line) {
      const text = texts.get(w.key);
      if (!is("the test's text does not scroll")) { Object.assign(text, { top: line, scrolls: text.scrolls + 1 }); changed(); }
      return text.top;
    },
    async drag(w, { x, y }) { w.frame = { ...w.frame, x, y }; open.set(w.key, w.frame); changed(); return ticks(); },
    // (Put there by the system itself, which nobody is refused.)
    async warp({ x, y }) { Object.assign(pointer, { x, y }); app?.pointed(); return ticks(); },
    async nudge() {
      const before = time - touched, refused = is('the pointer can not be moved');
      if (!refused && !is('a touch of the mouse does not count')) touched = time;
      await clock.sleep(100);
      return { idle: [before, time - touched], animations, why: refused ? 'made up' : null };
    },
    async animate(on) {
      if (is('the animations can not be switched')) return 'made up';
      switched.push([on, app?.exit === null ? 'while the app ran' : app ? 'after it' : 'before it']);
      animations = on;
      return null;
    },
    // (The registry's number is a quarter too high, as it may be.)
    async rate() { return system === 'macOS' ? null : { ...(is("the processor's rate can not be told") ? { why: 'made up' } : { hz: HZ }), registry: 2500 }; },
    async watch(w) { if (!held.has(w)) throw new Error('no such window'); watched = { from: ticks(), begun: time }; },
    // (Its turn comes 1 ms late, and drawing waits for whoever is on the screen. Turns that were missed don't come later.)
    async watched() {
      const n = app?.exit === null ? app.drawn() : 0, late = [];
      for (let due = watched.begun + 33, i = 0; due <= time; i++) {
        const turn = 1 + (is('the computer stands still for a while') ? app?.stands(due) ?? 0 : 0);
        late.push([turn, turn + 3 + n / 2 + (i % 300 ? 0 : n)]);
        due += 33 * (Math.floor(turn / 33) + 1);
      }
      return { from: watched.from, to: ticks(), late };
    },
    async minimize(w) { open.delete(w.key); changed(); },
    async restore(w) {
      open.set(w.key, w.frame);
      front(w.key);
      if (system === 'macOS' && !is("the test's window never gets the keyboard")) {
        if (is('Finder comes forward on Hide')) at(100, () => { keyboard = w.key; });
        else keyboard = w.key;
      }
      changed();
      return w;
    },
    async savers(pid, own) {
      if (is('other programs can not be looked at')) return { open: [], saw: '', why: 'made up' };
      const behind = own !== OWN.key || is('the window for saving opens behind'), shown = system === 'macOS' ? savers.slice(0, 1) : savers;   // (there the second waits for the first)
      if (is('the window for saving looks unknown') && shown.length) return { open: [], saw: 'a sheet with 3 parts', why: null };
      const building = asks => (asks && time < asks.ready ? { ...asks, buttons: [] } : asks);
      const inAnyOrder = asks => (asks && system === 'macOS' && ++looked % 2 ? Object.fromEntries(Object.entries(asks).reverse()) : asks);   // (as the helper on macOS gives it)
      return { open: shown.map(({ place, name, asks }) => ({ name: place?.name ?? name, at: DOCUMENTS, above: !behind, how: behind ? 'the settings window is in front of it' : 'in front of it', asks: inAnyOrder(building(asks)) })), saw: shown.length ? 'a sheet' : '', why: null };
    },
    async fill(pid, place) { if (is('nothing can be typed there')) return 'made up'; savers[0].place = place; return null; },
    async press(pid, button) {
      const [one] = savers, { asks } = one ?? {};
      if (!one || Boolean(asks) !== ['yes', 'no'].includes(button) || time < asks?.ready) return `there is no button for "${button}"`;
      const place = one.place && is('what is typed there does not count') ? { folder: DOCUMENTS, name: one.name } : one.place;
      if (button === 'yes') {
        if (!is('its question stays after "yes"')) at(100, () => { one.asks = null; choose(one, place); });
        return null;
      }
      one.asks = null;
      if (button === 'cancel') choose(one, null);
      if (button !== 'save') return null;
      if (locked.has(place.folder) && is('the system refuses the folder itself')) one.asks = { text: 'You may not save there.', buttons: ['OK'], replaces: false };
      else if (folders.get(place.folder).has(place.name) && !is('the system never asks first')) {
        one.asks = { text: `${place.name} is there already. Replace it?`, buttons: ['Cancel', 'Replace'], replaces: true, ready: is('its question is built slowly') ? time + 400 : 0 };
        if (is('its question goes away by itself')) { const { asks } = one; at(300, () => { if (one.asks === asks) { one.asks = null; choose(one, place); } }); }
        if (is('it writes before the answer') && !locked.has(place.folder)) places.write(place.folder, place.name, 'new');
      } else if (place.folder === DOCUMENTS && is('macOS asks about the documents')) question = { text: 'It would like to access your Documents folder.', no() { locked.add(DOCUMENTS); choose(one, place); } };
      else choose(one, place);
      return null;
    },
    async question({ refuse = false } = {}) {
      const asked = question;
      if (asked && refuse) { question = null; asked.no(); }
      return { text: asked?.text ?? null, why: null };
    },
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
  function startApp(part, { settings, made = [], env = {}, flags = '', start = 1, version: which }) {
    version = versions[which] ?? {};
    // (An hour later everything takes half as long again.)
    const slow = (version.work ?? 1) * (is('the computer gets slower and slower') ? 1 + time / 7200000 : 1);
    if (start === 1) disks.set(part, { cast: ['bit'], made: new Map(), bin: new Map(), drafts: new Map(), values: { ...settings } });
    const disk = disks.get(part);
    if (start > 1 && is('gone after a restart')) { disk.made.clear(); disk.cast = ['bit']; }
    if (start > 1 && is('off the screen after a restart')) disk.cast = ['bit'];
    if (start > 1 && is('looks different after a restart')) for (const c of disk.made.values()) c.looks = 'bad';
    if (start === 4 && is('back after a restart')) { disk.made.set(MADE, { name: 'Ada', looks: SKIN.looks }); disk.cast = ['bit', MADE]; }
    if (start > 1 && settings) disk.values = { ...settings };
    if (part === 'own' && start === 2 && is('the own color is lost on restart')) disk.made.delete(COLOR);
    if (part === 'own' && start === 3 && is('the unfinished hat is lost on restart')) disk.drafts.delete(HALF);
    const savedChoice = id => JSON.parse(disk.values[`companion.${id}`] ?? '{}');
    const t0 = time, log = new Log(null);
    log.read = () => log.entries.length;
    const label = 'overlay-0', FLOOR = { id: 'floor', ownerId: null, kind: 'edge', x1: 0, x2: W, y: 780 };
    const say = e => log.entries.push(JSON.parse(JSON.stringify({ t: time - t0, qpc: ticks(), overlay: label, ...e })));
    const measures = flags.split(',').includes('measure') && !is('knows nothing of measuring');
    const awake = flags.split(',').includes('awake'), rests = measures && !awake;   // (then all of them nap)
    const ids = (env.COMPANIONS_DEBUG_COMPANIONS?.split(',') ?? [...disk.cast]).filter(id => !(is('one never comes') && id === 'robot'))
      .filter(id => !id.startsWith('my-') || disk.made.has(id) || made.some(m => m.id === id));
    if (is('a different companion comes')) ids[ids.indexOf('robot')] = 'byte';
    const spot = id => SHAPES[id]?.x ?? (part === 'snow' ? IN_SNOW[id] : undefined);
    const startsAt = (id, i) => (is('they start close together') ? 200 + i * 60 : spot(id) ?? 200 + i * 60);
    const placed = (id, i) => ({ id, on: 'floor', dx: startsAt(id, i), x: startsAt(id, i), y: 780, trip: 0, ...disk.made.get(id) }), cast = ids.map(placed);
    // Its weather. Flakes fall for 17 s longer than a shower lasts, only some where the system showed no animations when it was
    // started, and none after ten minutes without input: the snow that lies grows all the same. It is gone ten seconds after
    // it was switched off. `spent`: how long it fell and lay so far, in seconds.
    const FLAKES = animations ? 100 : 37;
    const HEAPS = 3, sky = { on: false, started: 0, offAt: null, lies: false, failed: false, strips: 0, falls: 0, spent: { falling: 0, lying: 0 } };
    const snowing = t => sky.on && !sky.failed && !is('it never snows') && Boolean(showerAt(t, settings['weather.often'] ?? 'sometimes', sky.started));
    const flakes = () => (!is('it makes no flakes') && (awake || time - touched <= 600000) && (snowing(clock.now()) || snowing(clock.now() - 17000)) ? FLAKES : 0);
    function weatherNow() {
      if (sky.failed) return null;
      const falling = flakes();
      if (falling || snowing(clock.now())) sky.lies = !is('no snow stays');
      if (!sky.on && (sky.offAt === null || (time - sky.offAt > 10000 && !is('snow stays when it is switched off')))) return null;
      return { flakes: falling, heaps: sky.lies ? HEAPS : 0, strips: sky.strips, ...(!is('its log says nothing of big snowfalls') && { big: is('a big snowfall') }) };
    }
    // Asked once for each frame. (Lying snow that keeps them up does so for the first one of every minute. A snowball that
    // somebody throws is in the air for the first second of it.)
    let minute = 0;
    function forFrames() {
      const now = weatherNow(), first = Math.floor(time / 60000) !== minute;
      minute = Math.floor(time / 60000);
      if (now && time % 60000 < 1000 && is('snowballs are thrown')) return 'fast';
      return now?.flakes ? (is('snow wants the fast pace') ? 'fast' : 'drift') : now && first && is('lying snow keeps the frames up') ? 'drift' : 'still';
    }
    // Called every two seconds.
    function snows() {
      const now = weatherNow();
      if (!now) return;
      sky.spent[now.flakes ? 'falling' : 'lying'] += 2;
      sky.strips += now.flakes ? 2 * HEAPS * (is('snow is drawn too often') ? 9 : 2) : is('lying snow is drawn again') ? 1 : 0;
      if (now.flakes && is('the weather ends') && sky.spent.falling === 100) { sky.failed = true; say({ kind: 'error', message: 'The weather ended: oops' }); }
    }
    const forSnow = () => sky.spent.falling * (is('snow costs too much') ? 0.1 : 0.02) + sky.spent.lying * (is('lying snow costs something') ? 0.02 : 0);
    const inMemory = () => (sky.on && is('snow takes memory') ? 20 : 0) + (is('snow leaves memory behind') ? 40 * sky.falls : 0);

    // Its processes: the app, the web views' shared ones, the overlay's page, and one for each settings window. On macOS that
    // one goes a moment after the window is closed, and in the measurements only half an hour later: they have to allow for
    // one that stays. Memory goes up in minutes and comes down at once, as a page's does.
    const pages = [], MB = 1e6, HOUR = 3600000;
    function processes() {
      const t = time - t0, hour = t / HOUR, used = share => (t - (is('works on while paused') ? 0 : rested + (halted ? time - haltedAt : 0))) / 1000 * share;
      // (Windows' own count misses four fifths of it.)
      const counted = seconds => (system === 'Windows' ? { seconds: seconds / 5, exact: null, cycles: seconds * HZ } : { seconds, exact: seconds });
      const of = (kind, memory, seconds, key = kind) => ({ pid: 1, key, kind, ...counted(seconds), memory: Math.round(memory * MB), resident: 0, handles: system === 'Windows' ? 300 : null });
      const closes = is('each settings window leaves something behind') ? 10 : is('each settings window leaves 4 MB') ? 4 : 0;
      const saw = (t / 47000 % 5) * 2 + Math.sin(t / 97000) * 3, more = closes ? closes * pages.filter(p => p.closed !== null).length : is('memory grows') ? 20 * hour : is('memory grows in the second hour') ? Math.max(0, hour - 1) * 60 : is('each line leaves something behind') ? 0.02 * named.size : 0;
      const crashed = is('its page crashes') && hour > 1;
      return [of('app', 60, used(0.01)), of('gpu', 80 + Math.sin(t / 61000) * 2, used(0.03)), of('network', 10, 1),
        of('page', 130 + saw + more + (measures ? cast.length : 0) + inMemory(), crashed ? used(0.05) : used(is('it works more and more') ? 0.1 + 0.04 * hour : measures ? slow * (rests ? 0.004 : 0.02) * cast.length : 0.1) + forSnow() + 2, crashed ? 'page again' : 'page'),
        ...pages.filter(p => p.closed === null || is('closed windows stay') || (is('closed windows go late') && time - p.closed < 60000) || (system === 'macOS' && time - p.closed < (hours || measures ? HOUR / 2 : 1500))).map((p, i) => of('page', 90, 3, `settings ${pages.indexOf(p)}`))];
    }
    const the = { log, exit: null, pid: 1, processes, async end() { savers.length = 0; }, cpuSeconds: () => time / 1000 * (is('busy at rest') ? 0.9 : 0.05),
      settings: () => ({ ...disk.values }), made: () => [...disk.made].map(([id, c]) => ({ id, ...c })),
      text: id => (disk.made.has(id) ? JSON.stringify(disk.made.get(id)) : null), reports: () => (is('the system notes a hang') ? ['companions.hang'] : []) };
    let world, own = null, ghost = null, full = false, paused = false, halted = false, haltedAt = 0, rested = 0, tickets = 0, silent = false, asks = 0;
    let minimized = false, refuses = false, refusesDrafts = false, sent = 0;
    let works = [0, 0];   // (from when to when its settings window's page is busy)
    // What it is to macOS: in the Dock, hidden (Cmd+H), and how often it left the Dock.
    let inDock = false, hidden = false, left = 0;
    if (keyboard === OWN.key) keyboard = null;
    the.toSystem = () => {
      const active = keyboard === OWN.key;
      return { kind: inDock ? 'regular' : 'accessory', active, hidden, menuBar: active && inDock && !is("the menu bar stays another app's") };
    };
    // The companions' own window. (The app has another at their level, which stays whatever becomes of that one.)
    const theirs = () => {
      const staged = own && isAside(own);
      if ((hidden && is('Hide hides the companions')) || (staged && is('Stage Manager takes the companions along'))) return [];
      return [{ key: 'overlay', id: 1, layer: 21, frame: staged && is('Stage Manager sets the companions aside') ? { x: 10, y: 300, width: 160, height: 100 } : { x: 0, y: 0, width: W, height: H } }];
    };
    the.onScreen = () => [
      ...theirs(), { key: 'another', id: 3, layer: 21, frame: { x: 0, y: 0, width: 200, height: 30 } },
      ...(own && !minimized && !hidden && onScreen(own) ? [{ key: own, id: parseInt(own.slice(4), 16), layer: 0 }] : []),
      ...(left && own && is('the old settings window stays there') ? [{ key: 'old', id: 2, layer: 0 }] : []),
    ].map(w => ({ ...w, pid: the.pid }));
    let previous;
    const givesBack = () => { if (keyboard === OWN.key) keyboard = previous ?? [...held].at(-1)?.key ?? null; };
    the.hidden = () => { hidden = true; givesBack(); if (is('Finder comes forward on Hide')) keyboard = 'finder'; the.changed(); };
    the.icon = what => {
      if (what === 'click' && !is('a click on its icon does nothing')) comeForward();
      if (what === 'quit' && is('Quit in the Dock asks nobody')) end();
      else if (what === 'quit' && is('Quit in the Dock only says that it asks')) { say({ kind: 'dock', quit: true }); end(); }
      else if (what === 'quit' && !is('Quit in the Dock does nothing')) { say({ kind: 'dock', quit: true }); the.command({ do: 'quit' }); }
      return inDock ? 1 + (left && is('a second icon stays in the Dock') ? 1 : 0) : 0;
    };
    const getsIntoDock = () => { inDock = !is('it never comes into the Dock'); };
    // The keyboard goes back to the test's window, and then it is a menu bar app again.
    function leavesDock() {
      const leaves = () => { if (own || is('it stays in the Dock')) return; inDock = false; left++; };
      if (is('it leaves the Dock with the keyboard')) { leaves(); at(300, () => { if (!own) givesBack(); }); } else { givesBack(); at(100, leaves); }
      if (is('it gives the keyboard to Finder on close')) keyboard = 'finder';
    }
    the.refuseCompanions = on => { refuses = on; };
    the.refuseDrafts = on => { refusesDrafts = on; };
    the.drafts = () => [...disk.drafts].map(([id, text]) => ({ id, text }));
    the.keptFiles = () => [...disk.made].map(([id, { text }]) => ({ id, text }));

    const surface = id => (id === 'floor' ? FLOOR : world.surfaces.find(s => s.id === id));
    function where() {
      if (silent || (is("the settings window's page holds the overlay up") && time > works[0] && time < works[1])) return;
      say({ kind: 'where', width: W, height: H, paused, companions: cast.map(c => {
        const s = c.on && surface(c.on), { half, tall } = SHAPES[c.id] ?? { half: 20, tall: TALL }, body = { l: c.x - half, t: c.y - tall, r: c.x + half, b: c.y };
        return { id: c.id, x: c.x, y: c.y, size: 3, body, outside: Math.max(0, -body.t), on: c.on, owner: c.on?.startsWith('win:') ? c.on.replace(':top', '') : null,
          rest: 'stand', edge: s ? { x1: s.x1, x2: s.x2, y: s.y } : null, moving: !c.on && !c.away, to: c.to ?? null, idle: Boolean(c.on), shown: !c.away, held: Boolean(c.held), asleep: rests, ...(c.thrown && { thrown: true }),
          ...(c.looks && { looks: c.looks }), ...(part === 'own' && ownLooks(c.id)) };
      }) });
    }
    // It sets off, is in the air half-way, and lands (a newer trip or a fall ends it).
    function trip(c, to, { up = 40, sideways = 30, ms = 800, then = () => {} } = {}) {
      const mine = ++c.trip, y = c.y;
      Object.assign(c, { on: null, to: to.id });
      where();
      // (While everyone is paused nothing goes on.)
      const waits = () => (halted && !is('Pause stops nobody')) || (savers.length > 0 && is('the window for saving stops everyone'));
      const later = (wait, fn) => at(wait, () => (waits() ? later(100, fn) : fn()));
      later(ms / 2, () => {
        if (c.trip === mine) { c.y = Math.min(y, to.y) - up; c.x += sideways; where(); }
        later(ms / 2, () => {
          if (c.trip === mine) {
            const s = surface(to.id) ?? FLOOR;
            c.dx = spot(c.id) ?? 100 + 37 * (++asks % 5) + (c.id === 'bit' ? 0 : 60);
            Object.assign(c, { on: s.id, to: null, x: s.x1 + c.dx, y: s.y });
            where();
            keepsFree();
          }
          then();
        });
      });
    }
    // Text kept free: a moment after something changed, whoever is over a window goes to the nearest place on the floor that is over none.
    // Without one it is out of sight until there is.
    function keepsFree() {
      if (settings?.['desktop.places.keepFree'] !== 'true') return;
      const isOver = x => world.occluders.some(o => Math.min(x + 20, o.r) > Math.max(x - 20, o.l) && o.b > FLOOR.y - TALL + 3 && o.t < FLOOR.y - 3);
      at(600, () => {
        for (const c of cast) {
          const lies = c.on ? c.on === 'floor' && isOver(c.x) : Boolean(c.away);
          if (!lies || c.held || (c.on && is('they stay over a window'))) continue;
          const free = is('they find no room where there is some') ? [] : Array.from({ length: W / 20 - 3 }, (_, i) => 40 + 20 * i).filter(x => !isOver(x)).sort((a, b) => Math.abs(a - c.x) - Math.abs(b - c.x));
          if (!free.length && is('the last ones stay all the same')) continue;
          if (!free.length) { if (is('one without a place is taken off the screen')) cast.splice(cast.indexOf(c), 1); else Object.assign(c, { on: null, to: null, away: true, trip: c.trip + 1 }); where(); if (is('they come and go')) at(2000, () => { Object.assign(c, { on: 'floor', away: false }); where(); }); continue; }
          if (c.away && is('nobody comes back')) continue;
          Object.assign(c, { on: 'floor', to: null, away: false, x: free[0], dx: free[0], y: FLOOR.y, trip: c.trip + 1 });
          where();
        }
      });
    }
    // The lines of a text at whose end there is room (every fourth is longer than the others): new names after each scroll.
    // (Nobody here goes there.)
    const named = new Set();
    function linesIn(windows) {
      if (is('names no lines')) return [];
      return windows.filter(w => texts.has(w.id)).flatMap(w => {
        const { lines, top, scrolls } = texts.get(w.id);
        return lines.slice(top, top + Math.floor((w.b - w.t) / 15)).flatMap((line, i) => (line.length < 20 ? [] : [{ id: `${w.id}:d0g${is('its lines keep their names') ? 0 : scrolls}l${i}:t`, ownerId: w.id, kind: 'text', x1: w.l + 8 * line.length, x2: w.l + 8 * line.length + 96, y: w.t + 15 * (i + 1) }]));
      }).map(s => (named.add(s.id), s));
    }
    the.changed = () => {
      const all = [...open].map(([key, f]) => ({ key, f }));
      if (((own && !minimized && !hidden) || ghost) && !is('settings left out')) all.push({ key: own || ghost, f: OWN });
      all.splice(0, all.length, ...all.filter(({ key }) => onScreen(key)));
      world = { occluders: all.map(({ key, f }) => ({ id: key, l: f.x, t: f.y, r: f.x + f.width, b: f.y + f.height, z: stack.indexOf(key) + 1 })),
        surfaces: all.filter(({ f }) => f.y >= (is('no room above') ? 27 : 45)).map(({ key, f }) => ({ id: `${key}:top`, ownerId: key, kind: 'edge', x1: f.x + 4, x2: f.x + f.width - 4, y: f.y })) };
      // Windows' taskbar: the floor is on top of it, or at the bottom of the screen when it hides itself. While it is out it is a place then, for whoever was on the floor.
      const wrongBar = is('its place is above the taskbar that comes out') || is('the taskbar moves past the deadline') || is('the taskbar never stands still') || barMovesAgain();
      const BAR = { id: 'taskbar:9:top', ownerId: 'taskbar:9', kind: 'bar', x1: 0, x2: W, y: wrongBar ? 777 : 780 };
      FLOOR.y = hides && !is('the floor stays where the taskbar was') ? H : 780;
      if (isOut && !is('a taskbar that comes out is no place') && (!barMovesAgain() || time - turned >= 900)) {
        world.surfaces.push(BAR);
        for (const c of cast) if (c.on === 'floor') c.on = BAR.id;
      }
      say({ kind: 'world', world: { ...world, surfaces: [...world.surfaces, ...linesIn(world.occluders)] } });
      heard('worlds', [++sent]);
      for (const c of cast) {
        const s = c.on && surface(c.on);
        const freezes = grabbed && (is('they come along only once the window is let go') || (stopsOnly() && time - grabbed.moved < 100));
        if (s) { if (!is('left behind') && !freezes) { c.x = s.x1 + c.dx; c.y = s.y; } } else if (c.on && !is('stays in the air')) trip(c, FLOOR, { up: 0, sideways: 0 });
      }
      where();
      keepsFree();
      dark = Boolean(own) && (dark || (is('never drawn again') && !inView()));
      if (inView() && !dark) for (const fn of pictures.splice(0)) at(16, fn);
    };
    // Where clicks go: the parts of everyone that take them, whether the overlay's window takes clicks now (while the
    // pointer is over a part, or its button holds somebody), and what comes to its page.
    const inHand = { id: null, from: null };
    let accepting = false, flickers = false, told = '';
    const partsOf = c => {
      if (is('nothing takes clicks')) return [];
      const { half, tall, parts: usual } = SHAPES[c.id] ?? { half: 20, tall: TALL }, whole = [[-half - 4, -tall - 4, half + 4, 4]];
      const parts = c.id !== CORNERS.id ? usual : is('one of its squares takes no clicks') ? usual.toSpliced(2, 1) : is('a place beside it takes clicks') ? [...usual, [-104, -146, -88, -130]] : usual;
      return (is('the whole box takes clicks') ? whole : parts ?? whole).map(([l, t, r, b]) => ({ left: c.x + l, top: c.y + t, right: c.x + r, bottom: c.y + b }));
    };
    // The snowball: robot makes one for a pointer that rests beside it. It is round: three boxes one inside the other.
    let snowOn = settings?.weather === 'snow', ball = null, trail = [], given = 0, deaf = false, ended = false, inSnow = [];   // inSnow: what stands in the snow, { x, ys: its balls' middles, from the lowest up }
    // (One that is under the pointer the moment it is there came to it: it takes no click until the pointer has left.)
    const ballParts = () => (!ball?.ready || ball.under ? [] : is('a click beside a ball is taken') ? [[-R, -R, R, R]] : [[-11, -5, 11, 5], [-8, -9, 8, 9], [-4, -11, 4, 11]])
      .map(([l, t, r, b]) => ({ left: ball.x + l, top: ball.y + t, right: ball.x + r, bottom: ball.y + b }));
    const round = (x, y) => [[-11, -5, 11, 5], [-8, -9, 8, 9], [-4, -11, 4, 11]].map(([l, t, r, b]) => ({ left: x + l, top: y + t, right: x + r, bottom: y + b }));
    const partsOfMan = man => (is('what stands in the snow takes no clicks') || (man.ys.length > 1 && is('two on one another take no clicks')) ? [] : round(man.x, man.ys.at(-1)));
    const manUnder = () => inSnow.find(man => partsOfMan(man).some(p => pointer.x >= p.left && pointer.x < p.right && pointer.y >= p.top && pointer.y < p.bottom));
    // A hill on the front window's upper edge, some time after the snow began: two boxes, one on top of the other, and the edge stays free.
    const snowsFrom = time;
    // (While that hill is waited for, one goes up there by itself.)
    if (part === 'snow' && is('somebody stands at the middle of a hill')) at(90000, () => { const c = cast.find(({ id }) => id === 'robot'), f = open.get(stack.at(-1)); if (c && f) { c.y = f.y; where(); } });
    // A window that came long after the snow began has too little on it for a ball.
    const isBare = () => (openedAt.get(stack.at(-1)) ?? 0) - snowsFrom > 60000;
    function hillParts() {
      const f = open.get(stack.at(-1));
      if (!f || !snowOn || time - snowsFrom < (is('somebody stands at the middle of a hill') ? 95000 : 20000) || is('no hill takes a press')) return [];
      const [from, to] = is('somebody stands at the middle of a hill') || is('somebody stands on the floor under a hill') ? [IN_SNOW.robot - 180, IN_SNOW.robot + 180] : [500, 600];
      return [[from, -14, to, is('a hill takes the title bar too') ? 30 : -6], [from + 30, -22, to - 30, -14]].map(([l, t, r, b]) => ({ left: l, top: f.y + t, right: r, bottom: f.y + b }));
    }
    const onHill = () => hillParts().some(p => pointer.x >= p.left && pointer.x < p.right && pointer.y >= p.top && pointer.y < p.bottom);
    const onBall = () => ballParts().some(p => pointer.x >= p.left && pointer.x < p.right && pointer.y >= p.top && pointer.y < p.bottom);
    function ballIs(state, more = {}) {
      const ready = state === 'lying' || state === 'offered';
      Object.assign(ball, { state, ready, ...(ready && !ball.ready && { since: time }), ...more });
      const { x, y, let: how, vx, vy } = ball;
      say({ kind: 'ball', state, x, y, r: R, ...(how && { let: how, vx, vy }) });
      decide();
    }
    function ballGoes(met = [], state = 'gone', on = null) {
      if (on) on.ys.push(on.ys.at(-1) - 1.7 * R); else if (state === 'put') inSnow.push({ x: ball.x, ys: [ball.y] });
      say({ kind: 'ball', state, was: ball.state, x: ball.x, y: ball.y, met }); ball = null; decide();
    }
    // Snow lies all along a window, and on the floor in the middle only.
    const snowAt = (x, y) => y < FLOOR.y || (x > 0.2 * W && x < 0.8 * W && !is('no snow lies on the floor'));
    let nextGift = 0;
    // Where it gets to on a window lies too little for a ball. A moment later it goes along the edge by itself, to where there is enough, for the first one: twice at most, and nobody makes one before.
    let bySelf = 0, isDeep = false;
    function goesDeep(c) {
      if (c.id !== 'robot' || !c.on || c.on === 'floor' || isDeep || bySelf >= 2) return;
      const mine = c.trip + 1;
      bySelf++;
      trip(c, surface(c.on), { ms: 12000, up: 0, then: () => { isDeep ||= c.trip === mine; } });      // (sent anywhere meanwhile, it never gets there)
    }
    function makesOne(anywhere = false) {
      const c = cast.find(o => o.id === 'robot'), far = c && Math.abs(pointer.x - c.x) - 20;
      if (!snowOn || !c?.on || !snowAt(c.x, c.y) || (is('snow only where it goes by itself') && !isDeep) || ball || (!anywhere && (far < 15 || far > 78)) || is('no ball ever comes') || (given && (is('only one ball ever comes') || is('nobody makes another ball'))) || time < nextGift || isBare()) return;
      given++;
      const f = open.get(stack.at(-1));
      if (f && is('every other ball is one thrown back onto the window') && given % 2 === 0) {
        ball = { x: 300, y: f.y - R };
        ballIs('lying');
        return;
      }
      ball = { x: c.x + Math.sign(pointer.x - c.x) * 32, y: c.y - 25 };
      ballIs('offered');
      const mine = ball;
      // (Nobody took it: whoever made it has it for something else.)
      at(8000, () => { if (ball === mine && ball.state === 'offered') { nextGift = time + 45000; ballGoes(); } });
    }
    // Rubbed to and fro through the snow on the front window's edge, away from the hill: after the third stroke one rolls together beside the pointer.
    let strokes = [];                    // { t, from, to }
    function rubs() {
      const f = open.get(stack.at(-1)), { x, y } = pointer;
      if (pointer.down || !f || !snowOn || isBare() || y >= f.y || y < f.y - 9 || x < f.x || x > f.x + f.width || hillParts().some(p => x >= p.left && x < p.right)) { strokes = []; return; }
      const last = strokes.at(-1), way = last && Math.sign(last.to - last.from);
      if (!last || (way && Math.sign(x - last.to) === -way)) strokes.push({ t: time, from: last?.to ?? x, to: x }); else last.to = x;
      const three = strokes.slice(-3);
      if (three.length < 3 || three.some(s => Math.abs(s.to - s.from) < 24) || time - three[0].t > 2000) return;
      strokes = [];
      if (['rubbing gives no ball', 'no ball ever comes', 'only one ball ever comes'].some(is) || (ball && ball.state !== 'lying')) return;
      if (ball) ballGoes();
      at(500, () => { if (!ball && snowOn) { ball = { x: x + 18, y: f.y - R }; ballIs('lying'); } });
    }
    function takeBall() { trail = [{ t: time, x: pointer.x, y: pointer.y }]; nextGift = 0; ballIs('inHand', { let: null, x: pointer.x, y: pointer.y }); }
    // Pressed into what stands or lies in the snow: a ball comes out of it once the pointer moves.
    let pulls = null, swungInto = false;
    function letGoOfBall() {
      const a = trail.find(p => p.t >= time - 80) ?? trail.at(-1), vx = (pointer.x - a.x) / 0.08, vy = (pointer.y - a.y) / 0.08, thrown = Math.hypot(vx, vy) > 120 && !is('a throw is a drop');
      say({ kind: 'capture', active: false, companion: null });
      if (thrown && is('clicks stop after a throw')) deaf = true;
      const on = !thrown && inSnow.find(man => Math.abs(man.x - ball.x) < R && Math.abs(man.ys.at(-1) - 2 * R - ball.y) < R);
      if (on && !is('a ball falls off the one it is set on')) { ballGoes([], 'put', on); return; }
      // (Swung low at somebody: a snowman on the way was hit by it while it was in the hand.)
      const low = thrown && Math.abs(vy) < 60 && ball.y > FLOOR.y - TALL - 2 * R;
      if (low && (is('a snowman is always in the way of a swing') || (is('a snowman is in the way of the first swing') && !swungInto))) { swungInto = true; ballGoes(['snowman-1']); return; }
      ballIs('flying', thrown ? { let: 'thrown', vx: is('a ball flies the wrong way') ? -vx : vx, vy } : { let: 'dropped', vx: 0, vy: 0 });
      // (It comes down on the window's edge from above that, else on the floor.)
      const mine = ball, top = ball.y, f = open.get(stack.at(-1)), ground = f && top < f.y && ball.x > f.x && ball.x < f.x + f.width ? f.y : FLOOR.y;
      (function falls() {
        if (ball !== mine || ball.state !== 'flying' || is('a ball hangs in the air')) return;
        const s = 0.016, hit = cast.find(c => c.on && Math.abs(c.x - ball.x) < 20 + R && ball.y > c.y - TALL && ball.y < c.y && Math.hypot(ball.vx, ball.vy) > 120);
        if (hit && !is('a ball flies through everybody')) {
          at(1000, () => say({ kind: 'met', id: hit.id, tilt: is('nobody minds a hit') ? 0.01 : 0.2, up: 0 }));
          ballGoes([hit.id]);
          return;
        }
        ball.vy += 900 * s; ball.x += ball.vx * s; ball.y += ball.vy * s;
        if (ball.x < R || ball.x > W - R) { ballGoes(); return; }
        if (ball.y < ground - R) { ballIs('flying'); at(16, falls); return; }
        ball.y = ground - R;
        if (ball.let === 'thrown' || ball.y - top > 90) ballGoes();
        else if (snowAt(ball.x, ground)) ballGoes([], 'put'); else ballIs('lying');
      })();
    }
    function snowEnds() {
      snowOn = false; inSnow = [];
      if (!ball || is('a ball stays in the hand without snow')) return;
      if (ball.state === 'inHand') { say({ kind: 'capture', active: false, companion: null }); ended = !is('the window gets the end of a press on a ball'); }
      ballGoes();
    }
    const under = id => cast.find(c => (!id || c.id === id) && partsOf(c).some(p => pointer.x >= p.left && pointer.x < p.right && pointer.y >= p.top && pointer.y < p.bottom));
    function decide() {
      const by = Object.fromEntries([...cast.map(c => [c.id, partsOf(c)]), ['snowball', ballParts()], ...inSnow.map((man, i) => [`snowman-${i + 1}`, partsOfMan(man)]), ['snow-1', hillParts()]].filter(([, parts]) => parts.length));
      if (JSON.stringify(by) !== told) { told = JSON.stringify(by); if (!measures) say({ kind: 'regions', by_id: by }); }
      const beside = pointer.x > 700 && pointer.x < 740 && pointer.y > 700;   // (left of the ribbons)
      const want = is('it takes clicks beside an edge and none at it') && (beside || under(RIBBONS.id)) ? beside : !paused && Boolean(inHand.id || pulls || ball?.state === 'inHand' || ended || deaf || onBall() || manUnder() || onHill() || (under() && !flickers) || (is('a gap takes clicks for nobody') && inBox(CORNERS.id)));
      if (want !== accepting) { accepting = want; say({ kind: 'accept', accepting, x: pointer.x, y: pointer.y }); }
    }
    const inBox = id => { const c = cast.find(o => o.id === id), { half, tall } = SHAPES[id]; return Boolean(c) && Math.abs(pointer.x - c.x) < half && pointer.y < c.y && pointer.y > c.y - tall; };
    the.pointed = () => {
      const { x, y } = pointer;
      at(2000, () => { if (pointer.x === x && pointer.y === y) makesOne(); });
      rubs();
      if (ball?.ready) ball.under = Math.hypot(x - ball.x, y - ball.y) < R && (ball.under || time - ball.since < 100);
      if (pointer.down && onBall() && is('a ball takes a press that began elsewhere')) { say({ kind: 'capture', active: true, companion: null }); takeBall(); }
      if (pulls && Math.hypot(x - pulls.from.x, y - pulls.from.y) >= 3 && !(is('nothing comes out of a hill') && !pulls.man)) {
        const { man } = pulls;
        pulls = null;
        ball = man ? { x: man.x, y: man.ys.pop() } : { x, y };
        inSnow = inSnow.filter(one => one.ys.length);
        takeBall();
      }
      if (ball?.state === 'inHand') { trail.push({ t: time, x, y }); ballIs('inHand', { x, y }); }
      if (!(is('some moves are not heard') && pointer.x % 3 === 0)) heard('pointer', [pointer.x, pointer.y]);
      const c = cast.find(o => o.id === inHand.id);
      if (c && !c.held && Math.hypot(pointer.x - inHand.from.x, pointer.y - inHand.from.y) > 5 && !is('a drag leaves it behind')) Object.assign(c, { held: true, on: null, to: null, trip: c.trip + 1 });
      if (c?.held) { Object.assign(c, { x: pointer.x, y: pointer.y + (SHAPES[c.id]?.tall ?? TALL) }); where(); }
      decide();
    };
    // Whether the overlay gets it: true, false, or 'both'.
    the.pressed = down => {
      if (is('a click at an edge is lost half way') && under(RIBBONS.id)) return !down;
      if (down) {
        if (!accepting) return false;
        const man = !onBall() && manUnder();
        if (onBall() || man || onHill()) {
          say({ kind: 'pointer', type: 'down', x: pointer.x, y: pointer.y, hit: true });
          say({ kind: 'capture', active: true, companion: null });
          if (onBall()) takeBall(); else pulls = { man, from: { ...pointer } };
          return is('a press on a ball goes to both') ? 'both' : true;
        }
        const c = under();
        say({ kind: 'pointer', type: 'down', x: pointer.x, y: pointer.y, hit: Boolean(c) });
        if (c) { Object.assign(inHand, { id: c.id, from: { ...pointer } }); say({ kind: 'capture', active: true, companion: c.id }); }
      } else {
        if (ball?.state === 'inHand') { if (!(is('a ball sticks to the pointer at the top') && pointer.y < 30)) letGoOfBall(); return is('a press on a ball goes to both') ? 'both' : true; }
        if (pulls) { pulls = null; say({ kind: 'capture', active: false, companion: null }); decide(); return true; }
        if (ended) { ended = false; decide(); return true; }
        const c = cast.find(o => o.id === inHand.id);
        if (!c) return accepting;
        Object.assign(inHand, { id: null, from: null });
        say({ kind: 'pointer', type: 'up', x: pointer.x, y: pointer.y });
        if (c.held) { c.held = false; trip(c, FLOOR, { up: 0, sideways: 0 }); } else say({ kind: 'click', id: c.id, opens: false });
        say({ kind: 'capture', active: false, companion: null });
        decide();
      }
      return is(under(RIBBONS.id) ? 'a click at an edge goes to both' : 'a click on a companion goes to both') ? 'both' : true;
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
      const over = (played, reason = null, what = key) => {
        say({ kind: 'shown', ticket: is('answers another') ? ticket + 100 : ticket, played, reason });
        say({ kind: 'shown', id, key: what, played, reason });
        if (fromSettings && !is('settings hear nothing')) say({ kind: 'settings_shown', id, key, played, overlay: 'settings' });
      };
      say({ kind: 'show_me', ticket, id, key });
      if (!c) return at(100, () => over(false));
      if (is('one gets stuck') && c === cast[0] && time - t0 > HOUR) return at(100, () => over(false, 'room'));
      // A thing of its own that it does where it is.
      if (c.moves && key !== 'far') {
        if (!c.moves.idle.includes(key) || is('nothing plays')) return at(100, () => over(false, 'unknown'));
        return at(is('the move is cut short') ? 900 : 5400, () => over(true, null, is('the old move plays') ? BY_ITSELF[0] : key));
      }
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
    const inView = () => Boolean(own) && !minimized && !hidden && onScreen(own) && ![...open].some(([key, f]) => stack.indexOf(key) > stack.indexOf(own) && covers(f));
    let dark = false;                        // (nobody could see this window once, and it is never drawn again)
    const drawn = () => (inView() && !dark) || is('the system goes on drawing it');
    // Asked for from the tray, with the keyboard.
    function comeForward() {
      if (keyboard !== own) previous = keyboard;
      minimized = hidden = false;
      getsIntoDock();
      front(own);
      if (!is('its window comes without the keyboard')) keyboard = own;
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
    const shown = { view: 'everyone', id: 'bit', typed: null, undo: null, says: [], notes: [], said: '', away: false, row: null, bin: false, idle: null, built: 0, kept: false, held: null, looks: null };   // looks: which kind of its looks was opened last. idle: what is on in the editor, now and then; held: when a Quit was
    // While the app keeps nothing (`stall`): what waits for the end of that, the skins somebody changed, by their names.
    let stalls = false;
    const waiting = new Map();
    function keepSkin() {
      const { file, id, name, text } = shown.skin, keep = () => disk.drafts.set(file, JSON.stringify({ name, source: { id, colored: text } }));
      if (stalls) waiting.set(name, keep); else keep();
      shown.skin = null;
    }
    function stall(ms) {
      stalls = !is('the app keeps things all the while');
      at(ms, () => {
        stalls = false;
        if (!is('what waited is lost')) for (const keep of waiting.values()) keep();
        if (waiting.size && shown.held !== null) Object.assign(shown, { held: null, says: [] });
        waiting.clear();
        say({ kind: 'stall', over: true });
      });
    }
    // Whether the window stays, since something isn't saved, once.
    function isHeld(quits) {
      const again = shown.held !== null && !(quits && is('each Quit is held'));
      if (shown.skin && stalls) keepSkin();
      if (is(quits ? 'quits though something is not saved' : 'closes though something is not saved') || again || !(waiting.size || (quits && is('Quit is held for nothing')))) return false;
      shown.held = time;
      const all = [...waiting.keys()].slice(is('names only the last') ? -1 : 0).map(name => `${name}: ${STRINGS['closing.notYet']}`);
      shown.says = [[...all, STRINGS[quits && !is('after Quit it says how to close') ? 'closing.quitAgain' : 'closing.again']].join(' ')];
      say({ kind: 'panel', says_first: 1, held: quits ? 'quit' : 'closing', raised: true });
      if (quits && is('a held Quit goes on')) at(3800, end);
      return true;
    }
    function end() {
      if (the.exit) return;
      say({ kind: 'quit' });
      silent = true;
      the.exit = is('crashes on quit') ? { code: 3, why: 'exit code 3' } : { code: 0, why: 'exit code 0' };
    }
    const keep = (id, companion, ms = 60) => at(ms, () => {
      disk.made.set(id, companion);
      say({ kind: 'made', event: 'saved', id });
      const c = cast.find(x => x.id === id);
      if (c) Object.assign(c, companion);
    });
    // "Save as a file": the system's window comes, one at most, and whatever is chosen there is written, or can't be.
    let asking = 0, stuck = false;           // how many wait for an answer; the answer never comes
    function saveAs(id) {
      const tell = came => say({ kind: 'save_as', done: null, code: null, ...came });
      if (stuck) { tell({ done: 'closed' }); return; }
      if (asking && !is('a second press opens a second window')) return;
      asking++;
      const name = `${is('it proposes another name') ? 'companion' : disk.made.get(id).name}.companion.json`;
      say({ kind: 'save_as', asks: true });
      if (is('the window for saving never comes')) return;
      const one = { name, place: null, asks: null, chosen(place, late = false) {
        if (!place && !late && is('the app hears a moment later that it was cancelled')) { at(1500, () => one.chosen(null, true)); return; }
        asking--;
        if (the.exit) return;
        const { folder, name: as } = place ?? one.place ?? {}, no = locked.has(folder), write = text => places.write(folder, as, text);
        if (!place) {
          if (folder && is('cancelled, it writes all the same')) write(the.text(id));
          if (is('cancelled, the page says something')) shown.notes = ['oops'];
          if (is('cancelled, it says that it is saved')) shown.said = STRINGS['made.fileSaved'];
          tell({ done: 'closed' });
          return;
        }
        if (!no && !is('it says "saved" and writes nothing')) write(is('it writes other bytes') ? the.text(id).replace('N', 'M') : is('it leaves the old text there') && places.read(folder, as) ? places.read(folder, as) : the.text(id));
        if (!no && is('something half written stays beside it')) places.write(folder, '.companions-1-1.tmp', '');
        if (no && is('it writes where it may not')) write(the.text(id));
        shown.said = STRINGS[no ? 'made.save.no.no-rights' : 'made.fileSaved'];
        if (!no && is('the page does not say that it is saved')) shown.said = '';
        if (no && !is('the page does not say why it is not saved')) shown.notes = [shown.said];
        tell(no ? { code: 'no-rights' } : { done: 'saved' });
      } };
      at(300, () => savers.push(one));
    }
    const comes = (id, as = null) => { disk.cast.push(id); cast.push({ ...placed(id, cast.length), ...as }); where(); };
    function ownLooks(id) {
      const { outfit, skin, block } = savedChoice(id);
      return {
        ...(disk.made.has(outfit?.head) && !is("Bit doesn't wear the saved hat") && { hat: outfit.head }),
        ...(skin === colorChoice(COLOR) && disk.made.has(COLOR) && { skinColor: JSON.parse(disk.made.get(COLOR).text).color.colors[0] }),
        ...(block === blockChoice(stripe) && disk.made.has(stripe) && { block: stripe }),
      };
    }
    // The modes. The app has the screen's as it is saved, and the overlay's page the one it was told last. Whoever isn't at Still, as
    // far as the page knows, goes somewhere every now and then.
    const HALF_AN_HOUR = 30 * 60000, savedMode = () => JSON.parse(disk.values.mode ?? '{"mode":"lively"}'), inPage = { mode: null, own: {} };
    function takeOver(next, by) {
      disk.values.mode = JSON.stringify(next);
      say({ kind: 'mode', until: null, back: null, ...next, by });
      if (is('the overlay is not told of another mode')) return;
      if (!is('the overlay hears of another mode and stays in the old one')) inPage.mode = next.mode;
      at(5, () => say({ kind: 'host', event: 'mode' }));
    }
    function wildEnds() {
      if (the.exit) return;
      const { mode, until, back } = savedMode();
      if (mode === 'wild' && until - (is('Wild is over too early') ? 20000 : 0) <= clock.now() && !is('Wild never ends')) takeOver({ mode: back, ...(is('the end of Wild stays saved') && { until }) }, 'time');
      at(1000, wildEnds);
    }
    function goAbout(n) {
      if (the.exit) return;
      const c = cast[n % cast.length];
      if (c.on && (inPage.own[c.id] !== 'still' || is('one at Still goes about'))) trip(c, FLOOR);
      at(3000, () => goAbout(n + 1));
    }
    function beginModes() {
      if (start > 1 && is('Wild that stays is over at the next start')) disk.values.mode = JSON.stringify({ mode: savedMode().back });
      for (const key of Object.keys(disk.values).filter(key => key.startsWith('mode.'))) {
        if (start > 1 && is('their own modes are gone at the next start')) delete disk.values[key]; else inPage.own[key.slice('mode.'.length)] = disk.values[key];
      }
      inPage.mode = is('the overlay is not given the mode at the start') ? 'lively' : savedMode().mode;
      if (part !== 'modes') return;
      at(1000, wildEnds);
      at(3000, () => goAbout(0));
    }
    // What the settings window's page has of them for the menu (app/modes.js).
    const modesInMenu = {
      now: savedMode,
      async set(mode) {
        const was = savedMode();
        if (is('the settings window can not choose a mode')) return false;
        if (mode !== was.mode) takeOver({ mode, ...(mode === 'wild' && { until: clock.now() + HALF_AN_HOUR, back: was.mode }) }, 'settings');
        return true;
      },
      async stay(on) {
        const { until, ...rest } = savedMode();
        takeOver({ ...rest, ...((!on || is('Wild that is to stay keeps its end')) && { until: clock.now() + HALF_AN_HOUR }) }, 'settings');
        return true;
      },
      async setOf(id, mode) {
        disk.values[`mode.${id}`] = mode;
        if (!is('the overlay is not told of a mode of their own')) inPage.own[id] = mode;
        return true;
      },
    };
    the.ask = async (which, what, ...args) => {
      if (is('its pages can not be asked')) throw new NotTested('made up');
      if (which !== label && !(which === 'settings' && own)) throw new Error(`there is no page of ${which}`);
      return what(which === label ? { runtime: { inspect: { mode: inPage.mode, modeOf: id => inPage.own[id] ?? null } } } : { modes: modesInMenu }, ...args);
    };
    const saveChoice = (id, change) => { disk.values[`companion.${id}`] = JSON.stringify({ ...savedChoice(id), ...change }); };
    function ownDrop(file) {
      if (file === STRIPE) {
        if (is('a file is kept before anybody is asked')) keep(stripe, { text: stripeText });
        if (!is('nobody is asked about a file')) at(80, () => Object.assign(shown, { question: 'answer:1:first' }));
      } else if (file === PICTURE && shown.editor === 'picture') {
        shown.pictureReady = time + 300;
      } else if (file === SKIN.file) {
        keep(OWN_PLAYER, ownPlayer);
        at(80, () => { Object.assign(shown, { view: 'one', id: OWN_PLAYER }); comes(OWN_PLAYER); });
      } else throw new Error('the drop did not reach its editor');
    }
    function ownPress(on, missing) {
      if (shown.question && on === shown.question) {
        Object.assign(shown, { question: null, view: 'make' });
        if (!is('Open opens nothing')) keep(stripe, { text: stripeText });
      } else if (on === 'hats:make') {
        if (shown.id !== 'bit' || shown.looks !== 'hat') missing();
        Object.assign(shown, { editor: 'hat', hat: start === 1 ? HAT : HALF, starter: true, resumed: false });
      } else if (on === 'start:cap' && shown.editor === 'hat' && shown.starter) {
        Object.assign(shown, { starter: false, pencil: 'a' });
      } else if (on === 'color:#e5484d' && shown.editor === 'hat' && !shown.starter) {
        if (!is('another color is not taken')) shown.pencil = 'b';
      } else if (on === 'grid' && shown.editor === 'hat' && !shown.starter) {
        if (shown.pencil === 'b') disk.drafts.set(shown.hat, capDraft(shown.hat));   // (in blue nothing is different)
      } else if (on === 'use' && shown.editor === 'hat' && !shown.starter) {
        const its = cap(shown.hat);
        keep(shown.hat, { text: writeHat({ for: EVERYONE, hat: disk.drafts.has(shown.hat) ? its : { ...its, rows: START.art } }) });
        at(80, () => {
          if (!is('the used hat keeps its draft')) disk.drafts.delete(shown.hat);
          saveChoice('bit', { outfit: { head: shown.hat } });
          shown.editor = null;
        });
      } else if (on === `hats:continue:${HALF}` && shown.looks === 'hat' && disk.drafts.has(HALF)) {
        at(60, () => Object.assign(shown, { editor: 'hat', hat: HALF, starter: false, resumed: true }));
      } else if (on === 'back' && shown.editor === 'hat') {
        if (shown.starter || shown.resumed) shown.editor = null;
        else shown.starter = true;
      } else if (on === `hats:discard:${HALF}` && shown.looks === 'hat' && disk.drafts.has(HALF)) {
        disk.drafts.delete(HALF);
      } else if (on === 'colors:make' && shown.id === 'bit' && shown.looks === 'skin') {
        shown.color = '';
      } else if (on === 'chooser:done' && shown.color) {
        keep(COLOR, { text: writeColor({ color: { id: COLOR, name: shown.color, colors: [shown.color] } }) });
        at(80, () => { saveChoice('bit', { skin: colorChoice(COLOR) }); shown.color = null; });
      } else if (on === blockChoice(stripe) && shown.id === OWN_PLAYER && shown.looks === 'blocks' && disk.made.has(stripe)) {
        saveChoice(OWN_PLAYER, { block: blockChoice(stripe) });
      } else if (on === 'made:picture' && shown.view === 'new') {
        shown.editor = 'picture';
      } else if (on === 'picture:go' && shown.editor === 'picture') {
        if (shown.pictureReady == null || time < shown.pictureReady) throw new Error('picture:go is switched off');
        shown.editor = 'drawing';
      } else if (on === 'use' && shown.editor === 'drawing') {
        keep(OWN_PICTURE, ownPicture);
        at(80, () => {
          shown.editor = null;
          if (!is('the picture companion stays off the screen')) comes(OWN_PICTURE);
        });
      } else {
        const [type, action, id] = on.split(':');
        const tabs = { hats: 'hat', colors: 'skin', blocks: 'blocks' };
        if (action === 'delete' && tabs[type] === shown.looks && disk.made.has(id)) disk.made.delete(id);
        else if (shown.editor || /^(hats|colors|blocks|chooser|block|picture):/.test(on) || ['made:picture', 'grid', 'use'].includes(on)) missing();
        else return false;
      }
      return true;
    }
    const hands = {
      drop({ file }) {
        if (part === 'own') return ownDrop(file);
        const name = file.split(/[\\/]/).at(-1);
        if (/\.(app|lnk)$/.test(name)) {
          if (!is('a dropped app is not known')) Object.assign(shown, { row: is('nothing is made of an icon') ? { ways: 0, line: STRINGS['apps.no.empty'] } : { ways: 3, line: '' }, dropped: name.replace(/\.\w+$/, '') });
          return;
        }
        if (is('a drop does nothing')) return;
        keep(MADE, { name: SKIN.name, looks: is('drawn differently') ? 'bad' : SKIN.looks });
        if (is('stays off the screen')) return;
        at(80, () => { Object.assign(shown, { view: 'one', id: MADE }); comes(MADE); });
      },
      press({ on }) {
        const [what, which] = on.split(':'), missing = () => { throw new Error(`there is no ${on}`); };
        if (part === 'own' && ownPress(on, missing)) return;
        // (Back out of a drawing leads over the pages with the questions it began with, which lie over the menu until the last is left.)
        if (shown.asks) {
          if (on !== 'back') throw new Error(`${on} is out of reach, behind div.ed-start`);
          if (!is('the editor is never left')) shown.asks--;
          return;
        }
        if (what === 'roster') {
          // (Whoever leaves the page has typed the name.)
          if (shown.typed && which !== shown.id) {
            if (!is('a name typed meanwhile is lost')) keep(shown.id, { ...disk.made.get(shown.id), name: shown.typed });
            shown.typed = null;
          }
          Object.assign(shown, { view: 'one', id: which, notes: [] });
        }
        if (what === 'kind') shown.looks = which;
        if (['made:save', 'made:delete', 'made:arms'].includes(`${what}:${which}`) && shown.looks !== 'made') missing();
        if (on === 'made:arms:wide' && !is('what is chosen of a skin is not kept')) keep(shown.id, { ...disk.made.get(shown.id), arms: 'wide' });
        if (on === 'made:save' && !disk.made.get(shown.id)?.arms) missing();          // (a skin nobody changed: its file is there already)
        if (on === 'made:save') saveAs(shown.id);
        if (on === 'source') say({ kind: 'panel', source: 'https://example.com/code', opened: !is('no browser opens'), error: is('no browser opens') ? 'it is not there' : null });
        if (['everyone', 'add'].includes(on)) shown.view = on;
        if (on === 'makeentry') Object.assign(shown, { view: 'make', bin: false });
        if (['everyone', 'add', 'makeentry'].includes(on)) shown.looks = null;
        if (on === 'make:companion') { if (shown.view !== 'make') missing(); shown.view = 'new'; }
        if (['made:color', 'made:app'].includes(on) && shown.view !== 'new') missing();
        if (on === 'made:bin') {
          if (!disk.bin.size || is('a deleted one is not in the list')) throw new Error(`there is no ${on}`);
          shown.bin = true;
        }
        if (what === 'back' && which) {
          const number = on.split(':')[2], gone = disk.bin.get(number);
          if (!shown.bin || !gone) throw new Error(`there is no ${on}`);
          disk.bin.delete(number);
          keep(which, { ...gone, ...(is('its file comes back different') && { more: 1 }) }, 0);
          Object.assign(shown, { view: 'one', id: which });
          if (is('brought back, it is on the screen by itself')) at(20, () => comes(which));   // (the app itself doesn't know any more whether it was)
        }
        if (on === 'makeentry') shown.row = null;
        if (on === 'made:app') shown.row = is('the apps can not be listed') ? null : is('no app has its icon') ? { apps: 40, icons: 0, without: 40, first: null } : { apps: 40, icons: 11, without: 1, first: 'apps:app:one' };
        if (what === 'apps' && which === 'app') shown.row = is('nothing is made of an icon') ? { ways: 0, line: STRINGS['apps.no.empty'] } : { ways: 2, line: '' };
        if (on === 'apps:use') {
          if (is("an app's companion is not saved")) return;
          const its = { name: is("an app's companion has another name") ? 'Companion' : shown.dropped, looks: 'an icon' };
          keep(THIRD, its);
          at(80, () => { Object.assign(shown, { view: 'one', id: THIRD, row: null }); comes(THIRD, is("an app's companion looks different on the screen") && { ...its, looks: 'bad' }); });
        }
        if (what === 'moment') shown.row = { tiles: 6, pictures: is('no worker starts') ? 0 : 6 };
        if (what === 'start') Object.assign(shown, { idle: BY_ITSELF, draws: true });
        if (what === 'move') {
          Object.assign(shown, { idle: [...shown.idle, on.split(':')[2]], built: time + 300 });   // (what comes of it is built a moment later)
          if (!is('a drawing is not kept while it is unfinished')) at(800, () => disk.drafts.set(DRAWING, JSON.stringify({ name: null, source: { id: SECOND, idle: shown.idle } })));
        }
        if (on === 'back') { if (shown.draws) Object.assign(shown, { draws: false, asks: 2 }); shown.row = null; if (shown.skin) keepSkin(); }
        // A skin somebody colors, with what is colored of it and not kept yet.
        if (what === 'skins') shown.skin = { file: `my-${2 * disk.drafts.size + 1}`, id: `my-${2 * disk.drafts.size + 2}`, name: null, color: 'red', text: '' };
        if (what === 'color') shown.skin.color = on.split(':')[1];
        if (on === 'grid') shown.skin.text += ` ${shown.skin.color}`;
        if (what === 'skin' && on.split(':').length > 2) {
          const [file, text] = [...disk.drafts].find(([, kept]) => JSON.parse(kept).source.id === on.split(':')[3]) ?? [];
          if (!file || is('an unfinished skin is not on the page')) throw new Error(`there is no ${on}`);
          const { name, source: { id, colored } } = JSON.parse(text);
          if (which === 'discard') disk.drafts.delete(file); else shown.skin = { file, id, name, color: 'red', text: colored };
        }
        if (on === 'use') {
          shown.draws = false;
          if (time < shown.built) throw new Error('use is switched off: not built yet');
          const idle = is('"Use it" saves the old one') ? BY_ITSELF : shown.idle;
          keep(SECOND, picked(idle, is("the pick isn't saved") ? BY_ITSELF : idle));
          if (!is('a used drawing stays among the unfinished ones')) at(40, () => disk.drafts.delete(DRAWING));
          at(80, () => { Object.assign(shown, { view: 'one', id: SECOND, row: null }); comes(SECOND, is('the screen has the old one') && picked(BY_ITSELF)); });
        }
        // (A small menu under it: off, and how often it snows.)
        if (on === 'weather') { if (shown.view !== 'everyone') missing(); shown.pop = on; }
        if (what.startsWith('weather/')) {
          if (!shown.pop) missing();
          shown.pop = null;
          if (is('its switch does nothing')) return;
          if (on !== 'weather/1') Object.assign(sky, { on: true, started: clock.now(), lies: false, failed: false });
          else { if (sky.on) Object.assign(sky, { on: false, offAt: time, falls: sky.falls + 1 }); snowEnds(); }
        }
        // Whoever is there stands in the list, and so does the one that is looked at. The others are in Add companions.
        if (what === 'onscreen' || what === 'put') {
          const i = cast.findIndex(c => c.id === which);
          if (what === 'put' ? shown.view !== 'add' : i < 0 && !(shown.view === 'one' && shown.id === which)) missing();
          if ((is('a switch does nothing') && time - t0 > HOUR) || (which === MADE && is('brought back, it can not be switched on'))) return;
          at(300, () => { if (i < 0) { if (!(is('one does not come back') && time - t0 > HOUR && which === ids[1])) comes(which); } else { cast.splice(i, 1); where(); } });
        }
        if (on === 'made:delete') {
          const id = shown.id;
          const undo = { ...disk.made.get(id) };
          shown.undo = null;
          at(400, () => { shown.undo = undo; });   // (its list is drawn again a moment later)
          if (id !== MADE || !is('its file stays')) {
            const number = String(time).padStart(16, '0');
            disk.bin.set(number, undo);
            disk.made.delete(id);
            say({ kind: 'made', event: 'deleted', id, which: number });
          }
          if (id === MADE && is('stays on the screen when deleted')) return;
          cast.splice(cast.findIndex(c => c.id === id), 1);
          disk.cast = disk.cast.filter(x => x !== id);
          where();
        }
        if (what === 'undo') {
          if (!shown.undo || is('no Undo')) throw new Error(`there is no ${on}`);
          keep(which, { ...shown.undo, ...(is('comes back different') && { looks: 'bad' }) }, 0);
          at(20, () => comes(which));
        }
        if (what === 'skin' && on.split(':').length === 2) {
          at(5, () => say({ kind: 'host', event: 'stored', key: 'companion.bit' }));
          if (!is('a change is lost on Quit')) (the.last ??= []).push(() => { disk.values['companion.bit'] = JSON.stringify({ skin: which }); });
        }
      },
      type({ into, text, busy = 0 }) {
        if (busy) works = [time + 50, time + 50 + busy];
        if (into === 'find' && shown.view === 'add') return;
        if (into === 'code' && shown.color != null) { shown.color = text; return; }
        if (into === 'name') { shown.skin.name = text; return; }
        if (shown.looks !== 'made') throw new Error(`there is no ${into}`);
        shown.typed = text;
      },
      look: () => ({ ...(shown.question && { asks: shown.question }), title: shown.view === 'one' ? disk.made.get(shown.id)?.name ?? 'Bit' : part === 'own' && shown.view === 'make' ? STRINGS['made.entry'] : STRINGS.everyone,
        ...(shown.editor && { editor: true }), notices: shown.says, notes: shown.notes, said: shown.said, lists: [STRINGS[shown.away ? 'motionHidden' : 'onScreen']], hidden: !drawn(), ...shown.row }),
    };
    function closeSettings() {
      if (isHeld(false)) return;
      if (shown.skin) {
        if (refusesDrafts && !is('closes though it can not save the skin')) {
          if (!is('does not say that the skin is not saved')) shown.says = [`${STRINGS['made.mySkin']}: ${STRINGS['made.draft.no.write-failed']} ${STRINGS['closing.again']}`];
          return;
        }
        if (!is('an unfinished skin is lost') && !(is('the last color is lost') && disk.drafts.has(shown.skin.file))) keepSkin();
        Object.assign(shown, { skin: null, says: [] });
      }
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
      Object.assign(shown, { typed: null, kept: false, held: null, says: shown.held === null ? shown.says : [] });
      if (is('settings stay open') || (savers.length && is('the settings window hangs while it is open'))) return;
      // (The system's window goes with the one it is above.)
      if (savers.length && !is('the window for saving stays')) {
        if (is('nothing can be saved after that')) { stuck = true; savers.length = 0; } else choose(savers[0], null);
      }
      if (is('settings stay in the world')) ghost = own;
      own = null;
      minimized = hidden = false;
      leavesDock();
      if (pages.length) pages.at(-1).closed = time;
      shown.view = 'everyone';
      say({ kind: 'panel', closed: true });
      the.changed();
    }
    the.command = (...list) => list.forEach(what => at(60, () => {
      if (the.exit) return;
      if (hands[what.do]) {
        const act = () => {
          let answer;
          try { answer = { done: true, ...hands[what.do](what) }; } catch (e) { answer = { done: false, why: e.message }; }
          say({ kind: 'settings_did', overlay: 'settings', does: what.do, on: what.on ?? what.into, ...(what.drawn && { drawn: true }), ...answer });
        };
        if (!what.drawn) act(); else if (drawn()) at(16, act); else pictures.push(act);
      }
      if (what.do === 'minimizeSettings' && !is('is never minimized')) { minimized = true; the.changed(); }
      if (what.do === 'pause') {
        if (halted) rested += time - haltedAt;
        paused = halted = !(halted && !is('stays paused'));
        haltedAt = time;
        say({ kind: 'paused', paused });
        if (!is(paused ? 'the settings miss the pause' : 'the settings miss the end of the pause') && !(is('misses what changes while nobody sees it') && !drawn())) shown.away = paused;
        where();
      }
      const c = cast.find(x => x.id === what.id);
      if (what.do === 'go' && c) {
        const s = what.to === 'floor' ? FLOOR : world.surfaces.find(x => x.ownerId === what.to);
        say({ kind: 'go', id: what.id, to: what.to, found: Boolean(s) });
        // (It sees the pointer as it gets there, and goes down to that with the first ball.)
        const downAgain = !given && c.id === 'robot' && is('off again at once with the first ball') && { then: () => trip(c, FLOOR, { then: () => makesOne(true) }) };
        const onward = is('snow only where it goes by itself') && { then: () => at(1500, () => goesDeep(c)) };
        if (s && !is('ignores go')) trip(c, s, { ms: is('takes its time') ? 40000 : 800, ...(s !== FLOOR && (downAgain || onward)) });
      }
      if (what.do === 'showMe') show(what);
      if (what.do === 'openSettings' && own) { if (!is('stays behind when opened from the tray')) comeForward(); }
      else if (what.do === 'openSettings') {
        previous = keyboard;
        own = OWN.key;
        if (!is('its window opens without the keyboard')) keyboard = own;
        getsIntoDock();
        if (!is('its page has no process of its own')) pages.push({ closed: null });
        front(own);
        say({ kind: 'panel', window: own });
        if (is('settings left out')) open.set('win:99', { x: 100, y: 300, width: 300, height: 200 });   // another new window, at the same moment
        the.changed();
        at(500, () => say({ kind: 'panel', cast: is('the panel logs its list') ? ids : cast.length, overlay: 'settings' }));
        if (hours || measures) at(600, () => say({ kind: 'started', companions: cast.length, overlay: 'settings' }));
      }
      if (what.do === 'closeSettings') closeSettings();
      if (what.do === 'quit' && savers.length && is('Quit waits for the window for saving') && !what.late) at(6000, () => the.command({ do: 'quit', late: true }));
      else if (what.do === 'quit' && shown.held !== null && time - shown.held < 1000) say({ kind: 'made up', note: 'still the same Quit' });
      else if (what.do === 'quit' && !((own || is('Quit is held for nothing')) && isHeld(true))) {
        savers.length = 0;
        if (shown.typed && !is('a name typed at Quit is lost')) disk.made.set(shown.id, { ...disk.made.get(shown.id), name: shown.typed });
        for (const save of the.last ?? []) save();
        if (shown.skin) keepSkin();
        end();
      }
      if (what.do === 'stall') stall(what.ms);
      say({ kind: 'command', line: JSON.stringify(what), error: null });
    }));

    // Its page's own clock began 700 ms after the app. What came is noted 3 ms later, and told every 2 s; that takes a while.
    const pageNow = () => time - t0 - 700;
    const nothing = () => ({ at: [], levels: '', modes: '', weather: '', ms: { moving: [], drawing: [], areas: [], regions: [], acting: [], pacing: [] }, worlds: [], pointer: [] });
    let noted = nothing(), came = {}, because = 0;
    // (On battery saver in its second and third minute, when the last line about its frames has long come from the mains.)
    const CAP = is('its frames have a limit') ? 10 : Infinity, mode = () => (is('it is on battery saver for a while') && time - t0 > 60000 && time - t0 < 180000 ? 'saver' : 'mains');
    // Once, while the pointer moves in the run with many, no frame comes for three seconds. Or its page, or all of the
    // computer, stands still for as long, and does afterwards what was due.
    const STOPS = 215000, lasts = 3000, stood = is('its page stands still for a while') || is('the computer stands still for a while');
    the.stands = t => (t - t0 >= STOPS && t - t0 < STOPS + lasts ? t0 + STOPS + lasts - t : 0);
    const standing = () => (stood ? the.stands(time) : 0);
    function heard(what, [first, ...rest]) { if (measures) at(3 + standing(), () => noted[what].push(what === 'worlds' ? [first, pageNow()] : [pageNow(), first, ...rest])); }
    the.drawn = () => cast.length;
    the.flakes = flakes;
    // A frame costs a millisecond and a quarter more for each; 30 a second are wanted, or 3 while everybody naps and nothing
    // falls, and no more than there is time for.
    function frame() {
      if (the.exit) return;
      const n = cast.length, ms = Object.fromEntries(Object.entries({ moving: 0.1 * n, drawing: 1 + 0.1 * n, areas: 0.015 * n, regions: 0.005 * n, acting: 0.02 * n, pacing: 0.01 * n }).map(([part, took]) => [part, took * slow]));
      const turn = Math.floor((time - t0 - STOPS) / lasts) === 0 && !frame.stopped ? (frame.stopped = true) : false;
      if (turn && is('a frame takes very long')) ms.drawing = lasts - 100;
      const stop = turn && (stood || is('no frame comes for a while') || is('a frame takes very long')) ? the.stands(time) : 0;
      const usual = rests ? 'still' : 'active', wanted = forFrames(), level = LEVELS[Math.max(LEVELS.indexOf(usual), LEVELS.indexOf(wanted))];
      noted.at.push(pageNow());
      noted.levels += level[0];
      noted.modes += mode()[0];
      noted.weather += wanted[0];
      came[level] = (came[level] ?? 0) + 1;
      if (level !== usual) because++;
      for (const [part, took] of Object.entries(ms)) noted.ms[part].push(took);
      at(Math.max(1000 / rateOf(mode(), level, CAP), (1 + 0.25 * n) * slow, stop + 5), frame);
    }
    function counted() {
      if (the.exit) return;
      say({ kind: 'frames', mode: mode(), ms: 10000, ...Object.fromEntries(LEVELS.map(l => [l, came[l] ?? 0])), why: { ...(!rests && { moving: 1 }), ...(because && { weather: because }) } });
      came = {}; because = 0;
      at(10000, counted);
    }
    function tells() {
      if (the.exit) return;
      if (standing()) { at(standing() + 1, tells); return; }
      const now = pageNow(), { modes, ms: { areas, ...ms } } = noted;
      const lines = version.older ? { ...noted, modes: undefined, ms: { ...ms, drawing: ms.drawing.map((took, i) => took + areas[i]) } } : { ...noted, modes };
      noted = nothing();
      snows();
      const snow = is('knows nothing of weather') ? undefined : weatherNow();
      at(1 + tickets % 7, () => say({ kind: 'timing', now, ...lines, snow }));
      at(2000, tells);
    }

    const says = () => say({ kind: 'overlay', primary: true, scale: scaled, bounds: { left: 0, top: 0, right: W, bottom: H }, native: { number: 1, window: { left: 0, top: 0, right: W, bottom: H } } });
    the.scaled = () => { says(); the.changed(); };
    the.throwsOff = key => {
      for (const c of cast) if (c.on === `${key}:top`) { c.thrown = !is('a quick drag takes the place from under them'); trip(c, FLOOR, { up: 60, then: () => { c.thrown = false; } }); }
    };
    says();
    say({ kind: 'page', config: { unit: 1, debug: { fps: Number.isFinite(CAP) ? CAP : null } } });
    beginModes();
    say({ kind: 'attach', mode: inPage.mode });
    app = the;
    the.changed();
    say({ kind: 'started', companions: ids.length + (is('wrong starting count') ? 1 : 0) });
    if (is('an error without a message')) say({ kind: 'error', source: 'overlay' });
    const beat = () => { if (!the.exit) { where(); decide(); at(1000, beat); } };
    at(1000, beat);
    if (is('the window flickers')) (function swing() { if (the.exit) return; flickers = Boolean(under(RIBBONS.id)) && !flickers; decide(); at(600, swing); })();
    if (is('does not stay where it is') && made.length) (function strolls() { if (the.exit) return; cast[0].x += 5; where(); at(4000, strolls); })();
    if (measures) {
      at(800, frame);
      at(2000, tells);
      at(10000, counted);
      if (ids.length === (env.COMPANIONS_DEBUG_COMPANIONS?.split(',').length ?? 0)) at(1000 + 10 * ids.length, () => say({ kind: 'everyone' }));
      if (ids.length > 3) at(100000, () => {
        if (is('it is gone with many')) the.exit = { code: null, why: 'signal SIGSEGV' };
        if (is('its page starts again with many')) say({ kind: 'started', companions: ids.length });
        if (is('one fails with many')) say({ kind: 'failed', id: ids[1], text: 'TypeError: oops' });
      });
    }
    if (!settings) at(3000, () => say({ kind: 'hint', id: 'bit', text: 'Click me' }));
    if (settings?.activity === 'lively') at(9000, () => { if (!is('never a window')) trip(cast[0], world.surfaces.at(-1) ?? FLOOR); });
    if (hours || (measures && awake)) {
      // Everyone goes somewhere every now and then, one after the other.
      const life = n => at(3700, () => {
        const c = cast[n % cast.length], hour = (time - t0) / HOUR;
        if (the.exit) return;
        if (c && !paused && c.on && !(is('one gets stuck') && c === cast[0] && hour > 1)) trip(c, world.surfaces.at(n % (world.surfaces.length + 1)) ?? FLOOR);
        life(n + 1);
      });
      life(0);
    }
    if (hours) {
      const frames = () => at(10000, () => { if (!the.exit) { say({ kind: 'apps', ms: 10000, ...(system === 'macOS' && { trusted: !is('names no lines') }) }); say({ kind: 'frames', ms: 10000, still: 10, calm: 0, active: 220, fast: 20 }); frames(); } });
      frames();
      // (In the quiet part of the third round, between two of the lines that are kept of every minute.)
      if (is('it is paused for a moment')) at(27.5 * 60000, () => { paused = true; where(); at(2500, () => { paused = false; where(); }); });
      at(HOUR, () => {
        if (is('an error after an hour')) say({ kind: 'error', message: 'Error: oops\n  at somewhere' });
        if (is('its page crashes')) say({ kind: 'started', companions: ids.length });
        if (is('one is lost')) { cast.splice(2, 1); where(); }
        if (is('it falls silent')) silent = true;
        if (is('it is gone')) the.exit = { code: null, why: 'signal SIGSEGV' };
      });
    }
    return the;
  }
  // The system's compositor: 2 % of a core by itself, 3 more for the app's window, a tenth for each on it, and one for snow.
  let composedAt = 0, composed = 50;
  function compositor() {
    const n = app?.exit === null ? app.drawn() : 0, seconds = composed += (time - composedAt) / 1000 * (0.02 + (n && 0.03 + 0.001 * n) + (n && app.flakes() ? (is('snow costs the compositor too much') ? 0.05 : 0.01) : 0));
    composedAt = time;
    if (is('the compositor says nothing')) throw new Error('made up\n  and more');
    return { pid: 2, key: 'compositor', kind: 'compositor', ...(system === 'Windows' ? { seconds: seconds / 5, exact: null, cycles: is('the compositor says no cycles') ? null : seconds * HZ } : { seconds, exact: seconds }), memory: system === 'Windows' ? 9e7 + n * 1e5 : null, resident: 9e7 + n * 1e5, handles: null };
  }
  return { system, compositor, switched, lent: true, flakes: () => app?.flakes() ?? 0, there: () => ({ app: app?.exit === null, windows: held.size }), saving: () => ({ open: savers.length, question, documents: places.names(DOCUMENTS), locked: [...locked] }), places, cast: CAST, skin: SKIN, pictureFile: PICTURE, installed: appOf('/made-up', system), clicked: { corners: CORNERS, ribbons: RIBBONS }, clock, windows, startApp, pages: system === 'Windows' ? { open: async () => ({ env: {}, ask: (...what) => app.ask(...what) }) } : null, screen: { width: W, height: H, scale: 1, work: { x: 0, y: 25, width: W, height: 755 } }, cpuLimit: 20,
    picture: () => {}, tryPicture, underFeet };
}
