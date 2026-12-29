// Visits to an editor, one after another: another template over what somebody has worked on takes its place only once it is changed or used, what
// another window has made of it is never thrown away, and steps by chance leave on the disk what a small model of it says. For an animation of one
// of ours, one inside a companion of one's own, and a hat, on both hosts. (What counts as begun: tools/editor-begun-outside.test.mjs.)
//   node --test tools/editor-visits-outside.test.mjs                     BEGUN_RUNS=600 BEGUN_SEED=0: so many visits by chance, from this one on
//                                                                       BEGUN_ALL=1: every way out on both hosts, not each second one on each
import { words, PINK, GREEN, TEAL, BROWN, pause, until, MINE, menuIn, colorAt, spots, inPlace, KINDS, HOSTS, start, takes, paints, LOOKS, looksAt,
  OUT, ALL_OUT, isOne, each, uses, untouched, arts, times, all, held, OLDER, comesIn, undoAll, over, moreRoom } from './lib/begun-outside.mjs';   // (first: it sets up a page without a browser)
import assert from 'node:assert/strict';
import test from 'node:test';
import { isDeepStrictEqual as alike } from 'node:util';
import { readDraft } from '../engine/made-file.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { quietly } from './lib/skin-hosts.mjs';

// ---------- a template over what somebody has worked on ----------
each('another template over it: what was worked on stays the one that’s kept until that template is changed', async ({ kind, how, host, begin }) => {
  const wrong = [], [, second] = how.templates, other = await untouched(kind, second);
  for (const [o, older] of Object.keys(OLDER).entries()) for (const [i, [way, leave]] of Object.entries(ALL_OUT).entries()) {
    if (!isOne(host, o, i)) continue;
    const its = await begin({ older: OLDER[older] }), before = await its.disk();
    try {
      const { me } = its, isMine = older === 'nothing older' || i % 4 > 1;      // (each host has both, for each that was there)
      await comesIn(its, older);
      if (isMine) paints(me, PINK);                             // (else it's the one from before, as it was)
      await over(me, how, second);
      await looksAt(me, how);
      if (i % 2) await pause(3000);
      await leave(me, how);
      if (isMine) {
        const { unfinished } = how.onDisk(its.w);
        assert.ok(unfinished && all(unfinished).includes(PINK), 'what was worked on is there');
        assert.equal(all(unfinished).includes(TEAL), older !== 'nothing older', 'all of it');
      } else assert.deepEqual(await its.disk(), before, 'the one from before, byte for byte');
      // Changed, that template is the one.
      if (way !== 'the app that quits, a while later') continue;
      paints(me, GREEN); await OUT.Back(me, how);
      const { unfinished } = how.onDisk(its.w);
      assert.ok(all(unfinished).includes(GREEN) && !all(unfinished).includes(PINK) && !all(unfinished).includes(TEAL), 'changed, it takes that one’s place');
      if (how.isPlay) assert.equal(unfinished.pictures.length, other.pictures.length);
    } catch (error) { wrong.push(`${older}, ${way}: ${error.message}`); } finally { its.end(); }
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});

each('another template over it, and Undo: what was worked on is on the grid again, and one Undo more takes that back, too', async ({ how, begin }) => {
  for (const older of Object.keys(OLDER)) {
    const its = await begin({ older: OLDER[older] }), before = await its.disk(), { me } = its;
    await comesIn(its, older);
    paints(me, PINK); await over(me, how); await pause(3000);
    me.click('undo'); await pause(3000);
    assert.ok(all(how.onDisk(its.w).unfinished).includes(PINK), older);
    me.click('undo'); await OUT.Back(me, how);
    assert.deepEqual(await its.disk(), before, `${older}: nothing of this visit`);
    its.end();
  }
});

each('a template that is used as it is, is what it does then: at once, and over what was worked on', async ({ kind, how, begin }) => {
  const wrong = [], [, second] = how.templates, other = await untouched(kind, second);
  for (const older of Object.keys(OLDER)) for (const isWorkedOn of [false, true]) {
    const its = await begin({ older: OLDER[older] }), before = await its.disk();
    try {
      const { me } = its;
      if (older === 'nothing older' && !isWorkedOn) { await how.new(me); await takes(me, how, second); } else { await comesIn(its, older); if (isWorkedOn) { paints(me, PINK); await pause(3000); } await over(me, how, second); }
      await uses(me, how); await pause(200);
      const { id, unfinished, kept } = how.onDisk(its.w), is = how.isInside ? unfinished : kept;
      if (!how.isInside) assert.equal(unfinished, null, 'no unfinished one is left beside it');
      assert.ok(is, 'it’s there');
      assert.deepEqual(how.isPlay ? [arts(is).map(inPlace), times(is), is.as] : is.rows, how.isPlay ? [arts(other).map(inPlace), times(other), other.as] : other.rows, 'just that template');
      if (how.isInside) assert.ok(JSON.stringify(readDraft(its.w.drafts().get(MINE)).source.picks).includes(id), 'and it’s picked');
      assert.deepEqual((await its.disk()).gone[1], before.gone[1], 'no unfinished one under Recently deleted');
    } catch (error) { wrong.push(`${older}${isWorkedOn ? ', worked on' : ''}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});

const asItIs = async (me, how) => { await how.new(me); await takes(me, how); await uses(me, how); };
each('the template that is in use already, taken again over a change, and used: it’s that one, without the change', async ({ kind, how, begin }) => {
  const wrong = [], template = await untouched(kind);
  for (const wait of [0, 3000]) {
    const its = await begin({ older: asItIs });
    try {
      const { me } = its;
      await how.old(me, how.onDisk(its.w).id);
      paints(me, PINK); await pause(wait); await over(me, how, how.templates[0]);
      assert.ok(!all(template).includes(PINK));
      await uses(me, how); await pause(200);
      const { unfinished, kept } = how.onDisk(its.w), is = how.isInside ? unfinished : kept;
      assert.ok(is && !all(is).includes(PINK), 'what is used is what was on the grid');
      assert.deepEqual(how.isPlay ? arts(is).map(inPlace) : is.rows, how.isPlay ? arts(template).map(inPlace) : template.rows);
      if (!how.isInside) assert.equal(unfinished, null, 'and no unfinished one is left beside it');
    } catch (error) { wrong.push(`${wait} ms after the change: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});

each('back at the beginnings it says how many pictures go, and there is a way back to them', async ({ kind, how, begin }) => {
  const its = await begin(), { me } = its, { pictures: { length: n } } = await untouched(kind);
  await how.new(me); await takes(me, how); paints(me, PINK);
  me.click('back'); await until(() => me.find('begin:stay'), 'the beginnings');
  assert.ok(me.says().includes(words('play.goes', { n })), me.says());
  me.click('begin:stay'); await pause();
  assert.ok(me.find('row:add') && !me.find('begin:stay'));
  await OUT['the window that closes'](me, how);
  assert.ok(all(how.onDisk(its.w).unfinished).includes(PINK));
}, { kinds: ['an animation of one of ours', 'one inside a companion'] });

each('what another window has made of it meanwhile is never thrown away', async ({ how, host, begin }) => {
  const wrong = [];
  for (const [o, older] of ['an unfinished one from before', 'a kept one', 'a kept one with unfinished changes'].entries()) for (const [i, then] of ['undone', 'a template over it', 'undone while it’s there still'].entries()) {
    if (!isOne(host, o, i)) continue;
    const its = await begin({ older: OLDER[older] });
    try {
      const { me, w } = its, { id } = how.onDisk(w), window = await w.open(), other = await menuIn(window, { ...how, page: me.page });
      if (how.open) await how.open(other);
      await how.old(me, id); paints(me, PINK); await pause(3000);
      await how.old(other, id); paints(other, GREEN); await pause(3000);
      if (then === 'a template over it') await over(me, how); else await undoAll(me);
      if (then !== 'undone while it’s there still') { await OUT.Back(other, how); await pause(200); }
      await OUT.Back(me, how); await pause(3000);
      const there = [...w.drafts().values()].map(text => JSON.stringify(readDraft(text).source).toLowerCase());
      assert.ok(there.some(text => text.includes(GREEN)), `the other one’s is there: ${there.length} on the disk`);
      other.gone();
    } catch (error) { wrong.push(`${older}, ${then}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});

// ---------- any visits, one after another ----------
// Steps by chance, against a small model of what has to lie on the disk. A step that isn't possible just now is left out, so that any part of a
// list of steps is one, too: what went wrong is cut down to the few steps it needs.
const RUNS = Number(process.env.BEGUN_RUNS ?? 120), SEED = Number(process.env.BEGUN_SEED ?? 0), COLORS = [PINK, GREEN, TEAL, BROWN];
// What the model knows of one: from which template it is, what was colored in its first picture, how many pictures, and there and back.
async function known(kind, value) {
  if (!value) return null;
  const { free } = KINDS[kind], first = one => one.rows ?? arts(one)[0], isFree = spot => free.some(one => one.join() === spot.join()), bare = art => spots(art).filter(spot => !isFree(spot)).map(spot => `${spot} ${colorAt(art, spot)}`).join('|');
  let from = null;
  for (const template of KINDS[kind].templates.slice(0, 2)) if (bare(first(await untouched(kind, template))) === bare(first(value))) from = template;
  return { from, marks: free.map(spot => colorAt(first(value), spot)).map(color => (color === '.' ? '-' : COLORS.indexOf(color))).join(''), n: value.pictures?.length ?? 1, back: !!value.back };
}
const stepsOf = random => {
  const one = list => list[Math.floor(random() * list.length)];
  const kinds = ['template 0', 'template 1', 'template 1', 'color', 'color', 'color', 'color', 'more', 'back', 'room', 'look', 'undo', 'undo', 'undo', 'undo', 'redo', 'redo', 'wait', 'hold', 'goes', 'leave', 'leave', 'leave', 'use', 'use'];
  return Array.from({ length: 5 + Math.floor(random() * 14) }, () => { const what = one(kinds); return what === 'color' ? `color ${Math.floor(random() * 8)} ${Math.floor(random() * 4)}` : what === 'look' ? `look ${Math.floor(random() * Object.keys(LOOKS).length)}` : what === 'room' ? `room ${Math.floor(random() * 2)}` : what === 'wait' ? `wait ${one([10, 300, 3000])}` : what === 'leave' ? `leave ${Math.floor(random() * Object.keys(ALL_OUT).length)}${random() < 0.4 ? ' anew' : ''}` : what; });
};
async function live(kind, host, steps, met = {}) {
  const how = KINDS[kind], its = await start(kind, host), templates = how.templates.slice(0, 2);
  const read = async () => { const { id, unfinished, kept } = how.onDisk(its.w); return { id, unfinished: await known(kind, unfinished), kept: await known(kind, kept) }; };
  let visit = null, save = null, older = { bytes: await its.disk(), ...await read() };
  // One visit: all it has been through, and where in that it is. isOwn: somebody has changed it.
  const present = () => visit.been[visit.at], add = (value, isOwn) => { visit.been.splice(visit.at + 1, Infinity, { value, isOwn }); visit.at++; };
  const wanted = () => { const been = visit.been.slice(0, visit.at + 1).findLast(({ isOwn }) => isOwn); return been ? { unfinished: been.value } : null; };
  const comesBack = async () => { await its.restart(); };
  async function comes() {
    if (visit) return;
    if (older.unfinished ?? older.kept) { await how.old(its.me, older.id); visit = { been: [{ value: older.unfinished ?? older.kept, isOwn: false }], at: 0 }; } else visit = { been: [], at: -1 };
  }
  async function isOver() {
    const want = wanted(), now = { bytes: await its.disk(), ...await read() };
    if (want) { assert.deepEqual(now.unfinished, want.unfinished, 'what was changed last is kept'); if (!how.isInside) assert.deepEqual([now.kept, now.bytes.made], [older.kept, older.bytes.made], 'and the one that is used is as it was'); } else assert.deepEqual(now.bytes, older.bytes, 'everything lies there as before the visit');
    assert.deepEqual(now.bytes.gone, older.bytes.gone, 'nothing under Recently deleted');
    met[want ? 'kept' : 'as before'] = (met[want ? 'kept' : 'as before'] ?? 0) + 1;
    older = now; visit = null;
  }
  async function leaves(way, isAnew) {
    if (!visit) return;
    if (visit.at < 0 && !its.how.isPlay && !its.me.isOpen()) return;
    const left = Object.values(ALL_OUT)[way](its.me, how); left.catch(() => {});
    await pause(30); save?.goes(); save = null; await left; await pause(100);
    const isOut = how.isOut(its.me);
    await isOver();
    if (!isAnew && isOut && !way) return;
    await comesBack(); await pause(1000);
    // (Changed back by hand it's a change, and there is an unfinished one. It's the same as the one in use, though, so the next start may clear it away.)
    const now = await its.disk(), isSame = older.unfinished && alike(older.unfinished, older.kept);
    if (isSame && !Object.keys(now.drafts).length) older = { ...older, unfinished: null, bytes: { ...older.bytes, drafts: {} } };
    assert.deepEqual(now, older.bytes, 'and after the next start');
  }
  try {
    for (const step of [...steps, 'leave 0 anew']) {
      const [what, a, b] = step.split(' '), { me } = its;
      if (what === 'template') {
        await comes();
        const value = await known(kind, await untouched(kind, templates[a]));
        if (visit.at >= 0 && alike(present().value, value)) continue;   // (the same again, as it is)
        if (visit.at < 0) { await how.new(me); await takes(me, how, templates[a]); } else await over(me, how, templates[a]);
        add(value, false);
      } else if (what === 'leave') await leaves(Number(a), b === 'anew');
      else if (what === 'wait') await pause(Number(a));
      else if (what === 'hold') { if (!save && its.window) save = held(its.window, 'drafts.save'); } else if (what === 'goes') { save?.goes(); save = null; await pause(20); } else {
        if (!visit && (older.unfinished ?? older.kept)) await comes();
        if (!visit || visit.at < 0) continue;
        const { value } = present();      // (more room is a step to undo, and the same picture)
        if (how.isPlay && ['color', 'look'].includes(what)) { me.click(me.keys().find(key => key.startsWith('picture:'))); await pause(10); }
        if (what === 'color') {
          if (value.marks[a] === b) continue;
          paints(me, COLORS[b], me.free()[a]); add({ ...value, marks: [...value.marks].with(Number(a), b).join('') }, true);
        } else if (what === 'look') Object.values(LOOKS)[a](me); else if (what === 'room') { if (how.isPlay && await moreRoom(me, a === '0' ? 'play.moreTop' : 'play.moreSides')) add(value, false); } else if (what === 'more') { if (!how.isPlay || value.n > 7) continue; me.click('row:add'); add({ ...value, n: value.n + 1 }, true); } else if (what === 'back') { if (!how.isPlay || value.n < 2) continue; me.click('play:back'); add({ ...value, back: !value.back }, true); } else if (what === 'undo') { if (visit.at < 1) continue; assert.ok(!me.off('undo'), 'there is something to undo'); me.click('undo'); visit.at--; } else if (what === 'redo') { if (visit.at === visit.been.length - 1) { assert.ok(me.off('redo'), 'there is nothing to do again'); continue; } me.click('redo'); visit.at++; } else if (what === 'use') {
          if (me.off('use')) { if (older.kept && !visit.been.slice(0, visit.at + 1).some(({ isOwn }) => isOwn)) continue; await until(() => !me.off('use'), '“Use it” can be pressed'); }
          save?.goes(); save = null;
          await uses(me, how); await pause(200);
          const now = { bytes: await its.disk(), ...await read() };
          assert.deepEqual(how.isInside ? now.unfinished : now.kept, value, 'what is used is what was there');
          if (!how.isInside) assert.equal(now.unfinished, null, 'and no unfinished one beside it');
          assert.deepEqual(now.bytes.gone, older.bytes.gone, 'nothing under Recently deleted');
          met.used = (met.used ?? 0) + 1;
          older = now; visit = null;
        }
        await pause(10);
      }
    }
  } finally { save?.goes(); its.end(); }
}
async function fewest(kind, host, steps, first) {
  let error = first;
  for (let i = 0; i < steps.length;) { const fewer = steps.toSpliced(i, 1), threw = await live(kind, host, fewer).then(() => null, one => one); if (threw) { steps = fewer; error = threw; } else i++; }
  return `${steps.join(', ')}: ${error.message}`;
}
for (const [i, kind] of Object.keys(KINDS).entries()) test(`any steps, visit after visit: ${kind} (${RUNS / 3} by chance, from ${SEED})`, async t => {
  const wrong = [], met = {};
  await quietly(async () => {
    for (let run = SEED; run < SEED + RUNS / 3 && wrong.length < 3; run++) {
      const host = HOSTS[run % 2], steps = stepsOf(randomFrom(seedOf(`begun ${i} ${run}`)));
      const threw = await live(kind, host, steps, met).then(() => null, error => error);
      if (threw) wrong.push(`run ${run} (${host}), ${await fewest(kind, host, steps, threw)}`);
    }
  });
  t.diagnostic(JSON.stringify(met));
  assert.equal(wrong.length, 0, `these steps go wrong:\n${wrong.join('\n\n')}`);
  if (RUNS >= 120) for (const what of ['kept', 'as before', 'used']) assert.ok(met[what] > 5, `${what}: ${JSON.stringify(met)}`);
});
