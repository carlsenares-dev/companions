// A person's own animations on a companion's tab Moves (ui/menu/own-moves.js, ui/menu/pages/moves-own.js), as somebody uses them: with the
// page's own buttons, on both hosts, over what is really kept (maker/own-animations.js) on their disks.
//   node --test tools/menu-own-moves.test.mjs        node tools/menu-own-moves.test.mjs 400      (that many random runs, in the place of four)
import { designOf, drawn, fileOf, gate, idFor, later, numberOf, redrawn, settle } from './lib/animation-windows.mjs';  // (first: it brings what the engine needs of a page while it loads)
import { movesPage } from './lib/moves-page.mjs';
import { hostWorld, onBoth } from './lib/own-hosts-outside.mjs';
import { sixes } from './lib/play-windows.mjs';
import { paintedOf } from './lib/our-plays.mjs';
import { press, until } from './lib/pretend-page.mjs';
import assert from 'node:assert/strict';
import { forAll } from '../engine/activity.js';
import { readKept } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { STRINGS } from '../ui/strings.js';

const FILE = 'menu-own-moves', [A, B, C, D] = [1, 2, 3, 4].map(idFor), BIT = 'bit';
const SAVE = STRINGS['made.saveFile'] + STRINGS['made.saveHolds'];
const inKept = text => { const { play } = JSON.parse(text); return { id: play.id, name: play.name, as: play.as, n: numberOf(JSON.parse(text)) }; };
const kept = w => [...w.made().values()].map(inKept).map(({ name, as, n }) => `${name} ${as} ${n}`).sort(), begun = w => [...w.drafts().values()].map(text => JSON.parse(text)).map(({ name, source }) => `${name ?? '-'} ${numberOf(source)}`).sort();

// A window with these on the disk: [number, as, name, { companion, on }], each with the id of its number. on: it's picked, or, with a switch, false for off.
async function begin({ w, finish, t }, files = [], how = {}) {
  const window = await finish(w.open(how.window)), companion = how.chosen ?? BIT;
  for (const [n, as, name, base] of files) { await finish(window.host.save(idFor(n), fileOf(n, { id: idFor(n), as, name, companion, ...(base && { base }) }), 0)); }
  await finish(window.animations.ready);
  await settle();
  const page = await movesPage(t, window, how), chosen = as => window.chosen(companion, as);
  return { window, page, chosen };
}
// Somebody makes a new one in that group and uses it.
async function makes({ page, finish }, group, n, name, { as, uses = true } = {}) {
  await page.make(group);
  const { id, as: its } = page.editor.given;
  page.editor.draws(drawn(n, { id, as: as ?? its }), name);
  await settle();
  if (uses) await finish(page.editor.use()); else { page.editor.goBack(); await settle(); }
  await settle();
  return id;
}

// ---------- what is there ----------
onBoth(FILE, 'where one can be made, there is a way to a new one', async its => {
  const { page, window } = await begin(its);
  assert.deepEqual(page.groups(), ['Movement', 'Sleep', 'Travel', 'Free time', 'Dances', 'Attacks', 'Basics']);
  assert.deepEqual([page.tiles('dances'), ...['walk', 'sleep', 'free', 'attacks'].map(key => page.tiles(key).at(-1)), page.tiles('travel').includes('+')], [['(Dances at parties)', 'Starts parties', '+'], '+', '+', '+', '+', true]);
  assert.equal(page.find('does:walk'), null, 'nothing to choose from yet');
  for (const [group, as] of [['walk', 'walk'], ['sleep', 'sleep'], ['travel', 'travel'], ['free', 'idle'], ['dances', 'dance'], ['attacks', 'fight']]) {
    await page.make(group);
    assert.deepEqual([page.isOpen(), page.editor.given.as, page.editor.given.design.id], [true, as, BIT], group);
    page.editor.goBack();
    await settle();
    assert.deepEqual([page.isOpen(), page.focus()], [false, `moves:new:${group}`]);
  }
  assert.deepEqual([kept(its.w), begun(its.w)], [[], []], 'whoever only looks leaves nothing behind');
  const flier = await movesPage(its.t, window, { chosen: 'jellyfish' });
  await flier.click('moves:new:walk');
  assert.equal(flier.editor.given.as, 'fly', 'one that flies gets one for flying');
  assert.deepEqual((await movesPage(its.t, window, { brings: false })).groups(), ['Movement', 'Sleep', 'Travel', 'Free time', 'Dances', 'Attacks', 'Basics']);
  assert.deepEqual((await movesPage(its.t, window, { brings: false })).tiles('dances'), ['(Dances at parties)', 'Starts parties'], 'a host without them has no trace of them');
});

onBoth(FILE, 'a new one is made, and it’s done from now on: one for walking, one that sleeps, now and then, and a dance', async its => {
  const { page, chosen } = await begin(its), walk = await makes({ page, ...its }, 'walk', 1, 'My walk');
  assert.deepEqual([page.tiles('walk'), chosen('walk'), page.isOn('does:walk'), page.focus()], [['Wobbles', '(My walk)', '+'], walk, false, `own:${walk}`]);
  assert.deepEqual(page.lines(), []);
  const nap = await makes({ page, ...its }, 'sleep', 2, 'Curl'), hop = await makes({ page, ...its }, 'free', 3, 'Hop'), spin = await makes({ page, ...its }, 'dances', 4, 'Spin');
  assert.deepEqual([page.theirs('sleep'), page.theirs('free'), page.theirs('dances')], [['(Curl)'], ['(Hop)'], ['(Spin)']]);
  assert.deepEqual([chosen('sleep'), chosen(hop), chosen(spin), kept(its.w), begun(its.w)], [nap, true, true, ['Curl sleep 2', 'Hop idle 3', 'My walk walk 1', 'Spin dance 4'], []]);
});

onBoth(FILE, 'the editor gets how the companion does it by itself, also what somebody has replaced, and nothing is kept of looking', async its => {
  const scene = () => {}, asWorn = (id, design) => ({ cast: [{ id, design }] }), given = page => page.editor.given.itself, labels = one => one.moves().flatMap(({ rows }) => rows).map(({ label }) => label);
  const { page, window, chosen } = await begin(its, [[1, 'attack', 'My thrust']], { chosen: 'ares', window: { here: ['ares'] }, scene, asWorn });
  await page.click(`does:${A}`);
  const { design } = window.runtime.inspect.all.ares;
  assert.deepEqual([chosen('attack'), design.plays.map(({ id }) => id)], [A, [A]], 'he thrusts his spear in another way now');
  const before = [kept(its.w), begun(its.w), window.runtime.getCompanion('ares')];
  for (const opens of [() => page.make('attacks'), () => page.choose(A, 'Change')]) {
    await opens();
    const it = given(page), wants = it.wants();
    assert.deepEqual([it.id, it.scene, it.isReady()], ['ares', scene, true]);
    assert.ok(labels(it).includes('Spear thrust') && !labels(it).includes('My thrust'), labels(it).join());
    assert.deepEqual([wants.cast[0].id, wants.cast[0].design.plays ?? [], wants.cast[0].design.moves.attack], ['ares', [], designOf('ares').moves.attack]);
    page.editor.goBack(); await settle();
  }
  assert.deepEqual([kept(its.w), begun(its.w), window.runtime.getCompanion('ares')], before);
  const { page: still } = await begin({ ...its, w: hostWorld(its.w.kind) }); await still.make('walk'); assert.equal(given(still), null, 'a menu with no picture that lives has nothing to show it with');
});

onBoth(FILE, 'one that is left unfinished waits in its group, goes on, and can be thrown away and brought back', async its => {
  const { page } = await begin(its), id = await makes({ page, ...its }, 'walk', 1, 'My walk', { uses: false });
  assert.deepEqual([page.theirs('walk'), page.isOn, begun(its.w), kept(its.w)].filter(one => typeof one !== 'function'), [['My walk: Unfinished'], ['My walk 1'], []]);
  assert.deepEqual([page.find('does:walk'), page.find(`does:${id}`), await page.menu(id)], [null, null, ['Continue', 'Discard', 'Rename']], 'it can’t be chosen before it is used');
  await page.click(`own:open:${id}`);
  assert.deepEqual([page.editor.given.id, page.editor.given.name, page.visits.isOpen], [id, 'My walk', true]);
  page.editor.goBack(); await settle();
  assert.equal(page.focus(), `own:open:${id}`);
  await page.choose(id, 'Discard', { byKey: true });
  assert.deepEqual([page.theirs('walk'), page.focus(), begun(its.w)], [['* My walk was discarded'], `own:undo:${id}`, []]);
  await page.click(`own:undo:${id}`);
  assert.deepEqual([page.theirs('walk'), begun(its.w)], [['My walk: Unfinished'], ['My walk 1']]);
  await page.choose(id, 'Discard');
  assert.equal(page.focus(), 'moves:new:walk', 'with the pointer the Undo isn’t held open');
  assert.deepEqual([await page.back(), page.theirs('walk'), await page.again(), page.theirs('walk')], ['Discard My walk', ['My walk: Unfinished'], null, ['My walk: Unfinished']], 'back, that is over: Redo doesn’t throw it away again');
  await page.click(`own:open:${id}`);
  await its.finish(page.editor.use()); await settle();
  assert.deepEqual([page.theirs('walk'), kept(its.w), begun(its.w)], [['(My walk)'], ['My walk walk 1'], []]);
});

onBoth(FILE, 'each animation keeps its own still until the drawing or the skin changes', async its => {
  const { page, window } = await begin(its, [[1, 'walk', 'Strut'], [2, 'walk', 'Limp']]);
  await its.finish(until(() => page.find(`own:${A}`).querySelector('.still'), 'the strip of stills'));
  const picture = id => page.find(`own:${id}`).querySelector('.still canvas');
  const first = picture(A), other = picture(B);
  assert.ok(first && other && first !== other);
  assert.equal(first.getContext('2d').colors.size, 0, 'nothing has come into view');
  await page.click(`does:${B}`);
  assert.ok(picture(A) === first && picture(B) === other);
  await page.choose(A, 'Change');
  page.editor.draws(drawn(7, { id: A, as: 'walk' }), 'Strut'); await settle();
  page.editor.goBack(); await settle();
  const draft = picture(A);
  assert.ok(draft && draft !== first && picture(B) === other);
  page.render();
  assert.ok(picture(A) === draft);
  window.runtime.setCompanion(BIT, { skin: 'gold' }); await settle(); page.render();
  const gold = picture(A);
  assert.ok(gold && gold !== draft && picture(B) && picture(B) !== other);
  await page.choose(A, 'Discard changes');
  const saved = picture(A);
  assert.ok(saved && saved !== gold);
});

