// What becomes of a press when something of ours that isn't a companion takes it: tried out on a real desktop with a plain box on
// the overlay (pressing-page.js). Nothing here is right or wrong: it only notes what the system does, and pressed.mjs says in words what that was. The app, the
// windows and the clock are handed in (pressing.mjs has the real ones), so tests/live-pressing.test.mjs plays all of it on a
// made-up desktop.
//
// Two programs of the test's own have a window each, both with a text to write in: `front` is the one in front, with the
// cursor in its text, `behind` lies partly under it. Two more have no window: `hand` moves the pointer and presses, `keys` types.
import { driving, NotTested } from './driving.mjs';
import { companionIn, notResting } from './log.mjs';

const WHO = 'bit', ASKED = 'pressing:', BOX = 'box';
const u = Math.round;
export const SIZE = { width: 120, height: 10 }, ABOVE = 5;      // the box, and how far above a window's edge it begins: desktop units

// What is tried, in this order: what decides most comes first.
export const TRIES = ['T1', 'T2', 'T3', 'T5', 'T6', 'T7', 'T4', 'T8'];
export const TEXT = 'abcdefghijklmnopqrstuvwxyz'.repeat(4), EVERY = 60;    // the letters that are typed, one each 60 ms: over 6 s
export const TIMES = {
  hold: 3000,                                                   // how long the box is dragged while somebody types
  holds: 3, turns: 5, twice: 5, leaps: 20, moves: 10,           // how often each is tried
};
export const NOTCHES = 10, TURNS = [100, 30], GAPS = [50, 150, 300], WAITS = [0, 8, 16, 30];    // ms: between two notches; two presses; from leaving the box to the press

// Where everything is, for a work area.
export function layoutOf(work) {
  const part = (l, t, w, h) => ({ x: u(work.x + work.width * l), y: u(work.y + work.height * t), width: u(work.width * w), height: u(work.height * h) });
  const behind = part(0.35, 0.13, 0.6, 0.62), front = part(0.04, 0.36, 0.6, 0.34);
  const right = behind.x + behind.width - 200;                  // (no other window reaches there)
  return {
    behind, front,
    away: { x: u(work.x + work.width * 0.5), y: work.y + 20 },  // for the pointer: nothing is there
    text: { x: front.x + 260, y: front.y + u(front.height * 0.6) },
    boxes: {
      edge: { x: behind.x + 30, y: front.y - ABOVE - SIZE.height, ...SIZE },            // on the edge of the window in front, over the other one
      over: { x: right, y: behind.y + u(behind.height / 2), ...SIZE },                  // in the middle of the other one
      behind: { x: right, y: behind.y - ABOVE - SIZE.height, ...SIZE },                 // on the edge of the other one, over the desktop
      text: { x: front.x + 40, y: front.y + u(front.height * 0.6), ...SIZE },           // in the text of the window in front
    },
    backdrop: part(0.02, 0.05, 0.96, 0.75), sized: part(0.35, 0.3, 0.3, 0.3),           // for the edges: a window, and one behind it
  };
}
const middle = ({ x, y, width, height }) => ({ x: u(x + width / 2), y: u(y + height / 2) });

// The places where a window is taken hold of to change its size: d pixels outside its frame, and where it is dragged to from there.
// `corner`: how far along the top edge from its left end; there it goes to the side, too, so what changes says whether that still is the corner.
const FAR = 24, ALONG = [0, 4, 8, 12, 16, 20, 28];
export const SPOTS = [
  { name: 'top', at: (f, d) => [f.x + f.width / 2, f.y - d], way: [0, -1] }, { name: 'bottom', at: (f, d) => [f.x + f.width / 2, f.y + f.height - 1 + d], way: [0, 1] },
  { name: 'left', at: (f, d) => [f.x - d, f.y + f.height / 2], way: [-1, 0] }, { name: 'right', at: (f, d) => [f.x + f.width - 1 + d, f.y + f.height / 2], way: [1, 0] },
  { name: 'top left', at: (f, d) => [f.x - d, f.y - d], way: [-1, -1] }, { name: 'top right', at: (f, d) => [f.x + f.width - 1 + d, f.y - d], way: [1, -1] },
  { name: 'bottom left', at: (f, d) => [f.x - d, f.y + f.height - 1 + d], way: [-1, 1] }, { name: 'bottom right', at: (f, d) => [f.x + f.width - 1 + d, f.y + f.height - 1 + d], way: [1, 1] },
  ...ALONG.map(corner => ({ name: `along ${corner}`, corner, at: (f, d) => [f.x + corner, f.y - d], way: [-1, -1] })),
];

