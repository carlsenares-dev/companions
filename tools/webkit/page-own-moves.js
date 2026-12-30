// page-own-moves: 45 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): a person's own animations on a companion's tab Moves, with the real
// editor and what the browser keeps. What each button does, on both hosts and whatever is refused, is tools/menu-own-moves.test.mjs. Here is
// what only an engine can say: a click where the button is, the keyboard, what plays in the big picture, and the layout. Returns a JSON
// list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, menu, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
const { createPlayWork } = await import('/maker/editor/play-work.js');
document.querySelector('#settings').scrollIntoView();
const box = node => { const { left, top, right, bottom } = node.getBoundingClientRect(); return { left, top, right, bottom, width: right - left, height: bottom - top }; };
const isIn = (inner, outer) => inner.left >= outer.left - 1 && inner.right <= outer.right + 1 && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
const text = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);

// A window with a companion's moves open.
async function open(id, { size, way = 'tiles', stills = true } = {}) {
  const me = await openFresh(size), fetched = me.w.fetch.bind(me.w);
  me.w.fetch = async (url, ...more) => (/\/stills\.json$/.test(String(url)) ? new me.w.Response(stills ? '{"near":{"at":0}}' : '', { status: stills ? 200 : 404 }) : fetched(url, ...more));
  me.runtime.setPreference('panel.moves', way);
  me.runtime.setOptions({ companions: [id], alive: false });         // (nobody does anything of its own meanwhile)
  const list = () => me.animations.list(id);
  Object.assign(me, {
    list, frame: menu(me), told: () => me.one('.told').textContent, said: () => me.one('.said')?.textContent ?? '', body: () => me.one('.page > .body'), group: name => me.all('.page section').find(node => node.dataset.part === name),
    ids: () => [...list().animations, ...list().drafts].map(one => one.id), named: name => [...list().animations, ...list().drafts].find(one => one.name === name)?.id,
    tile: one => (me.on(`own:${one}`) ?? me.on(`own:more:${one}`))?.closest('.movetile, .move'), isOn: key => me.on(`does:${key}`).getAttribute('aria-checked') === 'true',
    // Who is in the big picture, and which animations it has there.
    inPicture() {
      const page = me.one('.little-place iframe, .little iframe, iframe')?.contentDocument;
      if (page?.querySelector('canvas') && !page.querySelector('[src*="see-cast"]')) page.head.append(Object.assign(page.createElement('script'), { type: 'module', src: '/tools/webkit/see-cast.js' }));
      const them = page?.defaultView?.cast;
      return them?.length ? (them[0].design.plays ?? []).map(play => play.id) : null;
    },
    async moves(which = id) { me.panel.choose(which); await pause(40); await me.click('tab:moves'); await pause(80); },
    // (Whatever scrolls closes a small menu, also when that is told a moment later: on a busy computer after it was opened. Then once more.)
    async choose(one, what) {
      const item = () => me.all('.pop button').find(node => node.textContent === text(what));
      me.on(`own:more:${one}`).scrollIntoView({ block: 'nearest' });
      for (let tries = 0; tries < 5 && !item(); tries++) { await pause(60); if (!me.one('.pop')) await me.click(`own:more:${one}`); }
      if (!item()) throw new Error(`no ${what} in its menu`);
      await me.click(item()); await pause(60);
    },
    // One that is there without the editor.
    async has(as, name, { uses = true } = {}) {
      const { id: its, editor } = await me.animations.open(id, { as }), work = createPlayWork({ ...editor, as, id: its, name: '' });
      work.begin(work.ways()[0].id);
      const { out } = work.result();
      if (uses) await me.animations.use(id, its, { ...out, name }); else { await me.animations.keep(id, its, out, name); await me.animations.flush(); }
      await pause(60);
      return its;
    },
  });
  await me.moves();
  return me;
}
const ours = Object.keys(localStorage).filter(key => /my-/.test(key));
const cleared = () => { for (const key of Object.keys(localStorage)) if (/my-|companion\./.test(key) && !ours.includes(key)) localStorage.removeItem(key); };