for (const ways of ['tiles', 'groups']) {
  onBoth(FILE, `${ways}: the moment is heard once, and only shown where there is more than one moment`, async its => {
    const files = [[1, 'hop', 'Bounce'], [2, 'travel', 'Glide'], [3, 'win', 'Cheers'], [4, 'lose', 'Sigh'], [5, 'fight', 'Whack']];
    const { page } = await begin(its, files, { ways });
    for (const [n, as, name] of files) {
      const group = 'moves:' + ({ hop: 'walk', travel: 'travel', win: 'attacks', lose: 'attacks', fight: 'attacks' })[as];
      if (ways === 'groups' && !page.place.isOpen(group)) await page.click(group);
      const button = page.find(`own:${idFor(n)}`), words = STRINGS[`editor.when.${as}`], label = button.getAttribute('aria-label');
      assert.ok(label.includes(name));
      assert.equal(label.split(words).length, 2);
      assert.equal(button.textContent.includes(words), as !== 'travel');
      assert.ok(!button.querySelector('.still')?.textContent.includes(words));
    }
  });

  onBoth(FILE, `${ways}: New names the moments, with direct entry when only one fits`, async its => {
    const { page, window } = await begin(its, [], { ways });
    const open = async group => { if (ways === 'groups') await page.click('moves:' + group); };
    for (const [group, names] of [['walk', ['When it walks', 'When it hops']], ['free', ['Now and then', 'With the mouse pointer']], ['attacks', ['In a fight', 'When a bug turns up', 'When it wins', 'When it loses']]]) {
      await open(group);
      const focus = 'moves:new:' + group;
      assert.equal(page.find(focus).getAttribute('aria-haspopup'), 'menu');
      await page.key(focus);
      const items = page.container.querySelectorAll('.pop button');
      assert.deepEqual(items.map(item => item.textContent), names);
      assert.ok(items.every(item => item.getAttribute('role') === 'menuitem'));
      items.at(-1).click(); await settle();
      assert.equal(page.editor.given.as, { walk: 'hop', free: 'pointer', attacks: 'lose' }[group]);
      page.editor.goBack(); await settle();
    }
    await open('travel');
    await page.key('moves:new:travel');
    assert.equal(page.editor.given.as, 'travel');
    page.editor.goBack(); await settle();
    const flier = await movesPage(its.t, window, { ways, chosen: 'jellyfish' });
    if (ways === 'groups') await flier.click('moves:travel');
    assert.equal(flier.find('moves:new:travel'), null);
    if (ways === 'groups') await flier.click('moves:walk');
    await flier.key('moves:new:walk');
    assert.equal(flier.editor.given.as, 'fly');
  });

  onBoth(FILE, `${ways}: the only new attack of a nonfighter is for bugs`, async its => {
    const bit = designOf(BIT), quiet = { ...bit, moves: { ...bit.moves, no: [...bit.moves.no ?? [], 'fight.duel'] } };
    const { page } = await begin(its, [], { ways, window: { bases: { bit: quiet } } });
    if (ways === 'groups') await page.click('moves:attacks');
    await page.key('moves:new:attacks');
    assert.equal(page.editor.given.as, 'attack');
  });

  onBoth(FILE, `${ways}: fight switches and Show me are independent of bugs and of each other`, async its => {
    const { page, window, chosen } = await begin(its, [[1, 'fight', 'Punch'], [2, 'fight', 'Kick'], [3, 'attack', 'Swat']], { ways });
    if (ways === 'groups') await page.click('moves:attacks');
    const order = page.theirs('attacks');
    assert.ok(order[0].includes('Punch') && order[1].includes('Kick') && order[2].includes('every bug'));
    await page.click('does:' + C);
    await page.click('does:' + A);
    assert.deepEqual([chosen(A), chosen(B), chosen('attack')], [false, true, C]);
    assert.equal(window.runtime.getCompanion(BIT).does['bit.' + A], false);
    await page.click('own:' + A);
    const { key, design } = page.played.at(-1);
    assert.deepEqual([key, design.plays.map(p => p.id), page.said], ['bit.' + A, [A], []]);
    window.runtime.setCompanion(BIT, { skin: 'gold' }); page.render();
    for (const [reason, words] of [['skin', 'Not in Gold'], ['unknown', STRINGS.showFailed]]) {
      page.answer = { played: false, reason, inPicture: true };
      await page.click('own:' + B);
      assert.equal(page.said.at(-1), words);
    }
    await page.back();
    assert.deepEqual([chosen(A), chosen(B), chosen('attack')], [true, true, C]);
  });

  onBoth(FILE, `${ways}: picks, resets and Undo in a shared group are independent`, async its => {
    const { page, chosen } = await begin(its, [[1, 'walk', 'Stride'], [2, 'hop', 'Jump'], [3, 'attack', 'Kick'], [4, 'win', 'Cheer'], [5, 'lose', 'Sigh']], { ways });
    if (ways === 'groups') await page.click('moves:walk');
    await page.click('does:' + A); await page.click('does:' + B);
    assert.deepEqual([chosen('walk'), chosen('hop')], [A, B]);
    await page.click('does:walk');
    assert.deepEqual([chosen('walk'), chosen('hop')], [null, B]);
    await page.back();
    assert.deepEqual([chosen('walk'), chosen('hop')], [A, B]);
    if (ways === 'groups') await page.click('moves:attacks');
    for (const id of [C, D, idFor(5)]) await page.click('does:' + id);
    const picks = () => ['attack', 'win', 'lose'].map(chosen);
    assert.deepEqual(picks(), [C, D, idFor(5)]);
    await page.click('does:' + D);
    assert.deepEqual(picks(), [C, null, idFor(5)]);
    await page.back();
    assert.deepEqual(picks(), [C, D, idFor(5)]);
  });

  onBoth(FILE, `${ways}: a thirteenth trip is saved off and a click gives the same reason`, async its => {
    const ready = designOf(BIT).moves.travel.length;
    const files = Array.from({ length: 12 - ready }, (_, n) => [n + 1, 'travel', 'Way ' + n]);
    const { page, window } = await begin(its, files, { ways });
    if (ways === 'groups') await page.click('moves:travel');
    const { id } = await its.finish(window.animations.open(BIT, { as: 'travel' }));
    const answer = await its.finish(window.animations.use(BIT, id, { ...drawn(22, { id, as: 'travel' }), name: 'Extra' }));
    assert.equal(answer.says, 'twelve');
    await settle();
    assert.equal(page.isOn('does:' + id), false);
    await page.click('does:' + id);
    assert.ok(page.lines().some(one => one.text.includes('Twelve is the most. Take one off first.')));
    const readyName = 'does:' + designOf(BIT).moves.travel[0];
    await page.click(readyName);
    await page.click('does:' + id);
    assert.equal(page.isOn('does:' + id), true);
    assert.equal(page.why(readyName), 'Twelve is the most. Take one off first.');
    await page.click('does:' + A);
    assert.equal(page.why(readyName), null);
    await page.click(readyName);
    assert.equal(page.isOn(readyName), true);
  });

  for (const from of ['its place', 'the menu’s Undo', 'Recently deleted']) onBoth(FILE, `${ways}: a trip that comes back when another one has its place among the twelve is off, and that is said (${from})`, async its => {
    const files = Array.from({ length: 12 - designOf(BIT).moves.travel.length }, (_, n) => [n + 1, 'travel', 'Way ' + n]);
    const { page, window } = await begin(its, files, { ways }), full = 'Way 0 Twelve is the most. Take one off first.', ons = () => window.animations.list(BIT).animations.filter(one => one.on).length;
    if (ways === 'groups') await page.click('moves:travel');
    await page.choose(A, 'Delete');
    const { id } = await its.finish(window.animations.open(BIT, { as: 'travel' }));
    assert.equal((await its.finish(window.animations.use(BIT, id, { ...drawn(22, { id, as: 'travel' }), name: 'Extra' }))).on, true);
    await settle();
    if (from === 'its place') await page.click(`own:undo:${A}`);
    else if (from === 'the menu’s Undo') assert.equal(await page.back(), 'Delete Way 0');
    else {
      const row = (await its.finish(window.drafts.deleted())).rows.find(one => one.id === A), back = await its.finish(window.drafts.restoreDeleted(row));
      page.own.isBack(row, back);
      await settle();
    }
    assert.deepEqual([page.isOn('does:' + A), page.isOn('does:' + id), ons(), window.animations.fullTrip(BIT)], [false, true, files.length, true]);
    assert.deepEqual(page.lines().map(one => one.text), [full]);
    await page.click('does:' + id);
    await page.click('does:' + A);
    assert.deepEqual([page.isOn('does:' + A), page.lines()], [true, []], 'with one less it can be on again');
  });

  onBoth(FILE, `${ways}: a trip that comes back while its place is still free is on as it was`, async its => {
    const files = Array.from({ length: 12 - designOf(BIT).moves.travel.length }, (_, n) => [n + 1, 'travel', 'Way ' + n]);
    const { page } = await begin(its, files, { ways });
    if (ways === 'groups') await page.click('moves:travel');
    await page.choose(A, 'Delete');
    await page.click(`own:undo:${A}`);
    assert.deepEqual([page.isOn('does:' + A), page.lines()], [true, []]);
  });

  onBoth(FILE, `${ways}: twelve trips of one’s own leave the general ways alone`, async its => {
    const files = Array.from({ length: 12 }, (_, n) => [n + 1, 'travel', 'Way ' + n]), { moves: { travel, ...moves }, ...rest } = designOf(BIT);   // (without a way of its own it goes by the general ones)
    const { page } = await begin(its, files, { ways, window: { bases: { [BIT]: { ...rest, moves } } } });
    if (ways === 'groups') await page.click('moves:travel');
    assert.deepEqual([page.isOn('does:jetpack'), page.why('does:jetpack')], [true, null]);
    await page.click('does:jetpack');
    assert.deepEqual([page.isOn('does:jetpack'), page.why('does:jetpack')], [false, null]);
    await page.click('does:jetpack');
    assert.equal(page.isOn('does:jetpack'), true);
  });

  onBoth(FILE, `${ways}: Use it under Free time remembers the pointer switch even while everyone has it off`, async its => {
    const { page, window, chosen } = await begin(its, [], { ways });
    if (ways === 'groups') await page.click('moves:free');
    window.runtime.setCompanion(BIT, { does: { pointer: false } });
    page.does.runtime.getOptions = () => ({ companions: [BIT], events: { pointer: false } });
    await page.make('free', 'With the mouse pointer');
    const { id } = page.editor.given;
    page.editor.draws(drawn(1, { id, as: 'pointer' }), 'Hello');
    await settle();
    await its.finish(page.editor.use());
    await settle();
    const pair = () => [chosen('pointer'), window.runtime.getCompanion(BIT).does.pointer];
    assert.deepEqual(pair(), [id, true]);
    assert.equal(page.heard(), 'Off for everyone');
    assert.equal(page.isOn('does:' + id), false);
    await page.back();
    assert.deepEqual(pair(), [null, false]);
    await page.again();
    assert.deepEqual(pair(), [id, true]);
  });

  onBoth(FILE, `${ways}: the usual pointer play and the picked one each show themselves`, async its => {
    const { page, chosen } = await begin(its, [[1, 'pointer', 'Wave']], { ways });
    if (ways === 'groups') await page.click('moves:free');
    await page.click(`does:${A}`);
    await page.click('show:pointer:pointer');
    await page.click(`own:${A}`);
    assert.deepEqual(page.played.map(({ key, how, design }) => [key, how, design?.plays?.map(play => play.id) ?? []]),
      [['pointer', { own: null }, []], ['pointer', { own: A }, [A]]]);
    assert.deepEqual([chosen('pointer'), page.isOn('does:pointer')], [A, true]);
  });

  onBoth(FILE, `${ways}: a pick for a fight has no mark and says why while its companion never fights`, async its => {
    const { page, window, chosen } = await begin(its, [[1, 'win', 'Cheer'], [2, 'lose', 'Sigh'], [3, 'attack', 'Kick']], { ways });
    if (ways === 'groups') await page.click('moves:attacks');
    for (const id of [A, B, C]) await page.click('does:' + id);
    const says = id => page.find(`own:${id}`).querySelector('small:not(.when)')?.textContent ?? null, now = id => [page.isOn('does:' + id), page.why('does:' + id), says(id)];
    const set = does => { window.runtime.setCompanion(BIT, { does }); page.render(); };
    assert.deepEqual([A, B, C].map(now), [[true, null, null], [true, null, null], [true, null, null]]);
    set({ 'fight.duel': false });
    const off = [false, 'Only in fights', 'Only in fights'];
    assert.deepEqual([A, B, C].map(now), [off, off, [true, null, null]]);
    await page.click('does:' + A);
    assert.deepEqual([now(A), chosen('win'), chosen('lose')], [off, A, B], 'what was picked stays picked');
    set({ 'fight.duel': false, 'fight.evil': true });
    assert.deepEqual(now(A), [true, null, null], 'one that turns evil fights all the same');
    set({});
    assert.deepEqual([A, B].map(now), [[true, null, null], [true, null, null]]);
    forAll.events = { fights: false };
    its.t.after(() => { forAll.events = {}; });
    page.does.runtime.getOptions = () => ({ companions: [BIT], events: forAll.events });
    page.render();
    assert.deepEqual(now(B), [false, 'Off for everyone', 'Off for everyone']);
  });

  onBoth(FILE, `${ways}: an off pointer choice is unmarked and one Undo restores both settings`, async its => {
    const { page, window, chosen } = await begin(its, [[1, 'pointer', 'Wave'], [2, 'idle', 'Rock']], { ways });
    if (ways === 'groups') await page.click('moves:free');
    window.runtime.setCompanion(BIT, { plays: { pointer: A }, does: { pointer: false } });
    page.render();
    const pair = () => [chosen('pointer'), window.runtime.getCompanion(BIT).does.pointer, page.isOn('does:' + A), chosen(B)];
    assert.deepEqual(pair(), [A, false, false, true]);
    await page.key('does:' + A);
    assert.deepEqual(pair(), [A, true, true, true]);
    await page.back();
    assert.deepEqual(pair(), [A, false, false, true]);
    await page.again();
    assert.deepEqual(pair(), [A, true, true, true]);
    page.does.runtime.getOptions = () => ({ companions: [BIT], events: { pointer: false } });
    page.render();
    const button = page.find(`own:${A}`);
    assert.equal(button.querySelector('.when').textContent, 'With the mouse pointer');
    assert.equal(button.querySelector('small:not(.when)').textContent, 'Off for everyone');
    assert.equal(button.getAttribute('aria-label').split('With the mouse pointer').length, 2);
    assert.equal(page.isOn('does:' + A), false);
  });
}

