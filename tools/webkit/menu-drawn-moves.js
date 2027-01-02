// drawnMoves: 45 checks, on the preview
// What the browser shows on a drawn companion's Moves page. The preview keeps the file across reloads.
const { readKept } = await import('/engine/made-file.js');
const { build } = await import('/maker/plans/free.js');
const { keepPlay } = await import('/maker/source.js');
const { PAINT_LETTERS } = await import('/engine/made-source.js');
const { drawing, marked } = await import('/tools/lib/drawn-sources.mjs');
const { STRINGS } = await import('/ui/strings.js');
const { check, menu, openFresh, part, results, until } = await import('/tools/webkit/menu-window.js');
const { readPixels } = await import('/tools/webkit/read-canvas.js');

const ID = 'my-000000007777', NAME = 'Pebble', WALK = 'my-000000005001', SLEEP = 'my-000000005002';
const own = id => 'own:' + ID + ':' + id;
const ownButton = (what, id) => 'own:' + what + ':' + ID + ':' + id;
const ready = (as, move = 'plain') => `ready:${ID}:${as}:${move}`;
const show = (as, move) => 'show:' + ready(as, move);
const mark = (as, move) => 'does:' + ready(as, move);
const ownMark = id => 'does:' + ID + ':' + id;
const more = group => `more:${ID}:${group}`;
const add = group => 'moves:new:' + group;
const words = node => node?.textContent.trim();
const box = node => node.getBoundingClientRect();
const close = (a, b) => Math.abs(a - b) <= 1;
const within = (inner, outer) => inner.left >= outer.left - 1 && inner.right <= outer.right + 1;
const overlaps = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const file = () => readKept(localStorage.getItem('made.' + ID)?.replace(/^\d+ /, ''), { source: true }).source;
const play = id => file()?.plays?.find(one => one.id === id);
const plainWalk = 'walk', anotherWalk = 'profile', pointer = 'pointertag';
const groups = ['walk', 'sleep', 'travel', 'free', 'dances', 'attacks', 'basics'];
const travel = ['jetpack', 'hook', 'wormhole', 'skywindows', 'parachute'];

// Two animations on the little drawing from the maker tests. Its walk stays upright so its
// painted body can be measured beside the ready walk. Leave the ready sleep picked.
function fixture() {
  const [a, b, c, d] = PAINT_LETTERS, colors = { [a]: '#3db4f5', [b]: '#1f78c2', [c]: '#ffffff', [d]: '#1b2a40' };
  const letters = { A: a, B: b, C: c, D: d, '.': '.' };
  const art = ['AAAAAAAA', 'AAAAAAAA', 'ADAAAADA', 'AAACCAAA', 'AAACCAAA', 'AAAAAAAA', '.BB..BB.', '.BB..BB.']
    .map(row => [...row].map(ch => letters[ch]).join(''));
  let source = drawing(art, { kind: 'legs', colors, legs: marked([1, 6, 2, 7], [5, 6, 6, 7]),
    eyes: marked([1, 2, 1, 2], [6, 2, 6, 2]), arms: { how: 'added', row: 3, color: colors[b] } });
  for (const [as, id, name, frames] of [['walk', WALK, 'Big steps', 2], ['sleep', SLEEP, 'Curl up', 1]]) {
    const pictures = Array.from({ length: frames }, () => ({ art, ms: 200 }));
    const kept = keepPlay(source, { play: { as, id, name, view: 'front', pictures, ...(as === 'walk' && { stride: 8 }) }, colors, follows: {} }, { pick: as === 'walk' });
    if (kept.problem) throw new Error(kept.problem);
    source = kept.source;
  }
  return source;
}