let me = await open('bit'), walk = null;
await part('a new one', async () => {
  const titles = me.all('.page section').map(node => node.dataset.part);
  check('each group that can have some has a way to a new one', titles, ['walk', 'sleep', 'free', 'dances', 'attacks'].every(key => me.on(`moves:new:${key}`)) && me.on('moves:new:travel') && titles.includes(STRINGS['editor.when.dance']));
  const dance = me.on('moves:new:dances').closest('section').querySelector('h2'), title = dance.textContent, words = me.d.createRange();
  dance.textContent = 'ダンス';
  words.selectNodeContents(dance);
  check('a longer title has room, too', box(dance), words.getClientRects().length === 1 && isIn(words.getBoundingClientRect(), box(dance)));
  dance.textContent = title;
  const add = me.on('moves:new:walk'), beside = box(me.group(STRINGS['moves.walk']).querySelector('.movetile')), its = box(add);
  check('it stands beside the others, and is narrower', [its, beside], Math.abs(its.top - beside.top) < 1 && its.left >= beside.right && its.width < beside.width);
  check('and says for what it is', add.getAttribute('aria-label'), add.getAttribute('aria-label') === text('moves.own.newIn', { group: STRINGS['moves.walk'] }) && add.textContent.trim() === STRINGS['frame.newOnes']);
  const label = add.querySelector('span:not(.ic)');
  label.textContent = 'Nouveaux';
  check('a longer word fits on New beside the move', box(add), isIn(box(label), box(add)) && box(add).top === beside.top);
  label.textContent = STRINGS['frame.newOnes'];
  await me.click('moves:new:walk');
  await me.click(me.one('.pop button'));
  await until(() => me.one('.ed-begin'), 'the editor, with how to begin');
  check('the editor opens in the place of the page', me.focus(), !!me.editor() && !me.seen(me.on('tab:moves')) && me.focus().startsWith('begin:'));
  await me.click(me.one('.ed-begin'));                                 // (drawing it from the first side: Bit has no template for a walk)
  await me.canUse();                                                   // (nothing is drawn yet, so nothing is kept: it can be used as it is)
  await me.click('use'); await me.gone();
  walk = me.ids()[0];
  await until(() => me.on(`own:${walk}`), 'its tile'); await pause(60);
  check('used it has a tile in its group, and the companion does it now', me.group(STRINGS['moves.walk']).textContent, me.group(STRINGS['moves.walk']).contains(me.tile(walk)) && me.isOn(walk) && !me.isOn('walk') && me.runtime.getCompanion('bit').plays.walk === walk);
  check('the keyboard is on it', me.focus(), me.focus() === `own:${walk}`);
  check('and it was said', me.said(), me.said().includes(text('moves.own.plays', { name: 'Bit', animation: me.list().animations[0].name })));
});

await part('playing', async () => {
  const other = await me.has('walk', 'Other walk');
  await me.animations.pick('bit', 'walk', walk); await pause(60);
  const drawn = me.runtime.inspect.all.bit.design;
  await until(() => me.inPicture()?.includes(walk), 'the big picture has the companion as it is');
  await me.click(`own:${other}`);
  await until(() => me.inPicture()?.join() === other, 'that one in the big picture');
  check('one that isn’t chosen plays in the big picture, by itself', me.inPicture(), me.on(`own:${other}`).getAttribute('aria-pressed') === 'true' && me.tile(other).classList.contains('now'));
  check('the companion on the screen stays as it is', me.runtime.getCompanion('bit').plays, me.runtime.inspect.all.bit.design === drawn && me.isOn(walk));
  await me.click('show:walk:near');
  await until(() => me.inPicture()?.length === 0, 'the companion without any');
  check('its own walk beside them plays as it would without them', me.all('.page [aria-pressed="true"]').map(node => node.dataset.focus), me.on('show:walk:near').getAttribute('aria-pressed') === 'true' && me.on(`own:${other}`).getAttribute('aria-pressed') === 'false');
  await me.click('show:walk:near');
  await until(() => me.inPicture()?.includes(walk), 'the companion as it is again');
  check('stopped, the picture has it as it is again', me.inPicture(), me.inPicture().length === 1);
  await me.click('does:walk'); await pause(60);
  check('a click on the round mark of its own walk chooses that', me.runtime.getCompanion('bit').plays, me.isOn('walk') && !me.isOn(walk) && !me.runtime.getCompanion('bit').plays.walk);
  me.key('z', { metaKey: true }); await until(() => me.isOn(walk), 'it is chosen again');
  check('Undo goes back', me.told(), me.told().includes('Bit'));
});

