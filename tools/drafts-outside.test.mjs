// DRAFT_RUNS=200 tries more schedules. DRAFT_SEED=17 replays one schedule.
import { pretendRuntime } from './lib/pretend-runtime.mjs';   // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { isDeepStrictEqual as same } from 'node:util';
import test from 'node:test';
import { isMadeId, isTooLong, markOf, readDraft, readMade, writeDraft, writeMade } from '../engine/made-file.js';
import { createMade } from '../maker/companions.js';
import { createDrafts } from '../maker/drafts.js';
import { build } from '../maker/plans/free.js';
import { cleanSource, emptySource, paint, setPart, setSide } from '../maker/source.js';
import { createKept } from '../preview/kept.js';
import { once } from './lib/drawn-sources.mjs';

const id = n => `my-${String(n).padStart(12, '0')}`;
const first = id(1), limit = 256 * 1024;
const replay = process.env.DRAFT_SEED;
const squares = [[2, 2], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3]];
const colors = n => `#${(0x125000 + n).toString(16).padStart(6, '0')}`;
const base = paint(emptySource('noLegs', 8, 8), 'front', squares, '#49718d');
const drawing = once(n => cleanSource(paint(base, 'front', [[3, 3], [4, 4]], colors(n))));
const picture = (source, name = 'Pebble') => {
  const { design, problem } = build(source, { name });
  assert.ok(design, problem);
  return { design, source, name };
};
const draftText = (source, name = 'Pebble', was = null) => writeDraft({ source, name, was });
const madeText = (key, source, name = 'Pebble') => {
  const { design } = picture(source, name);
  return writeMade({ source, design: { ...design, id: key }, built: true });
};
const sorted = rows => [...rows].sort((a, b) => a.id.localeCompare(b.id));
const live = entry => entry?.text != null;
const decode = (store, { id: key, text }) => store === 'draft' ? readDraft(text) : readMade(text, { id: key, source: true });

function random(seed) {
  let state = seed >>> 0;
  return length => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 0x100000000 * length);
  };
}

function scenario(name, run) {
  if (replay === undefined) timedTest(name, run);
}

function timedTest(name, run) {
  test(name, { timeout: 3500 }, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    await run({ t, tick: async milliseconds => { t.mock.timers.tick(milliseconds); await turn(); } });
  });
}

// Persistence is separate from delivery. Taking a reply off the wire does not undo its write.
class Store {
  rev = 0;
  files = new Map();
  deleted = new Map();
  problems = [];
  constructor(kind) { this.kind = kind; }
  now(key) { return this.files.get(key) ?? { id: key, rev: 0, text: null }; }
  list() {
    const snapshot = { rev: this.rev, files: [...this.files.values()].filter(live) };
    return this.kind === 'draft' ? { ...snapshot, problems: [...this.problems] } : snapshot;
  }
  change(key, text) {
    const entry = { id: key, text, rev: ++this.rev };
    this.files.set(key, entry);
    return entry;
  }
  apply(method, [key, value, on], page, action, fault) {
    const before = this.now(key), trash = this.deleted.get(key);
    const refuse = code => { throw { code, message: `Could not ${method} (${code}).`, now: before }; };
    if (fault) refuse(fault);
    if (this.kind === 'draft' && [before.text, trash?.entry.text].some(text => text && readDraft(text).locked)) refuse('newer');
    if (method === 'save') {
      if (on !== before.rev) refuse('changed');
      if (isTooLong(value)) refuse('too-big');
      if (this.kind === 'draft') {
        const file = readDraft(value);
        if (file.problem) refuse('not-a-draft');
        if (file.locked) refuse('newer');
      }
    }
    if (method === 'remove') {
      if (this.kind === 'draft' && value !== undefined && value !== before.rev) refuse('changed');
      if (!live(before)) refuse('not-found');
      this.deleted.set(key, { entry: before, page, reason: action?.kind });
      return this.change(key, null);
    }
    if (method === 'restore' && (live(before) || !trash)) refuse('not-found');
    if (!live(before) && this.list().files.length >= 50) refuse('too-many');
    if (method === 'restore') this.deleted.delete(key);
    return this.change(key, method === 'restore' ? trash.entry.text : value);
  }
}