// ---------- which one it does ----------
onBoth(FILE, 'one of them each: a click picks, the companion’s own is one of the choices, and Undo goes back', async its => {
  const { page, chosen } = await begin(its, [[1, 'walk', 'Strut'], [2, 'walk', 'Limp']]);
  assert.deepEqual(page.tiles('walk'), ['(Wobbles)', 'Strut', 'Limp', '+']);
  await page.click(`does:${A}`); await page.click(`does:${B}`);
  assert.deepEqual([page.tiles('walk'), chosen('walk')], [['Wobbles', 'Strut', '(Limp)', '+'], B]);
  await page.click('does:walk');
  assert.deepEqual([page.tiles('walk'), chosen('walk')], [['(Wobbles)', 'Strut', 'Limp', '+'], null]);
  assert.deepEqual([await page.back(), chosen('walk'), await page.back(), chosen('walk'), await page.back(), chosen('walk'), await page.back()], ['Bit: Wobbles', B, 'Bit: Limp', A, 'Bit: Strut', null, null]);
  assert.deepEqual([await page.again(), chosen('walk')], ['Bit: Strut', A]);
  // (Two clicks before the first is saved: only the last one counts, and it's one step.)
  page.find(`does:${B}`).click(); page.find('does:walk').click(); await settle();
  assert.deepEqual([chosen('walk'), await page.back(), chosen('walk')], [null, 'Bit: Wobbles', A]);
});

onBoth(FILE, 'those for now and then and the dances have a switch each', async its => {
  const { page, chosen } = await begin(its, [[1, 'idle', 'Hop'], [2, 'idle', 'Roll'], [3, 'dance', 'Spin']]);
  assert.deepEqual([page.theirs('free'), page.theirs('dances')], [['(Hop)', '(Roll)'], ['(Spin)']]);
  await page.click(`own:${C}`);
  const [{ key, how, design }] = page.played;
  assert.deepEqual([key, how, design.plays.map(one => one.id)], [`bit.${C}`, { own: C }, [C]]);
  await page.click(`does:${A}`); await page.click(`does:${C}`);
  assert.deepEqual([page.theirs('free'), page.theirs('dances'), chosen(A), chosen(B), chosen(C)], [['Hop', '(Roll)'], ['Spin'], false, true, false]);
  assert.deepEqual([await page.back(), chosen(C), await page.back(), chosen(A), await page.again(), chosen(A)], ['Bit: Spin', true, 'Bit: Hop', true, 'Bit: Hop', false]);
  page.find(`does:${B}`).click(); page.find(`does:${B}`).click(); await settle();
  assert.equal(chosen(B), false, 'twice at once is one click');
});

for (const chosen of [BIT, 'jellyfish']) onBoth(FILE, `the count in Attacks of ${chosen} follows the checkboxes, with what it always does`, async its => {
  const { page } = await begin(its, [[1, 'attack', 'Slam'], [2, 'attack', 'Bite']], { chosen, ways: 'groups' });
  await page.click('moves:attacks');
  function count() {
    // (Of a choice, with round marks, just the one that counts. What has no mark it does in any case.)
    const group = page.part('attacks'), boxes = group.querySelectorAll('[role="checkbox"]'), rounds = group.querySelectorAll('[role="radio"]'), isOn = mark => mark.getAttribute('aria-checked') === 'true';
    const always = group.querySelectorAll('.move').length - boxes.length - rounds.length + rounds.filter(isOn).length;
    assert.equal(group.querySelector('.count')?.textContent, boxes.length ? `${boxes.filter(isOn).length + always} of ${boxes.length + always}` : undefined);
  }
  count();
  for (const id of [A, B, chosen === BIT ? B : 'attack']) {
    await page.click('does:' + id);
    count();
  }
});

onBoth(FILE, 'attacks: theirs come after the others, one instead of all, and none again', async its => {
  const { page, chosen } = await begin(its, [[1, 'attack', 'Slam'], [2, 'attack', 'Bite']]), ready = page.tiles('attacks').filter(one => !/^\*|\+|Slam|Bite/.test(one));
  assert.deepEqual(page.theirs('attacks'), ['* Yours: the one you pick is used on every bug', 'Slam', 'Bite']);
  await page.click(`does:${A}`);
  assert.deepEqual([page.theirs('attacks').slice(1), chosen('attack')], [['(Slam)', 'Bite'], A]);
  assert.deepEqual(page.tiles('attacks').slice(0, ready.length), ready.map(one => (one === '(Fights others)' ? one : `${one}: Only in fights`)), 'the others stay as they are set, and say when they come');
  await page.click(`does:${B}`);
  assert.deepEqual([page.theirs('attacks').slice(1), chosen('attack')], [['Slam', '(Bite)'], B]);
  await page.click(`does:${B}`);
  assert.deepEqual([page.theirs('attacks').slice(1), chosen('attack'), page.tiles('attacks').slice(0, ready.length)], [['Slam', 'Bite'], null, ready]);
  // One that has a single attack: that is the other choice.
  const { page: jelly } = await begin({ ...its, w: hostWorld(its.w.kind) }, [[3, 'attack', 'Pinch']], { chosen: 'jellyfish' });
  assert.deepEqual([jelly.find('does:attack')?.getAttribute('role'), jelly.isOn('does:attack'), jelly.theirs('attacks')], ['radio', true, ['Pinch']]);
  await jelly.click(`does:${C}`);
  assert.deepEqual([jelly.isOn('does:attack'), jelly.isOn(`does:${C}`)], [false, true]);
});