await part('choosing a walk', async () => {
  for (const way of ['groups', 'tiles']) {
    me.runtime.setPreference('panel.moves', way);
    await me.moves();
    if (way === 'groups') await me.click('moves:walk');
    const group = me.on('does:walk').closest('[role="radiogroup"]'), radios = [...group.querySelectorAll('[role="radio"]')], wrong = [];
    const chosen = () => radios.find(button => button.getAttribute('aria-checked') === 'true');
    const at = radios.indexOf(chosen());
    chosen().focus();
    for (const dir of ['ltr', 'rtl']) {
      group.dir = dir;
      const step = dir === 'rtl' ? -1 : 1;
      let i = at;
      for (const [key, by] of [['ArrowRight', step], ['ArrowRight', step], ['ArrowRight', step], ['ArrowDown', 1], ['ArrowUp', -1]]) {
        i = (i + by + radios.length) % radios.length;
        me.key(key);
        await until(() => chosen() === radios[i], `${way} ${dir} ${key} picks ${i}`);
        if (me.d.activeElement !== radios[i] || radios.some((button, j) => (button.tabIndex === 0) !== (i === j) || (button.getAttribute('aria-checked') === 'true') !== (i === j))) wrong.push([dir, key, me.focus()]);
      }
    }
    group.removeAttribute('dir');
    check(`${way}: one stop for walks, arrows choose and wrap in both directions`, wrong, !wrong.length && radios.length === 3 && group.getAttribute('aria-label') === STRINGS['moves.walk']);
  }
});

await part('room for a finger', async () => {
  const { css } = await import('/ui/menu/css/index.js'), { addStyles } = await me.w.eval("import('/ui/styles.js')");
  for (const least of [24, 40]) {
    const remove = least === 40 ? addStyles(me.d.body, css.replaceAll('(pointer: coarse)', 'all')) : null;
    const wrong = [];
    async function edges(button) {
      button.scrollIntoView({ block: 'center' }); await pause(80);
      const { left, top, width, height } = box(button), edge = least / 2 - 0.5;
      for (const x of [-edge, edge]) for (const y of [-edge, edge]) {
        const hit = me.d.elementFromPoint(left + width / 2 + x, top + height / 2 + y);
        if (!button.contains(hit)) wrong.push([button.className, x, y, hit?.className]);
      }
    }
    await edges(me.on(`own:more:${walk}`));
    await me.click('tab:looks'); await me.kind('size');
    const mark = me.one('.track .at');
    await edges(mark);
    check(`More and the name under the slider can be hit across ${least} pixels`, wrong, !wrong.length && box(mark).top >= box(me.on('size')).bottom);
    remove?.();
    await me.click('tab:moves');
  }
});