class Wire {
  stores = { draft: new Store('draft'), made: new Store('made') };
  pages = new Set();
  screen = new Set();
  jobs = [];
  trace = [];
  history = [];
  serial = 0;
  constructor(tick, pick = null) { this.tick = tick; this.pick = pick; }
  note(line) { this.trace.push(line); }
  seed(kind, key, text) { this.stores[kind].change(key, text); }
  snapshot() {
    return {
      draft: this.stores.draft.list().files,
      made: this.stores.made.list().files,
      trash: Object.entries(this.stores).flatMap(([kind, store]) => [...store.deleted.values()]
        .map(({ entry, page, reason }) => ({ kind, owner: page.label, reason, ...entry }))),
      screen: [...this.screen],
    };
  }
  enqueue(page, phase, label, run, info) { this.jobs.push({ page, phase, label, run, info }); }
  async next(match = () => true) {
    await turn();
    const choices = this.jobs.filter(job => match(job));
    if (!choices.length) return false;
    const job = choices[this.pick?.(choices.length) ?? 0];
    this.jobs.splice(this.jobs.indexOf(job), 1);
    this.note(job.label);
    if (job.page.active) job.run();
    await turn();
    this.check?.();
    return true;
  }
  async drain(match) {
    for (let count = 0; count < 320; count++) if (!await this.next(match)) return;
    assert.fail('wire did not go quiet after 320 deliveries');
  }
  async finish(result, { clock = 800, match } = {}) {
    let done = false;
    result.finally(() => { done = true; }).catch(() => {});
    await this.tick(clock);
    for (let count = 0; count < 320; count++) {
      if (done) return result;
      if (!await this.next(match)) break;
    }
    assert.ok(done, 'operation did not answer after its timers and wire deliveries');
    return result;
  }
  port(page, kind) {
    const store = this.stores[kind], listeners = page.listeners[kind];
    const call = (method, ...args) => new Promise((resolve, reject) => {
      if (!page.active) return;
      const [key] = args, action = page.action;
      const label = `${page.label} ${kind}.${method}${key ? ` ${key}` : ''}`;
      const info = { kind, method, key, action };
      this.enqueue(page, 'request', label, () => {
        let value, error;
        const before = this.snapshot();
        try {
          if (method === 'list') value = store.list();
          else if (method === 'setOnScreen') {
            if (!live(store.now(key))) throw { code: 'not-found', now: store.now(key) };
            if (page.screenFault) throw { code: 'write-failed' };
            page.runtime.setOnScreen(key, args[1]);
            if (args[1]) this.screen.add(key);
            else this.screen.delete(key);
            value = { rev: ++store.rev, companions: [...this.screen] };
          } else {
            const fault = page.fault?.(info);
            value = store.apply(method, args, page, action, fault);
            if (kind === 'made' && method === 'remove') this.screen.delete(key);
            this.announce(kind, value);
          }
        } catch (reason) { error = reason; }
        if (method !== 'list') this.history.push({ ...info, page, value, error, before, after: this.snapshot() });
        const answer = () => error ? reject(error) : resolve(value);
        this.enqueue(page, 'reply', `answer ${label}${error ? ` ${error.code}` : ''}`, answer, info);
        if (this.pick?.(4) === 0) this.enqueue(page, 'repeat', `repeat ${label}`, answer, info);
      }, info);
    });
    return {
      list: () => call('list'), subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      save: (...args) => call('save', ...args), remove: (...args) => call('remove', ...args), restore: (...args) => call('restore', ...args),
      ...(kind === 'made' && { setOnScreen: (...args) => call('setOnScreen', ...args) }),
    };
  }
  announce(kind, entry) {
    for (const page of this.pages) {
      const hear = () => { for (const fn of page.listeners[kind]) fn(entry); };
      this.enqueue(page, 'event', `${page.label} hears ${kind} #${entry.rev}`, hear);
      if (this.pick?.(3) === 0) this.enqueue(page, 'event', `${page.label} hears ${kind} #${entry.rev} again`, hear);
    }
  }
  start() {
    const page = { label: `page ${++this.serial}`, active: true, listeners: { draft: new Set(), made: new Set() } };
    const host = { ...this.port(page, 'made'), drafts: this.port(page, 'draft') };
    const runtime = pretendRuntime();
    const made = createMade({ host, runtime });
    const drafts = createDrafts({ host, made });
    Object.assign(page, { host, runtime, made, drafts, ready: Promise.all([made.ready, drafts.ready]) });
    this.pages.add(page);
    return page;
  }
  async open() {
    const page = this.start();
    await this.finish(page.ready, { clock: 0 });
    await this.drain();
    return page;
  }
  cut(page) {
    this.note(`${page.label} closes`);
    page.active = false;
    page.drafts.stop();
    for (const listeners of Object.values(page.listeners)) listeners.clear();
    this.pages.delete(page);
    this.jobs = this.jobs.filter(job => job.page !== page);
  }
  close() { for (const page of this.pages) this.cut(page); }
}

const keep = (wire, page, key, source, name = 'Pebble') => wire.finish(page.drafts.keep(key, source, name));
const openDrawing = (wire, page, key) => wire.finish(page.drafts.open(key), { clock: 0 });
const expectKept = (answer, key) => assert.deepEqual({ id: answer.id, became: answer.became }, { id: key, became: 'kept' });
function refused(answer, code) {
  assert.equal(answer.refused?.code, code, JSON.stringify(answer));
  assert.match(answer.refused.text, /\S/);
}
function hasPending(page) {
  const value = page.drafts.unsent();
  return Array.isArray(value) ? value.length > 0 : Boolean(value);
}
const draftAt = (wire, key) => readDraft(wire.stores.draft.now(key).text);
const madeAt = (wire, key) => readMade(wire.stores.made.now(key).text, { id: key, source: true });

function world(run) {
  return async ({ t, tick }) => {
    const wire = new Wire(tick);
    t.after(() => wire.close());
    await run(wire, t);
  };
}

scenario('use survives a stop at every host boundary for new and existing companions', world(async wire => {
  // Discover the boundaries through the host, then replay each prefix on a fresh store.
  const failures = [];
  for (const existing of [false, true]) {
    let order;
    for (let cut = -1; cut <= (order?.length ?? 0); cut++) {
      assert.ok(cut <= 12, 'at most twelve host calls for one use');
      const trial = new Wire(wire.tick), source = drawing(1);
      try {
        if (existing) trial.seed('made', first, madeText(first, base));
        trial.seed('draft', first, draftText(source, null, existing ? markOf(base) : null));
        const page = await trial.open();
        assert.deepEqual((await openDrawing(trial, page, first)).source, source);
        const used = page.drafts.use(first, picture(source));
        if (cut < 0) {
          const answer = await trial.finish(used);
          assert.ok(!answer.refused, JSON.stringify(answer));
          await trial.drain();
          order = trial.history.map(({ kind, method }) => `${kind}.${method}`);
          assert.ok(order.includes('made.save') && order.at(-1) === 'draft.remove', order.join(', '));
          assert.equal(order.includes('made.setOnScreen'), !existing);
        } else {
          await trial.tick(800);
          for (let n = 0; trial.history.length < cut && n < 80; n++) {
            if (!await trial.next()) break;
          }
          assert.equal(trial.history.length, cut, 'cut immediately after the host commits, before its reply');
        }
        const prefix = trial.history.map(({ kind, method }) => `${kind}.${method}`).join(', ');
        trial.cut(page);
        const back = await trial.open();
        await trial.drain();
        const draft = draftAt(trial, first), companion = madeAt(trial, first);
        assert.ok(same(draft.source, source) || same(companion.source, source), `drawing lost after ${prefix || 'pressing Use'}`);
        if (companion.design) {
          assert.ok(same(companion.source, source) || (existing && same(companion.source, base)));
          const wanted = readMade(madeText(first, companion.source), { id: first, source: true });
          assert.deepEqual(companion, wanted, `half-changed companion after ${prefix}`);
          assert.deepEqual(back.runtime.inspect.all[first]?.design, wanted.design);
        }
        if (live(trial.stores.draft.now(first))) assert.deepEqual((await openDrawing(trial, back, first)).source, source);
      } catch (error) {
        failures.push(new Error(`${existing ? 'existing' : 'new'}, cut ${cut}: ${error.message}`));
      } finally { trial.close(); }
    }
  }
  assert.equal(failures.length, 0, failures.map(error => error.message).join('\n'));
}));

for (const count of [2, 3]) {
  scenario(`${count} windows working on the same draft keep their whole drawings`, world(async wire => {
    wire.seed('made', first, madeText(first, base));
    wire.seed('draft', first, draftText(drawing(1), null, markOf(base)));
    const pages = [];
    for (let n = 0; n < count; n++) pages.push(await wire.open());
    for (const page of pages) assert.deepEqual((await openDrawing(wire, page, first)).source, drawing(1));
    const keys = new Set([first]);
    for (const [n, page] of pages.entries()) {
      const source = drawing(2 + n), answer = await keep(wire, page, first, source);
      if (n === 0) expectKept(answer, first);
      else {
        assert.equal(answer.became, 'as-new', JSON.stringify(answer));
        assert.ok(isMadeId(answer.id) && !keys.has(answer.id));
        assert.match(answer.text, /\S/);
        keys.add(answer.id);
      }
      assert.deepEqual(draftAt(wire, answer.id).source, source);
      // The losers have heard the winner, but they painted over the version they opened.
      await wire.drain();
      assert.deepEqual(draftAt(wire, first).source, drawing(2));
      assert.deepEqual(madeAt(wire, first).source, base);
    }
  }));
}

