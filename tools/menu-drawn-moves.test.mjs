// Actions on the kept companion, over the app's and preview's stores.
import { movesPage } from './lib/moves-page.mjs';
import { press } from './lib/pretend-page.mjs';
import { world, quietly } from './lib/skin-hosts.mjs';
import { settle } from './lib/skin-windows.mjs';
import { ID, NAME, ROWS, A, B, small, put, sourceIn, designOf } from './lib/drawn-skins.mjs';
import { flat, playId } from './lib/made-plays.mjs';
import { filesIn, draftIds, designOf as oldDesign } from './old-drawings/fixtures.mjs';
import { changeColor, keepPlay, pickMove, setKind, setPart } from '../maker/source.js';
import { checkInScene } from '../maker/scene-check.js';
import { prepare } from '../maker/scene-moves.js';
import { GROUND, groundAt, scaleFor } from '../maker/film-moves.js';
import { make } from '../ui/menu/pages/make.js';
import { createPlace } from '../ui/menu/place.js';
import { withOwn } from '../ui/menu/pages/moves-own.js';
import { movesOf } from '../ui/menu/pages/moves-list.js';
import { forAll } from '../engine/activity.js';
import { STRINGS } from '../ui/strings.js';
import assert from 'node:assert/strict';
import test from 'node:test';

const ready = (as, move) => `ready:${ID}:${as}:${move ?? 'plain'}`;
const mark = (as, move) => 'does:' + ready(as, move);
const more = group => `more:${ID}:${group}`;
const local = id => ID + ':' + id;
const own = n => local(playId(n));
const animation = (source, as, n, rows = ROWS) => ({
  play: flat(as, as === 'walk' ? [rows, rows] : [rows], { n }), colors: source.colors, follows: {},
});
function add(source, as, n, rows) {
  const result = keepPlay(source, animation(source, as, n, rows), { pick: true });
  assert.equal(result.problem, null);
  return result.source;
}
async function start(t, host, source = small(), options = {}) {
  const disk = world(host), win = await disk.open();
  t.after(() => { for (const w of [...disk.windows]) w.close(); });
  await put(win, source);
  await win.animations.ready;
  await win.animations.loadActionNames();
  const page = await movesPage(t, win, { chosen: ID, ...options });
  const saved = () => sourceIn(disk);
  const writes = () => win.asked.filter(([name]) => name === 'made.save').length;
  return { disk, win, page, saved, writes };
}
function shown(page, as, move) {
  const { does, all, place } = page, me = all[ID];
  return withOwn({ does, place, me }, movesOf(does.runtime, me)).groups.flatMap(group => group.rows).find(row => row.id === ready(as, move));
}
async function other(disk) {
  const win = await disk.open();
  await win.animations.ready;
  return win;
}
async function body(win, source) {
  await win.drafts.open(ID);
  assert.equal((await win.drafts.use(ID, { name: NAME, source, design: designOf(source) })).id, ID);
  await settle();
}

test('a drawn walk stands on the same ground as the ready walk at both pixel densities', async t => {
  const { IntersectionObserver, devicePixelRatio } = globalThis;
  t.after(() => Object.assign(globalThis, { IntersectionObserver, devicePixelRatio }));
  globalThis.IntersectionObserver = undefined;                  // paint on the first look
  const floors = [], pen = Object.getPrototypeOf(document.createElement('canvas').getContext('2d')), fill = pen.fillRect;
  t.mock.method(pen, 'fillRect', function (x, y, w, h) {
    if (this.fillStyle === GROUND) floors.push([w, y]);
    fill.call(this, x, y, w, h);
  });
  const { page } = await start(t, 'preview', add(small(), 'walk', 1));
  await page.key(more('walk'));
  for (const dots of [1, 2]) {
    globalThis.devicePixelRatio = dots;
    page.render();
    const height = 64 * dots, width = 128 * dots, scale = scaleFor(page.all[ID], 88 * dots, height);
    for (const key of ['own:' + own(1), 'show:' + ready('walk', 'walk')]) {
      const canvas = page.find(key).querySelector('canvas');
      assert.deepEqual([canvas.width, canvas.height], [width, height]);
    }
    assert.deepEqual(floors.at(-1), [width, height - groundAt(scale)]);
  }
});

