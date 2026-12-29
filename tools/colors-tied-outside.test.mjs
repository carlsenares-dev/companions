// The pictures of an animation are painted in the companion's own colors: when somebody gives its body another color, the body in the pictures has it, too, and
// each skin colors them as it colors the companion. That tie is there for good, whatever is done with the animation, as long as the drawing of the companion is
// the very same: also in a companion from before colors had names. What has to hold:
//   - used, brought back, copied or put back, with strokes and without: the same squares of its pictures go along with the same colors, in each skin too
//   - so do those of its other animations, and nothing else about them changes
//   - a color somebody chose that only happens to be the same goes along with nothing
//   - the body was changed meanwhile: the pictures show the colors they were painted in, or the new one of the very color they go along with, where its name proves it
//
//   node --test tools/colors-tied-outside.test.mjs          (EVERY=1: every way with every animation, some minutes; without it, one in seventeen)
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { quietly } from './lib/skin-hosts.mjs';                            // (first: it brings what the engine needs of a page while it loads)
import { animate, BODY, BOW, DANCE, designOf, differences, done, draw, HOP, HOSTS, ID, isOn, listIn, ok, pebble, playIn, rowsOf, short, shown, SLEEP, sourceOf, start, tiesOf, until, WALK, wornOtherwise } from './lib/actions-outside.mjs';
import { bring, later, removed, undo, whole } from './lib/deleted-outside.mjs';
import { calledOtherwise, drawnIn } from './lib/drawn-sources.mjs';
import { changeColor, keepPlay, playToOpen } from '../maker/source.js';

mock.timers.enable({ apis: ['setTimeout'] });
const EVERY = !!process.env.EVERY, OLD = ['new', 'none', 'twins'], GREEN = '#8ce99a';
const lettersOf = play => new Set(play.pictures.flatMap(({ art }) => [...art.join('').replaceAll('.', '')]));
const free = source => [...'uvxyzXYZ'].find(ch => !Object.hasOwn(source.colors, ch));

// ---------- the companion ----------
// The body in the pictures of Hop is in a letter of its own that goes along with the body's. In Nap a square has the body's color by chance: somebody chose it.
const STRAY = [2, 0], sources = new Map();
const swapped = (out, from, to) => ({ ...out, play: { ...out.play, pictures: out.play.pictures.map(one => ({ ...one, art: one.art.map(row => row.replaceAll(from, to)) })) } });
const withSquare = (out, [c, r], ch) => ({ ...out, play: { ...out.play, pictures: out.play.pictures.map((one, i) => (i ? one : { ...one, art: one.art.map((row, y) => (y === r ? row.slice(0, c) + ch + row.slice(c + 1) : row)) })) } });
const bodyIn = source => [...drawnIn(source)].find(ch => source.colors[ch] === BODY);
function given(source, id) { const { play, colors, follows } = playToOpen(source, designOf(source), id); return { play, colors, follows }; }
function painted(names) {
  if (sources.has(names)) return sources.get(names);
  let source = pebble(names);
  const take = out => { const next = keepPlay(source, out, {}); assert.equal(next.problem, null); source = names === 'all' || names === 'new' ? next.source : (({ names: _, ...rest }) => rest)(next.source); };
  let out = given(source, HOP), letter = free(source);
  const body = bodyIn(source);
  take(swapped({ ...out, colors: { ...out.colors, [letter]: BODY }, follows: { ...out.follows, [letter]: body } }, body, letter));
  out = given(source, SLEEP); letter = free(source);
  take(withSquare({ ...out, colors: { ...out.colors, [letter]: BODY } }, STRAY, letter));
  sources.set(names, source);
  return source;
}

// ---------- what goes along ----------
const tiesIn = (source, id) => tiesOf(source).get(id);
const looks = (source, id) => shown(source, playIn(source, id));