for (const change of ['deleted', 'repainted']) {
  scenario(`use forks an edit when its companion was ${change} meanwhile`, world(async wire => {
    wire.seed('made', first, madeText(first, base));
    const a = await wire.open(), b = await wire.open(), edit = drawing(2), other = drawing(3);
    await openDrawing(wire, a, first);
    expectKept(await keep(wire, a, first, edit, null), first);
    if (change === 'deleted') {
      assert.equal((await wire.finish(b.drafts.remove(first))).id, first);
    } else {
      await openDrawing(wire, b, first);
      assert.ok(!(await wire.finish(b.drafts.use(first, picture(other)))).refused);
    }
    await wire.drain();
    const original = wire.stores.made.now(first);
    const answer = await wire.finish(a.drafts.use(first, picture(edit)));
    assert.equal(answer.became, 'as-new', JSON.stringify(answer));
    assert.ok(isMadeId(answer.id) && answer.id !== first);
    assert.deepEqual(madeAt(wire, answer.id).source, edit);
    assert.deepEqual(wire.stores.made.now(first), original);
  }));
}

scenario('use saves the pressed drawing while later strokes remain a draft', world(async wire => {
  wire.seed('made', first, madeText(first, base));
  const page = await wire.open(), pressed = drawing(2), later = drawing(3);
  await openDrawing(wire, page, first);
  const used = page.drafts.use(first, picture(pressed));
  await wire.tick(800);
  const beforeCompanion = job => !(job.phase === 'reply' && job.info?.kind === 'made' && job.info.method === 'save');
  await wire.drain(beforeCompanion);
  assert.ok(wire.jobs.some(job => !beforeCompanion(job)), 'the companion write is waiting for its answer');
  const colored = page.drafts.keep(first, later, 'Pebble');
  await wire.tick(800);
  const both = await wire.finish(Promise.all([used, colored]));
  await wire.drain();
  assert.equal(both[0].id, first);
  assert.ok(!both[0].refused, JSON.stringify(both[0]));
  assert.deepEqual(madeAt(wire, first).source, pressed);
  assert.deepEqual(draftAt(wire, both[1].id).source, later);
}));

scenario('a new companion that cannot get on screen keeps its drawing across restart', world(async wire => {
  const page = await wire.open(), source = drawing(2);
  expectKept(await keep(wire, page, first, source), first);
  page.screenFault = true;
  const answer = await wire.finish(page.drafts.use(first, picture(source)));
  await wire.drain();
  assert.ok(answer.refused || answer.onScreen === false, JSON.stringify(answer));
  assert.deepEqual(draftAt(wire, first).source, source);
  assert.ok(!page.drafts.all().some(row => row.id === first), 'already a companion, so its matching draft is unlisted');
  wire.cut(page);
  const back = await wire.open();
  const opened = await openDrawing(wire, back, first);
  assert.equal(opened.from, 'companion');
  assert.deepEqual(opened.source, source);
  assert.ok(!live(wire.stores.draft.now(first)), 'the identical draft was cleaned up on restart');
}));

scenario('delete and undo move both drawings, except a draft already discarded', world(async wire => {
  const edit = drawing(2);
  wire.seed('made', first, madeText(first, base));
  wire.seed('draft', first, draftText(edit, null, markOf(base)));
  const page = await wire.open();
  await openDrawing(wire, page, first);
  const act = method => wire.finish(page.drafts[method](first));
  assert.equal((await act('remove')).id, first);
  assert.ok(!live(wire.stores.made.now(first)) && !live(wire.stores.draft.now(first)));
  assert.equal((await act('restore')).id, first);
  assert.deepEqual((await openDrawing(wire, page, first)).source, edit);
  assert.deepEqual(madeAt(wire, first).source, base);
  assert.equal((await act('discard')).id, first);
  assert.equal((await act('undoDiscard')).id, first);
  assert.deepEqual((await openDrawing(wire, page, first)).source, edit);
  assert.equal((await act('discard')).id, first);
  assert.equal((await act('remove')).id, first);
  assert.equal((await act('restore')).id, first);
  assert.equal((await openDrawing(wire, page, first)).from, 'companion');
  assert.ok(!live(wire.stores.draft.now(first)));
}));

for (const method of ['remove', 'restore']) {
  scenario(`stopping between the two ${method} writes leaves a drawing visible`, world(async wire => {
    wire.seed('made', first, madeText(first, base));
    wire.seed('draft', first, draftText(drawing(2), null, markOf(base)));
    const page = await wire.open();
    await openDrawing(wire, page, first);
    if (method === 'restore') assert.equal((await wire.finish(page.drafts.remove(first))).id, first);
    await wire.drain();
    const count = wire.history.length;
    void page.drafts[method](first);
    // (Before Delete takes the drawing away, it writes in it that it goes along.)
    const writes = () => wire.history.slice(count).filter(one => one.method !== 'save');
    for (let n = 0; !writes().length && n < 30; n++) await wire.next();
    const [write] = writes();
    assert.deepEqual([write?.kind, write?.method, write?.error], ['draft', method, undefined]);
    wire.cut(page);
    const back = await wire.open(), opened = await openDrawing(wire, back, first);
    assert.equal(opened.from, method === 'restore' ? 'draft' : 'companion');
    assert.deepEqual(opened.source, method === 'restore' ? drawing(2) : base);
  }));
}

