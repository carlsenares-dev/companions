// Whose click opens the settings, tried from outside: what was chosen for one companion counts first, then what was chosen
// for all, then the companions of the first start. A menu gets that from store.opensFor, with a way to have all of it at once
// and to put it back. The long orders are made with fixed numbers and compared with the few lines of the rule itself
// (`rules`, below).   node --test desktop/tests/click-opens.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLICK_OPENS, CLICK_RULE, createStore } from '../app/store.js';

const START = ['bit'], settle = () => new Promise(done => setTimeout(done, 0));

// One page of the app with these values, and who is there. `sent` is what it had the app save, `disk` what the app has by then.
function open({ values = {}, there = ['bit', 'clippy', 'zeus'], start = START } = {}) {
  const sent = [], disk = { ...values }, here = new Set(there);
  const store = createStore({ values: { ...values }, clickOpensByDefault: start, send: async (key, value) => { sent.push([key, value]); disk[key] = value; } });
  return { store, sent, disk, here, opens: store.opensFor(id => here.has(id)) };
}
const says = ({ opens, here }) => Object.fromEntries([...here].sort().map(id => [id, opens.of(id)]));
const own = id => CLICK_OPENS + id;

// ---------- the rule ----------
test('without any choice only the companions of the first start open it', () => {
  const page = open();
  assert.deepEqual(says(page), { bit: true, clippy: false, zeus: false });
  assert.deepEqual(page.opens.saved(), { rule: '', own: {} });
  assert.deepEqual(says(open({ start: [] })), { bit: false, clippy: false, zeus: false });
});

test('an own choice counts first, then the one for all, then the first start', () => {
  for (const [rule, others] of [['all', true], ['none', false]]) {
    const page = open({ values: { [CLICK_RULE]: rule, [own('clippy')]: 'true', [own('zeus')]: 'false' } });
    assert.deepEqual(says(page), { bit: others, clippy: true, zeus: false }, rule);
    page.here.add('late');
    assert.equal(page.opens.of('late'), others, `${rule}: also for one that comes later`);
  }
});

test('what is asked with the menu and what a click does are the same', () => {
  const page = open({ values: { [CLICK_RULE]: 'none', [own('zeus')]: 'true' } });
  const same = why => { for (const id of page.here) assert.equal(page.store.opensSettings(id), page.opens.of(id), `${why}: ${id}`); };
  same('at the start');
  page.opens.all(true);
  page.opens.set('bit', false);
  same('after two choices');
  page.store.setOpensSettings('clippy', false);
  same("switched on the companion's own page");
});

test("settings saved before there was a choice for all count as they did", () => {
  const page = open({ values: { [own('bit')]: 'false', [own('zeus')]: 'true', activity: 'calm', 'desktop.size': '4' } });
  assert.deepEqual(says(page), { bit: false, clippy: false, zeus: true });
  assert.deepEqual(page.opens.saved(), { rule: '', own: { bit: false, zeus: true } });
  assert.deepEqual(page.sent, [], 'and reading them saves nothing');
});

// ---------- one of them, and all ----------
test('a switch that says what holds for all keeps nothing of its own', async () => {
  for (const on of [true, false]) {
    const page = open();
    page.opens.all(on);
    page.opens.set('clippy', !on);
    assert.deepEqual(page.opens.saved().own, { clippy: !on });
    page.opens.set('clippy', on);
    page.opens.set('zeus', on);
    assert.deepEqual(page.opens.saved(), { rule: on ? 'all' : 'none', own: {} });
    await settle();
    assert.equal(page.disk[own('clippy')], '', 'no choice any more, for the app too');
    page.opens.all(!on);
    assert.equal(page.opens.of('clippy'), !on, 'so it follows the next one');
  }
});

