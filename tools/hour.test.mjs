// The count of what happens in an hour (tools/hour.mjs): that listening changes nothing, that each thing is heard once and from its beginning to its end, and that the
// tables say what the lines hold.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { linesOf, sizeOf, tables } from './lib/hour-tables.mjs';
import { SIZES } from './lib/hour-sizes.mjs';
import { testDesign } from './skin/test-design.mjs';

const run = promisify(execFile), tool = fileURLToPath(new URL('hour.mjs', import.meta.url));
const ask = async (...args) => (await run(process.execPath, [tool, ...args], { maxBuffer: 1 << 28 })).stdout.trim();

// (Each in a process of its own: a page keeps the times of its last meetings. Long enough for things with a friend, a party and bugs.)
for (const [level, person, who, minutes] of [['lively', 'active', 'clawd,chrome,bit,ares', 12], ['normal', 'idle', 'clawd,bit,cat', 6], ['background', 'active', 'dog,recycle-bin,skin-knight,skin-gardener', 12]]) {
  test(`an hour goes the same way with and without listening, frame by frame and random number by random number: ${level}, ${person}`, async () => {
    const how = ['--level', level, '--person', person, '--with', who, '--minutes', String(minutes), '--seed', '7', '--trace'];
    const [heard, unheard, other] = await Promise.all([ask(...how), ask(...how, '--deaf'), ask(...how.with(9, '8'))]);
    assert.match(heard, /^-?\d+ after \d+ frames and \d+ random numbers$/);
    assert.equal(heard, unheard);
    assert.notEqual(heard, other);
  });
}

test('each thing is heard once: nobody is in two of them at the same time, and each is over when its companion goes on', async () => {
  const { hour } = await import('./lib/hour.mjs');
  let watched = 0;
  const { heard, errors } = await hour({ who: ['clawd', 'chrome', 'bit', 'ares', 'skin-knight', 'skin-gardener'], level: 'lively', seed: 3, minutes: 15, each(world, { things }) {
    // (By another way than it listens: who does one of its own things by the engine's own mark, is in one that is heard.)
    for (const me of world.runtime.inspect.cast) if (me.atIt && me.atIt === me.gen) { watched++; assert.ok(things.some(o => o.kind === 'own' && o.who === me.design.id && !o.to), `${me.design.id} does something unheard`); }
  } });
  assert.deepEqual(errors, []);
  assert.ok(watched > 1000);
  const own = heard.things.filter(o => o.kind === 'own' || o.kind === 'together'), pairs = own.filter(o => o.with.size);
  assert.ok(pairs.length, 'nothing with a friend');
  for (const id of ['clawd', 'chrome', 'bit', 'ares', 'skin-knight', 'skin-gardener']) {
    const its = own.filter(o => o.who === id).sort((a, b) => a.from - b.from);
    for (const [i, o] of its.entries()) { assert.ok(o.to >= o.from && o.to - o.from < 120000, `${o.id} for ${o.to - o.from} ms`); if (i) assert.ok(o.from >= its[i - 1].to, `${its[i - 1].id} and ${o.id} at once`); }
  }
  for (const o of heard.things.filter(({ kind }) => kind === 'party')) assert.ok(o.to > o.from && o.to - o.from < 90000);
});

test('a trip that is cut short by another ends there', async () => {
  const { hour } = await import('./lib/hour.mjs');
  let cut = 0;
  const { heard, errors } = await hour({ who: ['clawd', 'bit'], level: 'lively', seed: 3, minutes: 3, each(world, { things }) {
    if (cut < 6 && world.me('bit').moving && things.some(o => o.kind === 'far' && o.who === 'bit' && !o.to)) { cut++; world.runtime.showMe.play('bit', 'scatter').catch(() => {}); }
  } });
  assert.deepEqual(errors, []);
  assert.equal(cut, 6);
  for (const o of heard.things.filter(({ kind }) => kind === 'far')) { assert.ok(o.id, 'a trip by no way'); assert.ok(o.to - o.from < 30000, `${o.id} for ${o.to - o.from} ms`); }
});