scenario('after a delete that stopped halfway, the next one can be undone with the drawing it took', world(async wire => {
  wire.seed('made', first, madeText(first, base));
  const author = await wire.open(), deleting = await wire.open(), other = await wire.open();
  const newer = drawing(2);
  await openDrawing(wire, author, first);
  expectKept(await keep(wire, author, first, drawing(1), 'First edit'), first);
  await wire.drain();
  void deleting.drafts.remove(first);
  for (let n = 0; wire.history.at(-1).method !== 'remove' && n < 30; n++) await wire.next(job => job.page === deleting);
  assert.deepEqual([wire.history.at(-1).kind, wire.history.at(-1).method], ['draft', 'remove']);
  wire.cut(deleting);
  await wire.drain();
  assert.equal((await openDrawing(wire, other, first)).from, 'companion');
  const saved = await keep(wire, other, first, newer, 'Second edit');
  assert.ok(['kept', 'as-new'].includes(saved.became), JSON.stringify(saved));
  assert.equal((await wire.finish(other.drafts.remove(first))).id, first);
  await wire.drain();
  const state = wire.snapshot();
  assert.ok(!live(wire.stores.draft.now(saved.id)) || saved.id !== first);
  assert.ok(found(state, 'draft', null, newer, 'Second edit', { trash: true }), 'what the last delete took is there for its Undo');
  assert.equal((await wire.finish(other.drafts.restore(first))).id, first);
  await wire.drain();
  assert.deepEqual([draftAt(wire, saved.id).source, madeAt(wire, first).source], [newer, base]);
}));

scenario('flush waits for the newest stroke even with a save already in flight', world(async wire => {
  const page = await wire.open(), old = drawing(1), middle = drawing(2), newest = drawing(3);
  const firstKeep = page.drafts.keep(first, old, 'Pebble');
  let confirmed = false;
  void firstKeep.then(() => { confirmed = true; });
  assert.ok(hasPending(page));
  await wire.tick(800);
  assert.ok(await wire.next(job => job.phase === 'request' && job.info?.method === 'save'), 'save is sent within 800ms');
  assert.ok(hasPending(page), 'an in-flight save still counts');
  assert.equal(confirmed, false, 'a page must hear the host before saying kept');
  const colored = [page.drafts.keep(first, middle, 'Pebble'), page.drafts.keep(first, newest, 'Pebble')];
  await wire.tick(800);
  assert.ok(!wire.jobs.some(job => job.phase === 'request' && job.info?.method === 'save'), 'at most one save in flight');
  const flushed = page.drafts.flush();
  let closed = false;
  void Promise.resolve(flushed).then(() => { closed = true; });
  await turn();
  assert.equal(closed, false, 'flush cannot finish before the host answers');
  await wire.finish(Promise.resolve(flushed), { clock: 0 });
  assert.deepEqual(draftAt(wire, first).source, newest);
  assert.equal(hasPending(page), false);
  assert.deepEqual(wire.history.filter(row => row.kind === 'draft' && row.method === 'save').map(row => readDraft(row.value.text).source), [old, newest]);
  const [firstAnswer, , newestAnswer] = await wire.finish(Promise.all([firstKeep, ...colored]), { clock: 0 });
  expectKept(firstAnswer, first);
  expectKept(newestAnswer, first);
  wire.cut(page);
  const back = await wire.open();
  assert.deepEqual((await openDrawing(wire, back, first)).source, newest);
}));

// Node storage with the browser's per-key locks and events in the other tab.
function browser() {
  const values = new Map(), tabs = new Set(), queue = new Map();
  const disk = { full: false, values, tab };
  const locks = {
    request(key, options, job = options) {
      const done = (queue.get(key) ?? Promise.resolve()).then(() => job({ name: key }));
      queue.set(key, done.catch(() => {}));
      return done;
    },
  };
  function tab(t) {
    const page = new EventTarget(), runtime = pretendRuntime();
    const change = (key, newValue) => {
      const oldValue = values.get(key) ?? null;
      if (oldValue === newValue) return;
      if (newValue === null) values.delete(key);
      else values.set(key, newValue);
      for (const other of tabs) if (other !== page) {
        queueMicrotask(() => other.dispatchEvent(Object.assign(new Event('storage'), { key, oldValue, newValue, storageArea: other.storage })));
      }
    };
    const storage = page.storage = {
      get length() { return values.size; },
      key: n => [...values.keys()][n] ?? null,
      getItem: key => values.get(key) ?? null,
      setItem(key, value) {
        if (disk.full) throw new DOMException('Storage is full', 'QuotaExceededError');
        change(key, String(value));
      },
      removeItem: key => change(key, null),
    };
    tabs.add(page);
    const host = createKept({ storage, page, locks, setOnScreen: runtime.setOnScreen });
    const made = createMade({ host, runtime });
    const drafts = createDrafts({ host, made });
    const stop = () => { drafts.stop(); tabs.delete(page); };
    t.after(stop);
    return { host, made, drafts, runtime, stop, ready: Promise.all([drafts.ready, made.ready]) };
  }
  return disk;
}

function futureFiles(source) {
  const file = JSON.parse(draftText(source));
  const changes = [
    row => { row.version++; },
    row => { row.extra = true; },
    row => { row.source.by++; },
    row => { row.source.side.extra = true; },
    row => { row.source.front.eyes.extra = true; },
    row => { row.source.front.eyes.boxes[0].push({ extra: true }); },
    row => Object.defineProperty(row.source.colors, '__proto__', { enumerable: true, value: { extra: true } }),
  ];
  return changes.map(change => {
    const next = structuredClone(file);
    change(next);
    return JSON.stringify(next);
  });
}

const detailed = setPart(setSide(drawing(1), { from: 'drawn' }), 'front', 'eyes', { how: 'painted', boxes: [[2, 2, 3, 2]] });

scenario('draft files round-trip a finished, unfinished and empty drawing', () => {
  const empty = emptySource('noLegs', 8, 8), unfinished = paint(empty, 'front', [[1, 1]], '#498f74');
  assert.ok(build(empty).problem && build(unfinished).problem);
  for (const source of [detailed, unfinished, empty]) {
    for (const [name, was] of [['石の絵 🪨', markOf(base)], [null, null]]) {
      const file = { source, name, was }, text = writeDraft(file);
      assert.deepEqual(readDraft(text), file);
      assert.equal(writeDraft(readDraft(text)), text);
    }
  }
  const reversed = Object.fromEntries(Object.entries(base).reverse().map(([key, value]) => [key, value]));
  assert.equal(markOf(base), markOf(reversed));
  assert.equal(markOf(base), markOf(readDraft(draftText(base)).source));
  assert.notEqual(markOf(base), markOf(drawing(1)));
});

