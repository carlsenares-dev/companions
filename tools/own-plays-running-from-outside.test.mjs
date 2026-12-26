// An animation somebody made for one of our companions goes, is changed, gets another name, is taken out or throws while the
// companion plays it: at each of its pictures and between them, in the frame it begins and in the one it ends. Only what
// runtime/README.md says is asked ("Skins and animations somebody made for a companion"), and only what can be seen: which picture
// is on the canvas in each frame (tools/lib/marked-plays.mjs marks them), where the companion is, how it stands there afterwards.
//   node --test tools/own-plays-running-from-outside.test.mjs         (WHO=dog,snowman for others, or WHO=all; EACH=3: only so many frames of each)
import { WIDE, isSwitched, markedMoments, marked, picksOf, read, renamed, stand } from './lib/marked-plays.mjs';   // (first: it brings what the engine needs of a page)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { madeId } from './lib/our-plays.mjs';

const EVERYONE = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url)));
// One that walks, one that floats, a small one, a tall one, one with a drawing of its own from the side, one whose body is a block.
const WHO = process.env.WHO === 'all' ? EVERYONE : process.env.WHO?.split(',') ?? ['bit', 'bee', 'terminal', 'snowman', 'dog', 'clawd'];
const EACH = Number(process.env.EACH ?? 0);
const MOST = 2600;                                            // frames: nothing here takes longer
const other = file => ({ ...file, play: { ...file.play, id: madeId(11), name: 'Another one' } });
// Which of the marks are of one that is gone.
const old = (seen, as) => seen.filter(mark => mark.startsWith(`${as} 1.`));

// What can happen to the one that plays. next: what somebody sees when that moment comes again: 'none' of them, version 1 or 2.
// picked: only where one is picked.
const HAPPENS = {
  'its file goes': { does: (live, id, { files, as }) => live.runtime.setOwn(id, { animations: Object.values(files).filter(({ play }) => play.as !== as) }), next: 'none' },
  'all files go': { does: (live, id) => live.runtime.setOwn(id, { animations: [] }), next: 'none' },
  'its pictures are changed': { does: (live, id, { files, second, as }) => live.runtime.setOwn(id, { animations: Object.values({ ...files, [as]: second[as] }) }), next: 2 },
  'it gets another name': { does: (live, id, { files, as }) => live.runtime.setOwn(id, { animations: Object.values({ ...files, [as]: renamed(files[as]) }) }), next: 1, goesOn: true },
  'it isn\'t picked any more': { does: (live, id, { files, as }) => { const { [as]: gone, ...plays } = picksOf(files); live.runtime.setCompanion(id, { plays }); }, next: 'none', picked: true },
  'another one is picked': { does: (live, id, { files, as }) => live.runtime.setCompanion(id, { plays: { ...picksOf(files), [as]: madeId(11) } }), next: 2, picked: true },
  'it throws when it is asked': { does: (live, id, { files, as }) => live.broken(id, files[as].play.id, 'asked'), next: 'none', throws: true },
  'it throws when it is drawn': { does: (live, id, { files, as }) => live.broken(id, files[as].play.id, 'drawn'), next: 'none', throws: true },
};