document.querySelector('#settings').scrollIntoView();
let me;
const page = () => me.one('.page');
const shown = key => me.on(key)?.getAttribute('aria-checked');
const markedOn = key => shown(key) === 'true';
const tile = key => me.on(key)?.closest('.movetile, .move');
const tileName = key => words(tile(key)?.querySelector('.name > span, .name'));
const focusKey = node => node?.dataset.focus;
const section = group => (me.on('moves:' + group) ?? me.on(add(group)))?.closest('section');
const together = (a, b) => a && b && close(box(a).top, box(b).top) && box(a).right <= box(b).left + 1;
const undo = () => me.key('z', { metaKey: true });
const pointerSetting = () => JSON.parse(localStorage.getItem('companion.' + ID) ?? '{}').does?.pointer ?? null;
// Settings omit a switch that equals the drawing's default, which can
// change when the new file is loaded.
const pointerState = () => [file()?.picks.pointer ?? null, !!file()?.pointerOn,
  pointerSetting() ?? me.runtime.inspect.all[ID]?.design.does?.pointer ?? false];

async function openMoves(id = ID) {
  await until(() => me.on('roster:' + id), 'the companion in the list');
  await me.click('roster:' + id);
  await until(() => me.on('tab:moves'), 'its Moves tab');
  await me.click('tab:moves');
  await until(() => me.on('tab:moves')?.getAttribute('aria-selected') === 'true', 'the Moves tab is open');
}
async function view(way) {
  me.runtime.setPreference('panel.moves', way);
  me.panel.refresh();
  await until(() => me.one(way === 'tiles' ? '.moves-tiles' : '.groups'), `Moves as ${way}`);
}
async function fold(group) {
  if (me.on('moves:' + group)?.getAttribute('aria-expanded') === 'false') await me.click('moves:' + group);
}
function ordering(group) {
  return [...section(group).querySelectorAll('button[data-focus]')].map(focusKey)
    .filter(key => /^(own:my-|show:ready:|more:|moves:new:)/.test(key));
}
const closed = {
  walk: [own(WALK), show('hop'), more('walk'), add('walk')],
  sleep: [own(SLEEP), show('sleep', 'liedown'), more('sleep'), add('sleep')],
  travel: [show('travel', 'general'), more('travel'), add('travel')],
  free: [...['peekaboo', 'topple', 'colorcycle'].map(id => show('idle', id)), show('pointer'), more('free'), add('free')],
  dances: [add('dances')],
  attacks: [show('attack', 'stomp'), more('attacks'), add('attacks')],
};
const hints = group => [...section(group).querySelectorAll('.when')].map(words);
const walkHints = ['When it walks', 'When it hops'];