scenario('future files stay listed and protected, and damaged files are named without blocking valid drawings', async ({ t, tick }) => {
  const disk = browser(), edits = futureFiles(detailed), damaged = id(20), good = id(21);
  edits.forEach((text, n) => disk.values.set(`draft.${id(n + 1)}`, `${n + 1} ${text}`));
  disk.values.set(`draft.${damaged}`, '20 {cut short');
  disk.values.set(`draft.${good}`, `21 ${draftText(drawing(4))}`);
  const a = disk.tab(t);
  await a.ready;
  const b = disk.tab(t);
  await b.ready;
  const failures = [];
  for (const [n, text] of edits.entries()) {
    const key = id(n + 1);
    try {
      assert.ok(readDraft(text).locked, `file ${n} is locked`);
      for (const page of [a, b]) {
        assert.equal(page.drafts.all().find(row => row.id === key)?.locked, true, `file ${n} is listed`);
        refused(await page.drafts.open(key), 'locked');
      }
      await assert.rejects(b.host.drafts.save(key, draftText(base), n + 1), { code: 'newer' });
      await assert.rejects(b.host.drafts.remove(key), { code: 'newer' });
      await assert.rejects(b.host.drafts.remove(key, n + 1), { code: 'newer' });
      await assert.rejects(b.host.drafts.restore(key), { code: 'newer' });
      assert.ok((await a.drafts.discard(key)).refused);
      assert.equal(disk.values.get(`draft.${key}`), `${n + 1} ${text}`);
    } catch (error) { failures.push(`file ${n}: ${error.message}`); }
  }
  const problem = a.drafts.problems().find(row => row.id === damaged);
  assert.equal(problem?.problem, 'damaged');
  assert.ok(problem.file?.includes(damaged));
  assert.ok(disk.values.has(problem.file));
  assert.deepEqual((await b.drafts.open(good)).source, drawing(4));
  const heard = [];
  const off = a.drafts.on(() => { heard.push(a.drafts.all().find(row => row.id === good)?.source); });
  t.after(off);
  const change = b.drafts.keep(good, drawing(5), '石の絵');
  await tick(800);
  expectKept(await change, good);
  assert.deepEqual((await a.drafts.open(good)).source, drawing(5));
  assert.ok(heard.some(source => same(source, drawing(5))), 'a change in another tab reaches draft listeners');
  assert.deepEqual(failures, []);
});

scenario('the file size boundary uses UTF-8 bytes, including a non-ASCII name', async ({ t }) => {
  const disk = browser(), page = disk.tab(t), text = draftText(detailed, '雪 🪷');
  await page.ready;
  const exact = text.padEnd(text.length + limit - Buffer.byteLength(text));
  const over = exact + ' ';
  assert.equal(Buffer.byteLength(exact), limit);
  assert.ok(over.length < limit);
  assert.equal(isTooLong(exact), false);
  assert.equal(isTooLong(over), true);
  assert.deepEqual(readDraft(exact).source, detailed);
  assert.ok(readDraft(over).locked);
  const saved = await page.host.drafts.save(first, exact, 0);
  await assert.rejects(page.host.drafts.save(first, over, saved.rev), { code: 'too-big' });
  assert.equal((await page.host.drafts.list()).files[0].text, exact);
});

scenario('hostile draft files neither throw nor monopolize the reader', () => {
  const valid = draftText(detailed), nested = '['.repeat(60_000) + '0' + ']'.repeat(60_000);
  const cases = [null, 2, {}, '', 'null', '[]', '{', '{"format":"companion-draft","version":1,"source":false}',
    nested, valid.replace('"side":', `"future":${nested},"side":`),
    valid.replace('"name":"Pebble"', `"name":"${'🪷'.repeat(65_000)}"`),
    valid.replace('"colors":{', `"colors":{"__proto__":{"poisoned":true},${'"future":null,'.repeat(10_000)}`),
    valid.replace('"art":[', `"art":[${'null,'.repeat(35_000)}`), 'x'.repeat(limit * 2)];
  for (const [n, input] of cases.entries()) {
    const start = performance.now();
    const answer = readDraft(input);
    const elapsed = performance.now() - start;
    assert.ok(answer.problem === 'damaged' || answer.locked, `hostile input ${n} was accepted`);
    assert.ok(elapsed < 300, `hostile input ${n} took ${elapsed.toFixed(1)} ms`);
  }
  assert.equal(Object.prototype.poisoned, undefined);
});

scenario('browser quota preserves the last copy, tells the page and retries its stroke', async ({ t, tick }) => {
  const disk = browser(), a = disk.tab(t), old = drawing(1), newest = drawing(2);
  await a.ready;
  const firstKeep = a.drafts.keep(first, old, 'Pebble');
  await tick(800);
  expectKept(await firstKeep, first);
  const b = disk.tab(t);
  await b.ready;
  disk.full = true;
  const change = a.drafts.keep(first, newest, 'Pebble');
  await tick(800);
  refused(await change, 'write-failed');
  assert.ok(hasPending(a));
  assert.deepEqual((await b.drafts.open(first)).source, old);
  disk.full = false;
  await tick(5000);
  assert.deepEqual((await b.drafts.open(first)).source, newest);
  assert.equal(hasPending(a), false);
  a.stop();
  const back = disk.tab(t);
  await back.ready;
  assert.deepEqual((await back.drafts.open(first)).source, newest);
});

scenario('50 drafts and 50 companions have independent limits and can be retried', async ({ t, tick }) => {
  const disk = browser(), page = disk.tab(t), source = drawing(2), next = id(101);
  await page.ready;
  for (let n = 1; n <= 50; n++) {
    await page.host.save(id(n), madeText(id(n), base), 0);
    await page.host.drafts.save(id(50 + n), draftText(drawing(1)), 0);
  }
  await turn();
  const pending = page.drafts.keep(next, source, 'Pebble');
  await tick(800);
  refused(await pending, 'too-many');
  assert.ok(hasPending(page));
  assert.equal((await page.host.drafts.list()).files.length, 50);
  assert.equal((await page.host.list()).files.length, 50);
  assert.deepEqual((await page.drafts.open(id(51))).source, drawing(1));
  assert.equal((await page.drafts.discard(id(51))).id, id(51));
  await tick(5000);
  assert.deepEqual((await page.drafts.open(next)).source, source);
  assert.equal(hasPending(page), false);
  refused(await page.drafts.use(next, picture(source)), 'too-many');
  assert.deepEqual((await page.drafts.open(next)).source, source);
  assert.equal((await page.drafts.remove(first)).id, first);
  const used = await page.drafts.use(next, picture(source));
  assert.ok(!used.refused, JSON.stringify(used));
  assert.deepEqual(page.made.get(used.id).source, source);
  assert.equal((await page.host.list()).files.length, 50);
  assert.equal((await page.host.drafts.list()).files.length, 49);
});

