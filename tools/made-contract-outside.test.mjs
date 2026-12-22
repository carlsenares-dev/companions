// MADE_RUNS=1000 selects seeds 1–1000 per host. MADE_SEED=17 replays one seed per host.
// MADE_START=501 starts a later batch. MADE_HOST=model|kept|desktop selects a host.
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { Worker, parentPort, workerData, locks } from 'node:worker_threads';
import { deflateSync, crc32 } from 'node:zlib';
import { setTimeout } from 'node:timers';
import test from 'node:test';
import { isMadeId, readMade } from '../engine/made-file.js';
import { TEST_SKINS } from './skin/test-skins.mjs';

const seedCount = Number(process.env.MADE_RUNS ?? 6);
const firstSeed = Number(process.env.MADE_START ?? 1);
const seeds = process.env.MADE_SEED === undefined
  ? Array.from({ length: seedCount }, (_, index) => firstSeed + index)
  : [Number(process.env.MADE_SEED)];
const hostFilter = process.env.MADE_HOST;
const refusal = (code, now) => ({ code, message: `Could not keep the change (${code}).`, now });
const ordered = ids => [...ids].sort();
function viewOf(id, { name, body: { art, palette, eyes, side } }) {
  // The runtime's plan may add colors for its props. Compare colors the drawing actually uses.
  const drawn = new Set([...art.join(''), ...side.art.join('')]);
  return { id, name, art, palette: Object.fromEntries([...drawn].filter(ch => ch in palette).map(ch => [ch, palette[ch]])),
    eyes, side: side.art };
}
const eyes = { c: 1, r: 4, w: 2, h: 1 };
const liveEntries = entries => [...entries].filter(entry => entry.text !== null);