onBoth(FILE, 'Undo waits for the press, also when the next press is saved first', async its => {
  const { page, chosen } = await begin(its, [[1, 'walk', 'Strut'], [2, 'idle', 'Rock']]);
  page.find('does:' + A).click();
  assert.equal(await its.finish(page.back()), 'Bit: Strut');
  assert.equal(chosen('walk'), null);
  page.find('does:' + B).click();
  page.does.set(BIT, { does: { pointer: false } }, 'Pointer');
  await settle();
  assert.deepEqual([await page.back(), chosen(B), await page.back(), chosen(B)], ['Bit: Pointer', false, 'Bit: Rock', true]);
});

onBoth(FILE, 'of two quick picks the first still has its Undo if only the second is refused', async its => {
  const { page, window, chosen } = await begin(its, [[1, 'walk', 'Strut'], [2, 'walk', 'Limp']]);
  const no = gate(window, 'settings.save', 'refused', ([, value]) => value.plays.walk === B);
  page.find('does:' + A).click(); page.find('does:' + B).click();
  await its.tick();
  no.release();
  assert.deepEqual([chosen('walk'), await page.back(), chosen('walk'), await page.back()], [A, 'Bit: Strut', null, null]);
});

onBoth(FILE, 'Use it still has its place in Undo when the editor was left before the answer', async its => {
  const { page, window, chosen } = await begin(its);
  await page.make('free', 'With the mouse pointer');
  const { id } = page.editor.given;
  page.editor.draws(drawn(1, { id, as: 'pointer' }), 'Hello');
  await settle();
  const saving = page.editor.use();
  page.visits.leave();
  await its.finish(saving);
  assert.deepEqual([chosen('pointer'), window.runtime.getCompanion(BIT).does.pointer], [id, true]);
  assert.equal(await page.back(), 'Bit: Hello');
  assert.deepEqual([chosen('pointer'), window.runtime.getCompanion(BIT).does.pointer], [null, undefined]);
});

for (const way of ['back', 'again']) onBoth(FILE, `a switch for now and then leaves a later dance alone (${way})`, async its => {
  const { page, chosen } = await begin(its, [[1, 'idle', 'Rock']]);
  await page.click(`does:${A}`);
  if (way === 'back') await page.click(`does:${A}`); else await page.back();
  assert.equal(chosen(A), true);
  await page.choose(A, 'Change');
  page.editor.draws(drawn(2, { id: A, as: 'dance' }), 'Rock');
  await its.finish(page.editor.use()); await its.tick();
  assert.deepEqual([await page[way](), chosen(A), page.theirs('dances')], [null, true, ['(Rock)']]);
});

onBoth(FILE, 'another window can choose what an older step had chosen, for a pick or a switch', async its => {
  const { page, window, chosen } = await begin(its, [[1, 'walk', 'Strut'], [2, 'walk', 'Limp'], [3, 'idle', 'Rock']]);
  await page.click('does:' + A); await page.click('does:' + B);
  await page.click('does:' + C); await page.click('does:' + C);
  window.runtime.setCompanion(BIT, { plays: { walk: A }, does: { [`bit.${C}`]: false } });
  page.history.observe();
  assert.deepEqual([await page.back(), chosen('walk'), chosen(C)], [null, A, false]);
});

onBoth(FILE, 'a newer pointer switch retires the pick and the older switch under it', async its => {
  const { page, window, chosen } = await begin(its, [[1, 'pointer', 'Wave']]);
  page.does.set(BIT, { does: { pointer: false } }, 'Pointer');
  await page.click('does:' + A);
  assert.equal(window.runtime.getCompanion(BIT).does.pointer, true);
  window.runtime.setCompanion(BIT, { does: { pointer: false } });
  page.history.observe();
  assert.deepEqual([await page.back(), chosen('pointer'), window.runtime.getCompanion(BIT).does.pointer], [null, A, false]);
});

onBoth(FILE, 'a choice of another window is never written over by Undo or by Redo', async its => {
  const { page, window, chosen } = await begin(its, [[1, 'walk', 'Strut'], [2, 'walk', 'Limp'], [3, 'idle', 'Hop']]);
  await page.click(`does:${A}`);
  window.runtime.setCompanion(BIT, { plays: { walk: B } }); await settle();
  assert.deepEqual([await page.back(), chosen('walk'), page.tiles('walk')], [null, B, ['Wobbles', 'Strut', '(Limp)', '+']]);
  await page.click(`does:${A}`); await page.back();
  window.runtime.setCompanion(BIT, { plays: {} }); await settle();
  assert.deepEqual([await page.again(), chosen('walk')], [null, null]);
});

onBoth(FILE, 'a step of Undo that is refused each time never bars the way to the others: one picked, a switch, and a switch again by Redo', async its => {
  const { page, chosen } = await begin(its, [[1, 'walk', 'Strut'], [2, 'walk', 'Limp'], [3, 'idle', 'Hop'], [4, 'idle', 'Roll']]);
  const becomes = async (id, n, as, name) => { await page.choose(id, 'Change'); page.editor.draws(drawn(n, { id, as }), name); await settle(); await its.finish(page.editor.use()); await its.tick(12000); };
  // Strut was picked before Limp, and is one for sleeping by now.
  await page.choose(C, 'Delete');
  await page.click(`does:${A}`); await page.click(`does:${B}`);
  await becomes(A, 9, 'sleep', 'Strut');
  assert.deepEqual([chosen('walk'), chosen('sleep')], [B, A]);
  assert.deepEqual([await page.back(), page.theirs('free')], [false, ['(Roll)']], 'refused'); await its.tick();
  assert.ok(await page.back()); await its.tick();
  assert.deepEqual(page.theirs('free').toSorted(), ['(Hop)', '(Roll)'], 'the one that was deleted before all that is back');
  assert.equal(chosen('walk'), B, 'and nothing else was picked for walking');
  // Hop was switched off and on, and is one for walking by now.
  await page.choose(D, 'Delete');
  await page.click(`does:${C}`); await page.click(`does:${C}`);
  await becomes(C, 10, 'walk', 'Hop');
  for (let i = 0; i < 3; i++) { await page.back(); await its.tick(); }
  assert.deepEqual(page.theirs('free'), ['(Roll)'], 'the same with a switch');
});

onBoth(FILE, 'what was picked and came back only with its unfinished changes is picked again by Undo, and the steps before that follow', async its => {
  const { page, chosen } = await begin(its, [[1, 'walk', 'Strut'], [2, 'walk', 'Limp']]);
  await page.click(`does:${A}`);
  await page.choose(A, 'Change'); page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), 7), 'Strut'); await settle(); page.editor.goBack(); await settle();
  await page.choose(A, 'Delete');
  its.w.refuse.add('made.restore'); await page.back(); await its.tick(); its.w.refuse.clear();
  await page.click(`does:${B}`); await its.tick(12000);
  await page.back(); await its.tick();
  assert.equal(chosen('walk'), A, 'as it was, though it can’t play yet');
  for (let i = 0; i < 3; i++) { await page.back(); await its.tick(); }
  assert.deepEqual([chosen('walk'), its.w.made().has(A)], [null, true], 'it’s back whole, and the first choice is undone, too');
});

onBoth(FILE, 'a choice that can’t be saved is taken back, and its group says so', async its => {
  const { page, chosen } = await begin(its, [[1, 'walk', 'Strut'], [2, 'idle', 'Hop']]);
  its.w.refuse.add('settings.save');
  await page.click(`does:${A}`); await its.tick();
  assert.deepEqual([chosen('walk'), page.lines().map(({ text }) => text)], [null, ['Strut It couldn’t be saved, so nothing has changed. Try again.']]);
  await page.click(`does:${B}`); await its.tick();
  assert.deepEqual([chosen(B), page.lines().length, await page.back()], [true, 1, null], 'and neither is a step to undo');
});

onBoth(FILE, 'of two clicks one after the other only the last one is spoken of', async its => {
  const { page, chosen } = await begin(its, [[1, 'walk', 'Strut'], [2, 'walk', 'Limp']]);
  await page.click(`does:${A}`);
  its.w.refuse.add('settings.save');
  page.find(`does:${B}`).click(); page.find('does:walk').click(); await settle(); await its.tick();
  assert.deepEqual([chosen('walk'), page.lines(), page.words()], [A, [], ['Bit: It couldn’t be saved, so nothing has changed. Try again.']]);
});

onBoth(FILE, 'Use it says when the new animation is saved but has no room', async its => {
  const { page, window } = await begin(its), many = sixes(8, 100), last = many.pop();
  for (const one of many) await its.finish(window.host.save(one.play.id, writeAnimation({ for: BIT, ...one }), 0));
  await settle();
  await page.make('free');
  page.editor.draws(last, 'Last');
  await settle(); await its.finish(page.editor.use()); await settle();
  assert.equal(page.theirs('free').at(-1), '(Last): Can’t play');
  assert.equal(page.heard(), '“Last” is saved. It doesn’t fit beside the others. Take one off.');
});

onBoth(FILE, 'when there isn’t room for all of them, whoever has to rest is named, as long as it does', async its => {
  const { page, window } = await begin(its), [first, ...others] = sixes(8, 101), last = others.at(-1).play;
  for (const { play, ...one } of [{ ...first, play: { ...first.play, id: A, name: 'First' } }, ...others]) await its.finish(window.host.save(play.id, writeAnimation({ for: BIT, ...one, play: { ...play, name: play.id === last.id ? 'Last' : play.name } }), 0));
  await settle(); page.redraw(); await settle();
  await page.click(`does:${A}`);
  assert.deepEqual([page.lines(), page.theirs('free').at(-1)], [[], '(Last)']);
  await page.click(`does:${A}`);
  assert.deepEqual([page.lines(), page.theirs('free').at(-1)], [[{ text: 'First Last doesn’t fit beside it any more.', buttons: [] }], '(Last): Can’t play']);
  // On the screen it can't be shown then, in the picture it can.
  await page.click(`own:${last.id}`);
  assert.equal(page.played.at(-1).design.plays[0].id, last.id);
  page.lives = false;
  await page.click(`own:${last.id}`);
  assert.deepEqual([page.played.length, page.said.at(-1)], [1, 'It can’t do that right now']);
  await page.click(`does:${A}`);
  assert.deepEqual([page.lines(), page.theirs('free').at(-1)], [[], '(Last)']);
});