scenario('a rename that comes while Use waits for its answer wins, and the drawing is in the companion', world(async wire => {
  wire.seed('made', first, madeText(first, base));
  const a = await wire.open(), b = await wire.open(), edit = drawing(2);
  await openDrawing(wire, a, first);
  const used = a.drafts.use(first, picture(edit, 'River'));
  const send = job => !(job.page === a && job.phase === 'reply' && job.info?.kind === 'made' && job.info.method === 'save');
  await wire.tick(800);
  await wire.drain(send);
  assert.ok(wire.jobs.some(job => !send(job)));
  assert.deepEqual(draftAt(wire, first).source, edit);
  assert.equal((await wire.finish(b.made.change(first, { name: 'Stone' }), { match: send })).id, first);
  await wire.drain(send);
  const answer = await wire.finish(used);
  await wire.drain();
  assert.equal(madeAt(wire, first).design.name, 'Stone');
  assert.equal(answer.id, first, JSON.stringify(answer));
  assert.deepEqual(madeAt(wire, first).source, edit);
  const { name, source } = draftAt(wire, first);
  assert.deepEqual([name, source], ['River', edit], 'the draft stays: the name in it is in no file any more');
}));

scenario('use cannot remove a newer draft kept by another window before its reply', world(async wire => {
  wire.seed('made', first, madeText(first, base));
  const a = await wire.open(), b = await wire.open(), pressed = drawing(2), later = drawing(3);
  await openDrawing(wire, a, first);
  const used = a.drafts.use(first, picture(pressed));
  const deliver = job => !(job.page === a && job.phase === 'reply' && job.info?.kind === 'made' && job.info.method === 'save');
  await wire.tick(800);
  await wire.drain(deliver);
  assert.ok(wire.jobs.some(job => !deliver(job)));
  assert.deepEqual((await openDrawing(wire, b, first)).source, pressed);
  const kept = await wire.finish(b.drafts.keep(first, later, 'Later'), { match: deliver });
  expectKept(kept, first);
  await wire.drain(deliver);
  const answer = await wire.finish(used);
  await wire.drain();
  assert.deepEqual(madeAt(wire, first).source, pressed);
  assert.deepEqual((await openDrawing(wire, a, first)).source, later, JSON.stringify(answer));
}));

scenario('using a stale edit forks it without consuming the other window’s draft', world(async wire => {
  wire.seed('made', first, madeText(first, base));
  wire.seed('draft', first, draftText(drawing(1), null, markOf(base)));
  const a = await wire.open(), b = await wire.open(), used = drawing(2), winner = drawing(3);
  await openDrawing(wire, a, first);
  await openDrawing(wire, b, first);
  expectKept(await keep(wire, b, first, winner, 'Winner'), first);
  await wire.drain();
  const answer = await wire.finish(a.drafts.use(first, picture(used)));
  await wire.drain();
  assert.equal(answer.became, 'as-new', JSON.stringify(answer));
  assert.ok(isMadeId(answer.id) && answer.id !== first);
  assert.deepEqual(madeAt(wire, answer.id).source, used);
  assert.deepEqual(draftAt(wire, first).source, winner);
  assert.deepEqual(madeAt(wire, first).source, base);
}));

scenario('a drawing goes on as a new one when its draft was discarded elsewhere, before this page heard of it', world(async wire => {
  const original = drawing(1), newer = drawing(2);
  wire.seed('draft', first, draftText(original));
  const a = await wire.open(), b = await wire.open();
  await openDrawing(wire, a, first);
  await openDrawing(wire, b, first);
  const deliver = job => job.page !== a || job.phase !== 'event';
  assert.equal((await wire.finish(b.drafts.discard(first), { match: deliver })).id, first);
  await wire.drain(deliver);
  const answer = await wire.finish(a.drafts.keep(first, newer, 'Pebble'), { match: deliver });
  assert.ok(wire.history.some(row => row.page === a && row.key === first && row.error?.code === 'changed'));
  assert.equal(answer.became, 'as-new', JSON.stringify(answer));
  assert.ok(isMadeId(answer.id) && answer.id !== first);
  assert.deepEqual(draftAt(wire, answer.id).source, newer);
  assert.ok(!live(wire.stores.draft.now(first)));
}));

scenario('keeping an existing drawing without reading it first forks it', world(async wire => {
  wire.seed('draft', first, draftText(drawing(1)));
  const page = await wire.open();
  const answer = await keep(wire, page, first, drawing(2));
  assert.equal(answer.became, 'as-new', JSON.stringify(answer));
  assert.ok(isMadeId(answer.id) && answer.id !== first);
  assert.deepEqual(draftAt(wire, first).source, drawing(1));
  assert.deepEqual(draftAt(wire, answer.id).source, drawing(2));
}));

scenario('an empty new canvas waits for its first stroke, and an emptied draft can reopen', world(async wire => {
  const page = await wire.open(), empty = emptySource('noLegs', 8, 8);
  const untouched = await keep(wire, page, first, empty);
  assert.equal(untouched.became, 'empty');
  assert.ok(!live(wire.stores.draft.now(first)));
  const stroke = paint(empty, 'front', [[2, 2]], '#98bd01');
  expectKept(await keep(wire, page, first, stroke), first);
  await openDrawing(wire, page, first);
  expectKept(await keep(wire, page, first, empty), first);
  wire.cut(page);
  const back = await wire.open();
  assert.deepEqual((await openDrawing(wire, back, first)).source, empty);
}));

scenario('delete and undo leave the companion’s locked draft in place', world(async wire => {
  const locked = futureFiles(detailed)[4];
  wire.seed('made', first, madeText(first, base));
  wire.seed('draft', first, locked);
  const page = await wire.open(), original = wire.stores.draft.now(first);
  assert.equal((await wire.finish(page.drafts.remove(first))).id, first);
  assert.ok(!live(wire.stores.made.now(first)));
  assert.deepEqual(wire.stores.draft.now(first), original);
  assert.equal((await wire.finish(page.drafts.restore(first))).id, first);
  assert.deepEqual(madeAt(wire, first).source, base);
  assert.deepEqual(wire.stores.draft.now(first), original);
  refused(await openDrawing(wire, page, first), 'locked');
}));

scenario('a stale list and repeated older events cannot resurrect a discarded draft', world(async wire => {
  wire.seed('draft', first, draftText(drawing(1)));
  const a = await wire.open(), old = wire.stores.draft.now(first), b = wire.start();
  const deliver = job => !(job.page === b && job.phase === 'reply' && job.info?.kind === 'draft' && job.info.method === 'list');
  await wire.drain(deliver);
  assert.ok(wire.jobs.some(job => !deliver(job)), 'the second window has an old list in flight');
  assert.equal((await wire.finish(a.drafts.discard(first), { match: deliver })).id, first);
  await wire.drain(deliver);
  wire.announce('draft', old);
  wire.announce('draft', old);
  await wire.drain(deliver);
  await wire.finish(b.ready, { clock: 0 });
  assert.ok(!b.drafts.all().some(row => row.id === first));
  refused(await openDrawing(wire, b, first), 'gone');
}));