function textRects(button) {
  const walker = me.d.createTreeWalker(button, me.w.NodeFilter.SHOW_TEXT), range = me.d.createRange(), lines = [];
  for (let text; (text = walker.nextNode());) if (text.data.trim()) {
    range.selectNodeContents(text);
    for (const rect of range.getClientRects()) if (rect.width && rect.height) lines.push({ rect, at: text.parentElement });
  }
  return lines;
}
function textLines(button) {
  const lines = [];
  for (const { rect } of textRects(button)) {
    const middle = (rect.top + rect.bottom) / 2;
    if (!lines.some(line => Math.abs(line - middle) < rect.height / 2)) lines.push(middle);
  }
  return lines.length;
}
function layout(root = me.one('.moves-tiles, .groups')) {
  const bad = [], pane = page(), edge = box(pane);
  if (pane.scrollWidth > pane.clientWidth + 1) bad.push('the page scrolls sideways');
  const items = [...root.querySelectorAll('section, .movetile, .move, .new-pair, .inside .new, .grouprow, h2, .yours')];
  const boxes = items.map(box);
  const name = node => node.querySelector('[data-focus]')?.getAttribute('aria-label') || node.getAttribute('aria-label') || words(node)?.slice(0, 45);
  for (const [i, node] of items.entries()) {
    if (!within(boxes[i], edge)) bad.push(`${name(node)} goes past the page`);
    const j = items.findIndex((other, at) => at > i && !node.contains(other) && !other.contains(node) && overlaps(boxes[i], boxes[at]));
    if (j >= 0) bad.push(`${name(node)} overlaps ${name(items[j])}`);
  }
  for (const row of root.querySelectorAll('.movetile, .move')) {
    const buttons = [...row.querySelectorAll('.check, .dots, .goes-on')], label = row.querySelector('.play, .play-tile');
    const lines = label ? textRects(label) : [];
    for (const [i, button] of buttons.entries()) {
      const b = box(button), r = box(row);
      if (!within(b, r) || b.top < r.top - 1 || b.bottom > r.bottom + 2) bad.push(`${name(button)} goes past its tile or row`);
      if (buttons.slice(i + 1).some(other => overlaps(b, box(other))) || lines.some(({ rect }) => overlaps(b, rect))) bad.push(`${name(button)} covers another button or some words`);
    }
  }
  return bad;
}
function addButtons() {
  const bad = [];
  for (const group of Object.keys(closed)) {
    const picture = section(group).querySelectorAll('.still'), beside = [...picture].at(-1);
    const extra = me.on(more(group)), fresh = me.on(add(group));
    if (!extra) continue;
    // Both begin the next line where the last picture leaves no room for them.
    const below = beside && box(extra).top >= box(beside).bottom && Math.abs(box(extra).left - box(picture[0]).left) < 2;
    if (!beside || !fresh || !(together(beside, extra) || below) || !together(extra, fresh)
      || !close(box(extra).height, box(beside).height) || !close(box(fresh).height, box(beside).height)) bad.push(group);
  }
  return bad;
}
function buttonText(root, english, bad) {
  for (const button of root.querySelectorAll('button[data-focus]')) {
    const key = focusKey(button), count = textLines(button);
    if (!english.has(key)) english.set(key, count);
    // (A name in a row may take a second line, as on the pages of ours.)
    else if (count > (button.matches('.play, .plain .play-tile') ? 2 : 1) && english.get(key) === 1) bad.push(`${words(button)} takes ${count} lines`);
    for (const { rect, at } of textRects(button)) {
      const cut = node => {
        const bounds = box(node);
        return !within(rect, bounds) || rect.top < bounds.top - 2 || rect.bottom > bounds.bottom + 2;
      };
      let clipped = cut(button);
      for (let node = at; !clipped && node !== button; node = node.parentElement) {
        const style = me.w.getComputedStyle(node);
        if (['hidden', 'clip'].includes(style.overflowX) && cut(node)) clipped = true;
      }
      if (clipped) { bad.push(`${words(button)} is cut off`); break; }
    }
  }
}

await part('Pebble opens in the preview', async () => {
  me = await openFresh();
  const source = fixture(), { refused } = await me.made.addDrawn(ID, { design: build(source, { name: NAME }).design, source, name: NAME });
  if (refused) throw new Error(refused.text);
  me.runtime.setOptions({ companions: ['bit', ID], alive: false });
  me.runtime.setPreference('panel.moves', 'tiles');
  await openMoves();
  await until(() => me.on(own(WALK)) && me.on(own(SLEEP)) && me.on(more('walk')), 'Pebble’s own moves and More');
  check('Pebble opens on Moves with both of its own animations', [me.title(), tileName(own(WALK)), tileName(own(SLEEP))],
    same([me.title(), tileName(own(WALK)), tileName(own(SLEEP))], [NAME, 'Big steps', 'Curl up']));
});

const english = { tiles: new Map(), groups: new Map() };
const tripsInBasics = () => travel.every(key => section('basics').contains(me.on('does:' + key)));
const wordsBelow = () => ['party.join', 'party.host', 'fight.duel'].every(key => {
  const row = tile('does:' + key), picture = row?.closest('section').querySelector('.movetiles:not(.below)');
  return row?.closest('.below') && picture && box(picture).bottom <= box(row).top;
});