await part('its small menu', async () => {
  const dots = box(me.on(`own:more:${walk}`));
  check('the dots have room for a press', dots, Math.min(dots.width, dots.height) >= (me.w.matchMedia('(pointer: coarse)').matches ? 40 : 24));
  const name = me.list().animations.find(one => one.id === walk).name;
  await me.others(true);                                     // (with the way out as a file, whose hint is the only one there)
  await me.click(`own:more:${walk}`);
  const list = box(me.one('.pop')), names = me.all('.pop button b').map(node => node.textContent), hint = me.one('.pop small');
  check('says what else can be done, inside the window', names, names.join() === ['editor.own.change', 'moves.own.rename', 'made.saveFile', 'made.delete'].map(key => STRINGS[key]).join() && hint?.textContent === STRINGS['made.saveHolds'] && hint.parentElement.getAttribute('aria-describedby') === hint.id && isIn(list, box(me.frame)));
  me.key('Escape'); await pause(40);
  await me.others(false);
  check('Escape closes it, back on its dots', me.focus(), !me.one('.pop') && me.focus() === `own:more:${walk}`);
  await me.choose(walk, 'moves.own.rename');
  const field = me.on(`own:name:${walk}`);
  check('another name is typed on its tile, with the old one marked', [field.value, field.selectionStart, field.selectionEnd, me.focus(), box(field), box(field.closest('.movetile'))], me.d.activeElement === field && field.value === name && field.selectionStart === 0 && field.selectionEnd === name.length && isIn(box(field), box(field.closest('.movetile'))));
  field.value = 'Strut'; me.key('Enter'); await until(() => me.named('Strut') === walk, 'its new name'); await pause(60);
  check('Enter keeps it', me.tile(walk).textContent, me.tile(walk).textContent.includes('Strut') && !me.on(`own:name:${walk}`) && me.focus() === `own:${walk}`);
  await me.choose(walk, 'moves.own.rename');
  me.on(`own:name:${walk}`).value = 'Nothing'; me.key('Escape'); await pause(60);
  check('Escape leaves it, and nothing else closes', me.named('Strut'), me.named('Strut') === walk && me.on('tab:moves').getAttribute('aria-selected') === 'true' && me.title() === 'Bit');
});

