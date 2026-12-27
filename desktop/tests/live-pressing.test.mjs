// The tries with a press over something of ours (live/pressing.mjs): what is made of what was noted (live/pressed.mjs), all of
// them played on a made-up desktop (live/presses.mjs), the box in the overlay's page (live/pressing-page.js) in a headless
// Chrome, and that it only gets into a checkout made for it.   node --test desktop/tests/live-pressing.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { launchBrowser } from '../../web/test/harness.mjs';
import { servePages, startApp as startPages } from './fake-app.mjs';
import { Log } from './live/log.mjs';
import { changes, judge, letters, range, report } from './live/pressed.mjs';
import { layoutOf, NOTCHES, SIZE, SPOTS, TEXT, TIMES, TRIES, tryPresses, WAITS } from './live/presses.mjs';

const ROOT = path.join(import.meta.dirname, '../..'), LIVE = path.join(import.meta.dirname, 'live');
const WORK = { x: 0, y: 30, width: 1000, height: 700 };

// ---------- a made-up desktop ----------
// Four programs of the test and the app, on a clock that only goes on when all of them wait. `wrong` names what is different from how
// it should be; `mac`: what floats over the windows lies under the overlay, and the page is told of it. Numbers it has that the tries have to find: an edge can be grabbed from 4 px outside, a corner from 6 and for 14
// px along the edge; the app looks at the pointer every 8 ms; its page notices after 200 ms that a window moved, or 20 when it has a box that gives way.
const EDGE = 4, CORNER = 6, ALONG = 14, LOOKS = 8;
function desktop({ wrong = [], dpi = null, mac = false } = {}) {
  const is = what => wrong.includes(what);
  let time = 0, busy = false;
  const due = [];
  // (A turn of the event loop between two moments: until then everyone who can go on has done so.)
  const go = () => { const next = due.shift(); if (!next) { busy = false; return; } time = Math.max(time, next.t); next.fn(); setImmediate(go); };
  const at = (ms, fn) => { due.push({ t: time + Math.max(0, ms), fn }); due.sort((a, b) => a.t - b.t); if (!busy) { busy = true; setImmediate(go); } };
  const sleep = ms => new Promise(done => at(ms, done)), ticks = () => Math.round((time + 700) * 1000);

  const PID = { front: 1, behind: 2, hand: 3, keys: 4, app: 9 }, pointer = { x: 0, y: 0 };
  let stack = [], front = 0, ids = 40, menu = null, scale = 0;              // `stack`: the windows, the front one first
  const inside = (f, { x, y }) => x >= f.x && x < f.x + f.width && y >= f.y && y < f.y + f.height;
  const under = () => stack.find(w => inside(w.frame, pointer));
  const activate = pid => {
    if (pid === front) return;
    for (const w of stack) if (w.pid === front) w.lost++;
    front = pid;
  };
  const raise = w => { stack = [w, ...stack.filter(o => o !== w)]; activate(w.pid); };

  // ---------- the app and its page ----------
  const app = { log: new Log(null), exit: null, pid: PID.app, ended: false, async end() { app.ended = true; } };
  app.log.read = () => app.log.entries.length;
  const say = e => app.log.entries.push({ t: Math.round(time), qpc: ticks(), overlay: 'o1', ...e });
  let asked = {}, box = null, accepting = false, grab = null, moves = 0;
  const soon = () => (asked.lets === false ? 200 : 20), meets = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const floats = b => mac && !is('the page is told of nothing that floats') && stack.some(w => w.floats && meets(w.frame, b));
  const place = () => { const b = spot(); return b && !floats(b) ? b : null; };
  const spot = () => (asked.on ? (w => w && { ...asked.on, x: w.frame.x + asked.on.right, y: w.frame.y - asked.on.up - asked.on.height })(stack.find(w => `win:${w.id}` === asked.on.window)) : asked.at) ?? null;
  const looks = () => { const want = Boolean(grab || (box && inside(box, pointer))); if (want !== accepting) { accepting = want; say({ kind: 'accept', accepting }); } };
  const regions = b => { box = b; say({ kind: 'regions', by_id: b ? { box: [{ left: b.x, top: b.y, right: b.x + b.width, bottom: b.y + b.height }] } : {} }); looks(); };
  const hears = (type, button = 0) => {
    say({ kind: 'pressing', heard: type, button });
    if (asked.lets !== false && box && (type === 'wheel' || (type === 'pointerdown' && button))) { asked = {}; at(5, () => regions(null)); say({ kind: 'pressing', gave: type }); }
    if (type === 'pointerdown' && !button && box && inside(box, pointer)) { grab = true; moves = 0; say({ kind: 'pressing', hand: 'down' }); }
    if (type === 'pointerup' && grab) { grab = null; say({ kind: 'pressing', hand: 'up', moves }); at(LOOKS, looks); }
  };
  app.command = what => {
    if (is('the app crashes at the second wheel') && app.log.entries.filter(e => e.gave === 'wheel').length) { app.exit = { code: 1, why: 'made up' }; return; }
    if (what.do === 'quit') { say({ kind: 'quit' }); app.exit = { code: 0, why: 'exit code 0' }; return; }
    if (what.to === 'floor') { bit.on = 'floor'; bit.edge.y = bit.y = 700; say({ kind: 'where', width: 1000, height: 730, companions: [bit] }); return; }
    const { n, ...wanted } = JSON.parse(what.to.replace(/^pressing:/, ''));
    asked = wanted;
    say({ kind: 'pressing', did: n });
    at(10, () => regions(place()));
  };
  const bit = { id: 'bit', shown: true, on: 'win:7', x: 50, y: 300, edge: { y: 300, x1: 0, x2: 90 }, body: { l: 40, t: 280, r: 60, b: 300 }, outside: 0 };
  const startApp = () => {
    at(100, () => {
      say({ kind: 'overlay', primary: true, bounds: { left: 0, top: 0 } });
      say({ kind: 'page', config: { unit: 1 } });
      say({ kind: 'where', width: 1000, height: 730, companions: [bit] });
      say({ kind: 'started', companions: 1 });
      if (!is('the app was built without the box')) say({ kind: 'pressing', ready: true });
    });
    return app;
  };

  // ---------- what a person does ----------
  const moved = to => { Object.assign(pointer, to); if (grab) moves++; at(LOOKS, looks); };
  const over = () => (menu && inside(menu, pointer) ? 'menu' : !mac && stack[0]?.floats && inside(stack[0].frame, pointer) ? 'window' : accepting ? 'page' : 'window');
  function presses(which, down) {
    const what = over(), w = under();
    if (what === 'menu') {
      if (down || is('the menu takes no press')) return;
      if (!is('the menu closes and picks nothing')) menu.chosen();
      menu = null;
      return;
    }
    if (what === 'page') {
      if (down && is('the app comes to the front')) activate(PID.app);
      return hears(down ? 'pointerdown' : 'pointerup', which === 'right' ? 2 : 0);
    }
    if (grab && !down) return hears('pointerup');
    if (!w) return;
    w.got[which === 'right' ? (down ? 'right' : 'rightUp') : down ? 'down' : 'up']++;
    if (down && which === 'left' && !w.floats && !is('a press brings nothing to the front')) raise(w);
  }
  const helper = name => {
    const pid = PID[name], own = w => { const it = stack.find(o => o.id === w.id); if (!it) throw new Error('no such window'); return it; };
    const open = async (frame, more = {}) => { const w = { id: ++ids, pid, frame: { ...frame }, got: { down: 0, up: 0, right: 0, rightUp: 0, wheel: 0 }, lost: 0, text: null, ...more }; stack.unshift(w); if (!w.floats) raise(w); return { id: w.id, key: `win:${w.id}`, frame: { ...frame } }; };
    return {
      pid, open: frame => open(frame), palette: async frame => { const w = await open(frame, { floats: true }); at(20, () => regions(place())); return w; },
      async close(w) { stack = stack.filter(o => o.id !== w.id); },
      async screen() { return { width: 1000, height: 730, scale: 1, work: WORK }; },
      async place(w, frame) { own(w).frame = { ...frame }; w.frame = { ...frame }; at(20, () => regions(place())); return w; },
      async drag(w, { x, y }) { Object.assign(own(w).frame, { x, y }); w.frame = { ...own(w).frame }; const from = ticks(); at(soon(), () => regions(place())); return from; },
      async frame(w) { w.frame = { ...own(w).frame }; return { ...w.frame, dpi: dpi && dpi + 24 * scale }; },
      async restore(w) { raise(own(w)); return w; },
      async over() { return is('another window is in front') ? 'a window of somebody' : null; },
      async got(w) { return { ...own(w).got }; },
      async field(w) { own(w).text = ''; },
      async typed(w) { const { text, lost } = own(w); return { text, lost, keyboard: front === pid }; },
      async who() { return { front, name: 'somebody', order: [...stack.filter(w => w.floats && !mac), { id: 1, pid: PID.app }, ...stack.filter(w => w.floats && mac), ...stack.filter(w => !w.floats)].flatMap((w, i) => [...(menu && !i ? [{ id: 2, pid: PID.front, layer: 101 }] : []), { id: w.id, pid: w.pid, layer: 0 }]) }; },
      async shape() { return accepting && asked.cursor ? 'hand' : 'text'; },
      async pointer() { return { ...pointer, ...(is('the pointer can not be moved') && { why: 'macOS does not let this program move it' }) }; },
      async point(to) { moved(to); },
      async button(down) { presses('left', down); },
      async type(text, every) {
        for (const letter of text) {
          const w = stack.find(o => o.pid === front && o.text !== null);
          if (w && !is('a letter gets lost now and then') || (w && letter !== 'q')) w.text += letter;
          await sleep(every);
        }
        return {};
      },
      async wheel(times, every) {
        const from = ticks();
        for (let i = 0; i < times; i++) { if (i) await sleep(every); if (over() === 'page') hears('wheel'); else under().got.wheel++; }
        return { from };
      },
      async rightTwice(gap) { for (let i = 0; i < 2; i++) { if (i) await sleep(gap); presses('right', true); await sleep(40); presses('right', false); } },
      async leap(from, to, { rest, wait }) { moved(from); await sleep(rest); moved(to); if (wait) await sleep(wait + 0.2); presses('left', true); await sleep(30); presses('left', false); return wait + 0.2; },
      async haul(from, to) {
        moved(from);
        const w = stack.find(o => o.pid === PID.front && o.frame.width < 400), { x, y, width, height } = w.frame, far = 1 + scale / 2;
        const out = { x: Math.max(x - from.x, from.x - (x + width - 1), 0), y: Math.max(y - from.y, from.y - (y + height - 1), 0) }, near = Math.min(from.x - x, x + width - 1 - from.x);
        const corner = out.y > 0 && near < ALONG && Math.max(out.x, out.y) <= CORNER * far, by = { x: Math.abs(to.x - from.x), y: Math.abs(to.y - from.y) };
        if (corner) Object.assign(w.frame, { width: width + by.x, height: height + by.y });
        else if (out.x + out.y && Math.max(out.x, out.y) <= EDGE * far) Object.assign(w.frame, out.y ? { height: height + by.y } : { width: width + by.x });
        else { const back = under(); if (back) raise(back); }
        await sleep(200);
      },
      async menu(w, { x, y }) { menu = { x, y, width: 200, height: 220, chosen: () => { picked++; } }; return picked; },
      async menuOver() { const closed = !menu; menu = null; return { chosen: picked, closed: dpi ? null : closed }; },
      async quit() {}, async scale(steps) { scale = steps; return null; },
    };
  };
  let picked = 0;
  return { startApp, app, clock: { now: () => time, sleep }, screen: { work: WORK }, helpers: Object.fromEntries(['front', 'behind', 'hand', 'keys'].map(name => [name, helper(name)])) };
}
const play = async ({ larger, ...more } = {}, given = {}) => { const d = desktop(more), ran = await tryPresses({ ...d, ...given, larger: larger?.(d) ?? null }); return { ...ran, ...d, took: d.clock.now(), text: report({ title: 'Tried', about: ['a line'], ...ran }), of: id => ran.tries.find(t => t.id === id) }; };
const rowOf = (text, what) => text.split('\n').find(l => l.includes(what)) ?? assert.fail(`no row "${what}" in\n${text}`);