test('all on and all off empty the own choices, and write no key for anybody who had none', async () => {
  const page = open({ values: { [own('bit')]: 'false', [own('zeus')]: 'true' }, there: ['bit', 'clippy', 'zeus', 'tux', 'foldi'] });
  page.opens.all(true);
  assert.deepEqual([page.opens.saved(), Object.values(says(page))], [{ rule: 'all', own: {} }, Array(5).fill(true)]);
  await settle();
  assert.deepEqual(Object.fromEntries(page.sent), { [CLICK_RULE]: 'all', [own('bit')]: '', [own('zeus')]: '' });
  page.sent.length = 0;
  page.opens.all(false);
  assert.deepEqual([page.opens.saved(), Object.values(says(page))], [{ rule: 'none', own: {} }, Array(5).fill(false)]);
  await settle();
  assert.deepEqual(page.sent, [[CLICK_RULE, 'none']]);
});

test('the same thing chosen twice is the same, and nothing more to save', async () => {
  const page = open();
  for (const choose of [() => page.opens.set('clippy', true), () => page.opens.all(true), () => page.opens.set('bit', false), () => page.opens.all(false), () => page.opens.set('zeus', true)]) {
    choose();
    const once = JSON.stringify(page.opens.saved());
    await settle();
    const { length } = page.sent;
    choose();
    await settle();
    assert.equal(JSON.stringify(page.opens.saved()), once);
    assert.equal(page.sent.length, length);
  }
});

test('the same choices in another order are saved as the same', () => {
  const one = open({ there: ['a', 'b', 'c', 'zeus'] }), other = open({ there: ['zeus', 'c', 'b', 'a'] });
  for (const id of ['zeus', 'a', 'c', 'b']) one.opens.set(id, true);
  for (const id of ['b', 'c', 'a', 'zeus']) other.opens.set(id, true);
  assert.equal(JSON.stringify(one.opens.saved()), JSON.stringify(other.opens.saved()));
});

test('what was, is plain data: a copy of it puts everything back, and a later choice changes nothing in it', async () => {
  const page = open({ values: { [own('bit')]: 'false', [own('zeus')]: 'true' } });
  const before = page.opens.saved(), text = JSON.stringify(before);
  page.opens.all(true);
  page.opens.set('clippy', false);
  const between = JSON.stringify(page.opens.saved());
  assert.equal(JSON.stringify(before), text, 'what was asked for earlier stays as it was');
  page.opens.restore(JSON.parse(text));
  assert.equal(JSON.stringify(page.opens.saved()), text);
  assert.deepEqual(says(page), { bit: false, clippy: false, zeus: true });
  page.opens.restore(JSON.parse(between));
  assert.equal(JSON.stringify(page.opens.saved()), between, 'and forward again');
  await settle();
  assert.equal(JSON.stringify(open({ values: page.disk }).opens.saved()), between, 'as after a restart');
});

// ---------- companions that are gone or come back ----------
test('one that is gone is in nothing that was asked for, and is written nothing', async () => {
  const page = open({ values: { [own('clippy')]: 'true', [own('zeus')]: 'true' } }), before = page.opens.saved();
  page.here.delete('clippy');
  assert.deepEqual(page.opens.saved(), { rule: '', own: { zeus: true } });
  page.opens.all(false);
  await settle();
  page.sent.length = 0;
  page.opens.restore(before);
  await settle();
  assert.deepEqual(page.sent.filter(([key]) => key === own('clippy')), []);
  assert.deepEqual(page.opens.saved(), { rule: '', own: { zeus: true } }, 'the others are back');
});

test('going back leaves alone what was chosen for one that is gone', async () => {
  const page = open({ values: { [own('clippy')]: 'true' } });
  page.here.delete('clippy');
  const before = page.opens.saved();
  page.opens.set('zeus', true);
  page.opens.restore(before);
  await settle();
  assert.deepEqual(page.sent.filter(([key]) => key === own('clippy')), []);
  page.here.add('clippy');
  assert.equal(page.opens.of('clippy'), true, 'it is back, and opens them as before');
});