const LINE = { level: 'normal', person: 'active', who: ['clawd', 'bit'], seed: 1, part: 0, ms: 3600000, still: 900000, able: { fight: 1800000, evil: 0, play: 3600000, awake: 7200000 }, short: { clawd: { along: [6, 100] }, bit: {} }, habits: { clawd: {}, bit: { look: [12, 0] } },
  things: [['own', 'nowhere', 'clawd', 0, 600000, [], 0, 1], ['own', 'nowhere', 'bit', 300000, 600000, [], 0, 1], ['own', 'nowhere', 'bit', 1000000, 100, [], 0, 1], ['duel', null, 'clawd', 2700000, 30000, ['bit'], 0, 2], ['party', null, 'clawd', 3000000, 5000, [], 0, 0]] };
test('the tables count what the lines hold: how often, how much of the time, and what is possible', () => {
  const said = tables([LINE]);
  assert.match(said, /## active, clawd bit, normal: 1 hours, by 1 chance; awake 100 %/);
  assert.match(said, /duel +1 +every 60 min .*possible 50 % of the time, every 30 min of that; big attacks 2, in 100 %/);
  assert.match(said, /party +0 +never .*1 broken off before the music/);
  assert.match(said, /own things 2: one companion every 60 min, on the screen every 30 min/);
  assert.match(said, /NOTHING AT ALL.*: 25 % of the time/);
  assert.match(said, /habits: none 74 %, one 18 %, two or more at once 8\.3 %; longest stretch without in an hour 30 min/);
  assert.match(said, /not come about: 1 \(nowhere\)/);
  assert.match(said, /bit, an hour: look 12/);
});
test('the lines of a long run together say what it was, and none is too long for a log', () => {
  const things = Array.from({ length: 1234 }, (_, i) => ({ kind: 'own', id: 'nowhere', who: 'clawd', from: i * 5000, to: i * 5000 + 2500, with: new Set(['chrome', 'ares']), far: 0 }));
  const run = { level: 'normal', person: 'active', who: ['clawd'], seed: 1 }, lines = linesOf({ things, for: 1234 * 5000, still: 0, able: { awake: 1234 * 5000 }, short: {}, habits: {} }, run);
  assert.ok(lines.length > 1 && lines.every(line => JSON.stringify(line).length < 60000));
  assert.equal(lines.flatMap(line => line.things).length, 1234);
  assert.match(tables(lines), /own things 1234: one companion every 5 s/);
});
test('a thing without a size counts as big, and so does one with more than two in it', () => {
  assert.equal(sizeOf(['own', 'nowhere', 'bit', 0, 1, [], 0, 1]), 'big');
  assert.equal(sizeOf(['own', 'nowhere', 'bit', 0, 1, ['clawd', 'ares'], 0, 1]), 'big');
  assert.equal(sizeOf(['ball', null, 'bit', 0, 1, ['clawd'], 0, 1]), 'medium');
  assert.equal(sizeOf(['nap', null, 'bit', 0, 1, [], 0, 1]), null);
});
test('everything the companions of the count do on their own has a size, and each size is one there is', () => {
  const designs = [...['clawd', 'chrome', 'bit', 'ares', 'cat', 'duck', 'byte', 'terminal', 'zeus', 'dog'].map(id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url)))), testDesign('knight')];
  for (const { moves } of designs) for (const id of [...moves.idle, ...moves.travel]) assert.ok(SIZES[id], `${id} has none`);
  for (const [id, said] of Object.entries(SIZES)) for (const ms of [500, 30000]) for (const size of [typeof said === 'function' ? said(ms) : said].flat()) assert.ok(['small', 'medium', 'big?', 'big'].includes(size), `${id}: ${size}`);
  // A trip is never small, and with a friend it is the size of two.
  assert.equal(sizeOf(['far', 'nowhere', 'bit', 0, 1, [], 9, 1]), 'big');
  assert.equal(sizeOf(['far', 'walked', 'bit', 0, 1, [], 9, 1]), 'big');
  assert.equal(sizeOf(['own', 'mayi', 'clawd', 0, 9000, [], 0, 1]), 'small');
  assert.equal(sizeOf(['own', 'mayi', 'clawd', 0, 9000, ['bit'], 0, 1]), 'medium');
});
