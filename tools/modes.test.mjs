import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { can, canByDefault } from '../engine/catalog.js';
import { modeOf, order, setMode } from '../engine/modes.js';
import { ACTIVITY, activityOf, directorPace, gatherings, pace } from '../engine/activity.js';

afterEach(() => {
  setMode(null);
  pace.activity = pace.gatherings = 'normal';
});

test('screen opt-in, overrides and the strictest participant', () => {
  const one = { mode: 'ambient' }, two = { mode: 'wild' };
  for (const bad of [null, '', 'constructor', 'normal', ['wild']]) {
    setMode(bad);
    assert.equal(modeOf(one), null);
    assert.equal(activityOf(one), ACTIVITY.normal);
  }
  setMode('relaxed');
  assert.equal(modeOf({ mode: 'bad' }), 'relaxed');
  assert.equal(modeOf(two), 'wild');
  assert.equal(strictest([two]), 'wild');
  assert.equal(strictest([two], true), 'relaxed');
  assert.equal(strictest([one, two]), 'ambient');
});

test('from five on, sleepers count and those at home do not', () => {
  const people = [{}, {}, {}, {}, { sleeping: true }, { atHome: true }];
  for (const mode of order) {
    const { much } = row(mode);
    setMode(mode, people);
    const factor = ['ambient', 'relaxed'].includes(mode) ? 5 / 4 : 1;
    const { rest, own, fidget } = activityOf(people[0]);
    assert.deepEqual([rest, fidget, own], [much.rest * factor, much.fidget, much.own / factor]);
    people[0].atHome = true;
    assert.equal(activityOf(people[1]), much);
    people[0].atHome = false;
  }
});

test('the friends clock is separate from the director and respects never', () => {
  pace.activity = 'calm';
  pace.gatherings = 'rarely';
  assert.equal(gatherings().wait, 16);
  setMode('wild');
  assert.equal(gatherings().wait, .5);
  assert.equal(directorPace().wait, 8, 'the level saved before counts for nothing with a mode');
  pace.gatherings = 'never';
  assert.equal(gatherings().wait, Infinity);
});

import { forAll } from '../engine/activity.js';
import { registerAbilities } from '../engine/abilities.js';
import { useClock } from '../engine/clock.js';
import { admit, close, cut, doing, during, handOn, may, open, refusal, why } from '../engine/records.js';

const make = mode => ({ mode, design: { moves: { idle: ['wave', 'visit', 'pair', 'song'] } }, gen: 1 });
const token = me => ({ me, n: me.gen });
registerAbilities({
  wave: { size: 'small', idle() {} }, visit: { size: ['small', 'medium'], idle() {} },
  pair: { size: [null, 'medium'], idle() {} }, song: { size: 'big', idle() {} },
  weatherMove: { size: 'big', snowSize: 'small' }, mouse: { pointer: { size: 'medium' } },
});
afterEach(() => { forAll.events = {}; useClock(null); });

test('mode defaults leave explicit switches and stored defaults alone', () => {
  const a = make(), ids = ['pointer', 'party.host', 'fight.evil'];
  for (const id of ids) assert.equal(can(a, id), false);
  setMode('wild', [a]);
  for (const id of ids) {
    assert.equal(canByDefault(a.design, id), false);
    assert.ok(can(a, id) && why(a, id));
  }
  setMode('relaxed', [a]);
  assert.equal(refusal(a, 'party.host'), 'mode');
  forAll.events = { parties: false };
  assert.equal(refusal(a, 'party.host'), 'all');
  a.does = { 'party.host': false };
  assert.equal(refusal(a, 'party.host'), 'one');
  a.design.does = { pointer: false };
  assert.equal(can(a, 'pointer'), false);
  setMode(null);
  assert.equal(can(a, 'fight.evil'), false);
});

test('reasons are ordered, pure and independent of the medium roll', t => {
  const a = make();
  setMode('ambient', [a]);
  t.mock.method(Math, 'random', () => assert.fail('random admission'));
  a.activity = 'still';
  a.does = { pests: false };
  forAll.events = { bugs: false };
  assert.equal(refusal(a, 'bug'), 'still');
  assert.ok(why(a, { id: 'song', asked: true }));
  assert.ok(why(a, 'fall'));
  delete a.activity;
  assert.equal(refusal(a, 'glitch'), 'one');
  delete a.does;
  assert.equal(refusal(a, 'bug'), 'all');
  forAll.events = {};
  assert.equal(refusal(a, 'bug'), 'mode');
  assert.equal(refusal(a, 'unknown'), 'mode');
  for (let i = 0; i < 10; i++) assert.ok(why(a, 'wave'));
  assert.equal(doing(a), null);
});

test('one switch for snow, separate sizes for snow, idle and pointer', () => {
  const a = make();
  a.design.moves.pointer = 'mouse';
  a.does = { pointer: true };
  setMode('ambient', [a]);
  assert.ok(why(a, { id: 'weatherMove', snow: true }));
  assert.equal(refusal(a, 'weatherMove'), 'mode');
  assert.equal(refusal(a, 'pointer'), 'mode');
  setMode('relaxed', [a]);
  assert.equal(admit(a, 'pointer').size, 'medium');
  a.does.weather = false;
  for (const id of ['up', 'snowball', 'snowFight', 'snowman', 'flake', 'stack', 'company', 'offer', 'throw', 'tease'])
    assert.equal(refusal(a, { id, snow: true }), 'one');
});