test('one that was gone while all were switched follows that when it comes back', () => {
  const page = open({ values: { [own('clippy')]: 'false' } });
  page.here.delete('clippy');
  page.opens.all(true);
  page.here.add('clippy');
  assert.deepEqual([page.opens.of('clippy'), page.opens.saved()], [true, { rule: 'all', own: {} }]);
});

// ---------- damaged values, odd names ----------
const LONG = 'true'.repeat(5000);
const ODD = [1, 0, null, undefined, 'yes', 'no', '1', 'True', 'TRUE', ' true', 'null', '"true"', '{}', LONG];

// (Words that are neither yes nor no count as off, as they did before there was a choice for all.)
test('a damaged choice of one never reads as on, and one more choice mends it', async () => {
  for (const value of ODD) for (const rule of ['', 'all', 'none']) {
    const page = open({ values: { [CLICK_RULE]: rule, [own('clippy')]: value } }), what = `${rule || 'nothing'} for all, ${String(value).slice(0, 12)}`;
    const is = page.opens.of('clippy'), { own: theirs, ...rest } = page.opens.saved();
    assert.equal(is, value ? false : rule === 'all', what);
    assert.equal(page.store.opensSettings('clippy'), is, what);
    assert.deepEqual([rest, theirs], [{ rule }, value ? { clippy: false } : {}], `${what}: said in words that can be put back`);
    page.opens.set('clippy', true);
    assert.equal(page.opens.of('clippy'), true, what);
    page.opens.set('clippy', false);
    page.opens.all(true);
    assert.deepEqual([page.opens.of('clippy'), page.opens.saved()], [true, { rule: 'all', own: {} }], what);
    await settle();
    assert.equal(open({ values: page.disk }).opens.of('clippy'), true, `${what}: after a restart`);
  }
});

test('a damaged choice for all is none', () => {
  for (const value of [...ODD, 'true', 'false', 'ALL', 'All', 'all ', 'none,all', '["all"]', 'all'.repeat(5000)]) {
    const page = open({ values: { [CLICK_RULE]: value, [own('zeus')]: 'true' } }), what = String(value).slice(0, 12);
    assert.deepEqual(says(page), { bit: true, clippy: false, zeus: true }, what);
    assert.deepEqual(page.opens.saved(), { rule: '', own: { zeus: true } }, what);
    page.opens.all(false);
    assert.deepEqual(says(page), { bit: false, clippy: false, zeus: false }, `${what}: a choice made now counts`);
  }
});

const NAMES = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'all', 'none', 'own', 'rule', 'a.b', 'x'.repeat(5000)];
test('a companion may be called anything: each has a choice of its own, and it comes back with the rest', () => {
  for (const id of NAMES) {
    const page = open({ there: ['bit', id] }), what = id.slice(0, 20);
    assert.equal(page.opens.of(id), false, `${what}: nobody chose anything`);
    assert.equal(JSON.stringify(page.opens.saved()), '{"rule":"","own":{}}', what);
    page.opens.set(id, true);
    assert.deepEqual([page.opens.of(id), page.opens.of('bit')], [true, true], what);
    page.opens.set('bit', false);
    const text = JSON.stringify(page.opens.saved());
    assert.deepEqual(Object.entries(JSON.parse(text).own).sort(), [['bit', false], [id, true]].sort(), what);
    page.opens.all(false);
    assert.deepEqual([page.opens.of(id), page.opens.of('bit')], [false, false], what);
    page.opens.restore(JSON.parse(text));
    assert.deepEqual([page.opens.of(id), page.opens.of('bit'), JSON.stringify(page.opens.saved())], [true, false, text], what);
  }
  assert.equal({}.true, undefined, 'and nothing else has changed by it');
});

