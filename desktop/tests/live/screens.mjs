// What becomes of the overlays when the computer's displays change, on a real Mac (displays.mjs starts it): a second display comes and
// goes, twice, and the only one gets another size and its own back. Each time the overlays from before are closed and there are new ones.
// So the app has to live on, every display has to have one overlay as large as it, and whoever is on it has to be drawn, move and take a
// press, which everywhere else goes through to the window behind. While there are two displays, a companion is carried from one to the
// other. At first the app only starts and quits, with no change in between. The app, the displays, the windows, the pictures and the clock
// are handed in, so tests/live-displays.test.mjs plays all of it on a made-up desktop.
import { driving, NotJudged, NotTested } from './driving.mjs';
import { companionIn, drawnAt, notResting, pressedIn } from './log.mjs';

const LEVEL = 21;          // the overlays' layer (src-tauri/src/overlay/macos.rs)
const SETTLES = 4000;      // ms: an overlay whose display is gone is closed after two seconds (src-tauri/src/take_down.rs)
const OVER = 200;          // points that the window behind reaches over the highest head

// Each with an app of its own, started for it. `how`: displays.swift's words for it.
export const SCENES = [
  { name: 'nothing', what: 'nothing', times: 0, then: ['changes'] },
  { name: 'second-display', what: 'a second display', how: ['second', '1280', '800'], times: 2, then: ['comes', 'goes'], carries: true },
  { name: 'size', what: 'the size of the only display', how: ['size'], times: 1, then: ['changes', 'changes back'] },
];

// ---------- what was seen ----------
const inWords = ({ x, y, width, height }) => `${x},${y} ${width} x ${height}`;
// Null when every display has one overlay that covers it and there are no others, by the system's own lists. Else what is wrong.
export function wrongWith({ displays, windows }) {
  const all = list => list.map(inWords).sort().join('; ') || 'nowhere', are = all(windows.filter(w => w.layer === LEVEL)), should = all(displays);
  return are === should ? null : `the overlays are at ${are}, the displays at ${should}`;
}

// What an overlay's window is made to be (src-tauri/src/overlay/macos.rs), by the line the app writes once it is.
const MADE = { level: LEVEL, visible: true, ignores_mouse: true, prevents_activation: true, can_become_key: false, can_hide: false, style_mask: '0x8080' };
export const notAsAnOverlay = native => Object.entries(MADE).filter(([key, value]) => native?.[key] !== value).map(([key]) => `${key} is ${native?.[key]}`);

// The exceptions macOS' runtime says were thrown (OBJC_PRINT_EXCEPTION_THROW), by what the app wrote: of which class, and by whom.
export function thrownIn(text) {
  const all = [];
  for (const line of text.split('\n')) {
    const [, kind] = line.match(/EXCEPTIONS: throwing .*\ban? ([\w.]+)\)/) ?? [];
    if (kind) all.push({ kind, by: [] });
    else if (/^\d+ +\S/.test(line) && all.length && all.at(-1).by.length < 24) all.at(-1).by.push(line.replace(/\s+/g, ' ').trim());
  }
  return all;
}