test('one owner, raised by a child, kept through recruitment and released on a cut', () => {
  const a = make(), b = make(), c = make();
  setMode('relaxed', [a, b, c]);
  const g = token(a), owner = open([g], admit(a, 'visit'));
  assert.ok(why(c, 'pair'));
  assert.equal(admit(a, 'visit', [b]).size, 'medium');
  assert.equal(owner.size, 'small');
  assert.equal(admit(a, 'visit', [b, c]), null);
  b.mode = 'ambient';
  assert.equal(admit(a, 'visit', [b]), null);
  b.mode = null;
  const yes = admit(a, 'visit', [b]);
  handOn([a, b], yes);
  assert.equal(owner.size, 'medium');
  a.gen++; b.gen++;
  open([token(a), token(b)], yes, owner);
  assert.equal(doing(b), owner);
  assert.equal(refusal(c, 'pair'), 'turn');
  assert.ok(why(c, 'wave'));
  assert.equal(during(token(b), 'song', () => 1), undefined);
  cut(a);
  assert.equal(owner.turn.owner, null);
  assert.ok(why(c, 'pair'));
});

test('a partner finishing a walk releases the interrupted meeting’s turn', () => {
  const a = make(), b = make(), c = make();
  setMode('relaxed', [a, b, c]);
  b.idle = false;
  const group = open([token(a), token(b)], admit(a, 'visit', [b]));
  const trip = open([token(b)], admit(b, 'travel'));
  const step = open([token(b)], admit(b, 'look'));
  assert.equal(step.turn.owner, group);
  assert.equal(refusal(c, 'pair'), 'turn');
  cut(a);
  assert.equal(group.turn.owner, null);
  assert.equal(step.turn, undefined);
  assert.equal(trip.turn, undefined);
  assert.ok(why(c, 'pair'));
  close(step, token(b));
  assert.equal(doing(b), trip);
  close(trip, token(b));
  assert.equal(doing(b).id, 'stop');
  cut(b);
  assert.equal(doing(b), null);
});

test('requested actions count, a smaller action can start and cannot grow until the turn is free', () => {
  const a = make(), b = make();
  setMode('lively', [a, b]);
  const first = open([token(a)], admit(a, { id: 'song', asked: true }));
  const r = open([token(b)], admit(b, 'wave'));
  assert.equal(may(token(b), 'big'), false);
  assert.equal(r.size, 'small');
  assert.equal(during(token(b), 'song', () => 1), undefined);
  close(first, token(a));
  assert.equal(during(token(b), 'song', () => doing(b).turn.owner), r);
  assert.equal(r.size, 'big');
  assert.equal(refusal(a, 'song'), 'turn');
  assert.ok(may(token(b), 'big'));
  close(r, token(b));
  assert.ok(why(a, 'song'));
});

test('Ambient repeats start on commitment and last ten minutes across runs', () => {
  let now = 100;
  useClock({ now: () => now });
  const a = make(), b = make();
  setMode('ambient', [a, b]);
  const r = open([token(a)], admit(a, 'wave'));
  assert.equal(refusal(b, 'wave'), 'turn');
  cut(a);
  a.gen++;
  assert.equal(r.over, true);
  now += 599999;
  assert.ok(why(b, 'wave'));
  assert.equal(refusal(a, 'wave', [b]), 'mode');
  assert.ok(why(a, { id: 'wave', asked: true }));
  now++;
  assert.ok(why(a, 'wave', [b]));
});

test('events also ask the screen, including evil with Wild participants', () => {
  const a = make('wild'), b = make('wild');
  a.does = { 'party.host': true, 'fight.evil': true };
  setMode('relaxed', [a, b]);
  assert.ok(why(a, 'song'));
  assert.equal(refusal(a, 'party.host'), 'mode');
  assert.equal(refusal(a, 'fight.duel', [b]), 'mode');
  assert.ok(why(a, 'basketball.throw', [b]));
  setMode('lively', [a, b]);
  assert.ok(why(a, 'fight.duel', [b]));
  assert.equal(refusal(a, 'fight.evil'), 'mode');
  setMode('wild', [a, b]);
  assert.ok(why(a, 'fight.evil'));
});

import { losesRoll, row, strictest } from '../engine/mode-rules.js';