test('all of it, where whoever types notices nothing', { timeout: 60000 }, async () => {
  const { tries, broke, text, app, took, of } = await play();
  assert.equal(broke, null);
  assert.deepEqual(tries.map(t => [t.id, t.why]), TRIES.map(id => [id, null]));
  assert.ok(app.ended && took < 9.5 * 60000, `${took / 60000} minutes`);
  assert.match(rowOf(text, 'notice nothing'), /\*\*yes\*\*: in 9 of 9 all 104 letters arrived/);
  assert.equal(text.match(/^\| .*To compare: a press at the same place.*nothing changed in 0 of 1; .*letters went into the other window/gm)?.length, 2);
  assert.match(rowOf(text, 'nothing is pressed'), /nothing changed in 1 of 1;/);

  // The first notch comes to the page, all others behind it; the time is from the wheel to the app letting the mouse through.
  assert.match(rowOf(text, `${NOTCHES} notches, 30 ms apart |`), /got 9; the page heard 1; the way was free 5 ms after the first \(5 of 5\)/);
  assert.match(rowOf(text, '30 ms apart, without'), /got 10 \|/);
  assert.match(rowOf(text, 'which coast'), /couldn't be tried here/);
  assert.match(rowOf(text, 'The second one 50 ms after the first |'), /got 1 of 2; the page heard the first as the right button in 5 of 5, the second too in 0 of 5 \|/);

  assert.match(rowOf(text, 'The furthest'), /in points outside the frame.*\| top 4, bottom 4, left 4, right 4, top left 6, top right 6, bottom left 6, bottom right 6 \|/);
  assert.match(rowOf(text, 'so far from its left end'), /0: corner, 6; 4: corner, 6; 8: corner, 6; 12: corner, 6; 16: edge, 4; 20: edge, 4; 28: edge, 4\. Along the edge the corner ends between 12 and 16/);
  assert.equal(of('T5').whyLarger, undefined);

  // The app looks every 8 ms: a press right after leaving still comes to its page, and is lost.
  assert.match(rowOf(text, 'comes 0 ms after leaving |'), /got 0 of 20, the page 20, the window behind 0, nobody 0/);
  assert.match(rowOf(text, 'comes 0 ms after leaving, without'), /got 2 of 2/);
  for (const wait of WAITS.slice(1)) assert.match(rowOf(text, `comes ${wait} ms after leaving |`), /got 20 of 20/);

  assert.match(rowOf(text, 'still takes presses, with one that does not'), /\| 200 ms, 7 times; .* got 7 of 7, the page 0, the window that moved 0 \|/);
  assert.match(rowOf(text, 'still takes presses, with a box that gives way'), /\| 20 ms, 7 times/);
  assert.match(rowOf(text, '60 ms after the move, with one that does not'), /got 0 of 3, the page 3/);
  assert.match(rowOf(text, '60 ms after the move, with a box that gives way'), /got 3 of 3, the page 0/);
  assert.match(rowOf(text, 'wants the shape "pointer"'), /over the text text; .* hand, hand, hand; over the text again text, text, text/);
  assert.match(rowOf(text, 'A small window that floats'), /it is over the overlay, and the box was still there; the press went to that window \|/);
  assert.match(rowOf(text, 'A menu that is open'), /it is over the overlay; the press went to the menu, which had an item picked \|/);
});

test('what floats under the overlay gets its press when the box leaves it to it', { timeout: 60000 }, async () => {
  const told = async given => { const { text, broke } = await play({ mac: true, ...given }, { only: ['T8'] }); assert.equal(broke, null); return rowOf(text, 'A small window that floats'); };
  assert.match(await told({}), /it is under the overlay, and the box was gone by then; the press went to that window \|/);
  assert.match(await told({ wrong: ['the page is told of nothing that floats'] }), /it is under the overlay, and the box was still there; the press went to the page \|/);
});

test('a press at an item of the menu that picks none says what is known of it', { timeout: 60000 }, async () => {
  const told = async (wrong, more) => { const { text, broke } = await play({ wrong: [wrong], ...more }, { only: ['T8'] }); assert.equal(broke, null); return rowOf(text, 'A menu that is open'); };
  assert.match(await told('the menu closes and picks nothing'), /the press went to the menu, which closed on it with no item picked \|/);
  assert.match(await told('the menu takes no press'), /the press went to neither the page nor an item; the menu was still open afterwards \|/);
  assert.match(await told('the menu takes no press', { dpi: 96 }), /the press went to neither the page nor an item; whether the menu had it can't be told here \|/);
});

test('where a window moved away, somebody else in front is said before anything is counted, or named', { timeout: 60000 }, async () => {
  const { of, broke } = await play({ wrong: ['another window is in front'] }, { only: ['T7'] });
  assert.equal(broke, null);
  assert.match(of('T7').why, /^at \d+,\d+ something is in front of the test's window: a window of somebody$/);
  assert.deepEqual(of('T7').moves, []);
  const move = more => ({ lets: true, early: false, ms: 20, page: 0, behind: 0, moved: 0, stranger: null, ...more });
  const text = report({ title: 'x', about: [], broke: null, tries: [{ id: 'T7', why: null, moves: [move({ behind: 1 }), move({ moved: 1 }), move({ stranger: 'a window of somebody' }), move({ stranger: 'a window of somebody' }), move({ stranger: 'nobody' })] }] });
  assert.match(text, /the window behind got 1 of 5, the page 0, the window that moved 1, a window of somebody 2, nobody 1 \|/);
});

test('it says no when the app comes to the front, and that nobody can tell when the try would not notice', { timeout: 60000 }, async () => {
  const answer = async (wrong, tried = {}) => { const { of, broke } = await play({ wrong: [wrong], ...tried }, { only: ['T1'] }); assert.equal(broke, null); return judge(of('T1').holds); };
  const no = await answer('the app comes to the front');
  assert.equal(no.answer, 'no');
  assert.match(no.why, /^in 9 of 9 something changed, first with the box on the edge of the window in front.*letters are missing.*in front came the app; the window lost the keyboard/);
  const same = await answer('a press brings nothing to the front');
  assert.deepEqual([same.answer, /would not notice/.test(same.why)], ['nobody can tell', true]);
  const loses = await answer('a letter gets lost now and then');
  assert.deepEqual([loses.answer, /^even with nothing pressed, 4 of 104 letters are missing, the first is number 17/.test(loses.why)], ['nobody can tell', true], loses.why);
});

test("what can't be tried says why, and only the app or the script itself makes it red", { timeout: 60000 }, async () => {
  const refused = await play({ wrong: ['the pointer can not be moved'] });
  assert.equal(refused.broke, null);
  assert.ok(refused.tries.every(t => t.why === 'macOS does not let this program move it'));
  assert.equal(refused.text.match(/couldn't be tried here: macOS does not let this program move it/g).length, TRIES.length);

  const late = await play({}, { limit: 20000 });
  assert.deepEqual([late.broke, late.of('T1').why, late.of('T8').why], [null, null, 'no time was left for it']);
  const few = await play({}, { only: ['T6'] });
  assert.deepEqual(few.tries.map(t => t.id), ['T6']);

  const crashed = await play({ wrong: ['the app crashes at the second wheel'] });
  assert.match(crashed.broke, /^T2: .*the app is gone \(made up\)/);
  assert.deepEqual([crashed.of('T1').why, crashed.of('T3').why, crashed.app.ended], [null, 'the app was gone', true]);
  assert.match(crashed.text, /\*\*Not run to the end/);
  const without = await play({ wrong: ['the app was built without the box'] });
  assert.match(without.broke, /pressing\.mjs --into/);
  assert.ok(without.app.ended);
});

test('on Windows the edges are tried once more with everything shown larger, and it is put back', { timeout: 60000 }, async () => {
  const backs = [], larger = d => async steps => { await d.helpers.hand.scale(steps); return { front: d.helpers.front, hand: d.helpers.hand, back: async () => { backs.push(d.app.ended); await d.helpers.hand.scale(0); } }; };
  const { of, text, broke } = await play({ dpi: 96, larger }, { only: ['T5'] });
  assert.deepEqual([broke, backs], [null, [true]], 'after the app');
  assert.deepEqual(of('T5').edges.map(e => [e.dpi, e.spots[0].far]), [[96, EDGE], [144, 2 * EDGE]]);
  assert.match(rowOf(text, 'in pixels outside the frame (150 %)'), /top 8,/);
  const same = await play({ dpi: 96, larger: d => async () => ({ front: d.helpers.front, hand: d.helpers.hand, back: async () => { backs.push('again'); } }) }, { only: ['T5'] });
  assert.deepEqual([same.broke, same.of('T5').whyLarger, backs.at(-1)], [null, 'Windows still shows it at 100 %', 'again']);
  assert.match(rowOf(same.text, 'The same with everything'), /couldn't be tried here: Windows still shows it at 100 %/);
});

test('everything has its place on a small screen, and nothing covers what a try presses', () => {
  for (const work of [WORK, { x: 0, y: 31, width: 1024, height: 674 }, { x: 0, y: 0, width: 1920, height: 1040 }]) {
    const { behind, front, away, text, boxes, sized, backdrop } = layoutOf(work), has = (f, { x, y }) => x >= f.x && x < f.x + f.width && y >= f.y && y < f.y + f.height;
    const all = (f, b) => has(f, b) && has(f, { x: b.x + b.width - 1, y: b.y + b.height - 1 });
    for (const f of [behind, front, sized, backdrop, ...Object.values(boxes)]) assert.ok(all(work, f), JSON.stringify([work, f]));
    assert.ok(all(behind, boxes.edge) && all(behind, boxes.over) && !has(front, boxes.edge) && !has(front, boxes.over) && boxes.behind.y < behind.y && all(front, boxes.text));
    assert.ok(boxes.edge.x > front.x + 80 && boxes.edge.x + SIZE.width < front.x + front.width - 138, 'the title bar has its buttons beside it, on either system');
    assert.ok(has(front, text) && !has(behind, away) && !has(front, away) && !has(boxes.text, text));
    for (const spot of SPOTS) for (const d of [1, 24]) { const [x, y] = spot.at(sized, d); assert.ok(has(backdrop, { x: x + spot.way[0] * 24, y: y + spot.way[1] * 24 }), spot.name); }
  }
});

// ---------- the numbers ----------
test('letters that are missing or too many are found, wherever they are', () => {
  assert.deepEqual(letters('abcd', 'abcd'), { missing: [], more: 0 });
  assert.deepEqual(letters('abd', 'abcd'), { missing: [2], more: 0 });
  assert.deepEqual(letters('', 'ab'), { missing: [0, 1], more: 0 });
  assert.deepEqual(letters('axbb', 'abc'), { missing: [2], more: 2 });
  assert.deepEqual([range([]), range([4, 4], ' ms'), range([1, 9, 2.26, null], ' ms')], ['none', '4 ms', '2.3 ms (1 to 9)']);
});

const STILL = { text: TEXT, other: '', lost: 0, looks: [{ front: 'front', order: true }], got: { front: { down: 0 }, behind: { down: 0 } }, ours: { downs: 0, ups: 0, moves: 0 } };
test('each thing that changes counts, and a press that was not ours says nothing', () => {
  const FRONT = { ...STILL, looks: [{ front: 'behind', order: false }], other: 'abc', text: TEXT.slice(3), lost: 1, got: { front: { down: 0 }, behind: { down: 1 } } };
  const base = [{ ...STILL, where: 'nowhere', pressed: false, box: false }, { ...FRONT, where: 'edge', pressed: true, box: false }];
  const box = (where, more = {}) => ({ ...STILL, where, pressed: true, box: true, ours: { downs: 1, ups: 1, moves: 90 }, ...more }), three = more => [box('edge'), box('over'), box('behind', more)];
  assert.equal(judge([...base, ...three()]).answer, 'yes');
  assert.equal(changes(FRONT).length, 6);
  for (const more of [{ text: TEXT.slice(1) }, { text: `${TEXT}x` }, { other: 'a' }, { lost: 1 }, { got: { front: { down: 1 }, behind: { down: 0 } } }, { looks: [...STILL.looks, { front: 'behind', order: true }] }, { looks: [{ front: 'front', order: false }] }]) {
    assert.equal(judge([...base, ...three(more)]).answer, 'no', JSON.stringify(more));
  }
  assert.equal(judge([...base, ...three({ looks: [{ front: 'front', order: null }] })]).answer, 'yes', 'an order nobody told is none that changed');
  for (const ours of [{ downs: 0, ups: 0, moves: 0 }, { downs: 1, ups: 0, moves: 9 }, { downs: 1, ups: 1, moves: 0 }]) assert.equal(judge([...base, ...three({ ours })]).answer, 'nobody can tell');
  assert.equal(judge([...base, ...three().slice(0, 2)]).answer, 'nobody can tell', 'one place was not tried');
  assert.equal(judge([]).answer, 'nobody can tell');
});

test('what a try had until it stopped is told, with why', () => {
  const text = report({ title: 'x', about: [], broke: null, tries: [{ id: 'T6', why: 'made\nup', leaps: [{ wait: 0, waited: 0.1, box: true, taken: false, window: 0, page: 0, behind: 0 }] }, { id: 'T5', why: null, edges: [{ dpi: null, spots: [{ name: 'top', corner: null, far: 16, more: true, turned: false }, { name: 'along 0', corner: 0, far: 3, more: false, turned: true }] }] }] });
  assert.match(text, /got 0 of 1, the page 0, the window behind 0, nobody 1; pressed after 0\.1 ms by the clock; in 1 the app hadn't taken the pointer before \|/);
  assert.match(text, /\| The rest of it \| couldn't be tried here: made \|/);
  assert.match(text, /\| top at least 16 \|/);
  assert.match(text, /goes on for at least 0 \|/);
  assert.ok(text.indexOf('T5') < text.indexOf('T6'));
});

// ---------- where the box gets in ----------
const pressing = (...args) => spawnSync(process.execPath, [path.join(LIVE, 'pressing.mjs'), ...args], { encoding: 'utf8', env: { ...process.env, CI: '' } });
const own = fs.readFileSync(path.join(ROOT, 'desktop/app/overlay.js'), 'utf8');
// A folder with what it changes in a checkout.
function checkout() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-into-'));
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
  write('desktop/app/overlay.js', own);
  write('engine/weather/index.js', 'export const weather = 1;\n');
  return { root, write, read: file => fs.readFileSync(path.join(root, file), 'utf8'), gone: () => fs.rmSync(root, { recursive: true, force: true }) };
}

// ---------- the box in the page ----------
test('the box takes the left button, gives way to the wheel and the right one, and goes where its window goes', { timeout: 120000 }, async t => {
  const made = checkout(), browser = await launchBrowser();
  t.after(made.gone);
  assert.equal(pressing('--into', made.root).status, 0);
  const server = await servePages({ instead: { 'engine/weather/index.js': made.read('engine/weather/index.js'), 'app/overlay.js': made.read('desktop/app/overlay.js') } });
  const app = await startPages({ browser, server, kept: { files: new Map(), store: { 'desktop.alive': 'false', weather: 'snow' }, cast: ['bit'] } });
  t.after(async () => { await app.close(); server.close(); await browser.close(); });
  const win = await app.openOverlay(0), said = () => app.logged.filter(e => e.kind === 'pressing').map(({ overlay: _, kind, ...e }) => e);
  const wait = async (ok, what) => { for (const end = Date.now() + 8000; !ok();) { if (Date.now() > end) assert.fail(`${what}: ${JSON.stringify([said().slice(-6), app.errors])}`); await win.evaluate('new Promise(done => setTimeout(done, 20))'); } };
  const box = () => app.asked.filter(a => a.command === 'set_hit_regions').at(-1)?.args.regions.find(r => r.id === 'box') ?? null;
  const at = wanted => { const b = box(); return wanted ? b?.x === wanted.x && b?.y === wanted.y && b?.width === 120 && b?.height === 10 : !b; };
  let n = 0;
  const does = async (what, wanted) => { n++; win.send({ type: 'go', id: 'bit', to: `pressing:${JSON.stringify({ n, ...what })}` }); await wait(() => said().some(e => e.did === n), 'it is done'); await wait(() => at(wanted), `the box at ${JSON.stringify(wanted)}`); };
  const mouse = (type, { x, y }, button = 'none', more = {}) => win.page.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: { left: 1, right: 2 }[button] && type !== 'mouseReleased' ? { left: 1, right: 2 }[button] : 0, clickCount: 1, ...more });
  const HERE = { x: 300, y: 200, width: 120, height: 10 }, IN = { x: 340, y: 205 }, AWAY = { x: 700, y: 90 };
  const fresh = async more => { await mouse('mouseMoved', AWAY); await does({ at: HERE, ...more }, HERE); await win.evaluate('new Promise(done => setTimeout(done, 150))'); await mouse('mouseMoved', IN); };

  await wait(() => said().some(e => e.ready), 'the page has it');
  await fresh();
  await mouse('mousePressed', IN, 'left');
  await mouse('mouseMoved', { x: 420, y: 260 }, 'left');
  await mouse('mouseReleased', { x: 420, y: 260 }, 'left');
  await wait(() => said().some(e => e.hand === 'up'), 'it is let go of');
  assert.deepEqual(said().filter(e => e.hand).map(e => e.hand), ['down', 'up']);
  assert.ok(said().find(e => e.hand === 'up').moves > 0);
  assert.ok(box(), 'the left button takes nothing away');

  await mouse('mouseWheel', IN, 'none', { deltaX: 0, deltaY: 100 });
  await wait(() => said().some(e => e.gave === 'wheel') && !box(), 'it gives way to the wheel');
  await fresh();
  await mouse('mousePressed', IN, 'right');
  await mouse('mouseReleased', IN, 'right');
  await wait(() => said().some(e => e.gave === 'pointerdown') && !box(), 'it gives way to the right button');
  assert.equal(said().filter(e => e.heard === 'pointerdown').at(-1).button, 2);
  assert.equal(said().filter(e => e.hand).length, 2, 'nobody has it in the hand then');
  await fresh({ cursor: 'pointer', lets: false });
  assert.equal(await win.evaluate('getComputedStyle(document.body).cursor'), 'pointer');
  await mouse('mousePressed', IN, 'right');
  await mouse('mouseReleased', IN, 'right');
  await win.evaluate('new Promise(done => setTimeout(done, 200))');
  assert.ok(box(), 'one that gives no way stays');

  // On a window's edge, and with it when the window moves; one that isn't there has none.
  const world = (y, more = {}) => win.send({ type: 'world', world: { viewport: { width: 1200, height: 800 }, floor: { x1: 0, x2: 1200, y: 790 }, surfaces: [], occluders: [{ id: 'win:1f', z: 1, l: 300, t: y, r: 900, b: y + 300 }], ...more } });
  await mouse('mouseMoved', AWAY);
  world(400);
  for (const lets of [false, true]) {
    await does({ on: { window: 'win:1f', right: 80, up: 5, width: 120, height: 10 }, lets }, { x: 380, y: 385 });
    world(450);
    await wait(() => at({ x: 380, y: 435 }), 'it goes with the window');
    world(400);
    await wait(() => at({ x: 380, y: 385 }), 'and back');
  }
  // Something small over the windows: it is there no more, and comes back when that has gone.
  world(400, { over: [{ l: 480, t: 300, r: 700, b: 390 }] });
  await wait(() => at(null), 'it leaves that place to it');
  world(400, { over: [{ l: 501, t: 300, r: 700, b: 390 }] });
  await wait(() => at({ x: 380, y: 385 }), 'beside it it may be');
  await does({ on: { window: 'win:2f', right: 80, up: 5, width: 120, height: 10 } }, null);
  assert.deepEqual(app.errors, []);
});

test('the box gets into a checkout made for it, never into this one, and what people install has none of it', () => {
  const { root, read, write, gone } = checkout();
  try {
    for (let nth = 0; nth < 2; nth++) {
      assert.equal(pressing('--into', root).status, 0);
      assert.equal(read('engine/weather/index.js'), fs.readFileSync(path.join(LIVE, 'pressing-page.js'), 'utf8'));
      assert.equal(read('desktop/app/overlay.js').split('globalThis.pressing').length, 2, 'once');
    }
    write('desktop/app/overlay.js', 'nothing\n');
    assert.deepEqual([pressing('--into', root).status, read('desktop/app/overlay.js')], [2, 'nothing\n']);
  } finally { gone(); }
  const here = pressing('--into', ROOT);
  assert.deepEqual([here.status, /^Not into this checkout/.test(here.stderr)], [2, true]);
  assert.equal(pressing('--into').status, 2);
  assert.ok(!own.includes('pressing') && fs.readFileSync(path.join(ROOT, 'desktop/app/overlay.js'), 'utf8') === own);
  // Nor does it start on somebody's computer by itself.
  const asked = pressing('--app', '/made-up/Companions.app');
  assert.deepEqual([asked.status, /--take-the-screen/.test(asked.stderr)], [2, true]);
});