test('What these tests go by: the body in the pictures goes along with the body, also by a letter of its own, and a color that is the same by chance doesn’t', () => {
  for (const names of ['all', ...OLD]) {
    const source = painted(names), plain = pebble(names), body = bodyIn(source), said = Object.keys(source.names ?? {});
    assert.deepEqual([said.includes(body), said.length > 0], { all: [true, true], new: [false, true], none: [false, false], twins: [false, false] }[names], names);
    for (const id of [WALK, SLEEP, HOP, BOW, DANCE]) assert.ok(tiesIn(source, id)[body].length > 20, `${names}: ${short(id)} goes along with the body`);
    assert.deepEqual(tiesIn(source, HOP), tiesIn(plain, HOP)); assert.ok(!lettersOf(playIn(source, HOP)).has(body) && Object.values(source.follows).includes(body), 'by a letter of its own');
    assert.deepEqual(tiesIn(source, SLEEP), tiesIn(plain, SLEEP)); assert.equal(looks(source, SLEEP)[0].art[STRAY[1]].split(' ')[STRAY[0]], BODY, 'one square has that color by chance');
    assert.equal([...drawnIn(source)].filter(ch => source.colors[ch] === BODY).length, names === 'twins' ? 2 : 1);
  }
});

// ---------- used ----------
// What happens in the other window between opening and “Use it”. but: whose pictures get another stroke there.
const BETWEEN = {
  nothing: {},
  'another one is used': { does: async (two, w) => { const it = await animate(two, { of: DANCE, w }); await it.keeps(); ok(await it.uses()); }, but: [DANCE] },
  'a new one is used': { does: async (two, w) => { const it = await animate(two, { as: 'attack', w }); await it.keeps(); ok(await it.uses()); } },
  'another one is switched on': { does: async two => { ok(await until(two.animations.turn(ID, BOW, true, listIn(two)))); } },
  'another one is chosen instead': { does: async two => { ok(await until(two.animations.pick(ID, 'walk', null, listIn(two)))); }, no: [WALK] },
  'another one is called something else': { does: async two => { ok(await until(two.animations.rename(ID, BOW, 'Skip', listIn(two)))); } },
  'another one is deleted': { does: async two => { await removed(two, BOW); }, gone: [BOW], no: [BOW] },
  'another one is deleted and brought back': { does: async two => { await removed(two, BOW); ok(await until(bring(two, whole(await rowsOf(two))[0]))); }, no: [BOW] },
  'this one is switched off': { does: async (two, w, of) => { if (of) ok(await until(two.animations.turn(ID, of, false, listIn(two)))); }, no: [WALK, SLEEP] },
  'this one is called something else': { does: async (two, w, of) => { if (of) ok(await until(two.animations.rename(ID, of, 'Skip', listIn(two)))); } },
  'this one is deleted, and Undo': { does: async (two, w, of) => { if (of) ok(await until(undo(two, await removed(two, of)))); } },
};
// The body gets another color in the pixel editor, and that is used: every tied square has it, no other, and the skins show what they showed.
async function recolored(w, window, what) {
  const before = sourceOf(w), letter = bodyIn(before), body = await draw(window, { w });
  body.does(source => changeColor(source, letter, GREEN)); body.step(); await body.keeps();
  assert.equal((await body.uses()).became, 'kept', what);
  const after = sourceOf(w);
  for (const play of before.plays) {
    const tied = new Set(tiesIn(before, play.id)[letter]);
    assert.deepEqual(looks(after, play.id).map(({ art }) => art), looks(before, play.id).map(({ art }, i) => art.map((row, r) => row.split(' ').map((color, c) => (tied.has(`${i}: ${c},${r}`) ? GREEN : color)).join(' '))), `${what}: ${short(play.id)}, once the body is green`);
  }
}
// Nothing but this one is another one than before. but: which ones have other pictures by now, gone: which ones aren't there.
function othersStay(before, after, id, what, { but = [], gone = [] } = {}) {
  assert.deepEqual(differences(before, after).filter(one => one === 'body' || one === 'skins'), [], what);
  assert.deepEqual(calledOtherwise(before, after), [], `${what}: a color of the drawing has another name`);
  for (const { id: its } of before.plays) if (its !== id && !gone.includes(its)) {
    assert.deepEqual(tiesIn(after, its), tiesIn(before, its), `${what}: ${short(its)} goes along with the same colors`);
    if (!but.includes(its)) assert.deepEqual(looks(after, its), looks(before, its), `${what}: ${short(its)} looks as it did`);
  }
  assert.deepEqual(wornOtherwise(before, after, [id, ...but, ...gone]), [], `${what}: in a skin`);
}
const each = (title, run) => { for (const kind of HOSTS) for (const names of ['all', ...OLD]) if (EVERY || names !== { preview: 'twins', app: 'new' }[kind]) test(`${title} (${kind}, ${{ all: 'every color has a name', new: 'the drawing is from before there were names', none: 'all of it is from before there were names', twins: 'from before, with two colors that are equal' }[names]})`, () => quietly(async () => {
  const wrong = [], tries = async (what, does) => { try { await does(); } catch (error) { wrong.push(`${what} | ${(error.code === 'ERR_ASSERTION' ? error.message : error.stack).split('\n').slice(0, error.code === 'ERR_ASSERTION' ? 1 : 3).join(' ')}`); } };
  await run(() => start(kind, painted(names)), names, tries, ['all', ...OLD].indexOf(names) + HOSTS.indexOf(kind));
  assert.deepEqual(wrong, []);
})); };

