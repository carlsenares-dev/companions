// What counts as begun: somebody opens an editor, takes a template, looks at it and goes away again, and nothing is left of that. From the
// first thing they change on, everything is kept, whichever way they leave, until they have taken it back themselves. The same for an animation of
// one of ours, for one inside a companion of one's own, and for a hat. Told from the buttons of the menu and what lies on the disk
// afterwards, on both hosts. (Another template over what somebody has worked on, and visits by chance: tools/editor-visits-outside.test.mjs.)
//   node --test tools/editor-begun-outside.test.mjs                      BEGUN_ALL=1: every way out on both hosts, not each second one on each
import { words, PINK, GREEN, pause, until, MINE, SOURCE, menuIn, squareOf, colorAt, inPlace, drawnAt, KINDS, HOSTS, takes, paints, looksAt, OUT,
  ALL_OUT, isOne, each, untouched, arts, times, all, held, OLDER, comesIn, moreRoom } from './lib/begun-outside.mjs';   // (first: it sets up a page without a browser)
import assert from 'node:assert/strict';
import test from 'node:test';
import { writeMade } from '../engine/made-file.js';
import { build } from '../maker/plans/free.js';
import { on, press, type } from './lib/pretend-page.mjs';
import { world } from './lib/skin-hosts.mjs';

// ---------- nothing is left of what nobody changed ----------
each('in, a template, looked at, and out again leaves nothing', async ({ how, begin }) => {
  for (const [way, leave] of Object.entries(ALL_OUT)) {
    const its = await begin(), before = await its.disk(), { me } = its;
    await how.new(me);
    await takes(me, how);
    await looksAt(me, how);
    await leave(me, how);
    if (how.isInside && way === 'Back') assert.ok(me.off('undo'), 'the companion has no new step');
    assert.deepEqual(await its.disk(), before, way);
    if (!how.isInside) assert.equal(me.history?.undo ? await me.history.undo() : null, null, `${way}: there is nothing to undo in the menu`);
    await its.restart();
    await pause(3000);
    assert.deepEqual(await its.disk(), before, `${way}, and after the next start`);
    its.end();
  }
});