await part('deleted, and back', async () => {
  const kept = () => Object.entries(localStorage).filter(([key]) => key.includes(walk)).map(([, value]) => value.replace(/^\d+ /, '')), file = kept(), before = box(me.tile(walk));
  await me.choose(walk, 'made.delete');
  await until(() => me.on(`own:undo:${walk}`), 'its Undo'); await pause(60);
  const was = me.on(`own:undo:${walk}`).closest('.movetile');
  check('in its place it says so, as large as it was, with an Undo', was.textContent, was.textContent.includes(text('made.deleted', { name: 'Strut' })) && Math.abs(box(was).left - before.left) < 1 && Math.abs(box(was).top - before.top) < 1 && isIn(box(me.on(`own:undo:${walk}`)), { ...box(was), right: box(was).right + 1 }));
  await me.click(`own:undo:${walk}`);
  await until(() => me.on(`own:${walk}`), 'it’s back'); await pause(60);
  check('Undo brings it back as it was, and it’s done again', me.focus(), kept().some(one => file.includes(one)) && me.isOn(walk) && me.focus() === `own:${walk}`);
  await me.click(`own:more:${walk}`);
  me.all('.pop button').at(-1).focus(); me.all('.pop button').at(-1).dispatchEvent(new me.w.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
  await until(() => me.on(`own:undo:${walk}`), 'its Undo again'); await pause(60);
  check('with the keyboard the Undo is what it is on', me.focus(), me.focus() === `own:undo:${walk}`);
  me.key('z', { metaKey: true }); await until(() => me.on(`own:${walk}`), 'it’s back once more');
  check('the menu’s own Undo does the same', me.told(), me.isOn(walk) && me.told().includes('Strut'));
});

await part('left in the middle', async () => {
  async function begin() {
    await me.click('moves:new:free');
    await me.click(me.one('.pop button'));
    await until(() => me.one('.ed-begin'), 'the editor');
    await me.click(me.one('.ed-begin:not([data-focus^="begin:still"])')); await pause(40);
  }
  await begin();
  await me.panel.finish(); me.close(); me = await open('bit');
  check('a window that closes with an untouched template leaves no draft', me.list().drafts.length, me.list().drafts.length === 0);
  await begin();
  await me.click('row:add');
  await me.kept();
  const id = me.ids().find(one => one !== walk && !me.list().animations.some(({ id: its }) => its === one));
  await me.panel.finish();                                             // (what the app does before its window closes)
  me.close();
  me = await open('bit');
  const [draft] = me.list().drafts;
  check('a window that closes keeps what was begun', me.list().drafts.length, me.list().drafts.length === 1 && (!id || draft.id === id) && me.tile(draft.id).textContent.includes(STRINGS['made.unfinished']));
  check('it can’t be chosen yet: it has a way back into the editor instead', me.on(`own:open:${draft.id}`)?.getAttribute('aria-label'), !me.on(`does:${draft.id}`) && isIn(box(me.on(`own:open:${draft.id}`)), box(me.tile(draft.id))));
  const tile = me.tile(draft.id), words = tile.querySelector('small:not(.when)');
  words.textContent = 'アップデートが必要';
  check('a long message clears the name and the way back in', box(words), box(words).top >= box(tile.querySelector('.name')).bottom && isIn(box(words), box(tile)));
  words.textContent = STRINGS['made.unfinished'];
  await me.click(`own:open:${draft.id}`);
  await until(() => me.all('.ed-picture').length > 1, 'its pictures in the editor'); await me.canUse();
  await me.click('use'); await me.gone();
  await until(() => me.on(`does:${draft.id}`), 'its check mark'); await pause(60);
  check('used it has a check mark like the others there', me.runtime.getCompanion('bit').does, me.isOn(draft.id) && me.on(`does:${draft.id}`).getAttribute('role') === 'checkbox' && !me.list().drafts.length);
  await me.click(`does:${draft.id}`); await pause(60);
  check('and can be switched off', me.runtime.getCompanion('bit').does, me.runtime.getCompanion('bit').does[`bit.${draft.id}`] === false && !me.isOn(draft.id));
  // Another window hears of it at once.
  const other = await open('bit');
  await me.choose(draft.id, 'made.delete');
  await until(() => !other.on(`own:${draft.id}`), 'it goes in the other window, too');
  await me.click(`own:undo:${draft.id}`);
  await until(() => other.on(`own:${draft.id}`), 'and comes back there');
  check('two windows show the same', other.ids(), other.ids().join() === me.ids().join() && !other.isOn(draft.id));
  const extra = await me.has('idle', 'Stretch');
  await until(() => other.on(`own:more:${extra}`), 'the extra move');
  const dots = other.on(`own:more:${extra}`), section = dots.closest('section');
  dots.scrollIntoView({ block: 'nearest' }); await pause(60);
  await other.click(dots);
  const opened = other.one('.pop')?.contains(other.d.activeElement);
  await me.animations.remove('bit', extra);
  await until(() => !other.on(`own:more:${extra}`), 'its row to go');
  const tab = other.key('Tab');
  check('when the row goes, focus stays in its group and the first Tab is free', other.focus(), opened && !other.one('.pop') && section.contains(other.d.activeElement) && !tab.defaultPrevented);
  other.close();
});

await part('a still of the hop', async () => {
  const { id, editor } = await me.animations.open('bit', { as: 'hop' }), work = createPlayWork(editor), name = 'Bounce';
  work.begin('still');
  const { out } = work.result(), { art } = out.play.pictures[0], row = '.'.repeat(art[0].length);
  // Give every frame the same space above Bit, then lift only the second.
  const hop = up => ({ ...out, play: { ...out.play, pictures: [0, up, 0, 0, 0].map(n => ({ ms: 200, art: [...Array(up - n).fill(row), ...art, ...Array(n).fill(row)] })) } });
  const tile = () => me.tile(id), canvas = () => tile()?.querySelector('.still canvas');
  // Count only solid pixels. The floor is translucent.
  function pixels(film) {
    const { width, height } = film, { data } = film.getContext('2d').getImageData(0, 0, width, height);
    let bottom = 0, blue = 0, gold = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] === 255) {
      bottom = 1 + Math.floor(i / 4 / width);
      if (data[i + 2] > data[i] + 60) blue++;
      if (data[i] > data[i + 2] + 60) gold++;
    }
    return { bottom, blue, gold };
  }
  let last;
  async function shown() {
    await until(tile, 'the hop');
    tile().scrollIntoView({ block: 'center' });
    await until(() => canvas() && canvas() !== last && pixels(canvas()).bottom, 'Bit in the tile');
    last = canvas();
    return pixels(last);
  }
  await me.animations.use('bit', id, { ...out, name });
  const standing = await shown();
  check('Bit stands on the same ground as the other moves', standing, standing.bottom === 104 && standing.blue > 100 && me.seen(canvas()) && box(canvas()).height === box(tile().querySelector('.still')).height);
  await me.animations.open('bit', { animation: id });
  await me.animations.use('bit', id, { ...hop(3), name });
  const up = await shown();
  check('the tile shows Bit three squares up', up, up.blue > 100 && standing.bottom - up.bottom === 12);
  const moment = tile().querySelector('small'), still = tile().querySelector('.still'), label = tile().querySelector('.name'), beside = me.tile(walk).querySelector('.name');
  check('the moment is under the name and the names stay level', [box(still), box(label), box(moment), box(beside)],
    moment.textContent === STRINGS['editor.when.hop'] && box(moment).top >= box(label).bottom - 1 && box(moment).top >= box(still).bottom && Math.abs(box(label).top - box(beside).top) < 1);
  await me.animations.open('bit', { animation: id });
  await me.animations.keep('bit', id, hop(1), name); await me.animations.flush();
  const draft = await shown();
  check('unfinished changes show on the same tile', draft, draft.blue > 100 && draft.bottom - up.bottom === 8 && tile().textContent.includes(STRINGS['made.unfinishedChanges']));
  me.runtime.setCompanion('bit', { skin: 'gold' });
  const gold = await shown();
  check('the same picture wears the chosen skin', gold, gold.bottom === draft.bottom && gold.blue < draft.blue && gold.gold > draft.gold + 100);
  me.runtime.setCompanion('bit', { skin: 'original' });
});