each('Used, it goes along with what it went along with, whatever happened to the others meanwhile', async (make, names, tries, from) => {
  let turn = from;
  for (const of of [WALK, SLEEP, HOP, BOW, null]) for (const strokes of [0, 1, 2]) for (const isReopened of [false, true]) for (const [name, { does, but = [], gone = [], no = [] }] of Object.entries(BETWEEN)) {
    if (no.includes(of) || (!of && /^this one/.test(name)) || (isReopened && !strokes)) continue;
    if (!EVERY && turn++ % 17) continue;
    const what = `${of ? short(of) : 'a new one'}, ${strokes} strokes${isReopened ? ', opened again the next day' : ''}, meanwhile ${name}`;
    await tries(what, async () => {
      const { w, one } = await make(), before = sourceOf(w);
      let window = one, it = await animate(window, of ? { of, w } : { as: 'idle', w });
      for (let i = 0; i < strokes; i++) await it.keeps();
      if (!of && !strokes) it.step();
      if (isReopened) { it.stop(); window = await w.restart(); it = await animate(window, { of: it.id, w }); }
      await does?.(await w.open(), w, of);
      // (The drawing is the very same, so it's as if nothing had happened meanwhile.)
      const wanted = keepPlay(before, it.out(), {}).source, id = it.id, answer = await it.uses();
      assert.equal(answer.refused?.text, undefined, 'it can be used');
      const after = sourceOf(w), as = answer.became === 'kept' ? (answer.id ?? id) : answer.id;
      assert.deepEqual(looks(after, as), looks(wanted, id), 'its pictures show what was painted');
      assert.deepEqual(tiesIn(after, as), tiesIn(wanted, id), 'it goes along with the same colors');
      // (The figure it's painted on has the skins' colors in each skin: as the one it was, but for the squares somebody painted.)
      if (of && !strokes) assert.deepEqual(wornOtherwise({ ...before, plays: [playIn(before, of)] }, { ...after, plays: after.plays.map(play => (play.id === as ? { ...play, id: of } : { ...play, id: `${play.id}x` })) }), [], 'in each skin');
      othersStay(before, after, as, what, { but, gone });
      await recolored(w, await w.restart(), what);
      done(w);
    });
  }
});