// ---------- any order ----------
// The rule in a few lines: what is chosen for all, and what for one. Whoever is gone keeps what was chosen until all are switched.
function rules(there) {
  let rule = '', own = new Map();
  const here = new Set(there);
  return {
    here, hasGone: () => [...own.keys()].some(id => !here.has(id)),
    of: id => own.get(id) ?? (rule ? rule === 'all' : START.includes(id)),
    set(id, on) { if (rule && on === (rule === 'all')) own.delete(id); else own.set(id, on); },
    all(on) { rule = on ? 'all' : 'none'; own = new Map(); },
    saved: () => JSON.stringify({ rule, own: Object.fromEntries([...own].filter(([id]) => here.has(id)).sort(([a], [b]) => (a < b ? -1 : 1))) }),
    restore(text) {
      const was = JSON.parse(text), theirs = new Map(Object.entries(was.own));
      rule = was.rule;
      for (const id of here) if (theirs.has(id)) own.set(id, theirs.get(id)); else own.delete(id);
    },
    // Written by another page: one value as it is.
    write(id, value) { if (id === null) rule = value; else if (value === '') own.delete(id); else own.set(id, value === 'true'); },
  };
}
// Numbers from 0 to below 1, the same ones each time.
const chance = seed => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

test('any order of choices, of going back and forward, and of companions that go and come: as the rule says, on every page and after a restart', async () => {
  const IDS = ['bit', 'clippy', 'zeus', 'all', '__proto__', 'constructor', 'my-000000000001'];
  for (let seed = 1; seed <= 60; seed++) {
    const next = chance(seed), one = list => list[Math.floor(next() * list.length)];
    const page = open({ there: IDS }), rule = rules(IDS), other = open({ there: IDS }), kept = [], did = [];
    let told = 0;
    // The other page hears what was saved, in that order.
    const tell = async () => { await settle(); for (const [name, value] of page.sent.slice(told)) other.store.apply(name, value); told = page.sent.length; };
    for (let step = 0; step < 40; step++) {
      const at = next(), id = one(IDS), on = next() < 0.5;
      if (at < 0.42) { did.push(`set ${id} ${on}`); if (page.here.has(id)) { page.opens.set(id, on); rule.set(id, on); } }
      else if (at < 0.5) { did.push(`all ${on}`); page.opens.all(on); rule.all(on); }
      else if (at < 0.62) { did.push('keep'); kept.push({ text: JSON.stringify(page.opens.saved()), here: [...page.here] }); }
      else if (at < 0.78 && kept.length) {
        // (Not for whoever wasn't there when it was asked for: what counts for that one then is nobody's to say. And not while one is
        // gone that has a choice: a test of its own, above.)
        const back = one(kept);
        if ([...page.here].some(who => !back.here.includes(who)) || rule.hasGone()) continue;
        did.push(`back to ${back.text}`);
        page.opens.restore(JSON.parse(back.text)); rule.restore(back.text);
      } else if (at < 0.88) { did.push(`${id} goes or comes`); for (const { here } of [page, rule, other]) if (!here.delete(id)) here.add(id); }
      else {
        const [who, value] = next() < 0.3 ? [null, one(['all', 'none', ''])] : [id, one(['true', 'false', ''])];
        await tell();                                           // (what was chosen here is with the app before another page writes)
        did.push(`another page: ${who ?? 'all'} = ${value}`);
        const name = who === null ? CLICK_RULE : own(who);
        page.store.apply(name, value); other.store.apply(name, value); page.disk[name] = value; rule.write(who, value);
      }
      const why = `order ${seed}: ${did.slice(-6).join(', ')}`;
      assert.equal(JSON.stringify(page.opens.saved()), rule.saved(), why);
      for (const who of page.here) assert.equal(page.opens.of(who), rule.of(who), `${why}: ${who}`);
      if (step % 4 === 3 || at >= 0.88) {
        await tell();
        for (const who of page.here) assert.equal(other.store.opensSettings(who), rule.of(who), `${why}: ${who}, on another page`);
      }
    }
    await settle();
    assert.equal(JSON.stringify(open({ values: page.disk, there: [...page.here] }).opens.saved()), rule.saved(), `order ${seed}: after a restart`);
  }
});