// Whatever its size, its pictures and the way it's shown: nothing beyond the edge, and no two things over each other.
await part('every size', async () => {
  const long = 'The walk with the very long name of all of them', wrong = [];
  for (const [as, name, how] of [['walk', long], ['walk', 'Unfinished one', { uses: false }], ['sleep', 'Curl'], ['idle', long], ['pointer', 'Wave'], ['dance', 'Spin'], ['attack', 'Slam'], ['attack', long]]) await me.has(as, name, how);
  await me.animations.pick('bit', 'attack', me.named('Slam'));
  me.close();
  let looked = 0;
  const moved = [];
  for (const size of [[1040, 752], [760, 532], [699, 700], [360, 640]]) for (const stills of [true, false]) {
    me = await open('bit', { size, stills });
    const gone = me.named('Curl');
    for (const way of ['tiles', 'groups']) {
      me.runtime.setPreference('panel.moves', way); await pause(60);
      await me.moves();
      let before = null;
      for (const state of ['as they are', 'one is deleted', 'one is named']) for (const row of way === 'tiles' ? ['all'] : ['walk', 'sleep', 'free', 'dances', 'attacks']) {
        if (way === 'groups' && me.on(`moves:${row}`).getAttribute('aria-expanded') === 'false') await me.click(`moves:${row}`);
        if (state === 'one is deleted' && !me.on(`own:undo:${gone}`) && me.on(`own:more:${gone}`)) { await me.choose(gone, 'made.delete'); await until(() => me.on(`own:undo:${gone}`), 'its Undo'); }
        if (state === 'one is named' && me.on(`own:undo:${gone}`)) { await me.click(`own:undo:${gone}`); await until(() => me.on(`own:${gone}`), 'it’s back'); await me.choose(gone, 'moves.own.rename'); }
        const at = `${size[0]} ${stills ? 'with' : 'without'} pictures, ${way} ${row}, ${state}`, body = me.body(), inner = box(body), moves = me.all('.page :is(.movetile, .move, .inside .new, .yours, .note)'), boxes = moves.map(box);
        looked += moves.length;
        if (body.scrollWidth > body.clientWidth + 1) wrong.push(`${at}: it scrolls sideways`);
        if (way === 'tiles' && state !== 'one is named') {
          const from = box(me.one('.moves-tiles')), now = new Map(me.all('.page .play-tile').map(tile => { const { left, top, height } = box(tile); return [tile.dataset.focus, [left - from.left, top - from.top, height]]; }));
          for (const [key, was] of before ?? []) if (now.get(key)?.some((n, i) => Math.abs(n - was[i]) > 1)) moved.push(`${at}: ${key} ${was} ${now.get(key)}`);
          before = now;
        }
        for (const [i, move] of moves.entries()) {
          const its = move.textContent.trim().slice(0, 30), parts = [...move.querySelectorAll('.check, .dots, .goes-on, .naming, .undo')].map(box), name = move.querySelector('.name > span') ?? move.querySelector('.name');
          const when = move.querySelector('.when'), still = move.querySelector('.still');
          if (when && (box(when).height > 2 * parseFloat(me.w.getComputedStyle(when).lineHeight) + 1 || (still && box(when).top < box(still).bottom))) wrong.push(`${at}: the moment of ${its} takes too much room`);
          if (boxes[i].left < inner.left - 1 || boxes[i].right > inner.right + 1) wrong.push(`${at}: ${its} is outside`);
          if (boxes.some((other, j) => j > i && !moves[i].contains(moves[j]) && boxes[i].left < other.right - 1 && other.left < boxes[i].right - 1 && boxes[i].top < other.bottom - 1 && other.top < boxes[i].bottom - 1)) wrong.push(`${at}: ${its} lies over another one`);
          if (parts.some(one => !isIn(one, boxes[i]))) wrong.push(`${at}: something of ${its} isn’t on it`);
          if (parts.some((one, j) => parts.some((other, k) => k > j && one.left < other.right - 1 && other.left < one.right - 1 && one.top < other.bottom - 1 && other.top < one.bottom - 1))) wrong.push(`${at}: two buttons of ${its} lie over each other`);
          if (name && name.scrollWidth > name.clientWidth + 1 && name.clientWidth) wrong.push(`${at}: ${its} is cut off`);
          const words = name && me.d.createRange(); words?.selectNodeContents(name);
          if (words && [...words.getClientRects()].some(line => parts.some(one => line.left < one.right - 1 && one.left < line.right - 1 && line.top < one.bottom - 2 && one.top < line.bottom - 2))) wrong.push(`${at}: a button lies on the name of ${its}`);
        }
      }
      me.key('Escape'); await pause(40);
    }
    me.close();
  }
  check('nothing is outside, cut off or over something else', wrong.slice(0, 12), looked > 400 && !wrong.length);
  check('what is said in the place of one that was deleted moves none of the others', moved.slice(0, 12), !moved.length);
});