// ---------- other ways it's written again ----------
const WAYS = {
  'deleted, and Undo': async (one, w, of) => { ok(await until(undo(one, await removed(one, of)))); },
  'deleted, and brought back': async (one, w, of) => { await removed(one, of); ok(await until(bring(one, whole(await rowsOf(one))[0]))); },
  'deleted, and brought back the next day': async (one, w, of) => { await removed(one, of); const next = await w.restart(); ok(await until(bring(next, whole(await rowsOf(next))[0]))); },
  'deleted, another one is used and one is deleted, and brought back': async (one, w, of) => {
    await removed(one, of);
    const other = of === WALK ? SLEEP : WALK, it = await animate(one, { of: other, w }); ok(await it.uses());
    await removed(one, DANCE);
    ok(await until(bring(one, whole(await rowsOf(one)).find(({ row }) => row.id === of)))); ok(await until(bring(one, whole(await rowsOf(one)).find(({ row }) => row.id === DANCE))));
  },
  'its unfinished changes are discarded, brought back and used': async (one, w, of) => {
    const it = await animate(one, { of, w }); await it.keeps(); it.stop();
    const { rev } = ok(await until(one.animations.discard(ID, of))); ok(await until(one.animations.undoDiscard(ID, of, rev)));
    const again = await animate(one, { of, w }); assert.equal(again.n, it.n); ok(await again.uses());
  },
  'the companion is deleted and brought back with its unfinished changes, and they are used': async (one, w, of) => {
    const it = await animate(one, { of, w }); await it.keeps(); it.stop();
    const { rev } = ok(await until(one.drafts.remove(ID))); ok(await until(one.drafts.restore(ID, rev))); await later();
    const again = await animate(one, { of, w }); assert.equal(again.n, it.n); ok(await again.uses());
  },
  'opened and used three times': async (one, w, of) => { for (let i = 0; i < 3; i++) { const it = await animate(one, { of, w }); await it.keeps(); ok(await it.uses()); it.stop(); } },
  'copied': async (one, w, of) => { const { id } = ok(await until(one.animations.copy(ID, of, 'Copy', listIn(one)))); return id; },
};
each('Deleted and back, copied, or put back: it goes along with what it went along with', async (make, names, tries, from) => {
  let turn = from;
  for (const of of [WALK, SLEEP, HOP]) for (const [name, does] of Object.entries(WAYS)) {
    if (!EVERY && turn++ % 3) continue;
    await tries(`${short(of)}, ${name}`, async () => {
      const { w, one } = await make(), before = sourceOf(w), id = (await does(one, w, of)) ?? of, after = sourceOf(w);
      assert.deepEqual(tiesIn(after, id), tiesIn(before, of), 'it goes along with the same colors');
      if (!/used/.test(name)) assert.deepEqual(looks(after, id), looks(before, of), 'it looks as it did');
      othersStay(before, after, id, name);
      if (id !== of) assert.deepEqual([looks(after, of), tiesIn(after, of)], [looks(before, of), tiesIn(before, of)], 'the one it was copied from');
      await recolored(w, await w.restart(), name);
      done(w);
    });
  }
});

// What a person would lose: they delete an animation, do something else on the page and press Undo. It's back and looks as it did, but once they give the body
// another color, this one goes on in the old one.
each('Deleted, something else is done on the page, and then Undo: it goes along with what it went along with', async (make, names, tries) => {
  const between = {
    'another one is called something else': one => one.animations.rename(ID, SLEEP, 'Skip', listIn(one)), 'one is switched off': one => one.animations.turn(ID, DANCE, false, listIn(one)), 'another one is deleted': one => one.animations.remove(ID, SLEEP, listIn(one)),
    'the pointer is switched': one => one.animations.pointer(ID, true, listIn(one)), 'another one is used': async (one, w) => { const it = await animate(one, { of: SLEEP, w }); await it.keeps(); return it.uses(); },
  };
  for (const of of [BOW, HOP]) for (const [name, does] of Object.entries(between)) await tries(`${short(of)}, ${name}`, async () => {
    const { w, one } = await make(), before = sourceOf(w), gone = await removed(one, of);
    ok(await until(Promise.resolve(does(one, w)))); ok(await until(undo(one, gone)));
    const after = sourceOf(w);
    assert.deepEqual(looks(after, of), looks(before, of), 'it looks as it did');
    assert.deepEqual(tiesIn(after, of), tiesIn(before, of), 'it goes along with the same colors');
    done(w);
  });
});