for (const width of [1040, 760, 430]) await part(`Moves in a window ${width} pixels wide`, async () => {
  me.w.frameElement.style.width = width + 'px';
  await until(() => box(menu(me)).width === width, `a ${width} pixel menu`);
  const german = { tiles: [], groups: [] };
  for (const way of ['tiles', 'groups']) {
    await view(way);
    const bad = [], order = [], moments = [];
    for (const group of groups) {
      if (way === 'groups' || group === 'basics') await fold(group);
      if (width === 1040 && group !== 'basics') {
        order.push(...(!same(ordering(group), closed[group]) ? [[group, ordering(group)]] : []));
        if (!same(hints(group), group === 'walk' ? walkHints : group === 'free' ? ['Now and then', 'Now and then', 'Now and then', 'With the mouse pointer'] : [])) moments.push([group, hints(group)]);
      }
      if (way === 'groups') {
        bad.push(...layout());
        if (width === 1040) buttonText(section(group), english.groups, []);
      }
    }
    if (way === 'tiles') {
      bad.push(...layout());
      bad.push(...addButtons().map(group => `More and New in ${group} aren't beside the pictures at their height`));
      if (width === 1040) {
        buttonText(page(), english.tiles, []);
        check('dances, parties and fights without pictures stand below the tiles', wordsBelow(), wordsBelow());
      }
    }
    check(`the ${way === 'tiles' ? 'tiles, More and New' : 'rows'} fit beside each other at ${width} pixels`, [...new Set(bad)].slice(0, 10), !bad.length);
    if (width === 1040) {
      check(`in ${way === 'tiles' ? 'tiles' : 'rows'} its own come first, then what it does, More and New, with moments where they differ`,
        { order, moments }, !order.length && !moments.length);
      check(`the separate travel switches are in Basics in ${way === 'tiles' ? 'tiles' : 'rows'}`, tripsInBasics(), tripsInBasics());
    }
  }
  if (width === 430) {
    await me.w.steps.speak('de');
    for (const way of ['tiles', 'groups']) {
      await view(way);
      if (way === 'tiles') {
        await fold('basics');
        buttonText(page(), english.tiles, german.tiles);
        german.tiles.push(...layout());
      } else {
        for (const group of groups) {
          await fold(group);
          buttonText(section(group), english.groups, german.groups);
          german.groups.push(...layout(section(group)));
        }
      }
      const bad = german[way];
      await fold('walk');
      if (words(me.on(more('walk'))) !== 'Mehr' || words(me.on(add('walk'))) !== 'Neue') bad.push('More and New are missing in German');
      check(`in German the ${way === 'tiles' ? 'tiles' : 'list'} fit and the short buttons stay on one line`, [...new Set(bad)], !bad.length);
    }
    await me.w.steps.speak('en');
  }
});

// The canvas is clear over the floor. Measure the floor at its edge and the
// uninterrupted blue across Pebble's body, away from its eyes, feet and arms.
function painted(canvas) {
  const { width, height } = canvas, { data } = readPixels(canvas);
  let ground = -1, blue = 0;
  for (let y = 0; y < height; y++) {
    const edge = (y * width + 1) * 4;
    if (ground < 0 && data[edge + 3] > 0 && data[edge + 3] < 255) ground = y;
    let run = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      run = data[i + 3] === 255 && data[i] < 75 && data[i + 1] > 165 && data[i + 2] > 225 ? run + 1 : 0;
      blue = Math.max(blue, run);
    }
  }
  return { width, height, ground, blue };
}
function inSight(el) {
  const b = box(el), pane = box(page()), at = me.d.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
  return within(b, pane) && b.top >= pane.top - 1 && b.bottom <= pane.bottom + 1 && el.contains(at);
}
const headings = group => [...section(group).querySelectorAll('.yours')].map(words);
async function openMore(group) {
  await fold(group);
  if (me.on(more(group))) await me.click(more(group));
}