// It has one for each moment and does `as` now. Told what `happens` after `at` frames (never: undefined). Answers what was seen.
async function during(id, as, happens, at, { by = 110, itself = false } = {}) {
  const design = read(id), files = markedMoments(design), second = markedMoments(design, 2);
  return stand([id], async (live, me) => {
    const { runtime, step } = live, before = live.looksLike(me), seen = [], ways = [], asleep = [], pest = { killed: 0, came: 0 };
    if (!itself) {
      runtime.setOwn(id, { animations: [...Object.values(files), ...(isSwitched(as) ? [] : [other(second[as])])] });
      runtime.setCompanion(id, { plays: picksOf(files) });
      assert.deepEqual(live.rests(id), {}, 'all of them can play');
    }
    const frame = async () => {
      const { x } = me;
      await step();
      for (const prop of runtime.inspect.props) if (prop.type === 'bug' && !prop.watched) { prop.watched = true; pest.came++; const { die } = prop; prop.die = mite => { pest.killed++; die?.(mite); }; }
      seen.push(live.seen()); ways.push(Math.abs(me.x - x)); asleep.push(me.sleeping);
      assert.ok(live.cast.includes(me), 'it is on screen');
    };
    const gen = me.gen, it = live.begin(id, as, { name: files[as].play.id, by });
    let sameRun = null;
    for (let i = 0; i <= MOST && !it.over; i++) {
      if (i === at) { sameRun = me.gen; HAPPENS[happens].does(live, id, { files, second, as }); assert.equal(me.gen, sameRun, 'nothing it does ends because of that'); }
      await frame();
    }
    if (at === seen.length) HAPPENS[happens].does(live, id, { files, second, as });
    const frames = seen.length;
    for (let i = 0; i < 8; i++) await frame();
    const result = { over: it.over, answer: it.answer, frames, seen: [...seen], asleep: [...asleep], pest: { ...pest }, most: Math.max(...ways), gens: me.gen - gen, x: me.x, goal: it.x, before, after: live.looksLike(me), errors: [...live.errors], failed: live.failed(), rests: live.rests(id), restsAtLast: null, picks: runtime.getCompanion(id).plays, files };
    // The same moment once more.
    if (at !== undefined) {
      const again = live.begin(id, as, { name: files[as].play.id, by }), marks = new Set();
      for (let i = 0; i <= MOST && !again.over; i++) { await frame(); for (const mark of live.seen()) marks.add(mark); }
      await step(8);
      Object.assign(result, { again: { over: again.over, answer: again.answer, marks: [...marks].sort(), x: me.x, goal: again.x }, atLast: live.looksLike(me), errorsAtLast: [...live.errors], restsAtLast: live.rests(id), failedAtLast: live.failed() });
    }
    return result;
  }, { throws: true });
}

// The frames in which something about its pictures is another than in the frame before, with the ones beside them: the first of
// them and the last, and the first and last frames of all.
function moments({ seen, frames }) {
  const changes = seen.slice(0, frames).flatMap((marks, i) => (i && marks.join() !== seen[i - 1].join() ? [i] : [])), some = changes.length > 7 ? [...changes.slice(0, 5), ...changes.slice(-2)] : changes;
  const all = [...new Set([0, 1, 2, ...some.flatMap(i => [i - 1, i, i + 1]), frames - 2, frames - 1, frames])].filter(i => i >= 0 && i <= frames).sort((a, b) => a - b);
  return EACH ? all.filter((_, i) => Math.floor(i * EACH / all.length) !== Math.floor((i - 1) * EACH / all.length)) : all;
}