function png({ width, height, data }) {
  const chunk = (name, bytes) => {
    const kind = Buffer.from(name);
    const header = Buffer.alloc(8);
    header.writeUInt32BE(bytes.length);
    kind.copy(header, 4);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(bytes, crc32(kind)));
    return Buffer.concat([header, bytes, checksum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const stride = 4 * width + 1;
  const rows = Buffer.alloc(height * stride);
  for (let row = 0; row < height; row++) {
    rows.set(data.subarray(row * (stride - 1), (row + 1) * (stride - 1)), row * stride + 1);
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const pictures = ['gardener', 'keeper', 'courier'].map(name => png(TEST_SKINS[name].draw()));
const pictureText = pictures.map(bytes => bytes.toString('base64'));

function random(seed) {
  let state = seed >>> 0;
  return limit => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) % limit;
  };
}

// Each runtime has its own engine globals, as it would in its own page. Only public
// host calls, events and runtime observations cross the worker boundary.
function endpoint(port) {
  let next = 0;
  const pending = new Map(), methods = {};
  port.on('message', async ({ request, answer, name, args, value, error }) => {
    if (answer !== undefined) {
      const { resolve, reject } = pending.get(answer);
      pending.delete(answer);
      if (error === undefined) resolve(value);
      else reject(error);
      return;
    }
    try {
      port.postMessage({ answer: request, value: await methods[name](...args) });
    } catch (error) {
      // (A copy of an Error loses what a host adds to it.)
      const { code, message, now } = error ?? {};
      port.postMessage({ answer: request, error: code ? { code, message, now } : error });
    }
  });
  return {
    methods,
    call(name, ...args) {
      return new Promise((resolve, reject) => {
        pending.set(++next, { resolve, reject });
        port.postMessage({ request: next, name, args });
      });
    },
  };
}

async function runPage() {
  const { startLive, design } = await import('./live-runtime.mjs');
  const { bindMade } = await import('../runtime/made.js');
  const { createMade } = await import('../maker/companions.js');
  const { followScreen } = await import('../desktop/app/made-host.js');
  const { methods, call } = endpoint(parentPort);
  const listeners = new Set();
  const host = Object.fromEntries(['list', 'save', 'remove', 'restore', 'setOnScreen'].map(
    name => [name, (...args) => call('host', name, args)],
  ));
  host.subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
  let live, made, binding, follow;
  const undo = new Map();                                      // id -> the number its deletion came back with, as the menu keeps it
  Object.assign(methods, {
    // desktop: it follows the app's list as the settings window does.
    async open({ observer = false, desktop = false } = {}) {
      listeners.clear();
      live = await startLive({ designs: { bit: design('bit') }, options: { companions: [], alive: false, gatherings: 'never' } });
      binding = observer ? bindMade(live.runtime, host) : null;
      made = observer ? null : createMade({ runtime: live.runtime, host });
      follow = desktop ? followScreen(live.runtime, []) : companions => live.runtime.setOptions({ companions });
    },
    async ready() { await (binding ?? made).ready; },
    event(change) { for (const fn of listeners) fn(change); },
    screen(companions) { follow(companions); },
    async switch(id, on) {
      if (live.runtime.getCompanions().includes(id)) await live.runtime.setOnScreen(id, on);
    },
    async act({ kind, id, index, name, on }) {
      const existing = id && live.runtime.inspect.all[id];
      const before = existing ? viewOf(id, existing.design) : null;
      // A person cannot use an edit or screen switch once that row is gone.
      if (!before && ['rename', 'eyes', 'picture', 'screen'].includes(kind)) return { skipped: true };
      return { before, result: await act(kind, id, index, name, on) };
    },
    async view(ids) {
      if (binding) await Promise.all(ids.map(id => binding.settled(id)));
      await live.step();
      const { runtime } = live;
      return {
        files: runtime.catalog().filter(({ id }) => isMadeId(id))
          .map(({ id }) => viewOf(id, runtime.inspect.all[id].design)).sort((a, b) => a.id.localeCompare(b.id)),
        screen: ordered(runtime.getOptions().companions),
        made: made ? ids.filter(id => made.isMade(id)) : binding.all(),
        problems: (binding ?? made).problems().map(({ id, problem }) => ({ id, problem })),
      };
    },
    async close() {
      binding?.stop();
      await live.stop();
      listeners.clear();
    },
  });
  async function act(kind, id, index, name, on) {
    if (kind === 'add') return made.addSkin(pictures[index], `${name}.png`, { confirmed: true });
    if (kind === 'rename') return made.change(id, { name });
    if (kind === 'eyes') return made.change(id, { eyes: on ? eyes : 'none' });
    if (kind === 'picture') return made.useFile(id, pictures[index], { confirmed: true });
    if (kind === 'screen') return host.setOnScreen(id, on);
    if (kind === 'restore') return made.restore(id, undo.get(id));
    const answer = await made.remove(id);
    if (answer.id) undo.set(id, answer.rev);
    return answer;
  }
  await call('online');
}

class Schedule {
  constructor(seed) {
    this.pick = random(seed);
    this.jobs = [];
    this.trace = [];
  }
  note(message) { this.trace.push(message); }
  enqueue(label, run, lane = 'normal') { this.jobs.push({ label, run, lane }); }
  answer(label, result, after = () => {}) {
    return new Promise((resolve, reject) => {
      const deliver = () => result.error === undefined ? resolve(result.value) : reject(result.error);
      const repeat = this.pick(4) === 0;
      this.enqueue(label, async () => {
        const advanced = after();
        deliver();
        await advanced;
        // Delivery can be repeated on the wire, but a Promise only settles once.
        if (repeat) this.enqueue(`${label} again`, deliver, 'held');
      });
    });
  }
  event(label, run) {
    const lane = this.pick(3) === 0 ? 'held' : 'normal';
    this.enqueue(label, run, lane);
    if (this.pick(3) === 0) this.enqueue(`${label} again`, run, lane);
  }
  async next({ held = false, storage = true, match = () => true } = {}) {
    const choices = this.jobs.filter(job => match(job.label)
      && (held || job.lane !== 'held') && (storage || job.lane !== 'storage'));
    if (!choices.length) return false;
    const job = choices[this.pick(choices.length)];
    this.jobs.splice(this.jobs.indexOf(job), 1);
    this.note(job.label);
    await job.run();
    return true;
  }
  async drain(options) { while (await this.next(options)) { /* deliveries may queue more */ } }
}

class Model {
  rev = 0;
  entries = new Map();
  trash = new Map();
  screen = new Set();
  screenPlaces = new Set();
  history = [];
  constructor(announce, cast) {
    this.announce = announce;
    this.cast = cast;
  }
  list() { return { rev: this.rev, files: liveEntries(this.entries.values()) }; }
  apply(kind, id, text, on) {
    const now = this.entries.get(id) ?? { id, rev: 0, text: null };
    if (on !== now.rev) throw refusal('changed', now);
    if (kind === 'remove' && now.text === null) throw refusal('not-found', now);
    if (kind === 'restore' && (now.text !== null || !this.trash.has(id))) throw refusal('not-found', now);
    if (kind === 'remove') this.trash.set(id, now.text);
    if (kind === 'restore') text = this.trash.get(id);
    const next = { id, rev: ++this.rev, text: kind === 'remove' ? null : text };
    this.entries.set(id, next);
    this.history.push({ kind, next });
    this.announce(next);
    if (kind === 'remove' && this.screen.delete(id)) {
      this.screenPlaces.add(id);
      this.cast?.(this.castState());
    }
    if (kind === 'restore' && this.screenPlaces.delete(id)) this.setOnScreen(id, true);
    return next;
  }
  castState() { return { rev: ++this.rev, companions: [...this.screen] }; }
  setOnScreen(id, on) {
    if (!this.entries.get(id)?.text) throw refusal('not-found', this.entries.get(id));
    if (on) this.screen.add(id);
    else this.screen.delete(id);
    const state = this.castState();
    this.cast?.(state);
    return state;
  }
  restart() {
    this.rev = 0;
    this.entries = new Map(liveEntries(this.entries.values()).map(({ id, text }) => [id, { id, text, rev: ++this.rev }]));
    this.history = [];
  }
}

class SharedStorage {
  values = new Map();
  tabs = [];
  full = false;
  constructor(schedule) { this.schedule = schedule; }
  tab() {
    const page = new EventTarget();
    const change = (key, value) => this.write(tab, key, value);
    const values = this.values;
    const storage = {
      get length() { return values.size; },
      key: index => [...values.keys()][index] ?? null,
      getItem: key => values.get(String(key)) ?? null,
      setItem: (key, value) => {
        if (this.full) throw new DOMException('Storage is full', 'QuotaExceededError');
        change(String(key), String(value));
      },
      removeItem: key => change(String(key), null),
      clear: () => change(null, null),
    };
    const tab = { page, storage, notices: [] };
    this.tabs.push(tab);
    return tab;
  }
  write(from, key, newValue) {
    const oldValue = this.values.get(key) ?? null;
    if (key === null) {
      if (!this.values.size) return;
      this.values.clear();
    } else {
      if (oldValue === newValue) return;
      if (newValue === null) this.values.delete(key);
      else this.values.set(key, newValue);
    }
    for (const tab of this.tabs) {
      if (tab === from) continue;
      tab.notices.push({ key, oldValue, newValue });
      // Storage events go to other documents, in order within a document.
      this.schedule.enqueue('storage event', () => {
        const event = Object.assign(new Event('storage'), tab.notices.shift(), { storageArea: tab.storage });
        tab.page.dispatchEvent(event);
      }, 'storage');
    }
  }
}

class Page {
  constructor(index) {
    this.index = index;
    this.worker = new Worker(new URL(import.meta.url), { workerData: 'made-page' });
    const { call, methods } = endpoint(this.worker);
    this.call = call;
    this.methods = methods;
    this.online = new Promise((resolve, reject) => {
      methods.online = () => resolve();
      this.worker.once('error', reject);
    });
  }
  async open(host, schedule, { observer = false, postponeList = false } = {}) {
    await this.online;
    const page = this;
    this.host = host;
    this.schedule = schedule;
    this.off = host.subscribe(change => {
      const send = () => { this.hears(change); return this.call('event', change); };
      if (host.delivered) void send();
      else schedule.event(`page ${this.index} hears ${change.rev} ${change.text === null ? 'delete' : 'file'}`, send);
    });
    this.methods.host = async (name, args) => {
      const action = page.action;
      const label = `${page.index} ${name}${name === 'save' ? ` on ${args[2]}` : ''}`;
      const record = { name, args };
      action?.calls.push(record);
      schedule.note(`page ${page.index} calls ${name}`);
      let answer;
      try {
        const value = await host[name](...args);
        record.value = value;
        answer = { value };
      } catch (error) {
        record.error = error;
        answer = { error };
      }
      const arrives = () => page.hears(answer.value ?? answer.error?.now);
      if (host.wireScheduled || (!action && !(postponeList && name === 'list'))) {
        arrives();
        if (answer.error !== undefined) throw answer.error;
        return answer.value;
      }
      action?.advance();
      return schedule.answer(`answer ${label}${record.error ? ` ${record.error.code}` : ''}`,
        answer, () => { arrives(); return action?.next(); });
    };
    await this.call('open', { observer, desktop: Boolean(host.wireScheduled) });
    if (!postponeList) await this.call('ready');
  }
  // What the page is told of a companion while a person waits for an answer: by events, answers and refusals.
  hears(change) { if (change?.id) this.action?.heard.push(change); }
  async begin(input) {
    assert.equal(this.action, null, 'one action at a time in each page');
    this.schedule.note(`page ${this.index} ${input.kind} ${input.slot ?? ''}${input.on === undefined ? '' : ` ${input.on}`}`);
    const action = {
      input,
      calls: [],
      heard: [],
      next() { return new Promise(resolve => { this.advance = resolve; }); },
    };
    this.action = action;
    const advanced = action.next();
    action.done = this.call('act', input).then(
      outcome => Object.assign(action, outcome),
      error => { action.thrown = error; },
    ).finally(() => { this.action = null; action.advance(); });
    await advanced;
    return action;
  }
  action = null;
  async close() {
    this.off();
    await this.call('close');
  }
}

function modelHost(model, subscribers, page) {
  return {
    list: () => model.list(),
    subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },
    save: (id, text, on) => model.apply('save', id, text, on),
    remove: (id, on) => model.apply('remove', id, null, on),
    restore: (id, on) => model.apply('restore', id, null, on),
    async setOnScreen(id, on) {
      const state = model.setOnScreen(id, on);
      await page.call('screen', state.companions);
      return state;
    },
  };
}

let storageGroup = 0;

async function fixtures(kind, count, seed, { locked = true } = {}) {
  const schedule = new Schedule(seed);
  const pages = Array.from({ length: count }, (_, index) => new Page(index + 1));
  const subscribers = new Set(), desktops = new Set();
  const model = new Model(change => {
    for (const fn of subscribers) fn(change);
    const { id, rev, text } = change;
    const event = text === null ? { type: 'madeRemoved', id, rev } : { type: 'madeSaved', id, rev, text };
    for (const host of desktops) schedule.event(`desktop hears ${event.type} ${rev}`, () => host.hear(event));
  }, kind === 'desktop' ? ({ rev, companions }) => {
    for (const host of desktops) schedule.event(`desktop hears cast ${rev}`, () => host.hear({ type: 'cast', kind: 'cast', rev, companions }));
  } : null);
  const shared = new SharedStorage(schedule);
  const { createKept } = kind === 'kept' ? await import('../preview/kept.js') : {};
  const { createMadeHost } = kind === 'desktop' ? await import('../desktop/app/made-host.js') : {};
  const lockPrefix = `outside-made-${++storageGroup}-`;
  const exclusiveLocks = {
    request(name, options, work) {
      if (typeof options !== 'function') assert.equal(options?.mode ?? 'exclusive', 'exclusive');
      const task = typeof options === 'function' ? options : work;
      return locks.request(lockPrefix + name, { mode: 'exclusive' }, async lock => task(lock));
    },
  };
  const newKept = (page, tab = shared.tab()) => {
    const host = createKept({ ...tab, locks: locked ? exclusiveLocks : null,
      setOnScreen: (id, on) => page?.call('switch', id, on) });
    return Object.assign(host, { delivered: true });
  };
  const hostFor = page => {
    if (kind === 'model') return modelHost(model, subscribers, page);
    if (kind === 'kept') return newKept(page);
    const screen = state => page.call('screen', Array.isArray(state) ? state : state.companions);
    const execute = (command, { id, text, on }) => {
      if (command === 'made_save') {
        const { rev } = model.apply('save', id, text, on);
        return { id, rev };
      }
      if (command === 'made_delete') return model.apply('remove', id, null, on);
      if (command === 'made_restore') return model.apply('restore', id, null, on);
      assert.equal(command, 'set_on_screen');
      return model.setOnScreen(id, on);
    };
    const invoke = (command, args) => {
      const action = page.action;
      if (!action) return Promise.resolve().then(() => execute(command, args));
      let value, error;
      try { value = execute(command, args); } catch (reason) { error = reason; }
      action.advance();
      return schedule.answer(`native answer ${page.index} ${command}${error ? ` ${error.code}` : ''}`,
        { value, error }, () => action.next());
    };
    const host = createMadeHost({ made: model.list(), invoke, screen, savesList: true });
    desktops.add(host);
    return Object.assign(host, { delivered: true, wireScheduled: true });
  };
  return {
    kind, pages, schedule, model, shared, hostFor, desktops,
    read: () => kind === 'kept' ? newKept(null, { page: new EventTarget(), storage: shared.tabs[0].storage }).list() : model.list(),
    async stop() { await Promise.all(pages.map(page => page.worker.terminate())); },
  };
}

function expectedViews(files) {
  return files.map(({ id, text }) => {
    const { design, problem } = readMade(text, { id });
    if (problem) return null;
    return viewOf(id, design);
  }).filter(Boolean).sort((a, b) => a.id.localeCompare(b.id));
}

async function agree(fixture, ids, { screen = fixture.kind === 'desktop' } = {}) {
  const { pages, model } = fixture;
  const { files } = await fixture.read();
  const expected = expectedViews(files);
  const known = ordered(expected.map(file => file.id));
  for (const page of pages) {
    const view = await page.call('view', [...new Set([...ids, ...known])]);
    assert.deepEqual(view.files, expected, `page ${page.index} displays the kept designs`);
    assert.deepEqual(ordered(view.made), known, `page ${page.index} recognizes exactly the kept companions`);
    if (screen) assert.deepEqual(view.screen, ordered(model.screen), `page ${page.index} follows the cast`);
    else assert.ok(view.screen.every(id => known.includes(id)), `page ${page.index} shows only known companions`);
  }
}

function matchesIntent(input, change) {
  if (input.kind === 'remove') return change?.text === null;
  if (!change?.text) return false;
  const { design, source } = readMade(change.text, { id: change.id, source: true });
  if (input.kind === 'rename') return design.name === input.name;
  if (input.kind === 'eyes') return JSON.stringify(source.eyes) === JSON.stringify(input.on ? eyes : 'none');
  if (input.kind === 'picture' || input.kind === 'add') return source.skin === pictureText[input.index];
  return true;
}

function checkAction(action, files, prior) {
  const { input, calls, heard, result, thrown, before, skipped } = action;
  if (skipped || input.kind === 'screen') return;
  assert.ifError(thrown);
  assert.ok(result && typeof result === 'object', `${input.kind} answered the person`);
  assert.ok(!result.unsure, `${input.kind} used a confirmed picture`);
  if (result.refused) {
    assert.equal(typeof result.refused.code, 'string');
    assert.match(result.refused.text, /\S/, 'refusal has text for the person');
    return;
  }
  if (result.unsaved) return;
  const kind = input.kind === 'remove' || input.kind === 'restore' ? input.kind : 'save';
  const commit = calls.find(call => call.name === kind && call.value?.id === result.id);
  if (commit) {
    assert.ok(matchesIntent(input, commit.value), `${input.kind} committed the requested edit`);
    return;
  }
  // Refused, but somebody else did what this person wanted, and the page heard of it before it answered: it's done.
  if (calls.some(call => call.name === kind && call.error)
    && heard.some(change => change.id === result.id && matchesIntent(input, change))) return;
  // Reapplying an edit that is already kept may require no additional write. Undo
  // while the page still sees a live companion can likewise be a no-op, but for putting it on screen again.
  const wrote = calls.some(call => ['save', 'remove', 'restore'].includes(call.name));
  const alreadyKept = files.find(file => file.id === result.id);
  const unchanged = !wrote && ((input.kind === 'restore' && before) || (input.kind === 'remove' && !before)
    || (before && prior.some(change => change.id === before.id && matchesIntent(input, change)
      && isDeepStrictEqual(expectedViews([change])[0], before))));
  assert.ok(unchanged || (kind === 'save' && matchesIntent(input, alreadyKept)),
    `${input.kind} was reported done without committing the requested edit (${calls.map(call => call.error?.code).join(', ')})`);
}

function checkHistory(fixture, actions) {
  const { kind, model } = fixture;
  if (kind === 'model' || kind === 'desktop') {
    for (const action of actions) {
      for (const call of action.calls.filter(call => ['save', 'remove', 'restore'].includes(call.name) && call.value)) {
        assert.ok(model.history.some(({ kind, next }) => kind === call.name && next.rev === call.value.rev
          && next.id === call.value.id && next.text === call.value.text), 'each fulfilled change has its exact place in host history');
      }
    }
  }
  const changes = kind === 'kept'
    ? actions.flatMap(action => action.calls.filter(call => ['save', 'remove', 'restore'].includes(call.name) && call.value)
      .map(call => ({ kind: call.name, next: call.value }))).sort((a, b) => a.next.rev - b.next.rev)
    : model.history;
  const latest = new Map(), deleted = new Map();
  let rev = 0;
  for (const { kind, next } of changes) {
    assert.ok(next.rev > rev, 'revisions are unique and increasing across companions');
    rev = next.rev;
    if (kind === 'remove') deleted.set(next.id, latest.get(next.id)?.text);
    if (kind === 'restore' && deleted.has(next.id)) {
      assert.equal(next.text, deleted.get(next.id), 'Undo brings back the last deleted picture and edits');
      deleted.delete(next.id);
    }
    if (kind === 'save') assert.ok(!deleted.has(next.id), 'a save cannot bring a deleted companion back');
    latest.set(next.id, next);
  }
  return latest;
}

async function finish(fixture, actions, options, failures, prior = []) {
  await fixture.schedule.drain(options);
  await Promise.all(actions.map(action => action.done));
  const { files } = await fixture.read();
  for (const action of actions) {
    try { checkAction(action, files, prior); }
    catch (error) {
      if (!failures) throw error;
      failures.add(error.message);
    }
  }
}

async function scenario(kind, seed, t) {
  const pick = random(seed), count = kind === 'model' ? 1 + pick(3) : 2 + pick(2);
  const numIds = 1 + pick(3);
  const fixture = await fixtures(kind, count, seed, { locked: seed % 2 !== 0 });
  const { pages, schedule, shared } = fixture;
  const ids = [], actions = [], failures = new Set();
  const lateStorage = kind === 'kept' && seed % 3 === 0;
  t.after(() => fixture.stop());
  const run = async () => {
    for (const page of pages) await page.open(fixture.hostFor(page), schedule);
    // Introduce each ID with an actual imported skin, through alternating pages.
    for (let slot = 0; slot < numIds; slot++) {
      const action = await pages[slot % count].begin({ kind: 'add', slot, index: slot, name: `Companion ${slot}` });
      await finish(fixture, [action], { held: true });
      assert.ok(action.result?.id && !action.result.unsaved, 'the first import is kept');
      actions.push(action);
      ids.push(action.result.id);
    }
    const prior = (await fixture.read()).files.slice();
    const kinds = ['rename', 'eyes', 'picture', 'remove', 'restore', 'screen', 'screen'];
    for (let wave = 0; wave < 8; wave++) {
      const batch = [];
      shared.full = kind === 'kept' && seed % 4 === 0 && wave === 1;
      const slot = pick(ids.length);
      for (const page of pages) {
        const target = pick(3) === 0 ? pick(ids.length) : slot;
        batch.push(await page.begin({ kind: kinds[pick(kinds.length)], id: ids[target], slot: target,
          index: pick(pictures.length), name: `Name ${wave}-${page.index}`, on: pick(2) === 0 }));
      }
      await finish(fixture, batch, { storage: !lateStorage }, failures, prior);
      actions.push(...batch);
      prior.push(...batch.flatMap(action => action.calls.filter(call => call.value?.text).map(call => call.value)));
    }
    shared.full = false;
    await schedule.drain({ held: true });
    const latest = checkHistory(fixture, actions);
    const kept = await fixture.read();
    assert.deepEqual(kept.files.slice().sort((a, b) => a.rev - b.rev),
      liveEntries(latest.values()).sort((a, b) => a.rev - b.rev), 'the newest committed bytes are still kept');
    try { await agree(fixture, ids); }
    catch (error) { failures.add(error.message); }
    if (failures.size) assert.fail([...failures].join('\n'));
  };
  let deadline;
  try {
    await Promise.race([run(), new Promise((_, reject) => {
      deadline = setTimeout(() => reject(new Error('page operation did not settle')), 10_000);
    })]);
  } catch (error) {
    throw new Error(`${kind} seed ${seed}\n${schedule.trace.join('\n')}`, { cause: error });
  } finally {
    clearTimeout(deadline);
  }
}

async function add(fixture, page = fixture.pages[0]) {
  const action = await page.begin({ kind: 'add', index: 0, name: 'First companion' });
  await finish(fixture, [action], { held: true });
  assert.ok(action.result?.id && !action.result.unsaved, 'import was kept');
  return action.result.id;
}

function renamed(text, name) {
  const file = JSON.parse(text);
  file.design.name = name;
  return JSON.stringify(file);
}

async function startupOrder(t) {
  const fixture = await fixtures('model', 2, 31);
  t.after(() => fixture.stop());
  const { pages: [writer, reader], model, schedule } = fixture;
  await writer.open(fixture.hostFor(writer), schedule);
  const id = await add(fixture, writer);
  const old = model.entries.get(id);
  model.apply('remove', id, null, old.rev);
  await schedule.drain({ held: true });
  await reader.open(fixture.hostFor(reader), schedule, { observer: true, postponeList: true });
  await reader.call('event', old);
  await schedule.drain({ held: true });
  await reader.call('ready');
  await reader.call('event', old);
  assert.deepEqual((await reader.call('view', [id])).files, [], 'an omitted ID stays deleted across the list floor');

  const undo = model.apply('restore', id, null, model.entries.get(id).rev);
  const latest = model.apply('save', id, renamed(undo.text, 'New after Undo'), undo.rev);
  await reader.call('event', latest);
  await reader.call('event', undo);
  await reader.call('event', old);
  await schedule.drain({ held: true });
  await agree(fixture, [id]);
}

async function storageConflict(t, locked) {
  const fixture = await fixtures('kept', 2, 53, { locked });
  t.after(() => fixture.stop());
  const { pages: [first, second], shared, schedule } = fixture;
  for (const page of fixture.pages) await page.open(fixture.hostFor(page), schedule);
  const id = await add(fixture, first);
  const original = (await fixture.read()).files[0];
  const outcomes = await Promise.allSettled([
    first.host.save(id, renamed(original.text, 'First edit'), original.rev),
    second.host.save(id, renamed(original.text, 'Second edit'), original.rev),
  ]);
  const winners = outcomes.filter(outcome => outcome.status === 'fulfilled');
  const losers = outcomes.filter(outcome => outcome.status === 'rejected');
  assert.equal(winners.length, 1, 'one compare-and-save can win on the shared base');
  assert.equal(losers.length, 1);
  assert.equal(losers[0].reason.code, 'changed');
  assert.deepEqual(losers[0].reason.now, winners[0].value);
  shared.full = true;
  const action = await first.begin({ kind: 'rename', id, name: 'While full' });
  await finish(fixture, [action], { held: true });
  assert.ok(action.result.refused || action.result.unsaved, 'quota failure is visible to the person');
  assert.deepEqual((await fixture.read()).files, [winners[0].value], 'a full store keeps the prior bytes');
  shared.full = false;
  await agree(fixture, [id]);
}

async function externalStorage(t, corrupt) {
  const fixture = await fixtures('kept', 3, 73);
  t.after(() => fixture.stop());
  const { pages: [writer, other, observer], shared, schedule } = fixture;
  for (const page of fixture.pages) await page.open(fixture.hostFor(page), schedule, { observer: page === observer });
  const before = new Map(shared.values);
  const id = await add(fixture, writer);
  const original = await fixture.read();
  const outsider = shared.tab();
  const written = [...shared.values].filter(([key, text]) => before.get(key) !== text);
  assert.ok(written.length, 'the import wrote a storage entry');
  if (corrupt) {
    for (const [key] of written) outsider.storage.setItem(key, '{ broken');
    await schedule.drain({ held: true });
    const broken = (await fixture.read()).files.find(file => file.id === id);
    assert.ok(broken.rev > original.rev, 'observed damage has a fresh revision');
    assert.equal(broken.text, '{ broken', 'the damaged companion bytes can still be recovered');
    // Who had it open goes on showing it, and says what is wrong; who comes now can't show it.
    const problems = [{ id, problem: 'damaged' }], shown = expectedViews(original.files);
    for (const page of fixture.pages) {
      const { files, problems: named } = await page.call('view', [id]);
      assert.deepEqual([files, named], [shown, problems], `page ${page.index} names the damage and keeps the companion`);
    }
    await other.close();
    await other.open(fixture.hostFor(other), schedule, { observer: true });
    const late = await other.call('view', [id]);
    assert.deepEqual([late.files, late.problems], [[], problems], 'a page opened now');
    // The next change makes its file whole again, also one that asks for what is shown already.
    for (const input of [{ kind: 'picture', index: 0 }, { kind: 'rename', name: 'Whole again' }]) {
      for (const [key] of written) outsider.storage.setItem(key, '{ broken');
      await schedule.drain({ held: true });
      const change = await writer.begin({ ...input, id });
      await finish(fixture, [change], { held: true });
      assert.equal(change.result.id, id);
      await agree(fixture, [id]);
      for (const page of fixture.pages) assert.deepEqual((await page.call('view', [id])).problems, [], `page ${page.index} has nothing to name any more`);
    }
    assert.equal(readMade((await fixture.read()).files[0].text).design.name, 'Whole again');
    return;
  }
  outsider.storage.clear();
  await schedule.drain({ held: true });
  assert.deepEqual((await fixture.read()).files, []);
  await agree(fixture, [id]);
  const fresh = await add(fixture, writer);
  const after = await fixture.read();
  assert.ok(after.files[0].rev > original.rev, 'a new file after clear still has a revision within the pages’ lifetime');
  await agree(fixture, [id, fresh]);
}

async function crossedSave(t, kind) {
  const fixture = await fixtures(kind, 2, 101);
  t.after(() => fixture.stop());
  const { pages: [first, second], schedule, model } = fixture;
  for (const page of fixture.pages) await page.open(fixture.hostFor(page), schedule);
  const id = await add(fixture);
  const event = async (page, change) => {
    if (kind === 'desktop') await page.host.hear({ type: 'madeSaved', ...change });
    else await page.call('event', change);
    await page.call('view', [id]);
  };
  const old = await first.begin({ kind: 'rename', id, name: 'Kept name' });
  await event(second, model.entries.get(id));
  const newer = await second.begin({ kind: 'picture', id, index: 1 });
  const kept = model.entries.get(id);
  await event(first, kept);
  await finish(fixture, [old, newer], { held: true });
  const { design, source } = readMade(kept.text, { id, source: true });
  assert.equal(design.name, 'Kept name');
  assert.equal(source.skin, pictureText[1]);
  await agree(fixture, [id], { screen: false });
}

async function retryOnce(t) {
  const fixture = await fixtures('model', 2, 107);
  t.after(() => fixture.stop());
  const { pages: [writer, other], model, schedule } = fixture;
  for (const page of fixture.pages) await page.open(fixture.hostFor(page), schedule);
  const id = await add(fixture);
  const original = model.entries.get(id);
  const first = await other.host.save(id, renamed(original.text, 'First winner'), original.rev);
  const attempted = await writer.begin({ kind: 'rename', id, name: 'Stale rename' });
  const latest = await other.host.save(id, renamed(original.text, 'Second winner'), first.rev);
  await schedule.drain({ match: label => label.startsWith('answer') });
  await attempted.done;
  assert.deepEqual(attempted.calls.map(call => [call.args[2], call.error?.code]),
    [[original.rev, 'changed'], [first.rev, 'changed']], 'rebase once on the refusal that was received');
  assert.equal(attempted.result?.refused?.code, 'changed');
  assert.match(attempted.result.refused.text, /\S/);
  assert.deepEqual(model.entries.get(id), latest);
  await schedule.drain({ held: true });
  await agree(fixture, [id]);
}

// Two people (or one, in two windows) delete the same one before either page hears of the other.
async function duplicateDelete(t, kind) {
  const fixture = await fixtures(kind, 2, 113);
  t.after(() => fixture.stop());
  const { pages: [first, second], schedule } = fixture;
  for (const page of fixture.pages) await page.open(fixture.hostFor(page), schedule);
  const id = await add(fixture);
  const deletes = [await first.begin({ kind: 'remove', id }), await second.begin({ kind: 'remove', id })];
  await finish(fixture, deletes, { held: true });
  await agree(fixture, [id]);
  assert.equal(deletes[1].calls.find(call => call.name === 'remove').error?.code, 'changed');
  const { rev } = deletes[0].calls.find(call => call.name === 'remove').value;
  assert.deepEqual(deletes.map(({ result }) => result), [{ id, rev }, { id, rev }], 'it is gone, as both wanted');
  // Undo in the slower page: it comes back, or the page says that it is gone. A browser's tab only brings back what it deleted.
  const undo = await second.begin({ kind: 'restore', id });
  await finish(fixture, [undo], { held: true });
  await agree(fixture, [id]);
  if (kind === 'model') assert.equal(undo.result.id, id);
  else {
    assert.equal(undo.result.refused?.code, 'gone');
    assert.deepEqual((await fixture.read()).files, []);
    const back = await first.begin({ kind: 'restore', id });
    await finish(fixture, [back], { held: true });
    assert.equal(back.result.id, id);
  }
  assert.equal((await fixture.read()).files.length, 1);
  await agree(fixture, [id]);
}

async function desktopCastBeforeFile(t) {
  const fixture = await fixtures('desktop', 2, 131);
  t.after(() => fixture.stop());
  const { pages: [first, second], model, schedule } = fixture;
  for (const page of fixture.pages) await page.open(fixture.hostFor(page), schedule);
  const imported = await first.begin({ kind: 'add', index: 0, name: 'Late file' });
  await schedule.drain({ held: true, match: label => !label.includes('madeSaved') });
  const { id } = [...model.entries.values()][0];
  assert.ok(model.screen.has(id), 'the native cast includes the imported companion');
  assert.deepEqual((await second.call('view', [id])).files, [], 'cast arrived while the file event was in flight');
  await finish(fixture, [imported], { held: true });
  await agree(fixture, [id]);
}

async function desktopRestart(t) {
  const fixture = await fixtures('desktop', 2, 97);
  t.after(() => fixture.stop());
  const { pages: [first, second], schedule, model, desktops } = fixture;
  await first.open(fixture.hostFor(first), schedule);
  const id = await add(fixture, first);
  for (const name of ['First edit', 'Last before restart']) {
    await finish(fixture, [await first.begin({ kind: 'rename', id, name })], { held: true });
  }
  const previous = model.entries.get(id).rev;
  await first.close();
  desktops.clear();
  model.restart();
  await second.open(fixture.hostFor(second), schedule);
  // The host applies the starting cast after the saved designs are ready.
  await second.call('screen', [...model.screen]);
  await finish(fixture, [await second.begin({ kind: 'rename', id, name: 'After restart' })], { held: true });
  const latest = model.entries.get(id);
  assert.ok(latest.rev < previous, 'the new process used a lower revision');
  assert.equal(readMade(latest.text).design.name, 'After restart');
  await agree({ ...fixture, pages: [second] }, [id]);
}

if (workerData === 'made-page') {
  await runPage();
} else {
  // Ends by itself when what started it is gone (a run that was stopped): nothing would ever read its results.
  setInterval(() => { if (process.ppid === 1) process.exit(1); }, 2000).unref();
  if (!process.env.MADE_SEED) {
    if (!hostFilter || hostFilter === 'model') {
      test('startup list and tombstone survive duplicated old events', { timeout: 20_000 }, startupOrder);
      test('an old save answer cannot replace a newer file event', { timeout: 20_000 }, t => crossedSave(t, 'model'));
      test('a second stale-save refusal reaches the person after one retry', { timeout: 20_000 }, retryOnce);
      test('the second of two deletes is done too, and its Undo ends well', { timeout: 20_000 }, t => duplicateDelete(t, 'model'));
    }
    if (!hostFilter || hostFilter === 'kept') {
      test('storage conflict and quota with exclusive locks', { timeout: 20_000 }, t => storageConflict(t, true));
      test('storage conflict and quota without locks', { timeout: 20_000 }, t => storageConflict(t, false));
      test('the second of two deletes is done too, and its Undo ends well: two tabs', { timeout: 20_000 }, t => duplicateDelete(t, 'kept'));
      test('external storage damage is named, and the next change repairs it', { timeout: 20_000 }, t => externalStorage(t, true));
      test('clear reaches existing tabs and new revisions still win', { timeout: 20_000 }, t => externalStorage(t, false));
      test('an Undo that another tab was faster with is done too', { timeout: 20_000 }, t => scenario('kept', 1582, t));
    }
    if (!hostFilter || hostFilter === 'desktop') {
      test('an old desktop save answer cannot replace a newer file event', { timeout: 20_000 }, t => crossedSave(t, 'desktop'));
      test('a desktop window follows cast when the file event comes later', { timeout: 20_000 }, desktopCastBeforeFile);
      test('a new desktop process starts a fresh revision order', { timeout: 20_000 }, desktopRestart);
      test('an edit that another window was faster with is done too', { timeout: 20_000 }, t => scenario('desktop', 4898, t));
    }
  }
  for (const kind of ['model', 'kept', 'desktop']) {
    if (hostFilter && hostFilter !== kind) continue;
    test(`${kind}: pages converge over seeded edits and crossed deliveries`, async t => {
      // Record each seed independently so a failing seed does not hide the rest of the batch.
      for (const seed of seeds) await t.test(`seed ${seed}`, { timeout: 20_000 }, seedTest => scenario(kind, seed, seedTest));
    });
  }
}
