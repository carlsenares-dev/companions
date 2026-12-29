// The desk they fight on, and the time there. Its size is the same everywhere, whatever the page has room for (it is shown smaller then), and its
// clock goes in steps of its own: with the same choice and the same seed a fight goes the same way every time, also half as fast.
import { createRuntime } from '../../runtime/index.js';
import { duelOn } from '../../engine/duel.js';
import { randomFrom, seedOf } from '../gallery/random.js';
import { clearBeds, directing, equip, place, winsFor } from './direct.js';
import { said } from './choices.js';
import { deskFor, snapshotOf } from './screen.js';

const STEP = 1000 / 60, SIZE = 3, MOST = 4, STANDS = 14;   // ms; the size companions have at first; so many steps at once at the most; so many before a fight begins

const channel = new MessageChannel(), waiting = [];
channel.port1.onmessage = () => waiting.shift()?.();
const settle = () => new Promise(done => { waiting.push(done); channel.port2.postMessage(0); });

// canvas: where they are drawn; designs: everybody who can be; failed(text): something went wrong in a fight.
export function createDesk({ canvas, designs, failed = () => {}, changed = () => {} }) {
  let desk = 'wide', dpr = 1, runtime = null, at = 0, frames = new Map(), serial = 0, choice = null, direct = null, began = null, seen = false, over = false;
  let paused = false, slow = false, turn = Promise.resolve(), wanted = 0;

  async function step() {
    at += STEP;
    const due = frames; frames = new Map();
    for (const fn of due.values()) fn(at);
    await settle();
    direct?.(at);
    if (direct) {
      const live = !!duelOn();
      seen ||= live;
      if (seen && !live) { clearBeds(); direct = null; }
    }
  }
  const clock = { now: () => at, requestFrame: fn => { frames.set(++serial, fn); return serial; }, cancelFrame: id => { frames.delete(id); } };

  async function ends() {
    let gone = false;
    const old = runtime; runtime = null; direct = null;
    try {
      if (!old) return;
      old.destroy().catch(e => failed(String(e))).then(() => { gone = true; });
      for (let k = 0; !gone && k < 600; k++) await step();
    } finally { frames.clear(); clearBeds(); }
  }

  // They stand there, everything as at the first moment.
  async function set(c) {
    await ends();
    choice = c; at = 100000; began = null; seen = over = false;
    const ids = [c.left, c.right, c.third].filter(Boolean), kept = new Map([['gods.wins', winsFor(c)]]);
    Math.random = randomFrom(seedOf(Object.values(said(designs, c)).join()));
    runtime = await createRuntime({ canvas, designs: Object.fromEntries(ids.map(id => [id, designs[id]])), world: { snapshot: () => snapshotOf(deskFor(desk, c), dpr) }, clock,
      input: { subscribe: () => () => {} }, storage: { get: key => kept.get(key) ?? null, set: (key, value) => { kept.set(key, value); } },
      options: { companions: ids, size: SIZE, alive: false, gatherings: 'never', language: 'en', initialSpots: Object.fromEntries(ids.map(id => [id, { surfaceId: 'floor', at: 0.5, rest: 'stand' }])) } });
    runtime.on('change', e => { if (e.type === 'failed') failed(`${e.id}: ${e.text}`); });
    runtime.start();
    place(c, runtime.inspect.all);
  }
  async function begin() {
    const { all } = runtime.inspect;
    equip(choice, all);
    for (let k = 0; k < STANDS; k++) await step();
    direct = directing(choice, all, runtime.commands.run);
    began = at;
    runtime.commands.startDuel(all[choice.left], all[choice.right]);
  }
  // One thing after the other, and of several that wait only the last.
  function then(action) {
    const mine = ++wanted;
    turn = turn.then(async () => { if (mine === wanted) { await action(); changed(); } }).catch(e => { clearBeds(); console.error(e); failed(String(e?.message ?? e)); });
    return turn;
  }

  // The time goes on with the pictures of the browser: as many steps as have become due.
  let last = null, owed = 0;
  async function goesOn(now) {
    owed = Math.min(owed + (last === null || paused ? 0 : (now - last) * (slow ? 0.5 : 1)), MOST * STEP);
    last = now;
    if (owed >= STEP - 1.5) await catchesUp();
    requestAnimationFrame(goesOn);
  }
  // (Between two things that were asked for, never in the middle of one.)
  function catchesUp() {
    turn = turn.then(async () => {
      while (runtime && owed >= STEP - 1.5) { owed -= STEP; await step(); }
      const D = duelOn();
      const now = seen && !D && !over && Object.values(runtime?.inspect.all ?? {}).every(me => me.idle);
      if (now) { over = true; changed(); }
    }).catch(e => { console.error(e); failed(String(e?.message ?? e)); });
    return turn;
  }
  requestAnimationFrame(goesOn);

  return {
    show: c => then(() => set(c)),
    start(c) { paused = false; return then(async () => { await set(c); await begin(); owed = 0; }); },
    set paused(on) { paused = on; changed(); },
    get paused() { return paused; },
    set slow(on) { slow = on; changed(); },
    get slow() { return slow; },
    // Whether a fight is on, or was the last thing here; and since when, in its own time.
    get began() { return began !== null; },
    get over() { return over; },
    get ms() { return began === null ? 0 : at - began; },
    // One picture further, while it is paused.
    step: () => { turn = turn.then(step); return turn; },
    fit(name, pixels) { desk = name; dpr = pixels; },
    get duel() { return duelOn(); },
  };
}