// ---------- the body is another one by then ----------
const CHANGES = { 'its body is green': source => changeColor(source, bodyIn(source), GREEN), 'something is painted on its head': source => source };
each('The drawing was changed and used meanwhile: the pictures show what was painted, or the new color of what they go along with by its name', async (make, names, tries, from) => {
  let turn = from;
  for (const [change, does] of Object.entries(CHANGES)) for (const of of [WALK, SLEEP, HOP, null]) for (const way of of ? ['used', 'used without a stroke', 'brought back'] : ['used']) {
    if (!EVERY && turn++ % 2) continue;
    await tries(`${of ? short(of) : 'a new one'}, ${way}, ${change}`, async () => {
      const { w, one } = await make(), two = await w.open(), before = sourceOf(w), letter = bodyIn(before), it = way === 'brought back' ? null : await animate(one, of ? { of, w } : { as: 'idle', w });
      if (it && way === 'used') await it.keeps(); else if (!it) await removed(one, of);
      const painted = it ? keepPlay(before, it.out(), {}).source : before, id = it?.id ?? of, was = looks(painted, id), tied = new Set(tiesIn(painted, id)[letter]);
      const body = await draw(two, { w }); body.does(does); await body.keeps(); assert.equal((await body.uses()).became, 'kept');
      const meanwhile = sourceOf(w), answer = ok(await (it ? it.uses() : until(bring(one, whole(await rowsOf(one))[0])))), after = sourceOf(w), as = answer.id ?? id;
      const isGreen = change === 'its body is green', green = was.map(({ art }, i) => art.map((row, r) => row.split(' ').map((color, c) => (tied.has(`${i}: ${c},${r}`) ? GREEN : color)).join(' '))), arts = looks(after, as).map(({ art }) => art);
      assert.deepEqual(arts, isGreen && names === 'all' ? green : was.map(({ art }) => art), 'its pictures');
      if (names === 'all') assert.deepEqual(tiesIn(after, as), tiesIn(painted, id), 'by the names it still goes along');
      for (const { id: its } of meanwhile.plays) if (its !== as) assert.deepEqual([looks(after, its), tiesIn(after, its)], [looks(meanwhile, its), tiesIn(meanwhile, its)], `${short(its)} is as it was`);
      assert.ok(as !== of || way !== 'used' || !isOn(before, playIn(before, of)) || isOn(after, playIn(after, as)), 'it’s still on');
      done(w);
    });
  }
});

// What a person would lose without names: the new square is in the very color of the body, but once the body gets another one, that square stays as it was.
const RED = '#e03131', number = (source, id, color) => looks(source, id).flatMap(({ art }) => art.flatMap(row => row.split(' '))).filter(one => one === color).length;
each('An unfinished animation is opened again once the body has another color, and a square is painted in it: that one goes along, and the others show what they were painted in', async (make, names, tries, from) => {
  let turn = from;
  for (const of of [WALK, SLEEP, HOP, null]) for (const how of ['opened again', 'the next day', 'its editor is open']) {
    if (!EVERY && turn++ % 2) continue;
    await tries(`${of ? short(of) : 'a new one'}, ${how}`, async () => {
      const { w, one } = await make(), before = sourceOf(w), letter = bodyIn(before);
      let window = one, it = await animate(one, of ? { of, w } : { as: 'idle', w });
      await it.keeps();
      const was = keepPlay(before, it.out(), {}).source, all = number(was, it.id, BODY), tied = names === 'all' ? tiesIn(was, it.id)[letter].length : 0;
      if (how !== 'its editor is open') it.stop();
      const recolors = async color => { const body = await draw(window, { w }); body.does(source => changeColor(source, letter, color)); await body.keeps(); assert.equal((await body.uses()).became, 'kept'); body.stop(); };
      await recolors(GREEN);
      if (how === 'the next day') window = await w.restart();
      if (how !== 'its editor is open') it = await animate(window, { of: it.id, w });
      // (In an editor that stays open the companion has the color it had when it was opened: what is painted in that one is as good as the squares before.)
      const isOpen = how === 'its editor is open', { art } = it.work.picture(), r = art.findIndex(row => row.includes('.'));
      it.work.choose(isOpen ? BODY : GREEN); it.work.press([art[r].indexOf('.'), r]); await it.keeps();
      const answer = ok(await it.uses()), id = answer.id ?? it.id, used = sourceOf(w), go = isOpen ? (names === 'all' ? tied + 1 : 0) : tied + 1, stay = all + 1 - go;
      assert.deepEqual([number(used, id, GREEN), number(used, id, BODY)], [go, stay], 'used');
      await recolors(RED);
      assert.deepEqual([RED, GREEN, BODY].map(color => number(sourceOf(w), id, color)), [go, 0, stay], 'the body is red');
      done(w);
    });
  }
});

