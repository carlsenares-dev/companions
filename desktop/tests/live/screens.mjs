// What becomes of the overlays when the computer's displays change, on a real Mac (displays.mjs starts it): a second display comes and
// goes, twice, and the only one gets another size and its own back. Each time the overlays from before are closed and there are new
// ones. So the app has to live on, every display has to have one overlay as large as it, and whoever is on it has to be drawn, move and
// take a press, which everywhere else goes through to the window behind. The app, the displays, the windows, the pictures and the clock are
// handed in, so tests/live-displays.test.mjs plays all of it on a made-up desktop.
import { driving, NotTested } from './driving.mjs';
import { companionIn, drawnAt, notResting, pressedIn } from './log.mjs';

const LEVEL = 21;          // the overlays' layer (src-tauri/src/overlay/macos.rs)
const SETTLES = 4000;      // ms: an overlay whose display is gone is closed after two seconds (src-tauri/src/take_down.rs)
const OVER = 200;          // points that the window behind reaches over the highest head

// Each with an app of its own, started for it. `how`: displays.swift's words for it.
export const SCENES = [
  { name: 'second-display', what: 'a second display', how: ['second', '1280', '800'], times: 2, then: ['comes', 'goes'] },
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
// clock: { now(), sleep(ms) }. What came of it goes into `results` as it goes on: [{ scene, name, status: 'pass' | 'FAIL' | 'not
// tested', detail }].
export async function displaysChange({ start, ids, displays, windows, picture, clock, results, tell = () => {}, scenes = SCENES }) {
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
    } catch (e) { status = e instanceof NotTested ? 'not tested' : 'FAIL'; detail = e.message; }
    results.push({ scene: scene.name, name, status, detail });
    tell(`${status}: ${name}: ${detail}`);
  }

  // ---------- one overlay ----------
  const last = (kind, label) => app.log.last(kind, e => e.overlay === label);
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
      if (!problem) return `${id} and the window behind are in the picture (${percent(share.companion)} and ${percent(share.window)} of their places)`;
      if (times === 3) throw new Error(`${problem} (${percent(share.companion)} and ${percent(share.window)} of their places)`);
      await sleep(1000);
    }
  }
  const DRAWN = ['active', 'calm', 'drift', 'fast'];      // the rates at which a page draws (`frames`)
  async function asItShould({ overlay: label, monitor: { bounds, work, primary } }) {
    const where = last('where', label), here = ids.filter(id => companionIn(where, id)), [id] = here, from = app.log.read();
    const heads = here.map(one => bounds.top + companionIn(where, one).body.t), top = Math.round(Math.max(work.top, Math.min(work.bottom, ...heads) - OVER));
    const behind = await windows.open({ x: work.left, y: top, width: work.right - work.left, height: work.bottom - top }), said = [];
    try {
      await sleep(700);
      const { x, y, width } = behind.frame, free = { x: Math.round(x + width / 2), y: y + 80 };
      if (id && primary) said.push(await seen(label, id, behind, { width: bounds.right - bounds.left }));
      const through = await press(behind, free);
      if (through.window !== 1 || through.ids.length || through.lost) throw new Error(`a press beside everybody on ${label} came to the window behind ${through.window} times${through.lost ? ', and to the overlay' : ''}${through.ids.length ? `, and to ${through.ids.join(' and ')}` : ''}`);
      said.push('a press beside goes through');
      if (id) {
        const at = await aimAt(label, id), got = await press(behind, at);
        if (!got.clicked.includes(id) || got.window) throw new Error(`a press on ${id} on ${label} went to ${[...got.ids, got.window ? 'the window behind' : null].filter(Boolean).join(' and ') || 'nobody'}`);
        said.push(`${id} takes one`);
        await windows.point(free);
        const drawn = () => app.log.find(e => e.kind === 'frames' && e.overlay === label && DRAWN.some(rate => e[rate] > 0), from);
        await until(`the page of ${label} draws`, () => (drawn() ? null : 'it drew nothing'), 25000);
        said.push(`its page draws (${DRAWN.reduce((sum, rate) => sum + (drawn().entry[rate] ?? 0), 0)} pictures in ${Math.round(drawn().entry.ms / 1000)} s)`);
      }
    } finally { await windows.close(behind); }
    return `${label} at ${inWords({ x: bounds.left, y: bounds.top, width: bounds.right - bounds.left, height: bounds.bottom - bounds.top })}${here.length ? ` with ${here.join(', ')}` : ', with nobody'}: ${said.join(', ')}`;
  }

  // ---------- all of them ----------
  const overlays = () => app.log.last('monitors')?.overlays ?? [];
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
    const said = [];
    for (const one of overlays()) said.push(await asItShould(one));
    alive();
    fails(wrongWith(displays.look(app.pid)));
    return said.join('; ');
  }

  for (const scene of scenes) {
    let back = null;
    app = start(scene);
    try {
      await check(scene, `before ${scene.what} ${scene.then[0]}`, allRight);
      for (let time = 1; time <= scene.times; time++) {
        const [comes, goes] = scene.then.map(word => `${scene.what} ${word}${scene.times > 1 ? `, time ${time}` : ''}`);
        await check(scene, comes, async () => {
          const were = displays.look(app.pid).displays.map(inWords).join();
          back = await displays.change(...scene.how);
          for (let times = 0; displays.look(app.pid).displays.map(inWords).join() === were; times++) { if (times > 40) throw new NotTested('the displays stayed as they were'); await sleep(250); }
          return allRight();
        });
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