// More room around it is the paper's: it can be taken back with Undo, and there is nothing to keep about it.
each('more room, and nothing else, leaves nothing; what is colored in it is kept, on that square', async ({ how, host, begin }) => {
  const wrong = [];
  for (const [i, [way, leave]] of Object.entries(ALL_OUT).entries()) {
    if (!isOne(host, i)) continue;
    const older = Object.keys(OLDER)[i % 4], its = await begin({ older: OLDER[older] }), before = await its.disk();
    try {
      const { me } = its;
      await comesIn(its, older);
      const size = me.size();
      for (const where of ['play.moreTop', 'play.moreSides', 'play.moreTop']) assert.ok(await moreRoom(me, where), `there is ${where}`);
      const [w, h] = me.size();
      assert.ok(w > size[0] && h > size[1], `the paper is larger: ${size} and ${[w, h]}`);
      if (i % 3 === 1) { for (let n = 0; n < 3; n++) { me.click('undo'); await pause(10); } assert.deepEqual([me.size(), me.off('undo')], [size, older !== 'nothing older'], 'Undo has the paper from before, and only the template to take back'); for (let n = 0; n < 3; n++) me.click('redo'); await pause(); assert.deepEqual(me.size(), [w, h]); }
      if (i % 2) await pause(3000);
      await leave(me, how);
      assert.deepEqual(await its.disk(), before);
      await its.restart(); await pause(2000);
      assert.deepEqual(await its.disk(), before, 'after the next start');
      await comesIn(its, older);
      const again = its.me; await moreRoom(again, 'play.moreTop'); await moreRoom(again, 'play.moreSides');
      const last = [1 - Math.floor(again.size()[0] / 2), again.size()[1] - 1];      // (in the uppermost row)
      paints(again, PINK, squareOf(again.size(), last)); await OUT.Back(again, how);
      assert.equal(colorAt(arts(how.onDisk(its.w).unfinished)[0], last), PINK, 'colored in the new room');
    } catch (error) { wrong.push(`${older}, ${way}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
}, { kinds: ['an animation of one of ours', 'one inside a companion'] });

// ---------- everything somebody changed is kept ----------
// does(me, was): what a person does. is(now, was): what has to be in the file then. was: the template as nobody changed it.
const CHANGES = {
  'a square': { does: me => paints(me), is: now => all(now).includes(PINK), hat: true },
  'a square erased': { does(me, was) { me.click('tool:eraser'); if (was.pictures) me.stroke(drawnAt(arts(was)[0], me.size())); else { const [w, h] = me.size(); me.stroke([Math.floor(w / 2), h - 1]); } }, is: (now, was) => all(now).split(' ').filter(color => color !== '.').length === all(was).split(' ').filter(color => color !== '.').length - 1, hat: true },
  'an area filled': { does(me, was) { me.click('tool:fill'); me.color(PINK); if (was.pictures) me.stroke(drawnAt(arts(was)[0], me.size())); else { const [w, h] = me.size(); me.stroke([Math.floor(w / 2), h - 1]); } }, is: now => all(now).includes(PINK), hat: true },
  'a color for all of it': { async does(me) {
    const mine = me.keys().filter(key => /^(color|hue):/.test(key) && key !== 'color:+').sort().sort((a, b) => b.startsWith('hue') - a.startsWith('hue'))[0];
    me.click(mine); await pause(); if (!me.find('code')) me.click(mine);
    await until(() => me.find('code'), 'a field for a color’s code'); me.find('code').focus(); type(me.find('code'), '#123456'); me.click('chooser:done'); }, is: now => all(now).includes('#123456'), hat: true },
  'a name': { does: me => me.names('Waves'), is: (now, was, name) => name === 'Waves', hat: true },
  // (One that isn't put down yet is held, like a stroke: it's put down as somebody leaves, and an app that is gone without a word has none of it.)
  'a selection moved': { floats: true, does(me, was) { const [c, r] = drawnAt(arts(was)[0], me.size()); me.click('tool:select'); me.stroke([c, r], [c + 2, r]); me.key('ArrowLeft'); me.key('ArrowLeft'); }, is: (now, was) => inPlace(arts(now)[0]).join() !== inPlace(arts(was)[0]).join() },
  'one picture more': { does: me => me.click('row:add'), is: (now, was) => now.pictures.length === was.pictures.length + 1 },
  'one picture less': { does: me => me.click('row:trash'), is: (now, was) => now.pictures.length === was.pictures.length - 1 },
  'a picture elsewhere': { does: me => me.click('row:right'), is: (now, was) => arts(now).map(inPlace).join('|') !== arts(was).map(inPlace).join('|') && now.pictures.length === was.pictures.length },
  'how long one shows': { does: me => me.click(me.find('pace:slow').getAttribute('aria-pressed') === 'true' ? 'pace:quick' : 'pace:slow'), is: (now, was) => times(now)[0] !== times(was)[0] && times(now).slice(1).join() === times(was).slice(1).join() },
  'how fast all of it is': { does: me => { me.click('fast:slow'); me.click('fast:quick'); }, is: (now, was) => times(now).join() !== times(was).join() },
  'there and back': { does: me => me.click('play:back'), is: (now, was) => !!now.back !== !!was.back },
  'how often': { does: me => me.clickOn(words('play.oftener')), is: (now, was) => now.times === was.times + 1 },
  'which picture hits': { moment: 'attack', async does(me, was) { const next = was.hit === was.pictures.length - 1 ? 0 : was.pictures.length - 1; me.click(me.keys().filter(key => key.startsWith('picture:'))[next]); await pause(); me.clickOn(words('play.hits')); }, is: (now, was) => now.hit !== was.hit },
  'when it plays': { does: async me => { me.click('when:change'); await pause(); me.click('when:dance'); }, is: now => now.as === 'dance' },
  'where its hat sits': { async does(me) { me.click('hat'); await until(() => me.keys().some(key => /head/.test(key)), () => `the line its hat sits on: ${me.keys().filter(key => !/^(show|does|color)/.test(key))}`); me.find(me.keys().find(key => /head/.test(key))).focus(); press(on(), 'ArrowDown'); press(on(), 'Enter'); }, is: (now, was) => JSON.stringify(now.pictures.map(({ head }) => head ?? null)) !== JSON.stringify(was.pictures.map(({ head }) => head ?? null)) },
};
const changesOf = how => Object.entries(CHANGES).filter(([, one]) => how.isPlay || one.hat);
// Begins one and changes it like that.
async function begun(its, what, { template } = {}) {
  const { how, me } = its, { does, moment = 'idle' } = CHANGES[what], was = await untouched(Object.keys(KINDS).find(kind => KINDS[kind] === how), template ?? how.templates[0], moment);
  await how.new(me, moment); await takes(me, how, template);
  await does(me, was);
  return was;
}
function isThere(its, what, was, says = what) {
  const { unfinished, name } = its.how.onDisk(its.w);
  assert.ok(unfinished, `${says}: it’s there`);
  assert.ok(CHANGES[what].is(unfinished, was, name), `${says}: just that is there, ${JSON.stringify(unfinished).slice(0, 600)}`);
}
for (const [offset, host] of HOSTS.entries()) each('whatever was changed is kept', async ({ how, begin }) => {
  const wrong = [], ways = Object.entries(ALL_OUT);
  for (const [i, [what]] of changesOf(how).entries()) {
    const [way, leave] = ways[(i + offset * 3 + Number(!!CHANGES[what].floats && (i + offset * 3) % ways.length === ways.length - 1)) % ways.length], its = await begin();
    try {
      const was = await begun(its, what);
      await leave(its.me, how);
      isThere(its, what, was);
      await its.restart(); await pause(2000);
      isThere(its, what, was, `${what}, after the next start`);
    } catch (error) { wrong.push(`${what}, ${way}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
}, { hosts: [host] });

each('a square is kept whichever way somebody leaves right after it, also in the middle of the stroke and in the middle of a save', async ({ how, begin }) => {
  const wrong = [];
  for (const [way, leave] of Object.entries(ALL_OUT)) for (const when of ['right after it', 'while it’s held', 'while the one before is being saved']) {
    if (when === 'while it’s held' && ['the key Escape', 'the app that quits, a while later'].includes(way)) continue;   // (one takes back what is held, and nobody has let go before the other)
    const its = await begin(), { me } = its;
    try {
      await how.new(me); await takes(me, how);
      const [one, two] = me.free();
      let left;
      if (when === 'right after it') { paints(me, PINK, one); left = leave(me, how); } else if (when === 'while it’s held') { me.click('tool:pencil'); me.color(PINK); me.down(one); left = leave(me, how); } else {
        const save = held(its.window, 'drafts.save');
        paints(me, GREEN, two);
        await until(() => save.asked, 'the first is on its way');
        paints(me, PINK, one);
        left = leave(me, how); left.catch(() => {});
        await pause(60);
        save.goes();
      }
      await left; await pause(when === 'while the one before is being saved' ? 200 : 0);
      if (when === 'while the one before is being saved') assert.ok(all(how.onDisk(its.w).unfinished ?? { rows: [] }).includes(GREEN), 'the first one');
      assert.ok(all(how.onDisk(its.w).unfinished ?? { rows: [] }).includes(PINK), 'the last one');
      await its.restart(); await pause(2000);
      assert.ok(all(how.onDisk(its.w).unfinished ?? { rows: [] }).includes(PINK), 'after the next start');
    } catch (error) { wrong.push(`${way}, ${when}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});
each('a name typed before there was a picture counts from the first picture on, and one typed alone doesn’t', async ({ how, begin }) => {
  for (const [way, leave] of Object.entries(OUT)) {
    const its = await begin(), before = await its.disk(), { me } = its;
    await how.new(me); me.names('Waves');
    await leave(me, how);
    assert.deepEqual(await its.disk(), before, `${way}: a name alone`);
    await its.restart();
    await how.new(its.me); its.me.names('Waves'); await takes(its.me, how);
    await leave(its.me, how);
    const { name, unfinished } = how.onDisk(its.w);
    assert.deepEqual([!!unfinished, name], [true, 'Waves'], `${way}: with a template`);
    its.end();
  }
}, { kinds: ['an animation of one of ours', 'one inside a companion'] });

// ---------- undone ----------
each('undone to where somebody came in, everything lies there as before', async ({ how, host, begin }) => {
  const wrong = [];
  for (const [o, older] of Object.keys(OLDER).entries()) for (const [i, [way, leave]] of Object.entries(ALL_OUT).entries()) {
    if (!isOne(host, o, i)) continue;
    const its = await begin({ older: OLDER[older] }), before = await its.disk();
    try {
      const { me } = its;
      await comesIn(its, older);
      paints(me, PINK); await pause(i % 2 ? 0 : 3000);
      if (i % 2 === 0) assert.ok(all(how.onDisk(its.w).unfinished).includes(PINK), 'it was on the disk meanwhile');
      if (how.isPlay) { me.click('row:add'); await pause(); } else paints(me, GREEN, me.free()[1]);
      for (let n = 0; n < 2; n++) { me.click('undo'); await pause(10); }
      if (i % 3 === 0) await pause(3000);
      await leave(me, how);
      assert.deepEqual(await its.disk(), before);
      await its.restart(); await pause(2000);
      assert.deepEqual(await its.disk(), before, 'after the next start');
    } catch (error) { wrong.push(`${older}, ${way}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});

each('undone, done again, and gone at once: the change is there; also when the save was still on its way', async ({ how, host, begin }) => {
  const wrong = [];
  for (const [o, older] of Object.keys(OLDER).entries()) for (const [i, [way, leave]] of Object.entries(ALL_OUT).entries()) for (const last of ['undo', 'redo']) {
    if ((last === 'undo' && i % 2) || !isOne(host, o, i >> 1, last === 'undo')) continue;
    const its = await begin({ older: OLDER[older] }), before = await its.disk();
    try {
      const { me } = its, save = i % 2 ? null : held(its.window, 'drafts.save');
      await comesIn(its, older);
      paints(me, PINK);
      if (save) await until(() => save.asked, 'it’s being saved'); else await pause(3000);
      me.click('undo'); if (i % 3) await pause(10);
      if (last === 'redo') me.click('redo');
      const left = leave(me, how); left.catch(() => {});
      await pause(60); save?.goes(); await left; await pause(200);
      if (last === 'undo') assert.deepEqual(await its.disk(), before, 'as before');
      else assert.ok(all(how.onDisk(its.w).unfinished ?? { rows: [] }).includes(PINK), 'the change is there');
    } catch (error) { wrong.push(`${older}, ${way}, ${last}${i % 2 ? '' : ', the save on its way'}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});

test('a companion that is kept, and nobody works on it: in, a template, and out again makes no unfinished one of it', async t => {
  for (const host of HOSTS) for (const [way, leave] of Object.entries(ALL_OUT)) {
    const w = world(host), how = KINDS['one inside a companion'], window = await w.open();
    await window.host.save(MINE, writeMade({ design: { ...build(SOURCE, { name: 'Pebble' }).design, id: MINE, name: 'Pebble', group: 'Yours' }, source: SOURCE, built: true }), 0); await pause(200);
    const me = await menuIn(window, how);
    t.after(() => { me.gone(); for (const one of [...w.windows]) one.close(); w.app?.restart(); });
    const before = { drafts: Object.fromEntries(w.drafts()), made: Object.fromEntries(w.made()) };
    assert.deepEqual([Object.keys(before.drafts), Object.keys(before.made)], [[], [MINE]]);
    me.menu.edit(window.runtime.inspect.all[MINE]).does(); await me.laid(); me.click('tab:moves'); await until(() => me.find('own:make'), 'the way to one of its own');
    await how.new(me); await takes(me, how); await looksAt(me, how); await leave(me, how);
    assert.deepEqual({ drafts: Object.fromEntries(w.drafts()), made: Object.fromEntries(w.made()) }, before, `${host}, ${way}`);
    // And changed there is one.
    if (way !== 'Back') continue;
    await how.new(me); await takes(me, how); paints(me); await leave(me, how);
    assert.deepEqual([...w.drafts().keys()], [MINE]);
  }
});