const isPicture = (file, source, name) => same(file.source, source)
  && (name === undefined || (file.design ? file.design.name : file.name) === name);
function found(state, kind, key, source, name, { trash = false } = {}) {
  const files = trash ? [...state[kind], ...state.trash.filter(entry => entry.kind === kind)] : state[kind];
  return files.some(file => (!key || file.id === key) && isPicture(decode(kind, file), source, name));
}

// The oracle records promises to people, and authorizes changes from their actions.
// Its evidence is a history of committed snapshots, including those whose replies were dropped.
class PromisesToPeople {
  retained = [];
  checked = 0;
  constructor(wire) { this.wire = wire; }
  check() {
    const { history } = this.wire;
    for (const change of history.slice(this.checked)) {
      if (change.error) continue;
      const { action, kind, method, key, before, value, after } = change;
      if (kind === 'made' && method === 'save') {
        const file = decode(kind, value), old = before.made.find(entry => entry.id === key);
        assert.ok(action && ['use', 'rename'].includes(action.kind), 'no companion save without Use or Rename');
        if (action.kind === 'rename') {
          assert.equal(key, action.key);
          assert.ok(old, 'a rename cannot create a companion');
          const previous = decode('made', old);
          assert.deepEqual(file, { ...previous, design: { ...previous.design, name: action.name } });
        } else {
          assert.deepEqual(file, readMade(madeText(key, action.source, action.name), { id: key, source: true }), 'whole companion from the pressed drawing');
          // (Another window may have deleted it by then: it's there for Undo.)
          assert.ok(found(before, 'draft', null, action.source, action.name, { trash: true }), 'Use first keeps the drawing as a draft');
        }
      }
      if (method === 'setOnScreen') {
        assert.ok(['use', 'restore'].includes(action?.kind), 'editing cannot put a draft on screen');
        assert.ok(before.made.some(entry => entry.id === key), 'only a kept companion can go on screen');
      }
      this.retained = this.retained.filter(saved => {
        if (action?.kind === 'discard' && kind === 'draft' && method === 'remove' && key === saved.key) return false;
        // Deleted with its companion, it's there for Undo, until the same one is deleted once more: Undo brings back the last.
        if (kind === 'draft' && key === saved.key && ['remove', 'restore'].includes(method)) {
          if (method === 'remove' && saved.deleted) return false;
          saved.deleted = !found(after, 'draft', key, saved.source, saved.name);
        }
        if (action?.kind === 'use' && kind === 'made' && method === 'save' && same(action.source, saved.source)) return false;
        const editedLatest = ['keep', 'use'].includes(action?.kind) && same(action.opened?.source, saved.source);
        const sameEditor = saved.page === change.page && same(action?.source, decode(kind, value).source);
        if (kind === 'draft' && method === 'save' && key === saved.key && (editedLatest || sameEditor)
          && found(before, 'draft', key, saved.source, saved.name)) return false;
        return true;
      });
      this.survives(after);
    }
    this.checked = history.length;
    this.survives(this.wire.snapshot());
  }
  survives(state) {
    for (const { key, source, name } of this.retained) {
      if (found(state, 'draft', null, source, name, { trash: true })
        || found(state, 'made', null, source, undefined, { trash: true })) continue;
      const trail = this.wire.history.filter(change => change.key === key || change.action?.key === key).map(change => {
        const { page, kind, method, value, error, action, before } = change;
        const entry = value?.text ? value : before[kind].find(row => row.id === change.key);
        const file = entry && decode(kind, entry);
        const result = error?.code ?? file?.design?.name ?? file?.name ?? 'ok';
        return `${page.label} ${action?.kind ?? 'background'} ${kind}.${method} -> ${result}`;
      });
      assert.fail(`confirmed drawing ${name} (${key}) is gone\n${trail.join('\n')}`);
    }
  }
  answer(action, page, answer) {
    const { kind, key, source, name, start, before } = action;
    const changes = this.wire.history.slice(start), states = [before, ...changes.map(change => change.after)];
    if (answer.refused) {
      assert.match(answer.refused.text, /\S/);
      const local = changes.filter(change => change.page === page && change.action === action);
      const missing = states.some(state => {
        const draft = state.draft.some(row => row.id === key), companion = state.made.some(row => row.id === key);
        if (kind === 'use') return !draft && !companion;
        if (kind === 'discard') return !draft;
        if (kind === 'rename' || kind === 'remove') return !companion;
        return false;
      });
      const interference = changes.some(change => change.page !== page && change.key === key);
      const undoKind = { restore: 'made', undoDiscard: 'draft' }[kind];
      const undoReason = { restore: 'remove', undoDiscard: 'discard' }[kind];
      const inaccessible = undoKind && states.some(state => state[undoKind].some(row => row.id === key)
        || !state.trash.some(row => row.id === key && row.kind === undoKind && row.owner === page.label && row.reason === undoReason));
      // (The page may have heard of another window's draft without having read it: that one isn't discarded unseen.)
      const last = this.wire.history.slice(0, start).findLast(change => change.kind === 'draft' && change.key === key && !change.error);
      const unread = kind === 'discard' && answer.refused.code === 'changed' && !!last && last.page !== page;
      assert.ok(local.some(change => change.error) || missing || interference || inaccessible || unread,
        `${kind} refused without a host refusal, missing drawing, or concurrent edit: ${JSON.stringify(answer)}`);
      return;
    }
    assert.ok(isMadeId(answer.id), `${kind} gave no drawing id: ${JSON.stringify(answer)}`);
    const result = answer.id;
    if (answer.became === 'as-new') assert.notEqual(result, key);
    if (kind === 'keep') {
      assert.ok(['kept', 'as-new'].includes(answer.became), JSON.stringify(answer));
      assert.ok(states.some(state => found(state, 'draft', result, source, name)), `${kind} confirmed a drawing that was never kept`);
      const consumed = changes.some(change => !change.error && ((change.action?.kind === 'discard' && change.key === result && change.method === 'remove')
        || (change.kind === 'made' && change.method === 'save' && same(change.action?.source, source))));
      // (Its answer can come after another window has deleted it.)
      if (!consumed) this.retained.push({ key: result, source, name, page, deleted: !found(this.wire.snapshot(), 'draft', result, source, name) });
    }
    if (kind === 'use') {
      assert.ok(states.some(state => found(state, 'made', result, source, name)), 'Use confirmed a companion that was never saved');
      if (answer.onScreen) assert.ok(states.some(state => state.screen.includes(result)), 'Use claimed a companion was on screen');
    }
    if (kind === 'rename') assert.ok(states.some(state => state.made.some(row => row.id === key && readMade(row.text).design.name === name)));
    const expected = { remove: ['made', false], restore: ['made', true], discard: ['draft', false], undoDiscard: ['draft', true] }[kind];
    if (expected) assert.ok(states.some(state => state[expected[0]].some(row => row.id === key) === expected[1]), `${kind} answered without taking effect`);
    this.survives(this.wire.snapshot());
  }
}