// ---------- playing ----------
onBoth(FILE, 'a named attack never shows the usual attack in a skin that excludes it', async its => {
  const { page, window } = await begin(its, [[1, 'attack', 'Slam']], { chosen: 'zeus', window: { here: ['zeus'] } });
  const skin = paintedOf(designOf('zeus'), 50, { from: 'jupiter', name: 'Storm' });
  await its.finish(window.host.save(skin.id, writeSkin({ for: 'zeus', skin }), 0));
  await settle();
  for (const picked of [false, true]) {
    if (picked) await page.click(`does:${A}`);
    for (const [worn, name] of [['original', null], ['jupiter', 'Jupiter'], [skin.id, 'Storm']]) {
      window.runtime.setCompanion('zeus', { skin: worn }); await settle(); page.render();
      const label = page.find(`own:${A}`).getAttribute('aria-label'), before = page.played.length;
      await page.click(`own:${A}`);
      if (name) {
        assert.ok(label.includes(`Not in ${name}`), label);
        assert.deepEqual([page.played.length, page.said.at(-1)], [before, `Not in ${name}`]);
      } else {
        assert.ok(!label.includes('Not in'), label);
        assert.deepEqual([page.played.length, page.played.at(-1).design.plays[0].id], [before + 1, A]);
      }
    }
  }
});

onBoth(FILE, 'a click plays that very one in the picture, chosen or not, and the companion’s own beside it', async its => {
  const { page, window } = await begin(its, [[1, 'walk', 'Strut'], [2, 'walk', 'Limp'], [3, 'idle', 'Hop'], [4, 'attack', 'Slam']]), plays = design => (design.plays ?? []).map(({ id }) => id), last = () => page.played.at(-1);
  await page.click('show:walk:near');
  assert.deepEqual([last().key, last().how, last().design], ['near', {}, null], 'as long as it’s what the companion does');
  await page.click(`does:${A}`);
  await page.click(`own:${B}`);
  assert.deepEqual([last().key, last().how, plays(last().design), last().design.id], ['near', { own: B }, [B], BIT]);
  await page.click('show:walk:near');
  assert.deepEqual([last().how, plays(last().design)], [{ own: null }, []]);
  await page.click(`own:${C}`);
  assert.deepEqual([last().key, plays(last().design)], [`bit.${C}`, [C]]);
  await page.click(`own:${D}`);
  assert.deepEqual([last().key, plays(last().design)], ['pests:bug', [D]]);
  assert.deepEqual(plays(window.runtime.inspect.all[BIT].design).sort(), [A, C], 'what the companion does stays as it is');
  assert.deepEqual(page.said, []);
  // One that nobody has used yet.
  const id = await makes({ page, ...its }, 'sleep', 5, 'Curl', { uses: false });
  await page.click(`own:${id}`);
  assert.deepEqual([last().key, plays(last().design)], ['nap', [id]]);
  // Without a living picture there is the screen, where only what it does by now can be seen.
  page.lives = false;
  const { length } = page.played;
  await page.click(`own:${B}`);
  assert.deepEqual([page.played.length, page.said.at(-1)], [length, 'It can’t do that right now']);
  await page.click(`own:${A}`);
  assert.equal(page.played.length, length + 1);
});

// ---------- the small menu ----------
onBoth(FILE, 'a new fight has the usual menu and can be saved, deleted and brought back', async its => {
  const { page, chosen } = await begin(its);
  const id = await makes({ page, ...its }, 'attacks', 1, 'Punch');
  assert.ok(page.isOn('does:' + id) && chosen(id));
  assert.deepEqual(await page.menu(id), ['Change', 'Rename', SAVE, 'Delete']);
  await page.choose(id, 'Save as a file');
  assert.equal(its.w.app ? its.w.savedAs.length : page.downloads.length, 1);
  await page.choose(id, 'Delete');
  assert.deepEqual(kept(its.w), []);
  await page.back();
  assert.deepEqual(kept(its.w), ['Punch fight 1']);
});

onBoth(FILE, 'Change goes into the editor and back, and what is used there is that one, changed', async its => {
  const { page, chosen } = await begin(its, [[1, 'walk', 'Strut']]);
  assert.deepEqual(await page.menu(A), ['Change', 'Rename', SAVE, 'Delete']);
  await page.choose(A, 'Change');
  assert.deepEqual([page.editor.given.id, numberOf(page.editor.given), page.editor.given.name], [A, 1, 'Strut']);
  page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), 7), 'Strut'); await settle();
  page.editor.goBack(); await settle();
  assert.deepEqual([page.theirs('walk'), page.focus(), kept(its.w), begun(its.w)], [['Strut: Unfinished changes'], `own:more:${A}`, ['Strut walk 1'], ['- 7']], 'the name is as it was');
  assert.deepEqual(await page.menu(A), ['Change', 'Discard changes', 'Rename', SAVE + ' ' + STRINGS['made.saveWithout'], 'Delete'], 'a file is without them, and that is said');
  await page.choose(A, 'Discard changes');
  assert.deepEqual([page.theirs('walk'), page.lines(), begun(its.w)], [['Strut'], [{ text: 'Strut The unfinished changes were discarded.', buttons: ['Undo'] }], []]);
  await page.click(`own:undo:${A}`);
  assert.deepEqual([page.theirs('walk'), page.lines(), begun(its.w)], [['Strut: Unfinished changes'], [], ['- 7']]);
  await page.choose(A, 'Change');
  assert.equal(numberOf(page.editor.given), 7);
  await its.finish(page.editor.use()); await settle();
  assert.deepEqual([page.theirs('walk'), chosen('walk'), kept(its.w), begun(its.w)], [['(Strut)'], A, ['Strut walk 7'], []]);
});

onBoth(FILE, 'another name is typed where the name stands', async its => {
  const { page, window } = await begin(its, [[1, 'walk', 'Strut']]);
  await page.choose(A, 'Rename');
  assert.deepEqual([page.theirs('walk'), page.focus()], [['[Strut]'], `own:name:${A}`]);
  page.find(`own:name:${A}`).value = 'Nothing';
  press(page.find(`own:name:${A}`), 'Escape'); await settle();
  assert.deepEqual([page.theirs('walk'), page.focus()], [['Strut'], `own:${A}`], 'Escape leaves it as it was');
  await page.types(A, 'Swagger');
  assert.deepEqual([page.theirs('walk'), kept(its.w), page.focus()], [['Swagger'], ['Swagger walk 1'], `own:${A}`]);
  await page.types(A, 'Sway', 'blur');
  assert.deepEqual(kept(its.w), ['Sway walk 1'], 'so does whatever is clicked next');
  await page.types(A, '   ');
  assert.deepEqual([kept(its.w), page.theirs('walk')], [['Sway walk 1'], ['Sway']], 'an empty one is none');
  assert.deepEqual([await page.back(), await page.back(), kept(its.w), await page.again(), kept(its.w)], ['Rename', 'Rename', ['Strut walk 1'], 'Rename', ['Swagger walk 1']]);
  await its.finish(window.animations.rename(BIT, A, 'Prowl')); await settle();
  assert.deepEqual([await page.back(), kept(its.w)], [null, ['Prowl walk 1']], 'one that was given elsewhere since stays');
  await page.types(A, 'Swagger');
  its.w.refuse.add('made.save');
  await page.types(A, 'Lost'); await its.tick();
  assert.deepEqual([kept(its.w), page.lines().length, page.lines()[0].text.startsWith('Swagger ')], [['Swagger walk 1'], 1, true]);
});

onBoth(FILE, 'as a file it’s what is kept, and the page says where it went', async its => {
  const { page } = await begin(its, [[1, 'walk', 'Strut']]);
  await page.choose(A, 'Save as a file');
  if (its.w.app) {
    assert.deepEqual([its.w.savedAs.length, page.downloads.length, page.said], [1, 0, ['Saved as a file']]);
    its.w.saving = 'closed';
    await page.choose(A, 'Save as a file');
    assert.deepEqual([its.w.savedAs.length, page.said.length], [1, 1], 'whoever closes that window hears nothing');
    its.w.saving = 'no-space';
    await page.choose(A, 'Save as a file');
    assert.match(page.lines()[0].text, /^Strut There isn’t enough room/);
  } else assert.deepEqual([page.downloads.map(({ text }) => inKept(text).n), page.said], [[1], ['The download has started']]);
});

// ---------- nothing is lost ----------
onBoth(FILE, 'one that is deleted comes back as it was, with what was unfinished of it, and is played again', async its => {
  const { page, chosen } = await begin(its, [[1, 'walk', 'Strut'], [2, 'walk', 'Limp']]);
  await page.click(`does:${A}`);
  await page.choose(A, 'Change'); page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), 7), 'Strut'); await settle(); page.editor.goBack(); await settle();
  const before = its.w.made().get(A), files = [kept(its.w), begun(its.w)], tiles = page.tiles('walk');
  await page.choose(A, 'Delete', { byKey: true });
  assert.deepEqual([page.tiles('walk'), page.focus(), kept(its.w), begun(its.w)], [['Wobbles', '* Strut was deleted', 'Limp', '+'], `own:undo:${A}`, ['Limp walk 2'], []], 'in its place');
  assert.deepEqual(page.lines(), [], 'as long as it can be undone right there nobody has to choose');
  await page.click(`own:undo:${A}`);
  assert.deepEqual([page.tiles('walk'), its.w.made().get(A), [kept(its.w), begun(its.w)], chosen('walk'), page.words()], [tiles, before, files, A, []]);
  // The same with the menu's own Undo, also long after the button has gone.
  await page.choose(A, 'Delete');
  await its.tick(11000);
  assert.deepEqual([page.find(`own:undo:${A}`), page.theirs('walk')], [null, ['Limp']]);
  assert.deepEqual([await page.back(), page.tiles('walk'), its.w.made().get(A), [kept(its.w), begun(its.w)]], ['Delete Strut', tiles, before, files]);
  assert.deepEqual([await page.again(), page.tiles('walk'), its.w.made().get(A), [kept(its.w), begun(its.w)]], [null, tiles, before, files], 'and Redo leaves it there');
  // Deleted once more it's another deletion, with its own way back.
  await page.choose(A, 'Delete');
  assert.deepEqual([page.theirs('walk'), await page.back(), its.w.made().get(A), [kept(its.w), begun(its.w)]], [['* Strut was deleted', 'Limp'], 'Delete Strut', before, files]);
});