for (const id of WHO) for (const as of Object.keys(markedMoments(read(id)))) {
  test(`${id}, ${{ walk: 'walking', fly: 'flying', sleep: 'asleep', attack: 'with a bug', idle: 'now and then', dance: 'dancing' }[as]}: whatever becomes of its animation in the middle, it goes on by itself and stands as ever`, async () => {
    const whole = await during(id, as), itself = isSwitched(as) ? null : await during(id, as, undefined, undefined, { itself: true }), wrong = [];
    assert.deepEqual([whole.over, whole.errors, whole.after], [true, [], whole.before]);
    assert.ok(whole.seen.some(marks => marks.length) || id === 'docker', 'its pictures are seen');
    if (as === 'attack') assert.deepEqual([whole.pest, itself.pest], [{ killed: 1, came: 1 }, { killed: 1, came: 1 }]);
    const fastest = Math.max(whole.most, itself?.most ?? 0) + 0.6;
    for (const [happens, { next, picked, throws, goesOn }] of Object.entries(HAPPENS)) {
      if (picked && isSwitched(as)) continue;
      for (const at of moments(whole)) {
        const got = await during(id, as, happens, at), says = [], say = (fine, what) => { if (!fine) says.push(what); };
        // Seen, frame by frame.
        const later = got.seen.slice(at), first = throws ? later.findIndex(marks => !old(marks, as).length) : 0;
        if (goesOn) say(got.seen.map(String).join('|') === whole.seen.map(String).join('|'), 'its pictures don\'t go on one after the other');
        else if (first >= 0) { const stale = later.slice(first).findIndex(marks => old(marks, as).length); say(stale < 0, `an old picture is on, ${stale} frames later`); } else say(false, 'its pictures go on');
        const strange = [...new Set(later.flat())].filter(mark => !mark.startsWith(`${as} `));
        say(!strange.length, `pictures of another moment: ${strange}`);
        // What it did. (Taken away before it began at all, there is nothing to show.)
        // (One that throws before its first picture: nothing came of it either, whatever the answer calls that.)
        const nothing = isSwitched(as) && at === 0 && next === 'none', early = nothing && throws;
        if (early) say(got.over && got.answer?.reason !== 'failed', `came to ${JSON.stringify(got.answer)}`);
        else if (nothing) say(got.answer?.reason === 'unknown', `came to ${JSON.stringify(got.answer)}`);
        else say(got.over && JSON.stringify(got.answer) === JSON.stringify(whole.answer), `came to ${got.over} ${JSON.stringify(got.answer)}, not ${JSON.stringify(whole.answer)}`);
        if (!nothing) say(got.gens === whole.gens, `${got.gens} runs, not ${whole.gens}`);
        say(got.after === got.before, `stands there as ${got.after}, not ${got.before}`);
        say(got.x >= 0 && got.x <= WIDE, `is at ${got.x}`);
        if (as === 'walk') { say(Math.abs(got.x - got.goal) < 1.5, `is at ${got.x}, not ${got.goal}`); say(got.most <= fastest, `jumps ${got.most} (${fastest})`); }
        const like = at === 0 && next === 'none' && happens !== 'it throws when it is drawn' && itself ? itself : whole;   // (gone before it began: as one that never had it)
        // (Where it flies to is found as it sets off, and an animation for now and then that is still here can need more room there.)
        if (as === 'fly') say([like, at === 0 ? whole : like].some(({ x }) => Math.abs(got.x - x) < 1.5), `is at ${got.x}, not ${like.x}`);
        if (as === 'attack') say(got.pest.killed === 1 && got.pest.came === 1, `the bug: ${JSON.stringify(got.pest)}`);
        if (as === 'sleep') { const nap = list => list.filter(Boolean).length; say(Math.abs(nap(got.asleep) - nap(like.asleep)) < 45, `slept ${nap(got.asleep)} frames, not ${nap(like.asleep)}`); }
        // What was told.
        say(!got.failedAtLast.length, `failed: ${JSON.stringify(got.failedAtLast)}`);
        say(throws ? got.errorsAtLast.length === 1 : !got.errorsAtLast.length, `${got.errorsAtLast.length} errors: ${got.errorsAtLast.map(String)}`);
        if (throws && got.errors.length) say(got.rests[got.files[as].play.id] === 'wrong', `rests: ${JSON.stringify(got.rests)}`);
        if (throws) say(got.restsAtLast[got.files[as].play.id] === 'wrong', `rests at last: ${JSON.stringify(got.restsAtLast)}`);
        if (throws) say(isSwitched(as) || got.picks[as] === got.files[as].play.id, 'it isn\'t picked any more');
        // And once more. (One that throws only when it is asked again is asked then for the first time.)
        const { again } = got, versions = [...new Set(again.marks.map(mark => Number(mark.split(' ')[1].split('.')[0])))];
        const expected = isSwitched(as) && (happens === 'its file goes' || happens === 'all files go') ? 'unknown' : null;
        if (expected) say(again.answer?.reason === expected, `asked again: ${JSON.stringify(again.answer)}`); else if (!throws) say(again.over && (as === 'walk' || again.answer.played), `asked again: ${JSON.stringify(again.answer)}`);
        if (whole.seen.some(marks => marks.length)) say(String(versions) === (next === 'none' ? '' : String(next)) || (throws && got.errorsAtLast.length > got.errors.length), `seen the next time: ${again.marks}`);
        if (as === 'walk') say(Math.abs(again.x - again.goal) < 1.5, `the next time it's at ${again.x}, not ${again.goal}`);
        say(got.atLast === got.before, `stands there at last as ${got.atLast}, not ${got.before}`);
        if (says.length) wrong.push(`${happens}, after ${at} of ${whole.frames} frames (${whole.seen[at - 1] ?? 'nothing'} is on): ${says.join('; ')}`);
      }
    }
    assert.equal(wrong.length, 0, `${wrong.length} times:\n${wrong.slice(0, 14).join('\n')}`);
  });
}