for (const host of ['app', 'preview']) {
  for (const ways of ['tiles', 'groups']) test(host + ' ' + ways + ' previews and chooses each ready moment, one write and one Undo', async t => {
    const { page, saved, writes } = await start(t, host, small(), { ways });
    const first = saved();
    for (const [group, as, move, key] of [
      ['walk', 'walk', 'profile', 'near'], ['walk', 'hop', 'bounce', 'hop'], ['sleep', 'sleep', 'sit', 'nap'],
      ['attacks', 'attack', 'bite', 'pests:bug'], ['free', 'pointer', 'fetchball', 'pointer'],
      ['free', 'idle', 'peekaboo', 'peekaboo'], ['travel', 'travel', 'teleport', 'teleport'],
    ]) {
      if (ways === 'groups' && !page.place.isOpen('moves:' + group)) await page.key('moves:' + group);
      if (!page.find(mark(as, move))) await page.key(more(group));
      const before = writes(), picture = 'show:' + ready(as, move);
      await page.key(picture);
      assert.equal(page.focus(), picture);
      const played = page.played.at(-1);
      assert.equal(played.key, key);
      const design = await checkInScene(played.design);
      assert.equal(design.id, ID);
      assert.ok([design.moves[as]].flat().includes(move));
      if (as === 'hop') assert.equal(prepare({}, key, played.how, { floor() {}, stand() {} }).key, 'near');
      assert.deepEqual([writes(), saved()], [before, first]);
      const button = mark(as, move), was = page.isOn(button);
      await page.key(button);
      assert.equal(page.focus(), button);
      assert.equal(writes(), before + 1);
      assert.equal(page.isOn(button), !was);
      assert.equal([saved().picks[as]].flat().includes(move), !was);
      assert.ok(await page.back());
      assert.equal(page.focus(), button);
      assert.deepEqual(saved(), first);
    }
    assert.equal(page.find('does:peekaboo'), null);
    assert.equal(page.find('does:pointer'), null);
    if (ways === 'tiles') assert.ok(page.find('does:party.join'));
  });

  for (const ways of ['tiles', 'groups']) test(host + ' ' + ways + ' one More reveals all moments and moves focus to the first new picture', async t => {
    const { page, saved, writes } = await start(t, host, add(small(), 'walk', 1), { ways });
    if (ways === 'groups') await page.key('moves:walk');
    const before = writes(), first = saved(), group = page.part('walk');
    const when = () => group.querySelectorAll('.when').map(el => el.textContent);
    const controls = () => group.querySelectorAll('[data-focus]').map(el => el.dataset.focus);
    const walk = mark('walk', 'walk'), hop = mark('hop', null);
    assert.deepEqual(controls().slice(-2), [more('walk'), 'moves:new:walk']);
    assert.deepEqual(controls().filter(key => key.startsWith('does:')), ['does:' + own(1), hop]);
    assert.deepEqual(when(), ['When it walks', 'When it hops']);
    const spoken = key => page.find(key).getAttribute('aria-label');
    assert.match(spoken('does:' + own(1)), /When it walks/);
    assert.equal(spoken(hop), 'Hops, When it hops');
    await page.key(more('walk'));
    assert.equal(page.focus(), 'show:' + ready('walk', 'walk'));
    assert.deepEqual(when(), []);
    assert.equal(spoken(mark('walk', 'hop')), 'Hops, When it walks');
    assert.equal(spoken(hop), 'Hops, When it hops');
    assert.match(spoken('show:' + ready('hop', null)), /When it hops/);
    assert.match(spoken('does:' + own(1)), /When it walks/);
    assert.deepEqual(group.querySelectorAll('.yours').map(el => el.textContent), ['When it walks', 'When it hops']);
    assert.equal(page.find(more('walk')), null);
    assert.ok(page.find(mark('walk', 'dash')) && page.find(mark('hop', 'slowhop')));
    assert.deepEqual([writes(), saved()], [before, first]);
    await page.key(walk);
    assert.equal(saved().picks.walk, 'walk');
    assert.equal(page.focus(), walk);
    assert.equal(page.isOn(hop), true);
    await page.back();
    assert.deepEqual(saved(), first);
    if (ways === 'groups') await page.key('moves:free');
    const peek = mark('idle', 'peekaboo'), row = page.find(peek);
    await page.key(peek);
    assert.equal(page.find(peek), row);
    assert.equal(page.focus(), peek);
    assert.ok(!saved().picks.idle.includes('peekaboo'));
    page.place.go('one', { id: ID, tab: 'moves' });
    page.render();
    assert.equal(page.find(peek), null);
    await page.back();
    assert.deepEqual(saved(), first);
    assert.ok(page.isOn(peek));
  });

  for (const ways of ['tiles', 'groups']) test(host + ' ' + ways + ' general travel has one tile and its switches live in Basics', async t => {
    const { page, saved } = await start(t, host, small(), { ways });
    if (ways === 'groups') await page.key('moves:travel');
    const first = saved(), general = mark('travel', 'general');
    assert.ok(page.isOn(general));
    assert.deepEqual(page.part('travel').querySelectorAll('.when'), []);
    assert.equal(page.find('does:jetpack'), null);
    await page.key(more('travel'));
    await page.key(mark('travel', 'teleport'));
    assert.deepEqual(saved().picks.travel, ['teleport']);
    assert.equal(page.isOn(general), false);
    await page.key(general);
    assert.deepEqual(saved().picks.travel, []);
    await page.back();
    assert.deepEqual(saved().picks.travel, ['teleport']);
    await page.back();
    assert.deepEqual(saved(), first);
    await page.key('moves:basics');
    for (const id of ['jetpack', 'hook', 'wormhole', 'skywindows', 'parachute']) {
      const key = 'does:' + id;
      assert.ok(page.part('basics').contains(page.find(key)));
      await page.key(key);
      page.render();
      assert.equal(page.isOn(key), false);
      assert.deepEqual(saved(), first);
      await page.back();
      page.render();
      assert.ok(page.isOn(key));
    }
    if (ways === 'tiles') for (const key of ['party.join', 'party.host', 'fight.duel']) {
      assert.ok(page.find('does:' + key).closest('.below'));
    }
  });

  test(host + ' groups with ready moves have no changing count, Basics keeps its count', async t => {
    const { page } = await start(t, host, small(), { ways: 'groups' });
    const check = () => {
      assert.equal(page.part('free').querySelector('.count'), null);
      assert.equal(page.part('travel').querySelector('.count'), null);
      assert.ok(page.part('basics').querySelector('.count'));
    };
    check();
    await page.key('moves:free');
    check();
    await page.key(more('free'));
    check();
  });

  test(host + ' general travel stays marked beside a drawn trip until a ready trip is picked', async t => {
    const { page, saved, writes } = await start(t, host, add(small(), 'travel', 1));
    const general = mark('travel', 'general'), trip = 'does:' + own(1), before = writes(), first = saved();
    assert.ok(page.isOn(trip) && page.isOn(general));
    assert.notEqual(page.why(general), STRINGS['editor.general']);
    await page.key(general);
    assert.deepEqual([writes(), saved()], [before, first]);
    await page.key(more('travel'));
    await page.key(mark('travel', 'teleport'));
    assert.equal(page.isOn(general), false);
    assert.ok(page.isOn(trip));
    await page.key(general);
    assert.ok(page.isOn(trip) && page.isOn(general));
    assert.deepEqual(saved().picks.travel, [playId(1)]);
  });

  test(host + ' pointer play inherits on for everyone until switched off here', async t => {
    const { page, win, saved } = await start(t, host);
    const key = mark('pointer', null), first = saved(), events = forAll.events;
    t.after(() => { forAll.events = events; });
    assert.equal(page.isOn(key), false);
    assert.equal(win.animations.list(ID).pointerSwitch, null);
    forAll.events = { pointer: true };
    const options = page.does.runtime.getOptions;
    page.does.runtime.getOptions = () => ({ ...options(), events: forAll.events });
    page.render();
    assert.ok(page.isOn(key));
    await page.key(key);
    assert.equal(page.isOn(key), false);
    assert.equal(win.animations.list(ID).pointerSwitch, false);
    assert.deepEqual(saved().picks, first.picks);
    await page.back();
    assert.equal(win.animations.list(ID).pointerSwitch, null);
    assert.ok(page.isOn(key));
  });

  test(host + ' own choices, names, copies and deletion with unfinished paint', async t => {
    const { page, saved, win, disk } = await start(t, host, add(add(small(), 'sleep', 1), 'sleep', 2));
    const first = saved(), one = own(1);
    assert.ok(page.find('own:' + one).querySelector('canvas'));
    assert.equal(page.find('does:sleep'), null);
    assert.deepEqual(await page.menu(one), ['Change', 'Rename', 'Copy', 'Delete']);
    await page.click('own:more:' + one);
    await page.key('own:' + one);
    assert.equal((await checkInScene(page.played.at(-1).design)).plays[0].id, playId(1));
    assert.deepEqual(saved(), first);
    await page.key('does:' + one);
    assert.equal(saved().picks.sleep, playId(1));
    assert.equal(page.isOn('does:' + own(2)), false);
    assert.equal(page.focus(), 'does:' + one);
    await page.back();
    assert.deepEqual(saved(), first);
    await page.types(one, 'Curl up');
    assert.equal(saved().plays[0].name, 'Curl up');
    assert.equal(page.focus(), 'own:' + one);
    await page.back();
    assert.deepEqual(saved(), first);
    await page.choose(one, 'Copy');
    assert.equal(saved().plays.length, 3);
    assert.equal(saved().picks.sleep, playId(2));
    await page.back();
    assert.deepEqual(saved(), first);
    await page.choose(own(2), 'Change');
    const changed = animation(first, 'sleep', 2, ROWS.map(row => '.' + row.slice(1)));
    page.editor.draws(changed, 'Curl');
    await win.drafts.flush();
    page.editor.goBack(); await settle();
    const unfinished = () => win.animations.list(ID).animations[1]?.draft;
    assert.ok(unfinished());
    await page.choose(own(2), 'Discard changes', { byKey: true });
    assert.equal(unfinished(), false);
    await page.back();
    assert.ok(unfinished());
    await page.choose(own(2), 'Delete', { byKey: true });
    assert.equal(page.focus(), 'own:undo:' + own(2));
    assert.equal(saved().plays.length, 1);
    assert.equal(saved().picks.sleep, undefined);
    await page.key('own:undo:' + own(2));
    assert.equal(page.focus(), 'own:' + own(2));
    assert.deepEqual(saved(), first);
    assert.ok(unfinished());
    await page.choose(own(2), 'Change');
    assert.deepEqual(page.editor.given.play.pictures, changed.play.pictures);
    assert.equal(disk.made().size, 1);
  });

  for (const typed of [false, true]) test(host + ' a page rename follows unfinished paint unless the editor named it, typed ' + typed, async t => {
    const { page, win, disk, saved } = await start(t, host, add(small(), 'sleep', 1));
    const id = playId(1), changed = animation(saved(), 'sleep', 1, ROWS.map(row => '.' + row.slice(1)));
    await page.choose(own(1), 'Change');
    page.editor.draws(changed, typed ? 'Mine' : page.editor.given.name);
    await win.drafts.flush();
    page.editor.goBack(); await settle();
    await page.types(own(1), 'Curl up');
    await page.choose(own(1), 'Change');
    assert.equal(page.editor.given.name, typed ? 'Mine' : 'Curl up');
    const two = await other(disk);
    assert.equal((await two.animations.rename(ID, id, 'Tuck in', two.animations.list(ID))).refused, undefined);
    await settle();
    await page.editor.use(); await settle();
    assert.deepEqual(saved().plays.map(p => [p.id, p.name, p.pictures]), [[id, typed ? 'Mine' : 'Tuck in', changed.play.pictures]]);
    assert.equal(saved().picks.sleep, id);
    assert.equal(disk.drafts().size, 0);
  });

  for (const as of ['sleep', 'pointer']) test(host + ' a press on the ' + as + ' mark between drawing and Use keeps one animation and turns it on', async t => {
    const { page, win, saved } = await start(t, host, add(add(small(), as, 1), as, 2));
    const first = saved(), key = 'does:' + own(1);
    await page.choose(own(1), 'Change');
    page.editor.draws(animation(first, as, 1, ROWS.map(row => '.' + row.slice(1))), 'Later');
    await win.drafts.flush();
    page.editor.goBack(); await settle();
    await page.key(key);
    assert.ok(page.isOn(key));
    if (as === 'pointer') {
      await page.key(key);
      assert.equal(page.isOn(key), false);
    }
    await page.choose(own(1), 'Change');
    await page.editor.use(); await settle();
    assert.deepEqual(saved().plays.map(p => p.id), first.plays.map(p => p.id));
    assert.equal(saved().plays[0].name, 'Later');
    assert.equal(saved().picks[as], playId(1));
    assert.ok(page.isOn(key));
    if (as === 'pointer') assert.equal(win.animations.list(ID).pointerSwitch, true);
  });

  test(host + ' Use chooses a new sleep after a ready one was picked on the page', async t => {
    const { page, win, saved } = await start(t, host);
    await page.make('sleep');
    const { id } = page.editor.given, data = animation(saved(), 'sleep', 1);
    page.editor.draws({ ...data, play: { ...data.play, id } }, 'Curl');
    await win.drafts.flush();
    page.editor.goBack(); await settle();
    await page.key(more('sleep'));
    await page.key(mark('sleep', 'sit'));
    assert.equal(saved().picks.sleep, 'sit');
    await page.key('own:open:' + local(id));
    await page.editor.use(); await settle();
    assert.deepEqual(saved().plays.map(p => p.id), [id]);
    assert.equal(saved().picks.sleep, id);
    assert.ok(page.isOn('does:' + local(id)));
  });

  test(host + ' the body can wait while an animation is made and used', async t => {
    const { page, win, saved } = await start(t, host);
    const first = saved(), changed = changeColor(first, A, '#884433');
    await win.drafts.open(ID);
    win.drafts.keep(ID, changed, NAME);
    await win.drafts.flush();
    await page.make('sleep');
    const { id, colors } = page.editor.given;
    assert.equal(colors[A], first.colors[A]);
    const data = animation(first, 'sleep', 1);
    page.editor.draws({ ...data, play: { ...data.play, id } }, 'Curl');
    await win.drafts.flush();
    page.editor.goBack(); await settle();
    assert.deepEqual(saved(), first);
    assert.equal(page.find('does:' + local(id)), null);
    await page.types(local(id), 'Tuck in');
    assert.equal(win.animations.list(ID).drafts[0].name, 'Tuck in');
    await page.back();
    assert.equal(win.animations.list(ID).drafts[0].name, 'Curl');
    await page.key('own:open:' + local(id));
    await page.editor.use(); await settle();
    assert.equal(saved().picks.sleep, id);
    assert.equal(saved().colors[A], first.colors[A]);
    assert.equal(win.drafts.all().find(item => item.id === ID).source.colors[A], '#884433');
  });

  test(host + ' a second window changes the same choice, another choice, the name or the body', async t => {
    const arms = setPart(small(), 'front', 'arms', { how: 'added', row: 2, color: '#884433' });
    const { page, disk, saved } = await start(t, host, add(arms, 'sleep', 1)), two = await other(disk);
    for (const group of ['walk', 'sleep', 'attacks']) await page.key(more(group));
    const old = shown(page, 'walk', 'profile'), nap = shown(page, 'sleep', 'sit');
    await two.animations.pick(ID, 'walk', 'hop', two.animations.list(ID));
    await settle();
    assert.ok(page.isOn(mark('walk', 'hop')));
    await old.toggle(true);
    assert.equal(saved().picks.walk, 'hop');
    assert.ok(page.words().includes(STRINGS['made.no.changed']));
    await nap.toggle(true);
    assert.equal(saved().picks.sleep, 'sit');
    await two.animations.rename(ID, playId(1), 'Curls', two.animations.list(ID));
    await settle();
    assert.ok(page.find('own:' + own(1)).textContent.includes('Curls'));
    const sword = shown(page, 'attack', 'sword');
    assert.equal(sword.locked, null);
    await body(two, setPart(saved(), 'front', 'arms', { how: 'none' }));
    await sword.toggle(true);
    assert.equal(saved().picks.attack, undefined);
    assert.equal(page.why(mark('attack', 'sword')), STRINGS['editor.lacks.arms']);
    await two.animations.pick(ID, 'sleep', null, two.animations.list(ID));
    await settle();
    assert.equal(await page.back(), false);
    assert.equal(saved().picks.sleep, undefined);
  });

  test(host + ' a refused write leaves the mark, a refused switch leaves the saved choice', async t => {
    const { page, win, disk, saved } = await start(t, host, pickMove(add(small(), 'pointer', 1), 'pointer', null));
    await page.key(more('walk'));
    disk.refuse.add('made.save');
    await quietly(() => page.key(mark('walk', 'profile')));
    assert.equal(page.focus(), mark('walk', 'profile'));
    assert.ok(page.isOn(mark('walk', 'walk')));
    assert.equal(saved().picks.walk, undefined);
    assert.ok(page.words().length);
    disk.refuse.clear();
    win.runtime.setCompanion(ID, { does: { pointer: false } });
    await settle();
    page.render();
    disk.refuse.add('settings.save');
    await quietly(() => page.key('does:' + own(1)));
    assert.equal(saved().picks.pointer, playId(1));
    assert.equal(page.isOn('does:' + own(1)), false);
    assert.ok(page.words().includes(STRINGS['made.play.no.not-picked']));
    disk.refuse.clear();
    await page.back();
    assert.equal(saved().picks.pointer, undefined);
  });

  for (const ways of ['tiles', 'groups']) test(host + ' ' + ways + ' one pointer mark chooses and switches with one Undo', async t => {
    const { page, win, saved, writes } = await start(t, host, add(small(), 'pointer', 1), { ways });
    if (ways === 'groups') await page.key('moves:free');
    const chosen = 'does:' + own(1), plain = mark('pointer', null), ready = mark('pointer', 'fetchball');
    const state = () => [saved(), win.animations.list(ID).pointerSwitch];
    assert.equal(page.find('does:pointer'), null);
    assert.ok(page.isOn(chosen));
    assert.equal(page.find(plain), null);
    await page.key(more('free'));
    for (const [button, id, on] of [[chosen, playId(1), false], [ready, 'fetchball', true], [ready, 'fetchball', false],
      [ready, 'fetchball', true], [plain, undefined, true], [plain, undefined, false], [chosen, playId(1), true]]) {
      const was = state(), n = writes();
      await page.key(button);
      assert.equal(page.focus(), button);
      assert.equal(writes(), n + 1);
      assert.deepEqual([saved().picks.pointer, !!saved().pointerOn, state()[1]], [id, on, on]);
      assert.deepEqual([chosen, plain, ready].filter(page.isOn), on ? [button] : []);
      const after = state();
      assert.ok(await page.back());
      assert.deepEqual(state(), was);
      assert.ok(await page.again());
      assert.deepEqual(state(), after);
    }
    const stops = () => page.part('free').querySelectorAll('[data-choice]').filter(el => el.tabIndex === 0).map(el => el.dataset.focus);
    assert.deepEqual(stops(), [chosen]);
    page.find(chosen).focus();
    press(page.find(chosen), 'ArrowDown');
    await settle();
    assert.equal(page.focus(), plain);
    assert.deepEqual(stops(), [plain]);
    assert.equal(saved().picks.pointer, undefined);
    await page.key(plain);
    assert.deepEqual(stops(), [plain]);
    assert.equal(page.isOn(plain), false);
    await page.back();
    await page.back();
    const options = page.does.runtime.getOptions;
    page.does.runtime.getOptions = () => ({ ...options(), events: { pointer: false } });
    page.render();
    const before = state();
    for (const key of [plain, ready, chosen]) {
      assert.equal(page.why(key), STRINGS['moves.offForAll']);
      assert.equal(page.isOn(key), false);
      await page.key(key);
    }
    assert.deepEqual(state(), before);
  });

  test(host + ' pointer switch, individual switches and both kinds of order go back as they were', async t => {
    const { page, win, saved } = await start(t, host, add(add(small(), 'idle', 1), 'idle', 2));
    const first = saved(), acts = win.animations, list = () => acts.list(ID);
    assert.equal(list().pointerSwitch, null);
    await page.key(mark('pointer', null));
    assert.equal(page.focus(), mark('pointer', null));
    assert.equal(saved().pointerOn, true);
    assert.equal(list().pointerSwitch, true);
    await page.back();
    assert.equal(list().pointerSwitch, null);
    assert.deepEqual(saved(), first);
    await page.key('does:' + own(1));
    assert.deepEqual(saved().picks.idle, first.picks.idle.filter(id => id !== playId(1)));
    assert.equal(page.focus(), 'does:' + own(1));
    await page.back();
    assert.deepEqual(saved(), first);
    for (const [as, ids] of [['idle', first.picks.idle], ['plays', first.plays.map(one => one.id)]]) {
      const reverse = [...ids].reverse(), step = await acts.order(ID, as, reverse, list());
      assert.deepEqual(as === 'idle' ? saved().picks.idle : saved().plays.map(one => one.id), reverse);
      assert.equal((await acts.restore(ID, step.undo)).refused, undefined);
      assert.deepEqual(saved(), first);
    }
    const copy = await acts.copy(ID, playId(1), 'Curl', list());
    await acts.rename(ID, copy.id, 'Twirl', list());
    assert.equal((await acts.restore(ID, copy.undo)).refused.code, 'changed');
    assert.equal(saved().plays.at(-1).name, 'Twirl');
  });

  test(host + ' a floating companion keeps a way up, and no idle choices stays empty after Undo', async t => {
    const { page, saved } = await start(t, host, pickMove(setKind(small(), 'floats'), 'idle', []));
    assert.equal(page.find(mark('walk', 'walk')), null);
    assert.ok(page.isOn(mark('fly', null)));
    assert.equal(page.why(mark('travel', 'fly')), STRINGS['editor.stays']);
    for (const [as, id] of [['travel', 'swim'], ['idle', 'peekaboo']]) {
      const first = saved();
      assert.equal(page.find(mark(as, id)), null);
      await page.key(more(as === 'idle' ? 'free' : as));
      await page.key(mark(as, id));
      assert.ok(saved().picks[as].includes(id));
      assert.equal(page.focus(), mark(as, id));
      await page.back();
      assert.deepEqual(saved(), first);
    }
  });

  test(host + ' sixteen animations and twelve choices leave every mark where it was', async t => {
    const source = Array.from({ length: 16 }, (_, i) => i + 1).reduce((s, n) => add(s, 'idle', n), small());
    const { page, saved, writes } = await start(t, host, source);
    assert.equal(page.theirs('free').length, 16);
    assert.ok(page.why('moves:new:free'));
    assert.equal(saved().picks.idle.length, 12);
    const before = writes(), button = 'does:' + own(16);
    await page.key(button);
    assert.equal(page.focus(), button);
    assert.equal(page.isOn(button), false);
    assert.equal(writes(), before);
    assert.ok(page.words().includes(STRINGS['editor.twelve']));
  });

  for (const [why, rows] of [['size', ROWS.map(row => row.slice(1))], ['empty', ROWS.map(() => '........')]]) {
    test(host + ' ' + why + ' and missing arms leave just the saved choice marked and name what plays', async t => {
      const { page, saved } = await start(t, host, pickMove(add(small(), 'sleep', 1, rows), 'attack', 'sword'));
      const first = saved(), sword = mark('attack', 'sword'), fallback = mark('sleep', 'liedown');
      await page.key(more('sleep'));
      await page.key(more('attacks'));
      const check = () => {
        assert.ok(page.isOn('does:' + own(1)));
        assert.ok(page.isOn(sword));
        assert.equal(page.why(sword), STRINGS['editor.lacks.arms']);
        assert.equal(page.isOn(fallback), false);
        assert.equal(page.isOn(mark('attack', 'stomp')), false);
        const lines = page.lines().map(one => one.text);
        assert.ok(lines.some(text => text.includes(STRINGS['editor.own.no.' + why])));
        assert.ok(lines.filter(text => text.includes('Until then:')).length >= 2);
      };
      check();
      await page.key(sword);
      assert.deepEqual(saved(), first);
      await page.key(fallback);
      assert.equal(saved().picks.sleep, 'liedown');
      await page.back();
      assert.deepEqual(saved(), first);
      check();
    });
  }

  test(host + ' walking and hopping have separate Tab stops and arrow keys', async t => {
    const { page, saved } = await start(t, host);
    const walk = mark('walk', 'walk'), hop = mark('hop', null);
    for (const key of [walk, hop]) assert.equal(page.find(key).getAttribute('tabindex'), '0');
    await page.key(more('walk'));
    page.find(walk).focus();
    press(page.find(walk), 'ArrowUp');
    await settle();
    assert.ok(page.focus().startsWith(mark('walk', '')));
    assert.equal(page.isOn(hop), true);
    assert.equal(saved().picks.hop, undefined);
    await page.back();
    assert.equal(page.isOn(walk), true);
  });

  test(host + ' settings can silence a file choice but never make a second choice', async t => {
    const { page, win, saved } = await start(t, host, add(add(small(), 'sleep', 1), 'sleep', 2));
    const first = saved(), peek = ready('idle', 'peekaboo');
    win.runtime.setCompanion(ID, { plays: { sleep: playId(1) }, does: { peekaboo: false } });
    await settle();
    page.render();
    assert.equal(page.isOn('does:' + own(1)), false);
    assert.equal(page.isOn('does:' + own(2)), true);
    assert.ok(page.isOn('does:' + peek));
    assert.ok(page.find('show:' + peek).textContent.includes(STRINGS['everyone.off']));
    const options = page.does.runtime.getOptions;
    page.does.runtime.getOptions = () => ({ ...options(), events: { bugs: false } });
    page.render();
    assert.ok(page.isOn(mark('attack', 'stomp')));
    assert.ok(page.find('show:' + ready('attack', 'stomp')).textContent.includes(STRINGS['moves.offForAll']));
    assert.deepEqual(saved(), first);
  });

  test(host + ' a full picture budget leaves the attack marked and the fallback unmarked', async t => {
    const large = (as, n) => flat(as, Array.from({ length: 20 }, (_, i) => {
      const at = i + n * 20, x = at % 8;
      return ROWS.map((row, y) => y === at % 6 ? row.slice(0, x) + B + row.slice(x + 1) : row);
    }), { n });
    const plays = [large('attack', 2), large('sleep', 3), large('walk', 4)];
    const { page, saved } = await start(t, host, { ...small(), plays, picks: Object.fromEntries(plays.map(play => [play.as, play.id])) });
    assert.equal(saved().picks.attack, playId(2));
    await page.key(more('attacks'));
    assert.ok(page.isOn('does:' + own(2)));
    assert.equal(page.isOn(mark('attack', 'stomp')), false);
    assert.ok(page.lines().some(line => line.text.includes(STRINGS['editor.own.no.room'])));
    assert.ok(page.lines().some(line => line.text.includes('Until then:')));
    await page.key(mark('attack', 'stomp'));
    assert.equal(saved().picks.attack, 'stomp');
    await page.back();
    assert.equal(saved().picks.attack, playId(2));
  });

  test(host + ' without the animation host the usual page remains', async t => {
    const { page } = await start(t, host, small(), { brings: false });
    assert.equal(page.find(mark('walk', 'walk')), null);
    assert.equal(page.find('moves:new:walk'), null);
    assert.ok(page.find('show:walk:near'));
  });

  test(host + ' Make offers open drawings first and unfinished ones last, without player skins or locked drawings', async t => {
    const { window } = await filesIn(t, host, { kept: ['player'], drafts: ['unfinished-companion', ...(host === 'app' ? ['unfinished-newer'] : [])] });   // (the preview's store takes no later one in)
    await put(window, small());
    const page = await movesPage(t, window, { chosen: ID });
    const place = createPlace();
    place.go('make');
    place.into('make', { step: { name: 'who', kind: 'animation' } });
    const tree = make(place, { ...page.does, place, around: { ...page.does.around, maker: page.drawing },
      onScreen: () => [ID], isNarrow: () => false, notices: () => [], along() {} });
    function* inside(node) { yield node; for (const child of node?.children ?? []) yield* inside(child); }
    const who = [...inside(tree)].map(node => node?.props).filter(props => props?.['data-focus']?.startsWith('who:'));
    const ids = who.map(one => one['data-focus'].slice(4));
    assert.equal(ids[0], ID);
    assert.ok(!ids.includes(oldDesign('player').id));
    assert.ok(!ids.includes(draftIds['unfinished-newer']));
    assert.equal(ids.at(-1), draftIds['unfinished-companion']);
    assert.equal(who.at(-1)['aria-disabled'], 'true');
    assert.equal(who.at(-1).title, 'Finish Spare piece first.');
    who.at(-1).onclick();
    await settle();
    assert.equal(page.isOpen(), false);
    who[0].onclick();
    await settle();
    assert.deepEqual([page.isOpen(), page.editor.given.as], [true, undefined], 'the editor asks when it plays, as for one of ours');
  });
}