await part('More and the pictures', async () => {
  me.w.frameElement.style.width = '1040px';
  await until(() => box(menu(me)).width === 1040, 'the wide menu');
  await view('tiles');
  await openMore('walk');
  await until(() => me.on(show('walk', plainWalk)) && !me.on(more('walk')), 'the other walks');
  const group = section('walk'), first = me.on(show('walk', plainWalk)), ownTile = tile(own(WALK));
  const smaller = [...group.querySelectorAll('.yours')].every(node => parseFloat(me.w.getComputedStyle(node).fontSize) < parseFloat(me.w.getComputedStyle(group.querySelector('h2')).fontSize));
  check('More reveals the walks and hops under small headings and leaves the chosen walk first', [headings('walk'), hints('walk'), ordering('walk').slice(0, 3)],
    same(headings('walk'), walkHints) && smaller && !hints('walk').length && !!me.on(mark('walk', 'dash')) && !!me.on(mark('hop', 'slowhop'))
      && me.on(own(WALK)) === group.querySelector('.play-tile') && markedOn(ownMark(WALK)) && !me.on(more('walk')));
  check('the first new walk has the focus and can be seen', me.focus(), me.d.activeElement === first && inSight(first));
  const canvases = [ownTile, tile(show('walk', plainWalk))].map(el => el.querySelector('.still canvas'));
  let pixels;
  await until(() => canvases.every(Boolean) && (pixels = canvases.map(painted)).every(one => one.blue && one.ground >= 0), 'both drawings on their canvases');
  check('Pebble is drawn the same size in its own walk and the ready walk', pixels,
    pixels[0].blue === pixels[1].blue && pixels[0].width === pixels[1].width && pixels[0].height === pixels[1].height);
  check('the pictures have the same ground line', pixels.map(one => one.ground), pixels[0].ground === pixels[1].ground);
});

// Reload the window where the press happened. Its click and key helpers
// belong to the old document, so use the new page's steps after the reload.
async function afterReload(look) {
  const { w } = me, old = w.document;
  try {
    const style = [...old.head.querySelectorAll('style')].find(node => node.textContent.startsWith('#settings { position: fixed !important;')).textContent;
    w.location.reload();
    await until(() => w.document !== old && w.ready && w.__companion, 'the preview is loaded again', 60000);
    const d = w.document;
    d.head.append(Object.assign(d.createElement('style'), { textContent: style }));
    await until(() => d.querySelector('.page h1')?.textContent === STRINGS['made.entry'], 'the preview has opened its first page again');
    await w.__companion.panel.finish();
    w.runtime.setOptions({ companions: ['bit', ID], alive: false });
    const on = w.steps.focusOn;
    async function hit(key, done) {
      await until(() => on(key), key + ' after the reload');
      on(key).scrollIntoView({ block: 'nearest' });
      await w.steps.press(on(key), done);
    }
    await hit('roster:' + ID, () => d.querySelector('.page h1')?.textContent === NAME);
    await hit('tab:moves', () => on('tab:moves').getAttribute('aria-selected') === 'true');
    await until(() => on(own(WALK)) && on(own(SLEEP)), 'the saved animations after the reload');
    await look({ w, d, on });
  } finally {
    me.close();
    me = await openFresh();
    me.runtime.setOptions({ companions: ['bit', ID], alive: false });
    await openMoves();
  }
}

await part('another walk, and back', async () => {
  const next = mark('walk', anotherWalk), before = ownMark(WALK);
  async function pick() {
    await openMore('walk');
    await me.click(next);
    await until(() => markedOn(next) && file()?.picks.walk === anotherWalk, 'the other walk to be chosen and saved');
  }
  await pick();
  check('a press marks just the other walk and keeps it in Pebble’s file', [shown(next), shown(before), file()?.picks.walk], shown(before) === 'false');
  undo();
  await until(() => file()?.picks.walk === WALK && markedOn(before), 'Undo to bring the old walk back');
  check('Undo brings back just the old walk in the window where it changed', [shown(next), shown(before), file()?.picks.walk], !markedOn(next));
  await afterReload(async ({ on }) => {
    check('the old walk is still the one it does after reloading', file()?.picks.walk,
      on(before)?.getAttribute('aria-checked') === 'true' && !on(next) && file()?.picks.walk === WALK);
  });
  await pick();
  await afterReload(async ({ on }) => {
    const marks = () => [on(next)?.getAttribute('aria-checked'), on(before)?.getAttribute('aria-checked'), file()?.picks.walk];
    check('after the page reloads, the other walk is still marked', marks(), same(marks(), ['true', 'false', anotherWalk]));
  });
  await me.click(before);
  await until(() => file()?.picks.walk === WALK, 'Big steps before trying the keyboard');
});