test('the website waits for the size rules and uses the existing screen', async () => {
  const source = readFileSync(new URL('../web/modes-later.js', import.meta.url), 'utf8')
    .replace("import { loadPart } from './designs.js';", `
      import * as rules from ${JSON.stringify(new URL('../engine/mode-rules.js', import.meta.url).href)};
      import * as records from ${JSON.stringify(new URL('../engine/records.js', import.meta.url).href)};
      export let loads = 0;
      const loadPart = async () => { loads++; return { ...rules, records }; };
    `)
    .replace(/from '([.][^']+)'/g, (_, file) => `from ${JSON.stringify(new URL(file, new URL('../web/', import.meta.url)).href)}`);
  const page = await import('data:text/javascript,' + encodeURIComponent(source));
  const a = make(), b = make('ambient');
  assert.equal(page.rhythm(a), null);
  assert.equal(page.losesRoll({}), false);
  assert.equal(page.loads, 0);
  setMode('wild', [a, b]);
  assert.equal(await page.loadModeRules(), true);
  assert.equal(page.loads, 1);
  assert.equal(page.rhythm(a), row('wild').much);
  assert.equal(page.modeWait(), row('wild').much.wait);
  assert.equal(page.losesRoll, losesRoll);
});

test('only a solo Relaxed medium draw rolls and the boundary is one quarter', t => {
  const a = make(), b = make();
  registerAbilities({ solo: { size: 'medium', idle() {} } });
  setMode('relaxed', [a, b]);
  const values = [.2499, .25];
  t.mock.method(Math, 'random', () => { assert.ok(values.length); return values.shift(); });
  assert.equal(losesRoll(admit(a, 'pair')), false);
  assert.equal(losesRoll(admit(a, 'visit', [b])), false);
  assert.equal(losesRoll(admit(a, 'up'), true), false);
  assert.equal(losesRoll(admit(a, 'wave')), false);
  assert.equal(losesRoll(admit(a, 'solo')), false);
  assert.equal(losesRoll(admit(a, 'solo')), true);
  assert.deepEqual(values, []);
});

test('a small move rolls once on its first permitted medium question', t => {
  const a = make(), g = token(a);
  setMode('relaxed', [a]);
  const values = [.25, .2499];
  t.mock.method(Math, 'random', () => { assert.ok(values.length); return values.shift(); });
  for (const allowed of [false, true]) {
    const r = open([g], admit(a, 'wave'));
    a.does = { wave: false };
    assert.equal(may(g, 'medium'), false);
    delete a.does;
    const what = { id: 'wave', size: 'medium', raise: true };
    assert.ok(why(a, what));
    assert.equal(refusal(a, what), null);
    assert.equal(may(g, 'medium'), allowed);
    assert.equal(may(g, 'medium'), allowed);
    assert.equal(r.size, allowed ? 'medium' : 'small');
    close(r, g);
  }
  assert.deepEqual(values, []);
});

test('no extra medium roll for a medium start, Show me, friends or full freedom', t => {
  const a = make(), b = make(), g = token(a);
  t.mock.method(Math, 'random', () => assert.fail('extra medium roll'));
  for (const mode of [null, 'lively', 'wild']) {
    setMode(mode, [a]);
    during(g, { id: 'wave', size: 'small' }, () => assert.ok(may(g, 'medium')));
  }
  setMode('relaxed', [a, b]);
  during(g, { id: 'wave', size: 'medium' }, () => assert.ok(may(g, 'medium')));
  during(g, { id: 'wave', asked: true }, () => assert.ok(may(g, 'medium')));
  during(g, 'wave', () => assert.ok(may(g, 'medium', [b])));
  const pair = open([g, token(b)], admit(a, 'wave', [b]));
  assert.ok(may(g, 'medium'));
  close(pair, g);
});

test('a medium question with a friend never uses the solo allowance', t => {
  const a = make(), b = make(), g = token(a);
  setMode('relaxed', [a, b]);
  t.mock.method(Math, 'random', () => assert.fail('rolled for a shared move'));
  function check(others) {
    const r = doing(a);
    assert.equal(r.size, 'small');
    assert.ok(may(g, 'medium', others));
    assert.equal(r.mediumAllowed, undefined);
  }
  during(g, 'wave', () => check([b]));
  const pair = open([g, token(b)], admit(a, { id: 'wave', turn: false }, [b]));
  check();
  close(pair, g);
  const meeting = open([g, token(b)], admit(a, 'wave', [b]));
  during(g, 'wave', () => check());
  close(meeting, g);
});

test('a late friend has to fit a move that has already grown', () => {
  const a = make(), b = make('relaxed'), c = make('ambient');
  setMode('lively', [a, b, c]);
  const g = token(a), r = open([g], admit(a, 'wave'));
  assert.ok(may(g, 'medium'));
  assert.equal(refusal(a, 'wave', [c]), 'mode');
  assert.equal(admit(a, 'wave', [b]).size, 'medium');
  assert.ok(may(g, 'big'));
  assert.equal(refusal(a, 'wave', [b]), 'mode');
  close(r, g);
});

test('a friend inside a meeting asks with the whole group and its own switch', () => {
  const a = make('relaxed'), b = make('wild');
  setMode('wild', [a, b]);
  const r = open([token(a), token(b)], admit(a, 'visit', [b]));
  assert.equal(refusal(b, 'song'), 'mode');
  b.does = { wave: false };
  assert.equal(refusal(b, 'wave'), 'one');
  assert.equal(may(token(b), 'big'), false);
  assert.equal(r.size, 'medium');
  close(r, token(a));
});