// (These call how long a picture stays by the longest words.)
await part('the pictures of one in a narrow window, in other languages', async () => {
  me = await open('bit', { size: [760, 532] });
  const seen = {}, wrong = [], wordsIn = node => { const range = me.d.createRange(); range.selectNodeContents(node); return box(range); };
  for (const lang of ['en', 'fr', 'it', 'ru']) {
    me.runtime.setOptions({ language: lang }); await until(() => menu(me).lang === lang, lang); await me.moves();
    me.on('moves:new:free').scrollIntoView({ block: 'nearest' }); await pause(60);
    await me.click('moves:new:free'); await me.click(me.one('.pop button'));
    await until(() => me.one('.ed-begin'), 'how to begin'); await me.click(me.one('.ed-begin:not([data-focus^="begin:still"])'));
    await until(() => me.all('.ed-picture').length > 1, 'its pictures'); await pause(60);
    const row = me.one('.ed-pictures'), line = me.one('.ed-row-line'), cards = me.all('.ed-picture');
    seen[lang] = `${cards.length} pictures, ${row.scrollWidth} in ${row.clientWidth}, ${line.offsetHeight} high over them`;
    if (cards.length !== 6 || row.scrollWidth > row.clientWidth + 1 || line.offsetHeight > 1.5 * me.on('row:add').offsetHeight) wrong.push(lang);
    for (const card of cards) {
      const [number, stays] = [...card.querySelectorAll('b, small')].map(wordsIn);
      if (!isIn(number, box(card)) || !isIn(stays, box(card)) || (number.right > stays.left && number.bottom > stays.top + 1)) wrong.push(`${lang}: ${card.textContent}`);
    }
    await me.click('back'); await me.click('back'); await me.gone();   // (over what it can begin with)
  }
  check('all six stand side by side, their words are in them, and what is over them takes one line', wrong.length ? { wrong, seen } : seen, !wrong.length);
  me.runtime.setOptions({ language: 'en' });
  me.close();
});
cleared();
return JSON.stringify(results);