async function agree(wire) {
  const { draft, made } = wire.snapshot();
  const companions = sorted(made.map(entry => decode('made', entry).design));
  // (A draft that says what its companion says already isn't unfinished: it's left out, and goes at the next start.)
  const shown = id => made.filter(entry => entry.id === id).map(entry => decode('made', entry).source)[0];
  const expected = sorted(draft.map(entry => {
    const { source, name } = decode('draft', entry), companion = companions.find(row => row.id === entry.id);
    return { id: entry.id, source, name: name ?? companion?.name, new: !companion, locked: false };
  }).filter(row => !(same(row.source, shown(row.id)) && row.name === companions.find(({ id }) => id === row.id).name)));
  for (const page of wire.pages) {
    assert.deepEqual(sorted(Object.values(page.runtime.inspect.all).map(value => value.design)), companions, `${page.label} companion designs`);
    assert.deepEqual(sorted(page.drafts.all().map(({ id, source, name, new: fresh, locked }) => ({ id, source, name, new: fresh, locked: !!locked }))), expected, `${page.label} drafts`);
    assert.equal(hasPending(page), false, `${page.label} still has unsent work after flush`);
  }
}

function begin(wire, oracle, page, kind, key, number, opened) {
  const source = drawing(number), name = `Color ${number}`;
  const action = { kind, key, source, name, opened, before: wire.snapshot(), start: wire.history.length };
  page.action = action;
  wire.note(`${page.label} ${kind} ${key}${kind === 'keep' || kind === 'use' || kind === 'rename' ? ` (${name})` : ''}`);
  const result = kind === 'keep' ? page.drafts.keep(key, source, name)
    : kind === 'use' ? page.drafts.use(key, picture(source, name))
    : kind === 'rename' ? page.made.change(key, { name }) : page.drafts[kind](key);
  action.done = Promise.resolve(result).then(answer => {
    wire.note(`${page.label} ${kind} -> ${answer.refused?.code ?? answer.became ?? 'ok'} ${answer.id ?? ''}`);
    if (page.active) oracle.answer(action, page, answer);
    action.answered = true;
  }).catch(error => { action.error = error; action.answered = true; });
  return action;
}

function chooseAction(wire, page, pick, round) {
  const { draft, made, trash } = wire.snapshot(), keys = [...new Set([...draft, ...made].map(row => row.id))];
  const options = [['keep', id(200 + round)], ...keys.flatMap(key => [['keep', key], ['use', key]])];
  for (const { id: key } of made) options.push(['rename', key], ['remove', key]);
  for (const { id: key } of draft) options.push(['discard', key]);
  for (const { kind, id: key, owner } of trash) if (owner === page.label) options.push([kind === 'draft' ? 'undoDiscard' : 'restore', key]);
  if (round === 1) return ['keep', first];
  return options[pick(options.length)];
}

async function runSeed({ t, tick }, seed) {
  const pick = random(seed), wire = new Wire(tick, pick), oracle = new PromisesToPeople(wire);
  wire.seed('made', first, madeText(first, base));
  wire.seed('draft', first, draftText(drawing(1), 'First edit', markOf(base)));
  wire.check = () => oracle.check();
  let number = 1;
  try {
    const count = 1 + (seed - 1) % 3;
    const pages = [];
    for (let n = 0; n < count; n++) pages.push(await wire.open());
    for (let round = 1; round <= 18; round++) {
      const acts = [];
      for (const page of pages) {
        const [kind, key] = chooseAction(wire, page, pick, round);
        const opened = ['keep', 'use'].includes(kind) ? await openDrawing(wire, page, key) : null;
        if (opened) {
          const draft = draftAt(wire, key), companion = madeAt(wire, key);
          if (draft.source) {
            assert.equal(opened.from, 'draft');
            assert.deepEqual(opened.source, draft.source);
          } else if (companion.source) {
            assert.equal(opened.from, 'companion');
            assert.deepEqual(opened.source, companion.source);
          } else refused(opened, 'gone');
        }
        acts.push({ page, kind, key, opened });
      }
      const closing = round === 2 || pick(5) === 0 ? pick(count) : -1;
      const cut = pick(8);
      let fault;
      if (round === 1 || pick(4) === 0) {
        fault = ['write-failed', 'too-many'][pick(2)];
        acts.at(-1).page.fault = ({ kind, method }) => {
          if (kind !== 'draft' || method !== 'save' || !fault) return undefined;
          const code = fault;
          fault = undefined;
          return code;
        };
      }
      const actions = acts.map(({ page, kind, key, opened }) => begin(wire, oracle, page, kind, key, ++number, opened));
      await tick(800);
      if (closing >= 0) {
        for (let n = 0; n < cut; n++) if (!await wire.next()) break;
        wire.cut(pages[closing]);
        pages[closing] = wire.start();
      }
      await wire.drain();
      for (const [index, action] of actions.entries()) {
        if (action.error) throw action.error;
        if (index !== closing) assert.ok(action.answered, `${action.kind} was left unanswered`);
      }
      for (const page of pages) { page.fault = undefined; await page.ready; }
      // Flush refused sends between rounds, while the originating action is still identifiable.
      const settling = pages.map(page => page.drafts.flush());
      await wire.finish(Promise.all(settling), { clock: 5000 });
      await wire.drain();
      for (const page of pages) page.action = null;
      oracle.check();
    }
    await agree(wire);
    // A brand new reader should agree too, after it has cleaned up any redundant draft.
    await wire.open();
    await agree(wire);
  } catch (error) {
    t.diagnostic(`Replay with DRAFT_SEED=${seed}\n${wire.trace.slice(-42).join('\n')}`);
    throw error;
  } finally { wire.close(); }
}

const runs = Number(process.env.DRAFT_RUNS ?? 6);
assert.ok(Number.isSafeInteger(runs) && runs >= 0, 'DRAFT_RUNS must be a non-negative integer');
const seed = Number(replay);
if (replay !== undefined) assert.ok(Number.isSafeInteger(seed) && seed > 0, 'DRAFT_SEED must be a positive integer');
for (let n = 1; n <= (replay === undefined ? runs : 1); n++) {
  const chosen = replay === undefined ? n : seed;
  timedTest(`shared store schedule seed ${chosen}`, clock => runSeed(clock, chosen));
}