// Dispatched keys have no browser default. After the page handles the key,
// use the browser's tabIndex and button activation for the remaining default.
function pressKey(key) {
  const on = me.d.activeElement, event = me.key(key);
  if (!event.defaultPrevented && on.matches('button:enabled')) on.click();
}
function tabFromMark() {
  const on = me.d.activeElement, event = me.key('Tab');
  if (!event.defaultPrevented) {
    const all = me.all('button:enabled, input:enabled, select:enabled, a[href], [tabindex]');
    all.slice(all.indexOf(on) + 1).find(el => el.tabIndex === 0 && me.seen(el) && !el.closest('[inert]'))?.focus();
  }
  return event;
}

await part('the walks with the keyboard', async () => {
  await openMore('walk');
  const walkStops = () => [...section('walk').querySelectorAll('[data-choice="walk"]')].filter(el => el.tabIndex === 0).map(focusKey);
  const hop = mark('hop'), first = mark('walk', plainWalk);
  check('there is one tab stop for the walks and one for the hops', [walkStops(), me.on(hop).tabIndex],
    same(walkStops(), [ownMark(WALK)]) && me.on(hop).tabIndex === 0);
  me.on(ownMark(WALK)).focus();
  const arrow = me.key('ArrowRight');
  await until(() => file()?.picks.walk === plainWalk || !arrow.defaultPrevented, 'the next walk after the arrow');
  check('the right arrow moves to the next walk and leaves the hop as it was', [me.focus(), walkStops(), file()?.picks.walk],
    arrow.defaultPrevented && me.focus() === first && markedOn(first) && markedOn(hop) && same(walkStops(), [first]));
  const tab = tabFromMark();
  check('Tab leaves the walk marks', me.focus(), !tab.defaultPrevented && me.d.activeElement !== me.on(first) && me.d.activeElement?.dataset.choice !== 'walk');
  me.on(mark('walk', anotherWalk)).focus();
  pressKey('Enter');
  await until(() => file()?.picks.walk === anotherWalk && markedOn(mark('walk', anotherWalk)), 'the walk chosen with Enter');
  check('Enter chooses the focused walk', [me.focus(), file()?.picks.walk], me.focus() === mark('walk', anotherWalk) && !markedOn(first));
  // Return to the two original animations before taking the next steps.
  await me.click(ownMark(WALK));
  await until(() => markedOn(ownMark(WALK)), 'Big steps again');
  await openMoves('bit');
  await openMoves();
  await view('groups');
  await openMore('walk');
  check('More in the list has the small headings and puts focus on the first new walk', [headings('walk'), me.focus()],
    same(headings('walk'), walkHints) && !hints('walk').length && me.focus() === show('walk', plainWalk) && inSight(me.on(show('walk', plainWalk))));
  await view('tiles');
});

await part('playing with the pointer', async () => {
  const choice = mark('pointer', pointer), usual = mark('pointer');
  const before = pointerState(), switchBefore = pointerSetting();
  await openMore('free');
  check('Pebble has a pointer move in Free time and no separate Pointer play switch', [tileName(show('pointer')), shown('does:pointer')],
    !!me.on(usual) && !me.on('does:pointer') && !section('free').textContent.includes('Switched off here'));
  await me.click(choice);
  await until(() => same(pointerState(), [pointer, true, true]) && markedOn(choice), 'the pointer move to be marked and saved on');
  check('one press picks the pointer move, marks it and switches it on in the file and settings', pointerState(), shown(usual) === 'false');
  await me.click(choice);
  await until(() => same(pointerState(), [pointer, false, false]) && shown(choice) === 'false', 'the pointer move to be saved off');
  check('a second press clears the mark and switches it off, keeping the choice', [...pointerState(), pointerSetting()],
    shown(usual) === 'false' && pointerSetting() === false);
  const notice = () => words(me.one('.told'));
  async function undoPointer(done) {
    const was = notice();
    undo();
    await until(() => done() || notice() !== was, 'an answer to Undo for pointer play');
  }
  const isBackOn = () => same(pointerState(), [pointer, true, true]) && markedOn(choice);
  await undoPointer(isBackOn);
  const backOn = pointerState(), onlyChoice = isBackOn() && shown(usual) === 'false';
  const isBackAsBefore = () => same(pointerState(), before) && shown(choice) === 'false';
  await undoPointer(isBackAsBefore);
  check('one Undo for each pointer press brings back its mark, file and switch', [backOn, pointerState(), pointerSetting(), notice()],
    onlyChoice && isBackAsBefore() && pointerSetting() === switchBefore && shown(usual) === 'false');
  me.runtime.setOptions({ events: { pointer: false } });
  await until(() => me.on(choice)?.getAttribute('aria-disabled') === 'true', 'the pointer move off for everybody');
  check('when pointer play is off for everyone, the tile says so and has no mark', tile(choice).textContent,
    shown(choice) === 'false' && tile(choice).textContent.includes(STRINGS['moves.offForAll']));
  me.runtime.setOptions({ events: { pointer: true } });
}, () => ({ pointer: pointerState(), inUse: shown(mark('pointer', pointer)), notice: words(me.one('.told')),
  tile: words(tile(show('pointer', pointer))), setting: me.runtime.getCompanion(ID).does.pointer }));