onBoth(FILE, 'unfinished changes that were discarded before all of it was deleted come back after it', async its => {
  const { page } = await begin(its, [[1, 'walk', 'Strut']]);
  await page.choose(A, 'Change'); page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), 7), 'Strut'); await settle(); page.editor.goBack(); await settle();
  await page.choose(A, 'Discard changes'); await page.choose(A, 'Delete');
  assert.deepEqual([kept(its.w), begun(its.w)], [[], []]);
  assert.deepEqual([await page.back(), kept(its.w), begun(its.w)], ['Delete Strut', ['Strut walk 1'], []]);
  assert.deepEqual([await page.back(), kept(its.w), begun(its.w)], ['Discard Strut', ['Strut walk 1'], ['- 7']]);
});

// What somebody makes of one after it came back. (Another name comes from elsewhere: given on this page it would be the newest step itself.)
async function draws({ page, finish }, n, uses) {
  await page.choose(A, 'Change'); page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), n), 'Strut'); await settle();
  if (uses) await finish(page.editor.use()); else page.editor.goBack();
  await settle();
}
const NEWER = { 'left as it was': () => {}, 'used': its => draws(its, 8, true), 'left unfinished': its => draws(its, 9, false), 'renamed': async ({ window, finish }) => { assert.equal((await finish(window.animations.rename(BIT, A, 'Prowl'))).refused, undefined); await settle(); } };
for (const [what, makes] of Object.entries(NEWER)) for (const [press, name] of [['Delete', 'Delete Strut'], ['Discard changes', 'Discard Strut']]) onBoth(FILE, `Redo takes nothing away: ${what} since it came back, after ${press}`, async its => {
  const { page, window } = await begin(its, [[1, 'walk', 'Strut']]), files = () => [[...its.w.made()], [...its.w.drafts()]];
  await draws({ page, ...its }, 7, false);
  await page.choose(A, press);
  assert.equal(await page.back(), name);
  assert.deepEqual([kept(its.w), begun(its.w).length], [['Strut walk 1'], 1]);
  await makes({ page, window, ...its });
  const now = files();
  assert.deepEqual([await page.again(), files()], [null, now]);
});

onBoth(FILE, 'nor what somebody made between two tries to undo: back in two halves, with the first one changed in between', async its => {
  const { page } = await begin(its, [[1, 'walk', 'Strut']]), files = () => [[...its.w.made()], [...its.w.drafts()]];
  await draws({ page, ...its }, 7, false);
  await page.choose(A, 'Delete');
  its.w.refuse.add('made.restore');
  await page.back(); await its.tick();
  assert.deepEqual([kept(its.w), begun(its.w).length], [[], 1], 'only its unfinished changes are back');
  its.w.refuse.clear();
  await page.click(`own:open:${A}`); page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), 9), 'Strut'); await settle(); page.editor.goBack(); await settle();
  assert.deepEqual([await page.back(), kept(its.w)], ['Delete Strut', ['Strut walk 1']]);
  const now = files();
  assert.ok(begun(its.w).some(one => one.endsWith(' 9')), 'what was changed last');
  assert.deepEqual([await page.again(), files()], [null, now]);
});

onBoth(FILE, 'brought back from “Recently deleted”: on to its companion’s Moves, or only the words when somebody is elsewhere by then', async its => {
  const { page, window } = await begin(its, [[1, 'walk', 'Strut']]), back = async isHere => {
    const row = (await its.finish(window.drafts.deleted())).rows.find(one => one.id === A);
    assert.deepEqual([page.own.canShow(row), page.own.canShow({ ...row, for: 'nobody' }), !!page.own.pictureOf(row, { w: 80, h: 54 })], [true, false, true]);
    const answer = await its.finish(window.drafts.restoreDeleted(row));
    page.did(); page.own.isBack(row, answer, isHere); await settle();
  };
  await page.choose(A, 'Delete', { byKey: true });             // (the focus is on what goes when it's back)
  await back(true);
  assert.deepEqual([page.did(), page.theirs('walk'), page.heard(), page.focus(), page.words()], [['moves of bit'], ['Strut'], 'Strut is back', `own:${A}`, []]);
  assert.equal(page.find(`own:undo:${A}`), null, 'its Undo is over');
  await page.choose(A, 'Delete');
  await back(false);
  assert.deepEqual([page.did(), page.theirs('walk'), page.words()], [[], ['Strut'], ['Strut is back']]);
});

onBoth(FILE, 'back from “Recently deleted” without its unfinished changes, those can be tried again on its page', async its => {
  const { page, window } = await begin(its, [[1, 'walk', 'Strut']]);
  await page.choose(A, 'Change'); page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), 7), 'Strut'); await settle(); page.editor.goBack(); await settle();
  await page.choose(A, 'Delete');
  its.w.refuse.add('drafts.restore'); its.w.refuse.add('drafts.save');
  const row = (await its.finish(window.drafts.deleted())).rows.find(one => one.id === A), answer = await its.finish(window.drafts.restoreDeleted(row));
  page.own.isBack(row, answer); await its.tick();
  assert.deepEqual(page.lines(), [{ text: 'Strut Its unfinished changes couldn’t be brought back.', buttons: ['Try again'] }]);
  its.w.refuse.clear();
  await page.click(`own:again:${A}`); await its.tick();
  assert.deepEqual([page.lines(), begun(its.w)], [[], ['- 7']]);
});

onBoth(FILE, 'when only its unfinished changes come back, the rest still can', async its => {
  const { page } = await begin(its, [[1, 'walk', 'Strut']]);
  await page.choose(A, 'Change'); page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), 7), 'Strut'); await settle(); page.editor.goBack(); await settle();
  await page.choose(A, 'Delete');
  for (const undoes of [() => page.click(`own:undo:${A}`), () => page.back()]) {
    its.w.refuse.add('made.restore');
    await undoes(); await its.tick();
    assert.deepEqual([kept(its.w), page.theirs('walk'), page.lines().map(({ buttons }) => buttons)], [[], ['Strut: Unfinished'], [['Undo']]], 'its Undo stands over its group now');
  }
  its.w.refuse.clear();
  assert.deepEqual([await page.back(), kept(its.w), begun(its.w), page.theirs('walk'), page.lines()], ['Delete Strut', ['Strut walk 1'], ['- 7'], ['Strut: Unfinished changes'], []]);
});

onBoth(FILE, 'what was picked and is gone: that is said, until it’s back, or forgotten, or another one is picked', async its => {
  const { page, window, chosen } = await begin(its, [[1, 'walk', 'Strut'], [2, 'walk', 'Limp'], [3, 'attack', 'Slam']]);
  await page.click(`does:${A}`); await page.click(`does:${C}`);
  await page.choose(A, 'Delete'); await page.choose(C, 'Delete');
  await its.tick(11000);
  const said = name => ({ text: `${name} It’s gone. Until it’s back, Bit does this without it.`, buttons: ['Remove it'] });
  assert.deepEqual([page.lines(), page.isOn('does:walk')], [[said('Strut'), said('Slam')], false]);
  await page.click(`own:forget:${C}`);
  assert.deepEqual([chosen('attack'), page.lines()], [null, [said('Strut')]]);
  await page.click(`does:${B}`);
  assert.deepEqual([chosen('walk'), page.lines()], [B, []]);
  // Step by step back: also what was forgotten, or chosen in the place of one that was gone, is as it was.
  assert.deepEqual([await page.back(), page.lines(), await page.back(), page.lines(), await page.back(), await page.back()], ['Bit: Limp', [said('Strut')], 'Bit: Attacks', [said('Strut'), said('Slam')], 'Delete Slam', 'Delete Strut']);
  assert.deepEqual([page.theirs('walk'), page.theirs('attacks').slice(1), chosen('walk'), chosen('attack'), window.runtime.getCompanion(BIT).plays], [['(Strut)', 'Limp'], ['(Slam)'], A, C, { walk: A, attack: C }]);
  // And forth: the choices, in their order, and both stay.
  assert.deepEqual([await page.again(), await page.again(), await page.again(), chosen('attack'), chosen('walk'), kept(its.w)], ['Bit: Attacks', 'Bit: Limp', null, null, B, ['Limp walk 2', 'Slam attack 3', 'Strut walk 1']]);
});

onBoth(FILE, 'pressed twice at once it’s deleted once, and still has its Undo', async its => {
  const { page } = await begin(its, [[1, 'walk', 'Strut']]);
  await page.menu(A);
  const item = page.container.querySelectorAll('.pop button').at(-1);
  item.click(); item.click(); await settle();
  assert.deepEqual([page.theirs('walk'), page.words()], [['* Strut was deleted'], []]);
  await page.click(`own:undo:${A}`);
  assert.deepEqual([page.theirs('walk'), kept(its.w)], [['Strut'], ['Strut walk 1']]);
});