// ---------- what is tried ----------
// start(scene): app.mjs startApp(); ids: companions that stand on things; displays: { look(process) → { displays, windows }, change(...how)
// → what puts it back }; windows: windows.mjs openHelper(); picture({ name, screen, frame, body, id }): which share of the places of the
// window behind and of a companion a picture of the main display has in their colors, { window, companion }, or { why } there is none;
// painted: { shown, why }, whether such a picture has anything in it that a web view paints (painted.mjs); clock: { now(), sleep(ms) }.
// What came of it goes into `results` as it goes on: [{ scene, name, status: 'pass' | 'FAIL' | 'not tested' | 'not judged', detail }].
export async function displaysChange({ start, ids, displays, windows, picture, painted = { shown: true }, clock, results, tell = () => {}, scenes = SCENES }) {
  const { sleep } = clock;
  let app = null, pictures = 0;
  const { until, quit } = driving({ clock, running: () => app });
  const fails = problem => { if (problem) throw new Error(problem); };
  const alive = () => fails(app.exit && `the app is gone (${app.exit.why})`);

  async function check(scene, name, doing) {
    let status = 'pass', detail;
    try {
      if (app.exit) throw new NotTested(`the app was gone already (${app.exit.why})`);
      const from = app.log.read();
      detail = await doing();
      app.log.read();
      fails(app.log.since(from).filter(e => e.kind === 'error').map(e => `error: ${e.message ?? e.source}`).join('; '));
    } catch (e) { status = e instanceof NotTested ? 'not tested' : e instanceof NotJudged ? 'not judged' : 'FAIL'; detail = e.message; }
    results.push({ scene: scene.name, name, status, detail });
    tell(`${status}: ${name}: ${detail}`);
  }

  // ---------- one overlay ----------
  const last = (kind, label) => app.log.last(kind, e => e.overlay === label), overlays = () => app.log.last('monitors')?.overlays ?? [];
  // Goes to a place and presses there. Answers how often the window `behind` was pressed, and who else (log.mjs pressedIn()).
  async function press(behind, at) {
    await windows.point(at);
    await sleep(400);
    const { why } = await windows.pointer(), over = why ? null : await windows.over(behind, at, app.pid);
    if (why || over) throw new NotTested(why ?? `at ${at.x},${at.y} the test's window is not in front: ${over}`);
    const had = await windows.clicks(behind), from = app.log.read();
    await windows.button(true);
    await sleep(100);
    await windows.button(false);
    await sleep(1500);
    app.log.read();
    return { window: (await windows.clicks(behind)).down - had.down, ...pressedIn(app.log.since(from)) };
  }
  // A place on that companion, by where it takes presses, with the pointer there already: some look at it, and so move.
  async function aimAt(label, id) {
    for (let times = 0; times < 8; times++) {
      app.log.read();
      const parts = last('regions', label)?.by_id?.[id] ?? [], size = p => (p.right - p.left) * (p.bottom - p.top);
      if (parts.length) {
        const part = parts.reduce((best, p) => (size(p) > size(best) ? p : best)), at = { x: Math.round((part.left + part.right) / 2), y: Math.round((part.top + part.bottom) / 2) };
        await windows.point(at);
        await sleep(400);
        app.log.read();
        if (drawnAt(last('regions', label), at).ids.includes(id)) return at;
      } else await sleep(400);
    }
    throw new Error(`${id} takes presses nowhere`);
  }
  // By a picture of the screen: the overlay lets through what is behind it, and has the companion on it. A moment's picture can have it in
  // the middle of something, so there are three.
  async function seen(label, id, behind, screen) {
    for (let times = 1; ; times++) {
      app.log.read();
      const share = await picture({ name: `${++pictures}-${label}`, screen, frame: behind.frame, body: companionIn(last('where', label), id).body, id });
      if (share.why) return `(${share.why})`;
      const problem = share.window < 0.5 ? `what is behind ${label} doesn't show through it` : share.companion < 0.25 ? `${id} is not in the picture` : null, percent = v => `${Math.round(v * 100)} %`;
      if (problem && share.window >= 0.5 && painted.shown === false) throw new NotJudged(`${problem}: ${painted.why}`);
      if (!problem) return `${id} and the window behind are in the picture (${percent(share.companion)} and ${percent(share.window)} of their places)`;
      const card = app.log.last('no_card', e => e.problem);     // (src-tauri/src/macos/no_card.rs)
      if (times === 3) throw new Error(`${problem} (${percent(share.companion)} and ${percent(share.window)} of their places${painted.shown === null ? `; whether anything painted is shown here can't be told: ${painted.why}` : ''}${card ? `; the app still draws with the graphics card: ${card.problem}` : ''})`);
      await sleep(1000);
    }
  }
  const DRAWN = ['active', 'calm', 'drift', 'fast'];      // the rates at which a page draws (`frames`)
  async function asItShould({ overlay: label, monitor: { bounds, work, primary } }) {
    const where = last('where', label), here = ids.filter(id => companionIn(where, id)), [id] = here, from = app.log.read();
    const bodies = here.map(one => companionIn(where, one).body), top = Math.round(Math.max(work.top, Math.min(work.bottom, ...bodies.map(b => bounds.top + b.t)) - OVER));
    // (Down to their feet: after a change the Dock can get smaller once more, and then they stand lower than the display's `work` said.)
    const bottom = Math.round(Math.max(work.bottom, ...bodies.map(b => bounds.top + b.b)));
    const behind = await windows.open({ x: work.left, y: top, width: work.right - work.left, height: bottom - top }), said = [], wrong = [], unjudged = [];
    // (One thing that is wrong says nothing of the others.)
    const look = async doing => { try { said.push(await doing()); } catch (e) { if (e instanceof NotTested || app.exit) throw e; (e instanceof NotJudged ? unjudged : wrong).push(e.message); } };
    try {
      await sleep(700);
      const { x, y, width } = behind.frame, free = { x: Math.round(x + width / 2), y: y + 80 };
      if (id && primary) await look(() => seen(label, id, behind, { width: bounds.right - bounds.left }));
      await look(async () => {
        const through = await press(behind, free);
        if (through.window !== 1 || through.ids.length || through.lost) throw new Error(`a press beside everybody on ${label} came to the window behind ${through.window} times${through.lost ? ', and to the overlay' : ''}${through.ids.length ? `, and to ${through.ids.join(' and ')}` : ''}`);
        return 'a press beside goes through';
      });
      if (id) await look(async () => {
        const at = await aimAt(label, id), got = await press(behind, at);
        if (!got.clicked.includes(id) || got.window) throw new Error(`a press on ${id} on ${label} went to ${[...got.ids, got.window ? 'the window behind' : null].filter(Boolean).join(' and ') || 'nobody'}`);
        return `${id} takes one`;
      });
      if (id) await look(async () => {
        await windows.point(free);
        const drawn = () => app.log.find(e => e.kind === 'frames' && e.overlay === label && DRAWN.some(rate => e[rate] > 0), from);
        await until(`the page of ${label} draws`, () => (drawn() ? null : 'it drew nothing'), 25000);
        return `its page draws (${DRAWN.reduce((sum, rate) => sum + (drawn().entry[rate] ?? 0), 0)} pictures in ${Math.round(drawn().entry.ms / 1000)} s)`;
      });
    } finally { await windows.close(behind); }
    if (wrong.length) throw new Error([...wrong, ...unjudged, ...(said.length ? [`all the same ${said.join(', ')}`] : [])].join('; '));
    if (unjudged.length) throw new NotJudged([...unjudged, `all the same ${said.join(', ')}`].join('; '));
    return `${label} at ${inWords({ x: bounds.left, y: bounds.top, width: bounds.right - bounds.left, height: bounds.bottom - bounds.top })}${here.length ? ` with ${here.join(', ')}` : ', with nobody'}: ${said.join(', ')}`;
  }
  // The first companion of the main display is taken hold of and carried to the middle of the other one, by a hand that goes up first: the two
  // need not touch at the bottom.
  async function carriedOver() {
    app.log.read();
    const all = overlays(), from = all.find(one => one.monitor.primary), to = all.find(one => one !== from), id = from && ids.find(one => companionIn(last('where', from.overlay), one));
    if (!to || !id) throw new NotTested(to ? 'nobody is on the main display' : 'there is no other display');
    const start = await aimAt(from.overlay, id), { why } = await windows.pointer(), { bounds: b } = to.monitor, end = { x: Math.round((b.left + b.right) / 2), y: Math.round((b.top + b.bottom) / 2) }, mark = app.log.read();
    if (why) throw new NotTested(why);
    const go = async (a, z) => { for (let k = 1; k <= 40; k++) { await windows.point({ x: Math.round(a.x + (z.x - a.x) * k / 40), y: Math.round(a.y + (z.y - a.y) * k / 40) }); await sleep(16); } };
    await windows.button(true);
    try {
      await sleep(200);
      await go(start, { x: start.x, y: end.y });
      await go({ x: start.x, y: end.y }, end);
      await sleep(300);
    } finally { await windows.button(false); }
    app.log.read();
    if (!pressedIn(app.log.since(mark)).ids.includes(id)) throw new Error(`nobody took hold of ${id}`);
    await until(`${id} lands on ${to.overlay}`, () => { const where = last('where', to.overlay), c = companionIn(where, id); return c ? notResting(c, where) : 'it is not there'; }, 30000);
    return `${id} was carried from ${from.overlay} to ${to.overlay} and stands there`;
  }

  // ---------- all of them ----------
  const notReady = () => {
    const { displays: are } = displays.look(app.pid), of = overlays();
    if (of.length !== are.length) return `the app knows ${of.length} displays, there are ${are.length}`;
    return of.map(({ overlay, monitor: { bounds: { left, top, right, bottom } } }) => {
      if (!last('overlay', overlay)) return `${overlay} has no window`;
      if (!last('started', overlay)) return `the page of ${overlay} has not started`;
      const { width, height } = last('page', overlay) ?? {};
      return width === right - left && height === bottom - top ? null : `the page of ${overlay} is ${width} x ${height} large`;
    }).find(Boolean) ?? null;
  };
  const nobodyAt = id => {
    const on = overlays().map(({ overlay }) => last('where', overlay)).find(line => companionIn(line, id));
    const problem = on ? notResting(companionIn(on, id), on) : 'it is on no overlay';
    return problem && `${id}: ${problem}`;
  };
  async function allRight() {
    await until('every display has its overlay', () => wrongWith(displays.look(app.pid)) ?? notReady(), 30000);
    await sleep(SETTLES);
    alive();
    fails(wrongWith(displays.look(app.pid)));
    for (const { overlay } of overlays()) { const lost = notAsAnOverlay(last('overlay', overlay).native); fails(lost.length && `${overlay} is not as it was made: ${lost.join(', ')}`); }
    await until('everybody stands somewhere', () => ids.map(nobodyAt).find(Boolean) ?? null, 60000);
    const said = [], unjudged = [];
    for (const one of overlays()) try { said.push(await asItShould(one)); } catch (e) { if (!(e instanceof NotJudged)) throw e; unjudged.push(e.message); }
    alive();
    fails(wrongWith(displays.look(app.pid)));
    if (unjudged.length) throw new NotJudged([...unjudged, ...said].join('; '));
    return said.join('; ');
  }

  for (const scene of scenes) {
    let back = null;
    app = start(scene);
    try {
      await check(scene, `before ${scene.what} ${scene.then[0]}`, allRight);
      for (let time = 1; time <= scene.times; time++) {
        const nth = scene.times > 1 ? `, time ${time}` : '', [comes, goes] = scene.then.map(word => `${scene.what} ${word}${nth}`);
        await check(scene, comes, async () => {
          const were = displays.look(app.pid).displays.map(inWords).join();
          back = await displays.change(...scene.how);
          for (let times = 0; displays.look(app.pid).displays.map(inWords).join() === were; times++) { if (times > 40) throw new NotTested('the displays stayed as they were'); await sleep(250); }
          return allRight();
        });
        if (scene.carries) await check(scene, `a companion is carried over${nth}`, async () => { const said = await carriedOver(); alive(); return said; });
        await check(scene, goes, async () => {
          if (!back) throw new NotTested('nothing had changed');
          await back();
          back = null;
          return allRight();
        });
      }
      await check(scene, `Quit after ${scene.what}`, async () => (await quit()) || 'the app ended as it should');
    } finally {
      await back?.();
      await app.end();
      await windows.closeAll();
    }
  }
}