const popItem = key => me.all('.pop button').find(node => words(node) === STRINGS[key]);
async function choose(id, key, byKey = false) {
  const dots = ownButton('more', id);
  await me.click(dots);
  await until(() => popItem(key), STRINGS[key] + ' in the small menu');
  if (byKey) {
    me.key('End');
    if (me.d.activeElement !== popItem(key)) throw new Error(`the keyboard did not reach ${STRINGS[key]}`);
    pressKey('Enter');
  } else await me.click(popItem(key));
}

await part('the small menu of its own walk', async () => {
  const dots = ownButton('more', WALK), nameField = ownButton('name', WALK), deleted = ownButton('undo', WALK);
  await me.click(dots);
  await until(() => me.one('.pop')?.contains(me.d.activeElement), 'the focus inside the small menu');
  const items = me.all('.pop button').map(words);
  me.key('Escape');
  await until(() => !me.one('.pop'), 'the small menu to close');
  await choose(WALK, 'moves.own.rename');
  await until(() => me.on(nameField), 'the name field on the tile');
  const field = me.on(nameField);
  check('the dots offer Change, Rename, Copy and Delete, and Rename selects the old name on the tile',
    [items, me.focus(), field.value, field.selectionStart, field.selectionEnd],
    same(items, ['Change', 'Rename', 'Copy', 'Delete']) && me.d.activeElement === field && field.value === 'Big steps'
      && field.selectionStart === 0 && field.selectionEnd === field.value.length);
  field.value = 'Long steps';
  field.dispatchEvent(new me.w.Event('input', { bubbles: true }));
  me.key('Enter');
  await until(() => play(WALK)?.name === field.value && tileName(own(WALK)) === field.value, 'Long steps on the tile and in the file');
  const renamedFocus = me.focus();
  await afterReload(async ({ on }) => {
    const label = words(on(own(WALK)).querySelector('.name'));
    check('Enter keeps the new name through a reload and returns focus to the tile', [label, renamedFocus],
      label === 'Long steps' && play(WALK)?.name === label && renamedFocus === own(WALK));
  });
  await choose(WALK, 'editor.copy');
  let copy;
  await until(() => (copy = file()?.plays.find(one => one.name === 'My Long steps')) && me.on(own(copy.id)), 'the copy in the file and on the page');
  const stayed = me.focus();
  check('Copy adds another tile and leaves the old walk chosen and the keyboard where it was', [tileName(own(copy.id)), me.focus()],
    tileName(own(copy.id)) === copy.name && me.d.activeElement.closest('.movetile') === tile(own(WALK)) && same(copy.pictures, play(WALK).pictures) && markedOn(ownMark(WALK)) && shown(ownMark(copy.id)) === 'false');
  undo();
  await until(() => !play(copy.id) && !me.on(own(copy.id)), 'Undo to take the copy away');
  check('Undo takes away the copy and leaves the keyboard on the original', me.focus(), me.focus() === stayed && !!play(WALK));
  await choose(WALK, 'made.delete', true);
  await until(() => !play(WALK) && me.on(deleted), 'the deleted walk to leave its Undo');
  check('Delete takes the walk out of the file and puts keyboard focus on its Undo', [words(tile(deleted)), me.focus()],
    words(tile(deleted)).includes('Long steps') && !me.on(own(WALK)) && me.focus() === deleted);
  await me.click(deleted);
  await until(() => play(WALK)?.name === 'Long steps' && markedOn(ownMark(WALK)), 'the named walk back and marked');
  check('Undo brings the walk back where it was, with its mark and focus', [ordering('walk')[0], me.focus()],
    ordering('walk')[0] === own(WALK) && me.focus() === own(WALK) && file().picks.walk === WALK);
});