// ---------- the drawing itself is worked on ----------
// A known limit: when the drawing and its page both had changes, the pictures of a companion from before colors had names stop going along with its colors. All of
// its animations are there and look as they were painted, but once the body gets another color, theirs has to be changed by hand.
each('Somebody paints on the companion and uses that: all its animations are there as they were painted, and go along with its colors where names prove it', async (make, names, tries) => {
  const press = go => async two => { ok(await until(go(two))); };
  const meanwhile = {
    nothing: {}, 'the app is started again': { isReopened: true },
    'one is used without a stroke': { does: async (two, w) => { ok(await (await animate(two, { of: HOP, w })).uses()); } },
    'one is drawn on and used': { does: async (two, w) => { const it = await animate(two, { of: WALK, w }); await it.keeps(); ok(await it.uses()); }, isBoth: true },
    'one is deleted': { does: press(two => two.animations.remove(ID, HOP, listIn(two))), isBoth: true },
    'one is deleted and brought back': { does: async two => { await removed(two, HOP); ok(await until(bring(two, whole(await rowsOf(two))[0]))); }, isBoth: true },
    'one is called something else, and the app is started again': { does: press(two => two.animations.rename(ID, BOW, 'Skip', listIn(two))), isBoth: true, isReopened: true },
    'one is switched on': { does: press(two => two.animations.turn(ID, BOW, true, listIn(two))), isBoth: true },
    'one is copied': { does: press(two => two.animations.copy(ID, BOW, 'Two', listIn(two))), isBoth: true },
    'another way to walk is chosen': { does: press(two => two.animations.pick(ID, 'walk', null, listIn(two))), isBoth: true },
  };
  for (const [name, { does, isReopened, isBoth }] of Object.entries(meanwhile)) await tries(`meanwhile ${name}`, async () => {
    const { w, one } = await make(), body = await draw(one, { w });
    await body.keeps(); await does?.(await w.open(), w);
    const before = sourceOf(w), window = isReopened ? await w.restart() : one, it = isReopened ? await draw(window, { w }) : body;
    await it.keeps(); assert.equal((await it.uses()).became, 'kept');
    const after = sourceOf(w), isLimit = isBoth && names !== 'all';
    assert.deepEqual(after.plays.map(play => [play.id, play.name, isOn(after, play)]), before.plays.map(play => [play.id, play.name, isOn(before, play)]), 'the same ones, each once');
    for (const { id } of before.plays) {
      assert.deepEqual(looks(after, id), looks(before, id), `${short(id)} looks as it did`);
      if (!isLimit) assert.deepEqual(tiesIn(after, id), tiesIn(before, id), `${short(id)} goes along with the same colors`);
    }
    assert.deepEqual(wornOtherwise(before, after), [], 'in a skin');
    if (!isLimit) await recolored(w, await w.restart(), name);
    done(w);
  });
});

// What a person would lose: the drawing is the very one that was there, and even so all of its animations stop going along with its colors. (Without names, and
// only when something was done on the page while the drawing was open.)
each('The drawing is used and nothing new is on it: its animations go along with its colors as before', async (make, names, tries) => {
  const ways = {
    'nothing was painted since it was opened': async (one, w) => draw(one, { w }),
    'it was used already': async (one, w) => { const it = await draw(one, { w }); await it.keeps(); assert.equal((await it.uses()).became, 'kept'); return it; },
  };
  for (const [name, does] of Object.entries(ways)) await tries(name, async () => {
    const { w, one } = await make(), it = await does(one, w), two = await w.open();
    ok(await until(two.animations.rename(ID, BOW, 'Skip', listIn(two))));
    const before = sourceOf(w); assert.equal(ok(await until(it.use())).became, 'kept');
    const after = sourceOf(w);
    assert.deepEqual(differences(before, after).filter(what => !/ pictures$/.test(what)), [], 'nothing is another one');
    for (const { id } of before.plays) assert.deepEqual([looks(after, id), tiesIn(after, id)], [looks(before, id), tiesIn(before, id)], `${short(id)} looks as it did and goes along with the same colors`);
    done(w);
  });
});