onBoth(FILE, 'what came back without its unfinished changes says so until they are back, too, whatever is done with it meanwhile', async its => {
  const { page, window } = await begin(its, [[1, 'walk', 'Strut']]), says = name => [[{ text: `${name} Its unfinished changes couldn’t be brought back.`, buttons: ['Try again'] }], []], said = () => [page.lines(), page.words()];
  await page.choose(A, 'Change'); page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), 7), 'Strut'); await settle(); page.editor.goBack(); await settle();
  await page.choose(A, 'Delete');
  its.w.refuse.add('drafts.restore'); its.w.refuse.add('drafts.save');
  await page.click(`own:undo:${A}`); await its.tick();
  assert.deepEqual([page.theirs('walk'), ...said()], [['Strut'], ...says('Strut')]);
  await page.click(`own:again:${A}`); await its.tick();
  assert.deepEqual([...said(), page.focus()], [...says('Strut'), `own:again:${A}`], 'still not');
  its.w.refuse.clear();
  await page.types(A, 'Swagger');
  await page.choose(A, 'Change'); page.editor.goBack(); await settle();
  assert.deepEqual(said(), says('Swagger'), 'renamed, and looked at');
  await page.choose(A, 'Delete');
  assert.deepEqual(said(), [[], []]);
  await page.back();
  assert.deepEqual(said(), says('Swagger'), 'deleted, and brought back');
  await page.click(`own:again:${A}`);
  assert.deepEqual([page.theirs('walk'), begun(its.w), ...said()], [['Swagger: Unfinished changes'], ['- 7'], [], []]);
  // Also when they aren't on the disk any more: this window has them, and says that until they're saved.
  await page.choose(A, 'Delete');
  its.w.refuse.add('drafts.restore'); its.w.refuse.add('drafts.save');
  await page.click(`own:undo:${A}`); await its.tick();
  const { hook } = window;
  window.hook = async (go, what, args) => { if (what === 'drafts.restore') throw Object.assign(new Error('not-found'), { code: 'not-found' }); return hook(go, what, args); };
  await page.click(`own:again:${A}`); await its.tick();
  assert.deepEqual([page.lines(), page.words().length, begun(its.w)], [says('Swagger')[0], 1, []]);
  its.w.refuse.clear();
  await page.click(`own:again:${A}`); await its.tick(20000);
  assert.deepEqual([page.theirs('walk'), begun(its.w), ...said()], [['Swagger: Unfinished changes'], ['- 7'], [], []]);
});

onBoth(FILE, 'one that nobody can bring back any more says that, once', async its => {
  const { page, window } = await begin(its, [[1, 'walk', 'Strut']]);
  await page.choose(A, 'Delete');
  // (Its file isn't among the deleted ones any more either.)
  const { hook } = window;
  window.hook = async (go, what, args) => { if (what === 'made.restore') throw Object.assign(new Error('not-found'), { code: 'not-found' }); return hook(go, what, args); };
  await page.click(`own:undo:${A}`);
  assert.deepEqual([page.theirs('walk'), page.words()], [[], ['Strut: It’s not there any more.']]);
  assert.deepEqual([await page.back(), await page.back()], [false, null], 'also by the menu’s own Undo');
});

onBoth(FILE, 'when it can’t be deleted it stays, and its group says so', async its => {
  const { page } = await begin(its, [[1, 'walk', 'Strut']]);
  its.w.refuse.add('made.remove');
  await page.choose(A, 'Delete'); await its.tick();
  assert.deepEqual([kept(its.w), page.theirs('walk'), page.lines(), await page.back()], [['Strut walk 1'], ['Strut'], [{ text: 'Strut It couldn’t be deleted. Try again.', buttons: [] }], null]);
});

onBoth(FILE, 'one that couldn’t be deleted and lost its unfinished changes on the way gets them back', async its => {
  const { page } = await begin(its, [[1, 'walk', 'Strut']]);
  await page.choose(A, 'Change'); page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), 7), 'Strut'); await settle(); page.editor.goBack(); await settle();
  its.w.refuse.add('made.remove'); its.w.refuse.add('drafts.restore'); its.w.refuse.add('drafts.save');
  await page.choose(A, 'Delete'); await its.tick(); await its.tick();
  its.w.refuse.clear();
  if (!begun(its.w).length) { assert.deepEqual(page.lines().map(({ buttons }) => buttons), [[], ['Try again']]); await page.click(`own:again:${A}`); await its.tick(); }
  assert.deepEqual([kept(its.w), begun(its.w)], [['Strut walk 1'], ['- 7']]);
  // Or they go with it when it's deleted after all, and come back with it.
  for (const what of ['made.remove', 'drafts.restore', 'drafts.save']) its.w.refuse.add(what);
  await page.choose(A, 'Delete'); await its.tick(); await its.tick();
  its.w.refuse.clear();
  await page.choose(A, 'Delete'); await page.click(`own:undo:${A}`); await its.tick();
  assert.deepEqual([kept(its.w), begun(its.w), page.lines()], [['Strut walk 1'], ['- 7'], []]);
});

onBoth(FILE, 'left while “Use it” is still being saved, it’s all there', async its => {
  const { page, window, chosen } = await begin(its);
  await page.make('walk');
  const { id } = page.editor.given;
  let open; const waits = new Promise(done => { open = done; }), { hook } = window;
  window.hook = async (go, what, args) => { if (what === 'made.save') await waits; return hook(go, what, args); };
  page.editor.draws(drawn(1, { id, as: 'walk' }), 'Strut'); await settle();
  const used = page.editor.use(); await settle();
  assert.ok(page.visits.unsaved(), 'a window that closes waits for it');
  page.visits.leave();
  open(); await its.finish(used); await settle();
  assert.deepEqual([page.isOpen(), kept(its.w), begun(its.w), chosen('walk'), page.theirs('walk')], [false, ['Strut walk 1'], [], id, ['(Strut)']]);
});

onBoth(FILE, 'a window that closes with a stroke in hand keeps it', async its => {
  const { page, window } = await begin(its);
  await page.make('walk');
  const { id } = page.editor.given;
  page.editor.draws(drawn(1, { id, as: 'walk' }), 'Strut'); await settle();
  page.editor.hold(drawn(2, { id, as: 'walk' }), 'Strut');
  const closing = page.visits.finish();
  assert.equal(await its.finish(closing), null, 'nothing would be lost');
  window.close();
  assert.deepEqual(begun(its.w), ['Strut 2']);
  const next = await its.finish(its.w.kind === 'app' ? its.w.restart() : its.w.open()), page2 = await movesPage(its.t, next); await settle();
  assert.deepEqual(page2.theirs('walk'), ['Strut: Unfinished']);
});

onBoth(FILE, 'when the companion goes while one of its animations is open, that is said', async its => {
  const { page, window } = await begin(its, [[1, 'walk', 'Strut']]);
  await page.choose(A, 'Change'); page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), 7), 'Strut'); await settle();
  window.runtime.removeDesign(BIT); await settle();
  page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), 8), 'Strut'); await its.tick();
  page.editor.goBack(); await its.tick();
  assert.deepEqual([page.words(), kept(its.w)], [['Bit was deleted, so what you colored in “Strut” since then isn’t saved.'], ['Strut walk 1']]);
});

onBoth(FILE, 'what can’t be kept is said as long as it isn’t, also after the editor was left', async its => {
  const { page } = await begin(its);
  its.w.refuse.add('drafts.save');
  await page.make('free');
  const { id } = page.editor.given;
  page.editor.draws(drawn(1, { id }), 'Hop'); await its.tick();
  page.editor.goBack(); await its.tick();
  assert.deepEqual([page.words().length, page.words()[0]?.startsWith('Hop: ')], [1, true], JSON.stringify(page.words()));
  its.w.refuse.clear();
  await its.finish(page.visits.finish()); await its.tick(5000);
  assert.deepEqual([page.words(), begun(its.w)], [[], ['Hop 1']]);
});

onBoth(FILE, 'what couldn’t be kept is kept later, and the editor hears of it', async its => {
  const { page } = await begin(its);
  await page.make('free');
  its.w.refuse.add('drafts.save');
  page.editor.draws(drawn(1, { id: page.editor.given.id }), 'Hop'); await its.tick(1000);
  its.w.refuse.clear(); page.did();
  await its.tick(20000); await its.tick(20000);
  assert.deepEqual([begun(its.w), page.did().filter(one => one.startsWith('bar '))], [['Hop 1'], ['bar true']]);
});

onBoth(FILE, 'used while another page is behind the editor, its companion’s page opens', async its => {
  const { page } = await begin(its);
  await page.make('walk');
  const { id } = page.editor.given;
  page.editor.draws(drawn(1, { id, as: 'walk' }), 'Strut'); await settle();
  page.isSeen = false; page.did();
  await its.finish(page.editor.use()); await settle();
  assert.ok(page.did().includes('moves of bit'));
});

onBoth(FILE, 'what the editor can’t keep at all is said when it’s left', async its => {
  const { page } = await begin(its, [[1, 'walk', 'Strut']]);
  await page.choose(A, 'Change');
  page.editor.draws(null, 'Strut', 'wrong'); await settle();
  page.editor.goBack(); await settle();
  assert.deepEqual([page.words(), kept(its.w)], [['What you did last in “Strut” isn’t saved: it can’t be kept like that.'], ['Strut walk 1']]);
});

onBoth(FILE, 'one that was deleted in another window while it was changed here goes on as one of its own', async its => {
  if (its.kind === 'app') return;                              // (that one has a single settings window)
  const { page, window, chosen } = await begin(its, [[1, 'walk', 'Strut']]), other = await its.finish(its.w.open());
  await page.choose(A, 'Change');
  await its.finish(other.animations.remove(BIT, A)); await settle();
  page.editor.draws(later(drawn(1, { id: A, as: 'walk' }), 7), 'Strut'); await its.tick();
  await its.finish(page.editor.use()); await settle();
  const [{ id }] = window.animations.list(BIT).animations;
  assert.deepEqual([kept(its.w), chosen('walk'), page.theirs('walk'), page.isOpen()], [['Strut walk 7'], id, ['(Strut)'], false]);
  assert.match(page.words().join(), /an animation of its own now/);
});
onBoth(FILE, 'one that another window has brought back already isn’t brought back again, nor taken away by Redo', async its => {
  if (its.kind === 'app') return;
  const { page } = await begin(its, [[1, 'walk', 'Strut']]), other = await its.finish(its.w.open());
  await page.choose(A, 'Delete');
  assert.equal((await its.finish(other.animations.restore(BIT, A, its.w.revs.get(A)))).refused, undefined); await settle();
  assert.deepEqual([page.theirs('walk'), page.find(`own:undo:${A}`), kept(its.w)], [['Strut'], null, ['Strut walk 1']], 'its tile is there, and no Undo');
  assert.deepEqual([await page.back(), kept(its.w)], [null, ['Strut walk 1']]);
  await its.finish(other.animations.remove(BIT, A)); await settle();
  await page.choose(A, 'Delete').catch(() => {});
  assert.deepEqual([await page.again(), page.theirs('walk').length <= 1], [null, true]);
});