await part('from the page into the editor and back', async () => {
  const fresh = add('sleep'), dots = ownButton('more', SLEEP);
  await me.click(fresh);
  await until(() => me.one('.ed-begin'), 'the new sleep animation editor');
  check('New opens the editor for an animation of Pebble', [me.editor().getAttribute('aria-label'), me.focus()],
    me.editor().getAttribute('aria-label').includes(NAME) && !me.seen(me.on('tab:moves')) && me.focus().startsWith('begin:'));
  await me.click('back');
  await me.gone();
  check('Back returns to New in the same part of Pebble’s Moves page', [me.title(), me.focus()],
    me.title() === NAME && me.focus() === fresh && inSight(me.on(fresh)) && me.on('tab:moves').getAttribute('aria-selected') === 'true');
  await choose(SLEEP, 'editor.own.change');
  await until(() => me.on('grid'), 'the picture in the editor');
  check('Change opens its own sleep animation on the grid', [me.one('.ed-name')?.value, me.focus()],
    me.one('.ed-name')?.value === 'Curl up' && me.focus() === 'grid');
  const before = play(SLEEP).pictures;
  await me.click('tool:eraser');
  // Inside the blue body, clear of the empty border around it.
  await me.stroke([5, 6], [6, 6]);
  await me.kept();
  await me.click('back');
  await me.gone();
  const unfinished = () => tile(own(SLEEP))?.textContent.includes(STRINGS['made.unfinishedChanges']);
  await until(unfinished, 'Unfinished changes on the sleep tile');
  check('leaving after a stroke shows Unfinished changes and puts focus back on its dots', [tile(own(SLEEP)).textContent, me.focus()],
    me.focus() === dots && same(play(SLEEP).pictures, before));
  // With all the walks open above it, scrolled until the page ends just under its picture: the words of the tile lie below that.
  await openMore('walk');
  const list = tile(own(SLEEP)).closest('.scroll'), left = () => box(list).bottom - box(tile(own(SLEEP))).bottom;
  await choose(SLEEP, 'editor.own.change');
  list.scrollTop -= left() + 12;
  const began = [Math.round(left()), list.scrollTop];
  await me.canUse();
  await me.click('use');
  await me.gone();
  await until(() => tile(own(SLEEP)) && !unfinished() && !same(play(SLEEP)?.pictures, before), 'the stroke in the file and no unfinished changes');
  check('Use it keeps the stroke, clears Unfinished, and puts focus on the tile', [tile(own(SLEEP)).textContent, me.focus()],
    me.focus() === own(SLEEP) && !unfinished());
  check('all of its tile can be read, above where the page fades out', [began, Math.round(left()), list.scrollTop], began[0] < -10 && left() >= (list.hasAttribute('data-below') ? 27 : 0));
}, () => ({ editor: me.editor()?.getAttribute('aria-label'), bar: me.bar(), focus: me.focus() }));

await part('Bit beside Pebble', async () => {
  if (me.editor()) {
    await me.click('back');
    await me.gone();
  }
  await view('tiles');
  await openMoves('bit');
  await until(() => me.on('does:pointer'), 'Bit’s Pointer play');
  const pointerTiles = me.all('.movetile').filter(el => words(el.querySelector('.name')) === 'Pointer play');
  check('Bit still has one Pointer play tile of its own and no More', pointerTiles.map(words),
    me.title() === 'Bit' && pointerTiles.length === 1 && pointerTiles[0].contains(me.on('does:pointer')) && !me.one('[data-focus^="more:"]'));
});

me?.close();
return JSON.stringify(results);