// startApp() → app.mjs startApp(); helpers: { front, behind, hand, keys }, each a windows.mjs openHelper(); larger(steps): Windows
// shows everything larger and two more helpers are opened that see it so, { front, hand, back() }, or null where that isn't to be done;
// screen: what a helper says about it; clock { now(), sleep(ms) }; only: which tries; limit: ms after which no other one begins; tell(text):
// what goes on. What was noted goes into `tries` as it comes: { id, why, … }, `why` it couldn't be tried here (or not to the end).
// Returns { tries, broke }: what went wrong in the app or in this script, or null.
export async function tryPresses({ startApp, helpers: { front, behind, hand, keys }, larger = null, screen: { work }, clock, only = TRIES, tries = [], limit = 10 * 60000, tell = () => {} }) {
  const { now, sleep } = clock, began = now(), place = layoutOf(work), { boxes, away } = place, broke = [];
  let app = null, pressed = false, told = 0;
  const { until, ask, quit } = driving({ clock, running: () => app });

  // ---------- the app ----------
  const overlay = () => app.log.last('overlay', e => e.primary), label = () => overlay()?.overlay;
  const where = () => app.log.last('where', e => e.overlay === label());
  const mine = (from, kind) => app.log.since(from).filter(e => e.kind === kind && e.overlay === label());
  const since = from => { app.log.read(); return mine(from, 'pressing'); };
  const taking = () => Boolean(app.log.last('accept', e => e.overlay === label())?.accepting);
  const boxNow = () => app.log.last('regions', e => e.overlay === label())?.by_id?.[BOX]?.[0] ?? null;
  // How many of the system's ticks are in a ms, by the log, which has both clocks in each line.
  function perMs() { const timed = app.log.entries.filter(e => e.qpc && e.t), a = timed[0], b = timed.at(-1); return (b.qpc - a.qpc) / (b.t - a.t); }

  // The box is there from now on (desktop units), or `on` a window's edge, so far from its left end; without either there is none. The rest
  // is as in pressing-page.js. (The pointer has to be elsewhere: what comes to where it rests takes no press, runtime/things.js.)
  async function put({ at = null, on = null, ...more } = {}) {
    const { bounds, unit = 1 } = { ...overlay(), unit: app.log.last('page', e => e.overlay === label() && e.config)?.config.unit }, n = ++told, small = v => v / unit;
    const size = { width: small(SIZE.width), height: small(SIZE.height) };
    const to = { n, ...more, ...(at && { at: { x: small(at.x - bounds.left), y: small(at.y - bounds.top), ...size } }), ...(on && { on: { window: on.window.key, right: small(on.right), up: small(ABOVE), ...size } }) };
    await ask('the box is put there', { do: 'go', id: WHO, to: ASKED + JSON.stringify(to) }, from => app.log.find(e => e.kind === 'pressing' && e.did === n, from), 5000);
    await has(at ?? (on && onEdge(on)));
  }
  const onEdge = ({ window: { frame }, right }) => ({ x: frame.x + right, y: frame.y - ABOVE - SIZE.height, ...SIZE });
  const has = wanted => until('the app has the box', () => {
    const is = boxNow();
    if (!wanted || !is) return Boolean(wanted) === Boolean(is) ? null : `it has ${is ? JSON.stringify(is) : 'none'}`;
    return Math.abs(is.left - wanted.x) <= 1 && Math.abs(is.top - wanted.y) <= 1 ? null : `it has it at ${is.left},${is.top}, not at ${wanted.x},${wanted.y}`;
  }, 5000);

  // ---------- the pointer ----------
  async function isAt(to) {
    for (const end = now() + 2000; ; await sleep(20)) {
      const is = await hand.pointer();
      if (is.why) throw new NotTested(is.why);
      if (Math.abs(is.x - to.x) <= 1 && Math.abs(is.y - to.y) <= 1) return;
      if (now() > end) throw new NotTested(`the pointer was put at ${to.x},${to.y} but is at ${is.x},${is.y}`);
    }
  }
  async function point(to, from = to) {
    for (let k = 1; k <= 12 && from !== to; k++) {
      await hand.point({ x: u(from.x + (to.x - from.x) * k / 12), y: u(from.y + (to.y - from.y) * k / 12) });
      await sleep(16);
    }
    await hand.point(to);
    await isAt(to);
  }
  const button = async down => { pressed = down; await hand.button(down); };
  const click = async () => { await button(true); await sleep(40); await button(false); };
  // (The page hears a moment late where it is, and what is put under it takes nothing.)
  const leave = async () => { await point(away); await sleep(200); };
  // Into the middle of a box, until the app has the mouse there.
  async function enter(box) {
    await point(middle(box), away);
    await until('the app takes the mouse over the box', () => (taking() ? null : 'it does not'), 3000);
  }

  // ---------- the windows ----------
  let A = null, B = null;                                        // the one in front, and the other program's
  const got = async () => ({ front: await front.got(A), behind: await behind.got(B) });
  const more = (before, after) => Object.fromEntries(Object.keys(after).map(which => [which, Object.fromEntries(Object.keys(after[which]).map(k => [k, after[which][k] - before[which][k]]))]));
  // Nothing else is in front of that window there: it would get what is meant for it.
  async function isClear(helper, window, at) {
    const over = await helper.over(window, at, app.pid);
    if (over) throw new NotTested(`at ${at.x},${at.y} something is in front of the test's window: ${over}`);
  }
  // `front` is the program in front, with the cursor in its text, and both texts are empty.
  async function begin() {
    await behind.field(B);
    await front.restore(A);
    await front.field(A);
    let clicked = false;
    for (const from = now(); ; await sleep(100)) {
      const { keyboard } = await front.typed(A), who = await behind.who();
      if (keyboard && who.front === front.pid) return;
      if (now() - from > 5000) throw new NotTested(`the test's window doesn't come to the front with the keyboard: ${who.name} is there`);
      // (As a person does it, where the system doesn't let a program do so.)
      if (!clicked && now() - from > 1500) { clicked = true; await point(place.text, away); await click(); await leave(); }
    }
  }
  // Who is in front of whom now.
  async function look() {
    const { front: pid, name, order } = await behind.who(), at = id => order.findIndex(w => w.id === id);
    return { front: { [front.pid]: 'front', [behind.pid]: 'behind', [app.pid]: 'app' }[pid] ?? name, order: at(A.id) >= 0 && at(B.id) >= 0 ? at(A.id) < at(B.id) : null };
  }

  // ---------- T1: somebody types, and meanwhile something is pressed and dragged ----------
  // The box, dragged for 3 s; without one the press goes to the window that is there; `at` null: nothing is pressed.
  async function whileTyping({ where: name, box, at = middle(box), end }) {
    await put();
    await leave();
    await begin();
    if (box) await put({ at: box });
    const had = await got(), { lost } = await front.typed(A), from = app.log.read(), looks = [];
    let watching = true, problem = null;
    const watch = (async () => { while (watching) { looks.push(await look()); await sleep(40); } })().catch(e => { problem = e; });
    const typing = keys.type(TEXT, EVERY).catch(e => ({ why: e.message }));
    let typed = {};
    try {
      await sleep(1000);
      if (at) {
        await point(at, away);
        await sleep(300);
        await button(true);
        for (const since = now(); now() - since < TIMES.hold; await sleep(16)) {
          const part = (now() - since) / TIMES.hold, swing = 40 * Math.sin(part * 4 * Math.PI);
          await hand.point({ x: u(at.x + (end.x - at.x) * part), y: u(at.y + (end.y - at.y) * part + swing) });
        }
      }
    } finally {
      if (pressed) await button(false);
      typed = await typing;
      await sleep(400);
      watching = false;
      await watch;
    }
    if (typed.why) throw new NotTested(typed.why);
    if (problem) throw problem;
    const is = await front.typed(A), other = await behind.typed(B), heard = since(from).filter(e => e.hand);
    return { where: name, box: Boolean(box), pressed: Boolean(at), text: is.text, other: other.text, lost: is.lost - lost, looks, got: more(had, await got()),
      ours: { downs: heard.filter(e => e.hand === 'down').length, ups: heard.filter(e => e.hand === 'up').length, moves: heard.at(-1)?.moves ?? 0 } };
  }
  async function t1(noted) {
    const inFront = { x: place.front.x + 90, y: place.front.y + u(place.front.height / 2) }, other = { x: boxes.over.x + 40, y: boxes.over.y + 80 };
    const places = [{ where: 'edge', box: boxes.edge, end: other }, { where: 'over', box: boxes.over, end: inFront }, { where: 'behind', box: boxes.behind, end: inFront }];
    noted.holds = [];
    const one = async how => { noted.holds.push(await whileTyping(how)); };
    // (First whether it could tell at all: nothing pressed, and a press that brings the other program to the front.)
    await one({ where: 'nowhere', at: null });
    for (const { box, ...how } of places.slice(0, 2)) await one({ ...how, at: middle(box) });
    for (let nth = 0; nth < TIMES.holds; nth++) for (const how of places) await one(how);
  }

  // ---------- T2 and T3: the wheel and the right button, and the box gives way ----------
  // The pointer is over the other program's window, where the box is or none.
  async function overOther(box) {
    await put();
    await leave();
    const at = middle(boxes.over);
    await isClear(behind, B, at);
    if (box) { await put({ at: boxes.over }); await enter(boxes.over); } else await point(at, away);
    await sleep(300);
    return { had: await got(), from: app.log.read() };
  }
  const heardOf = (lines, type) => lines.filter(e => e.heard === type);
  // When the app let the mouse through again, in ms since the system's tick `at`; null: it didn't.
  function through(from, at) { const e = mine(from, 'accept').find(line => !line.accepting); return e ? (e.qpc - at) / perMs() : null; }
  async function t2(noted) {
    noted.turns = [];
    await begin();
    for (const every of TURNS) for (let nth = 0; nth <= TIMES.turns; nth++) {
      const box = nth > 0, { had, from } = await overOther(box), { from: at } = await hand.wheel(NOTCHES, every);
      await sleep(600);
      const heard = since(from);
      noted.turns.push({ every, box, behind: more(had, await got()).behind.wheel, page: heardOf(heard, 'wheel').length, through: box ? through(from, at) : null });
    }
  }
  async function t3(noted) {
    noted.twice = [];
    await begin();
    for (const gap of GAPS) for (let nth = 0; nth <= TIMES.twice; nth++) {
      const box = nth > 0, { had, from } = await overOther(box);
      await hand.rightTwice(gap);
      await sleep(500);
      const buttons = heardOf(since(from), 'pointerdown').map(e => e.button);
      noted.twice.push({ gap, box, behind: more(had, await got()).behind.right, page: buttons.filter(b => b === 2).length, other: buttons.filter(b => b !== 2).length });
    }
  }

  // ---------- T5: from how far outside a window its size can be changed ----------
  // By really dragging there. For each spot one pixel further out each time, until it was missed twice in a row. (The spots take
  // turns: two presses at one place would be a double click.)
  async function edges({ front: own, hand: by, most, unlike = null }, noted) {
    const { work: room } = await own.screen(), { backdrop, sized } = layoutOf(room);
    const back = await own.open(backdrop), window = await own.open(sized);
    try {
      const home = window.frame, { dpi } = await own.frame(window);
      if (dpi && dpi === unlike) throw new NotTested(`Windows still shows it at ${u(dpi / 0.96)} %`);
      const spots = SPOTS.map(spot => ({ ...spot, far: 0, corner: spot.corner ?? null, turned: null, missed: 0 }));
      const result = { dpi, spots: [] };
      noted.edges.push(result);
      for (let d = 1; d <= most && spots.some(s => s.missed < 2); d++) for (const spot of spots) {
        if (spot.missed >= 2) continue;
        const [x, y] = spot.at(home, d).map(u);
        await by.haul({ x, y }, { x: x + spot.way[0] * FAR, y: y + spot.way[1] * FAR });
        const is = await own.frame(window), wider = Math.abs(is.width - home.width) > 3, higher = Math.abs(is.height - home.height) > 3;
        if (wider || higher) {
          Object.assign(spot, { far: d, missed: 0 });
          if (spot.turned === null) spot.turned = wider && higher;
        } else spot.missed++;
        if (['x', 'y', 'width', 'height'].some(k => is[k] !== home[k])) await own.place(window, home);
        if (spot.missed) await own.restore(window);              // (what lies behind it got that press, and may be in front now)
      }
      result.spots = spots.map(({ name, corner, far, turned, missed }) => ({ name, corner, far, turned, more: missed < 2 }));
    } finally { await own.close(window); await own.close(back); }
  }
  async function t5(noted) {
    noted.edges = [];
    await put();
    await leave();
    await isAt(away);
    await edges({ front, hand, most: 16 }, noted);
  }

  // ---------- T6: from the box down onto the title bar ----------
  async function t6(noted) {
    noted.leaps = [];
    await begin();
    const { edge } = boxes, down = { y: place.front.y + 12 };
    for (const box of [false, true]) {
      await leave();
      await put(box ? { at: edge } : {});
      for (let nth = 0; nth < (box ? TIMES.leaps : 2); nth++) for (const wait of WAITS) {
        // (Never twice in a row at one place: that would be a double click.)
        const x = edge.x + 12 + (noted.leaps.length % 5) * 24, had = await got(), from = app.log.read();
        const waited = await hand.leap({ x, y: edge.y + 5 }, { x, ...down }, { rest: 250, wait });
        await sleep(150);
        const heard = heardOf(since(from), 'pointerdown').length, { front: own, behind: other } = more(had, await got());
        noted.leaps.push({ wait, waited, box, taken: mine(from, 'accept').some(e => e.accepting), window: own.down, page: heard, behind: other.down });
      }
    }
  }

  // ---------- T7: a window with the box on its edge is moved by its program ----------
  // With a box that gives way, whose page has its next frame soon then, and with one that doesn't, to compare.
  async function t7(noted) {
    noted.moves = [];
    await begin();
    const home = { ...A.frame }, right = boxes.edge.x - home.x, old = middle(boxes.edge), down = { x: home.x, y: home.y + 90 };
    const goHome = async () => { await leave(); await front.place(A, home); };
    try {
      for (const lets of [false, true]) {
        await leave();
        await put({ on: { window: A, right }, lets });
        for (let nth = 0; nth < TIMES.moves; nth++) {
          await goHome();
          await has(boxes.edge);
          await isClear(behind, B, old);
          await enter(boxes.edge);
          await sleep(1500 + 37 * nth);                          // (whoever looks only now and then is at another point of its turn each time)
          const early = nth >= TIMES.moves - 3, had = await got(), from = app.log.read(), at = await front.drag(A, down);
          let ms = null;
          if (early) await sleep(60); else {
            const over = () => mine(from, 'accept').find(e => !e.accepting);
            await until('the old place lets the mouse through', () => (over() ? null : 'it does not'), 5000);
            ms = (over().qpc - at) / perMs();
          }
          await click();
          await sleep(200);
          const page = heardOf(since(from), 'pointerdown').length, { front: own, behind: other } = more(had, await got());
          // (None of these had it: who is in front there now.)
          const stranger = page || own.down || other.down ? null : await behind.over(B, old, app.pid) ?? 'nobody';
          noted.moves.push({ lets, early, ms, page, behind: other.down, moved: own.down, stranger });
        }
      }
    } finally { await goHome(); }
  }

  // ---------- T4: the pointer's shape ----------
  async function t4(noted) {
    noted.shapes = [];
    await begin();
    const shapes = async () => { const list = []; for (const ms of [100, 300, 600]) { await sleep(ms); list.push(await behind.shape()); } return list; };
    for (const cursor of ['pointer', '', 'pointer', '']) {
      await leave();
      await put({ at: boxes.text, cursor });
      await point(place.text, away);
      const before = (await shapes()).at(-1), one = { cursor, before };
      noted.shapes.push(one);
      await point(middle(boxes.text), place.text);
      await until('the app takes the mouse over the box', () => (app.log.read(), taking() ? null : 'it does not'), 3000);
      one.over = await shapes();
      await point(place.text, middle(boxes.text));
      one.after = await shapes();
    }
  }

  // ---------- T8: what floats over ordinary windows ----------
  async function t8(noted) {
    const box = boxes.over, at = middle(box);
    // Whether that window is in front of the overlay.
    const inFront = async is => { const { order } = await behind.who(), it = order.findIndex(is), own = order.findIndex(w => w.pid === app.pid); return it < 0 || own < 0 ? null : it < own; };
    const press = async () => { const from = app.log.read(); await point(at, away); await sleep(300); await click(); await sleep(400); return heardOf(since(from), 'pointerdown').length; };
    noted.floats = [];
    await begin();
    await leave();
    await put({ at: box });
    const palette = await front.palette({ x: box.x - 60, y: box.y - 60, width: 250, height: 150 });
    try {
      await sleep(1500);
      app.log.read();
      const above = await inFront(w => w.id === palette.id), box = Boolean(boxNow()), had = await front.got(palette), page = await press();
      noted.floats.push({ what: 'palette', above, box, page, own: (await front.got(palette)).down - had.down });
    } finally { await leave(); await front.close(palette); }
    await begin();
    // (Its second item is where the box is.)
    const chosen = await front.menu(A, { x: box.x - 20, y: box.y - 35 });
    let page = 0, above = null;
    try {
      await sleep(800);
      above = await inFront(w => w.pid === front.pid && w.id !== A.id);
      page = await press();
    } finally {
      const { chosen: now, closed } = await front.menuOver();
      noted.floats.push({ what: 'menu', above, page, own: now - chosen, closed });
    }
  }

  // ---------- one after the other ----------
  async function one(id, does) {
    if (!only.includes(id)) return;
    const from = now(), noted = { id, why: null };
    tries.push(noted);
    try {
      if (app?.exit) throw new NotTested('the app was gone');
      if (from - began > limit) throw new NotTested('no time was left for it');
      await does(noted);
    } catch (e) {
      noted.why = e.message;
      if (!(e instanceof NotTested)) broke.push(`${id}: ${e.stack || e}`);
    }
    if (pressed) await button(false).catch(() => {});
    noted.seconds = u((now() - from) / 1000);
    tell(`${id}: ${noted.seconds} s${noted.why ? `, ${noted.why}` : ''}`);
  }

  try {
    app = startApp();
    await until('the app starts', () => (app.log.last('started', e => overlay() && e.overlay === label()) ? null : 'no overlay page reported that it started'), 60000);
    await until('the page has the box', () => (app.log.last('pressing', e => e.ready) ? null : 'it says nothing of it. Was the app built from a checkout that pressing.mjs --into was run for?'), 20000);
    // (Down on the floor, where none of the windows comes.)
    await until(`${WHO} rests`, () => notResting(companionIn(where(), WHO), where()), 30000);
    if (companionIn(where(), WHO).on !== 'floor') {
      app.command({ do: 'go', id: WHO, to: 'floor' });
      await until(`${WHO} goes to the floor`, () => (companionIn(where(), WHO)?.on === 'floor' ? notResting(companionIn(where(), WHO), where()) : 'it is not there'), 60000);
    }
    B = await behind.open(place.behind);
    A = await front.open(place.front);
    for (const [id, does] of Object.entries({ T1: t1, T2: t2, T3: t3, T5: t5, T6: t6, T7: t7, T4: t4, T8: t8 })) await one(id, does);
    if (!app.exit) await quit();
    const errors = app.log.entries.filter(e => e.kind === 'error');
    if (errors.length) broke.push(`the app's log has ${errors.length} errors, the first: ${String(errors[0].message).split('\n').slice(0, 3).join(' | ')}`);
  } catch (e) { broke.push(e.stack || String(e)); } finally {
    if (pressed) await button(false).catch(() => {});
    await app?.end();
  }
  // Once more with everything shown larger, where that can be: without the app, as all of the screen changes.
  const five = tries.find(t => t.id === 'T5');
  if (larger && five?.edges?.length && now() - began < limit) {
    let more = null;
    try {
      more = await larger(2);
      await edges({ ...more, most: 24, unlike: five.edges[0].dpi }, five);
    } catch (e) { five.whyLarger = e.message; if (!(e instanceof NotTested)) broke.push(`T5, shown larger: ${e.stack || e}`); } finally { await more?.back(); }
  }
  return { tries, broke: broke.join('\n') || null };
}