// Whatever is deleted, thrown away, renamed, chosen or switched, in any order, with some of it refused: all of it undone, everything is as
// it was. With all of Redo the names and the choices are as they were then, and nothing is gone.
const MANY = Number(process.argv[2]) || 0, SEEDS = MANY ? Array.from({ length: MANY }, (_, i) => i + 1) : [1, 8, 14, 53, 387];
for (const seed of SEEDS) onBoth(FILE, `nothing is lost, whatever somebody does and takes back: ${seed}`, async its => {
  const { page, window } = await begin(its, [[1, 'walk', 'Strut'], [2, 'walk', 'Limp'], [3, 'idle', 'Hop'], [4, 'attack', 'Slam'], [5, 'dance', 'Spin']]), { refuse } = its.w, ids = [1, 2, 3, 4, 5].map(idFor);
  ids.push(await makes({ page, ...its }, 'sleep', 6, 'Curl', { uses: false }));
  await page.choose(C, 'Change'); page.editor.draws(later(drawn(3, { id: C }), 7), 'Hop'); await settle(); page.editor.goBack(); await settle();
  const { does = {}, plays = {} } = window.runtime.getCompanion(BIT), now = () => { const is = window.runtime.getCompanion(BIT); return { kept: kept(its.w), begun: begun(its.w), plays: Object.fromEntries(Object.entries(is.plays).sort()), does: is.does }; }, start = { ...now(), does, plays };
  let at = seed * 7919;
  const random = n => { at = (at * 48271) % 2147483647; return at % n; }, one = list => list[random(list.length)], log = [], REFUSED = ['made.save', 'made.remove', 'made.restore', 'drafts.remove', 'drafts.restore', 'settings.save'];
  for (let i = 0; i < 40; i++) {
    const refused = random(4) ? null : one(REFUSED), id = one(ids), what = one(['Delete', 'Delete', 'Discard', 'Rename', 'pick', 'pick', 'button', 'back', 'back', 'again', 'wait']);
    if (refused) refuse.add(refused);
    log.push(`${what} ${id.slice(-1)}${refused ? ` without ${refused}` : ''}`);
    const items = page.find(`own:more:${id}`) ? await page.menu(id) : [];
    if (page.place.pop) await page.click(page.place.pop);
    if (what === 'Delete' && items.includes(what)) await page.choose(id, what);
    if (what === 'Discard' && items.some(item => item.startsWith(what))) await page.choose(id, items.find(item => item.startsWith(what)));
    if (what === 'Rename' && items.includes(what)) await page.types(id, `Name ${i}`);
    if (what === 'pick') { const keys = [`does:${id}`, 'does:walk', 'does:sleep'].filter(key => page.find(key)); if (keys.length) await page.click(one(keys)); }
    if (what === 'button') { const key = ids.flatMap(other => [`own:undo:${other}`, `own:again:${other}`]).find(other => page.find(other)); if (key) await page.click(key); }
    if (what === 'back') await page.back();
    if (what === 'again') await page.again();
    await its.tick(what === 'wait' ? 12000 : 850);
    refuse.clear();
  }
  // (What couldn't come back together with the rest has a button that tries it again.)
  const tries = async () => { for (const id of ids) if (page.find(`own:again:${id}`)) await page.click(`own:again:${id}`); await its.tick(); };
  await tries();
  const all = async (go, after = () => {}) => {
    for (let n = 0; n < 100; n++) {
      const did = await go();
      await its.tick(); await tries();
      if (did === null) return;
      assert.notEqual(did, false, log.join(', '));
      after(did);
    }
  };
  await all(page.again);                                       // (what was undone last can still be done again)
  const end = now(), which = ({ kept, begun }) => [kept, begun].map(lines => lines.map(line => line.split(' ').at(-1)).sort());   // (each has its number, whatever it's called)
  const draftNames = () => new Map([...its.w.drafts()].map(([id, text]) => [id, JSON.parse(text).name]));
  const unchanged = draftNames(), renamed = new Map();
  await all(page.back, did => {
    const drafts = draftNames();
    for (const [id, name] of unchanged) {
      if (drafts.has(id) && drafts.get(id) === name) continue;
      unchanged.delete(id);
      // The first Undo that changes this draft undoes the last step on it.
      if (did === 'Rename' && drafts.has(id)) renamed.set(id, name);
    }
  });
  assert.deepEqual(now(), start, log.join(', '));
  await all(page.again);
  const last = now();
  assert.deepEqual([which(last), last.plays, last.does], [which(start), end.plays, end.does], log.join(', '));
  assert.deepEqual(end.kept.filter(one => !last.kept.includes(one)), [], log.join(', '));
  const drafts = draftNames();
  for (const [id, name] of renamed) assert.equal(drafts.get(id), name, `unfinished name after Redo: ${log.join(', ')}`);
  await all(page.back);
  assert.deepEqual(now(), start, log.join(', '));
});

// ---------- why one rests ----------
onBoth(FILE, 'one that was made for another drawing of the companion says so, and fits again after “Use it”', async its => {
  const { page } = await begin(its, [[1, 'walk', 'Strut', redrawn()]]);
  await page.click(`does:${A}`);
  assert.deepEqual([page.theirs('walk'), page.lines().map(({ text }) => text)], [['(Strut): Can’t play'], ['Strut Doesn’t fit Bit any more. Open it and click “Use it”.']]);
  await page.click(`own:${A}`);
  assert.deepEqual([page.played, page.said], [[], ['Doesn’t fit Bit any more. Open it and click “Use it”.']]);
  await page.choose(A, 'Change');
  await its.finish(page.editor.use()); await settle();
  assert.deepEqual([page.theirs('walk'), page.lines()], [['(Strut)'], []]);
});

onBoth(FILE, 'one that breaks says that, and that it’s its own fault', async its => {
  const { page, window } = await begin(its, [[1, 'idle', 'Hop']]);
  window.broken.add(A);
  window.runtime.setCompanion(BIT, { size: 1 }); page.redraw(); await settle();
  assert.deepEqual([page.theirs('free'), page.lines().map(({ text }) => text)], [['(Hop): Can’t play'], ['Hop Something about it doesn’t work. Open it and change it.']]);
});

onBoth(FILE, 'one from a newer version is there, is played and can be deleted, but not opened; one that can’t be read is named', async its => {
  const window = await its.finish(its.w.open()), newer = JSON.parse(fileOf(1, { id: A, as: 'walk', name: 'Strut' }));
  await its.finish(window.host.save(A, JSON.stringify({ ...newer, sound: 'boing' }), 0));
  await its.finish(window.host.save(B, JSON.stringify({ ...JSON.parse(fileOf(2, { id: B, name: 'Hop' })), version: 99 }), 0));
  await its.finish(window.host.save(C, JSON.stringify({ ...JSON.parse(fileOf(3, { id: C, name: 'Swim', companion: 'jellyfish' })), version: 99 }), 0));
  await its.finish(window.animations.ready); await settle();
  assert.equal(readKept(its.w.made().get(A)).locked, true);
  const page = await movesPage(its.t, window), why = 'This one can’t be opened with this version of the app. Update the app to go on with it.';
  assert.deepEqual(page.lines().map(({ text }) => text), ['Hop Made with a newer version of this app. Update the app to use it.'], 'and none of another companion');
  assert.deepEqual([page.theirs('walk'), await page.menu(A)], [['Strut: Needs an update'], [`Change (${why})`, SAVE, 'Delete']], 'and it gets no other name');
  assert.equal(page.find(`own:${A}`).querySelector('canvas'), null, 'no picture from a newer version');
  const inYours = page.own.theirs().flatMap(({ rows }) => rows).find(row => row.id === A);
  assert.deepEqual([inYours.locked, 'rename' in inYours.does, 'save' in inYours.does], [why, false, true], 'nor on “Yours”');
  await page.choose(A, 'Change');
  assert.equal(page.isOpen(), false);
  await page.click(`does:${A}`); await page.click(`own:${A}`);
  assert.deepEqual([page.theirs('walk'), page.played.length], [['(Strut): Needs an update'], 1]);
  const text = its.w.made().get(A);
  await page.choose(A, 'Delete'); await page.click(`own:undo:${A}`);
  assert.equal(its.w.made().get(A), text, 'letter by letter, with what isn’t known here');
});

onBoth(FILE, 'more than there may be: the way to a new one says why it’s closed', async its => {
  const { page, window } = await begin(its), files = Array.from({ length: 50 }, (_, i) => i + 1);
  for (const n of files) await its.finish(window.host.save(idFor(n), fileOf(n, { id: idFor(n), as: 'sleep', name: `Nap ${n}` }), 0));
  page.redraw(); await settle();
  assert.match(page.why('moves:new:walk') ?? '', /50 animations/);
  await page.make('walk');
  assert.equal(page.isOpen(), false);
});

// ---------- as rows ----------
onBoth(FILE, 'as groups it’s the same: the rows, their menus, and what is to be said over a closed one', async its => {
  const { page, chosen } = await begin(its, [[1, 'walk', 'Strut', redrawn()], [2, 'idle', 'Hop']], { ways: 'groups' });
  assert.deepEqual([page.part('dances') !== null, page.tiles('walk')], [true, []]);
  await page.click('moves:walk');
  assert.deepEqual(page.tiles('walk'), ['(Wobbles)', 'Strut: Can’t play']);
  await page.click(`does:${A}`);
  assert.equal(chosen('walk'), A);
  await page.click('moves:walk');
  assert.deepEqual([page.tiles('walk'), page.lines().length], [[], 1]);
  await page.click('moves:free');
  await page.types(B, 'Hopp');
  assert.ok(page.tiles('free').includes('(Hopp)'));
  await page.choose(B, 'Delete');
  assert.ok(page.tiles('free').includes('* Hopp was deleted'));
  await page.click(`own:undo:${B}`);
  assert.deepEqual([page.tiles('free').includes('(Hopp)'), kept(its.w)], [true, ['Hopp idle 2', 'Strut walk 1']]);
  await page.make('free');
  assert.equal(page.editor.given.as, 'idle');
});
