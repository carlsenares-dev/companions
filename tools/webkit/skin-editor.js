// The checks of the editor in which somebody makes a skin for a companion (maker/editor/skin-editor.js), run by editor.js in its page:
//   skin         a part, single pixels, its own color again, the side, Undo by keys, and "Use it"
//   poses        its other poses: opened, made plain and back, and only those in sight are drawn
//   others       a bee, a player skin that was dropped, and Clawd, who has no drawing
//   opened       one that is kept, one whose companion looks different now or is another character, one that moves
//   skinSizes    every size of the window, light and dark, and with the narrowest
//   skinSpeed    from letting go of a stroke to the companion that wears it
//   skinClose    opened and closed, nothing is left
// kit: what editor.js has for all of them (see its open()).
import { cleanOwnSkin } from '/engine/own-file.js';
import { openColoring } from '/maker/coloring.js';
import { createFigures } from '/maker/editor/figure.js';
import { encodePng, openSkin } from '/maker/skin/index.js';
import { TEST_SKINS } from '/tools/skin/test-skins.mjs';

const ID = 'my-000000000001', OTHER = 'my-000000000002', RED = '#e5484d', BLUE = '#3db4f5', GREEN = '#96d35f';

const SIZES = [[1040, 782], [1040, 686], [760, 462], [700, 520], [760, 380], [520, 760], [420, 760], [420, 640], [520, 639], [520, 391]];

export function skinParts({ open: openAny, check, until, frame, pause, place, seen, rgb }) {
  const load = async id => (await fetch(`/companions/${id}/design.json`)).json();
  // The editor for a companion, and what is asked of it here.
  async function open(id, more = {}) {
    const design = typeof id === 'string' ? await load(id) : id, figures = createFigures(design, more.skin?.id ?? ID), told = [];
    const me = Object.assign(openAny({ create: createSkinEditor, design, id: ID, onChange: async (skin, name, why) => { told.push({ skin, name, why }); }, ...more }), { told });
    const first = openColoring(design, { id: more.skin?.id ?? ID, name: 'x' }).worn();   // (where everything is doesn't depend on the colors)
    // Who is on the page in the frame. It says so only when it's asked (see-cast.js): anew after it was loaded again, which the
    // editor does when it gave no sign of life for a while.
    function companion() {
      const page = me.one('iframe')?.contentDocument;
      if (page?.querySelector('canvas') && !page.querySelector('[src*="see-cast"]')) page.head.append(Object.assign(page.createElement('script'), { type: 'module', src: '/tools/webkit/see-cast.js' }));
      return page?.defaultView?.cast?.[0];
    }
    const skinOf = () => companion()?.design.skins?.[more.skin?.id ?? ID];
    return Object.assign(me, {
      design, companion, skinOf,
      // The place of its n-th square like that, on the front or in another pose: { key, letter } or { part }.
      find(what, pose = 'front', n = 0) { const { squares } = figures.at(pose, first), { c, r } = squares.filter(one => Object.entries(what).every(([name, value]) => one[name] === value))[n]; return [c, r]; },
      over: async (square, more) => { me.send('pointermove', square, { buttons: 0, ...more }); await frame(); },
      color: async hex => { const el = me.one(`.ed-colors [data-color="${hex}"]`); if (!el.classList.contains('on')) { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); await me.click(el); } },
      glows: () => me.one('.ed-glow').style.display !== 'none',
      async ready() { return await until(() => me.one('.ed-cover').hidden, 15000) && until(() => skinOf() && me.one('.ed-cover').hidden); },
      // Whether the companion beside the grid has just the colors that the grid shows, square by square.
      isSame(pose = 'front') {
        if (!skinOf()) return { same: false };
        const figure = figures.at(pose, first), colors = createFigures(companion().design, more.skin?.id ?? ID).colors(pose, skinOf());
        const wrong = figure.squares.flatMap(({ c, r }, i) => (seen(me, [c, r]) === rgb(colors[i]) ? [] : [`${c},${r}: ${seen(me, [c, r])} is ${rgb(colors[i])}`]));
        return { same: !wrong.length && figure.squares.length > 0, wrong: wrong.slice(0, 4) };
      },
    });
  }
  // What is cut off, covered or too small in it as it stands now.
  function look(me, { size: [wide, high], name }) {
    const bad = [], least = matchMedia('(pointer: coarse)').matches ? 40 : 32, stacked = wide < 700, scrolls = stacked || high < 456, box = place.getBoundingClientRect(), body = me.one('.ed-body');
    for (const el of [place.firstElementChild, ...me.all('*')]) {
      const { overflowY, overflowX } = getComputedStyle(el);
      if (overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && !el.matches('.ed-poses, .ed-colors, input, .ed-state, .ed-said, .ed-state-words, .ed-paper')) bad.push(`${name}: ${el.className} is ${el.scrollWidth - el.clientWidth} px too wide`);
      if (['auto', 'scroll'].includes(overflowY) && el.scrollHeight > el.clientHeight + 1 && !(scrolls && (stacked ? el === body : el.matches('.ed-work'))) && !el.matches('.ed-colors, .ed-hand')) bad.push(`${name}: ${el.className} scrolls ${el.scrollHeight - el.clientHeight} px`);
    }
    for (const el of me.all('button, input, [role="slider"]')) {
      if (!el.getBoundingClientRect().width || el.closest('.ed-colors')) continue;
      const what = el.dataset.focus || el.className || el.type;
      if (scrolls || el.closest('.ed-poses')) el.scrollIntoView({ block: scrolls ? 'center' : 'nearest', inline: 'nearest' });
      const b = el.getBoundingClientRect(), there = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), tall = (el.closest('label, .seg') ?? el).getBoundingClientRect().height;
      if (b.left < box.left - 0.5 || b.right > box.right + 0.5 || b.top < box.top || b.bottom > box.bottom + 0.5) bad.push(`${name}: ${what} is outside`);
      if (Math.round(tall) < least && el.getAttribute('role') !== 'slider') bad.push(`${name}: ${what} is ${tall} px high`);
      if (!(el.closest('label') ?? el).contains(there) && !there?.contains(el)) bad.push(`${name}: ${what} is under ${there?.className}`);
    }
    const strip = me.one('.ed-poses'); if (strip) strip.scrollLeft = 0;
    if (scrolls) me.one('.ed-grid').scrollIntoView({ block: 'start' });
    const paper = me.paper().getBoundingClientRect(), room = me.one('.ed-grid').getBoundingClientRect(), sq = parseFloat(me.paper().style.getPropertyValue('--sq')), rows = Math.round(paper.height / sq);
    if (paper.left < room.left || paper.right > room.right || paper.top < room.top - 0.5 || paper.bottom > room.bottom + 0.5) bad.push(`${name}: the grid is larger than its place`);
    if (sq < 6 || !Number.isInteger(Math.round(sq * devicePixelRatio * 1000) / 1000)) bad.push(`${name}: a square is ${sq} px`);
    const covered = [0.5, rows / 2, rows - 0.5].filter(r => !me.one('.ed-place').contains(document.elementFromPoint(paper.left + 3, paper.top + r * sq)));
    if (covered.length) bad.push(`${name}: rows ${covered.map(Math.floor)} of the grid are covered`);
    body.scrollTop = 0; me.one('.ed-work').scrollTop = 0;
    return bad;
  }
  const passes = skin => { const got = skin && cleanOwnSkin(JSON.parse(JSON.stringify(skin))); return !!got && !got.left && JSON.stringify(got.skin) === JSON.stringify(skin); };
  const undo = { metaKey: true }, redo = { metaKey: true, shiftKey: true }, tip = me => me.one('.ed-top p')?.textContent;

  return {
    async skin() {
      const me = await open('medusa');
      check('a skin for Medusa: she is there, and nothing is told or to be used yet', await me.ready() && !me.told.length && me.one('.ed-name').placeholder === 'A skin for Medusa' && me.one('.ed-name').value === '' && me.one('[data-focus="use"]').title === 'Color something first.' && tip(me).startsWith('Click a part to color it.'), { tip: tip(me), use: me.one('[data-focus="use"]').title });
      const jacket = me.find({ key: 'front', letter: 'D' }), sleeve = me.find({ key: 'arm', letter: 'D' }), hand = me.find({ key: 'arm', letter: 'S' }), body = [0, 1, 2, 3].map(n => me.find({ key: 'front', letter: 'S' }, 'front', 20 + n)), own = seen(me, jacket);
      await me.over(jacket);
      const lit = me.glows(), line = me.one('.ed-glow-area').getAttribute('d');
      await me.over(sleeve);
      const both = me.one('.ed-glow-area').getAttribute('d') === line;
      me.send('pointerleave', jacket); await frame();
      check('the jacket lights up under the pointer, with its sleeves, and nothing once it’s gone', lit && both && !me.glows() && seen(me, jacket) === own);
      await me.color(RED); await me.stroke([jacket]);
      check('a click makes it red, sleeves too', seen(me, jacket) === rgb(RED) && seen(me, sleeve) === rgb(RED) && await until(() => me.told.length === 1) && passes(me.told[0].skin), { seen: seen(me, jacket), told: me.told.length });
      check('and she wears it at once', await until(() => me.skinOf()?.colors.D === RED && me.isSame().same), me.isSame());
      await me.key('b'); await me.key('m'); await me.color(BLUE);
      me.send('pointerdown', body[0]); me.send('pointermove', body[3]); me.send('pointermove', hand);
      const held = [seen(me, body[0]), seen(me, hand)], told = me.told.length, empty = seen(me, [0, 20]);
      me.send('pointermove', [0, 20]); const beside = seen(me, [0, 20]);
      me.send('pointerup', [0, 20]); await frame();
      check('the pencil colors single pixels on the body and the arm, seen at once, and nothing beside them', held.join(' ') === `${rgb(BLUE)} ${rgb(BLUE)}` && told === 1 && empty === '' && beside === '' && seen(me, hand) === rgb(BLUE) && await until(() => me.told.length === 2) && passes(me.told[1].skin), { held, beside, told: me.told.length });
      check('the companion beside it has the very same pixels', await until(() => me.isSame().same), me.isSame());
      await me.key('e');
      me.send('pointerdown', body[0]);
      const erased = seen(me, body[0]);
      check('its own color again shows that color while it’s held', erased !== '' && erased !== rgb(BLUE), { erased });
      await me.key('Escape');
      check('Escape takes that back', seen(me, body[0]) === rgb(BLUE) && me.told.length === 2);
      me.send('pointerup', body[0]);
      await me.click('[data-focus="view:side"]');
      const side = me.find({ key: 'side', letter: 'D' }, 'side');
      check('from the side the jacket is red as well', seen(me, side) === rgb(RED) && !me.one('[data-focus="tool:mirror"]') && me.isSame('side').same, me.isSame('side'));
      await me.key('b'); await me.color(GREEN); await me.stroke([side]);
      check('and is colored there by itself', await until(() => me.told.length === 3) && seen(me, side) === rgb(GREEN) && await until(() => me.isSame('side').same), me.isSame('side'));
      await me.click('[data-focus="view:front"]');
      await me.key('z', undo);
      check('Undo shows the side it takes something back on', me.one('[data-focus="view:side"]').getAttribute('aria-checked') === 'true' && seen(me, side) === rgb(RED));
      await me.key('z', undo); await me.key('z', undo);
      check('back to the start there is nothing to use, and the host hears it', me.one('[data-focus="undo"]').disabled && seen(me, jacket) === own && await until(() => me.told.at(-1).skin === null) && await until(() => me.one('[data-focus="use"]').hasAttribute('aria-disabled')));
      for (let i = 0; i < 3; i++) await me.key('z', redo);
      check('and Redo brings all of it again', me.one('[data-focus="redo"]').disabled && await until(() => me.told.at(-1).skin?.drawings?.side?.ink));
      await me.click('[data-focus="view:front"]');
      const field = me.one('.ed-name'); field.focus(); field.value = 'Sunset'; field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await frame();
      await until(() => !me.one('[data-focus="use"]').hasAttribute('aria-disabled'));
      await me.click('[data-focus="use"]');
      await until(() => me.done.length);
      const [got] = me.done;
      check('“Use it” gives a skin that a file takes', got?.name === 'Sunset' && got.skin.name === 'Sunset' && got.skin.id === ID && passes(got.skin), { got: got && { name: got.name, id: got.skin?.id } });
      check('and she looks in it exactly as on the grid', await until(() => me.isSame().same), me.isSame());
      // With the keyboard alone.
      const paper = me.one('.ed-paper'); paper.focus(); await me.key('a');
      const steps = me.told.length;
      // (Once in any case: a mouse that rests on the grid can have lit up something already.)
      for (let i = 0; i < 40 && (!i || !me.glows()); i++) await me.key('ArrowDown');
      const lights = me.glows(), isShown = !me.one('.ed-cursor').hidden; await me.key('Enter');
      check('with the arrow keys the thing under the cursor lights up, Enter colors it, and it’s said what is there', lights && await until(() => me.told.length === steps + 1) && /^Column \d+, row \d+: /.test(me.one('.ed-place .ed-said').textContent), { said: me.one('.ed-place .ed-said').textContent, lights, isShown, told: me.told.length - steps, focus: document.activeElement?.className, color: me.one('.ed-colors .on')?.dataset.color });
      me.close();
    },

    async poses() {
      const me = await open('kratt'), cards = () => me.all('.ed-pose-card'), names = () => cards().map(el => el.querySelector('b').textContent), canvas = el => el.querySelector('canvas');
      await me.ready(); await until(() => canvas(cards()[0]).width > 1);
      check('its other poses are under the grid, with names', names().join() === 'Surprised,Happy,Pose 1,Pose 2,Surprised,Happy,Pose 3', { names: names() });
      const had = canvas(cards()[0]).toDataURL(), square = me.find({ key: 'front' }, 'front', 30);
      await me.click('[data-focus="pose:front.oh"]');
      const before = !me.one('[data-focus="do:plain"]');
      await me.click('[data-focus="to:front"]');
      await me.key('b'); await me.key('m'); await me.color(RED); await me.stroke([square, me.find({ key: 'front' }, 'front', 34)]);
      check('a stroke in front is on them, too', await until(() => canvas(cards()[0]).toDataURL() !== had));
      await me.click('[data-focus="pose:front.oh"]');
      const there = me.find({ key: 'front.oh' }, 'front.oh', 40), was = seen(me, there);
      check('a click puts one on the grid, and plain colors are there to choose once it has pixels', before && me.one('[data-focus="do:plain"]') && me.one('[data-focus="to:front"]') && me.one('[data-focus="pose:front.oh"]').getAttribute('aria-pressed') === 'true' && !me.one('[data-focus="view:front"]'));
      await me.color(BLUE); await me.stroke([there]);
      const fixed = seen(me, there);
      await me.click('[data-focus="do:plain"]');
      const plain = [seen(me, there), me.one('[data-focus="do:plain"]').getAttribute('aria-pressed'), await until(() => me.one('[data-pose="front.oh"]').dataset.state === 'plain')];
      await me.click('[data-focus="do:plain"]');
      check('plain colors hide what was colored there, and clicked again it’s back', fixed === rgb(BLUE) && plain.join() === `${was},true,true` && seen(me, there) === rgb(BLUE) && await until(() => me.one('[data-pose="front.oh"]').dataset.state === 'colored'), { was, fixed, plain, now: seen(me, there) });
      check('and that is what is kept', await until(() => me.told.at(-1).skin?.drawings['front.oh']?.ink) && passes(me.told.at(-1).skin));
      await me.key('Escape');
      check('Escape leads back to the front', !!me.one('[data-focus="view:front"]') && seen(me, square) === rgb(RED));
      me.close();
      // Where everything is under one another, the grid is out of sight from down there.
      const small = await open('kratt', { size: [420, 760] }), body = small.one('.ed-body');
      await until(() => small.one('.ed-pose')); body.scrollTop = 1e5; await frame();
      const down = body.scrollTop; small.one('[data-focus="pose:front.oh"]').click(); await frame(); await frame();
      const paper = small.paper().getBoundingClientRect(), top = small.one('.ed-top').getBoundingClientRect().bottom;
      check('on a narrow page the grid comes into sight when a pose is opened', down > 100 && paper.top >= top - 1 && paper.top < top + 100, { down, paper: paper.top, top });
      small.close();
      // One that has more of them than fit: only those in sight are drawn.
      const many = await open('dog', { size: [700, 520] });
      await many.ready(); await until(() => canvas(many.one('.ed-pose-card')).width > 1); await pause(300);
      const row = many.one('.ed-poses').getBoundingClientRect(), all = many.all('.ed-pose-card'), far = all.filter(el => el.getBoundingClientRect().left > row.right + 60), drawn = far.filter(el => canvas(el).width > 1).length;
      many.one('.ed-poses').scrollLeft = 1e5;
      check('those that are out of sight aren’t drawn until they come into it', !drawn && (!far.length || await until(() => canvas(all.at(-1)).width > 1)), { all: all.length, far: far.length, drawn });
      many.close();
    },

    async others() {
      const bee = await open('bee');
      await bee.ready();
      const wing = bee.find({ key: 'front' }, 'front', 3), pictures = new Set(), canvas = bee.one('.ed-pose-card canvas');
      await bee.color(RED); await bee.stroke([wing]);
      for (let i = 0; i < 12; i++) { pictures.add(canvas.toDataURL()); await pause(110); }
      check('a bee: her wings move in the strip, and a part is colored', await until(() => bee.told.length === 1) && seen(bee, wing) === rgb(RED) && (pictures.size > 1 || matchMedia('(prefers-reduced-motion: reduce)').matches), { pictures: pictures.size });
      await bee.click('.ed-pose');
      const turns = bee.one('.ed-turns').textContent; await bee.click('[data-focus="turn:right"]');
      check('its pictures are gone through one by one, and plain colors aren’t offered where the front is one of them', turns === '1 of 3' && bee.one('.ed-turns').textContent === '2 of 3' && !bee.one('[data-focus="do:plain"]'), { turns });
      check('she wears it', await until(() => bee.skinOf()?.colors && Object.values(bee.skinOf().colors).includes(RED)));
      bee.close();

      const { design } = await openSkin(await encodePng(TEST_SKINS.keeper.draw())), me = await open({ id: OTHER, name: 'Keeper', ...design });
      const ready = await me.ready(), leg = me.find({ key: 'leg.0' }), chest = me.find({ key: 'front' }, 'front', 80);
      await me.color(RED); await me.stroke([leg]);
      const trousers = seen(me, leg);
      await me.key('b'); await me.key('m'); await me.color(BLUE); await me.stroke([chest]);
      check('one made of a player skin: a part, a pixel, and it wears both', ready && trousers !== '' && seen(me, chest) === rgb(BLUE) && await until(() => me.told.length === 2) && passes(me.told[1].skin) && await until(() => me.isSame().same), { ready, trousers, told: me.told.length, ...(ready && me.isSame()) });
      me.close();

      const clawd = await open('clawd'), tools = () => clawd.all('.ed-tool').map(el => el.dataset.focus.slice(5)).join();
      await clawd.ready();
      check('Clawd has only parts: no pencil, no mirror, no poses', tools() === 'part,eraser,picker' && !clawd.one('.ed-poses') && tip(clawd) === 'Click a part to color it.' && !clawd.one('[data-focus="view:front"]'), { tools: tools(), tip: tip(clawd) });
      const body = clawd.find({ part: 'body' }), eye = clawd.find({ part: 'eye' });
      await clawd.color(BLUE); await clawd.stroke([body]); await clawd.color(GREEN); await clawd.stroke([eye]);
      check('a click colors all of him, another one his eyes, and he wears both', seen(clawd, body) === rgb(BLUE) && seen(clawd, eye) === rgb(GREEN) && await until(() => clawd.told.length === 2) && passes(clawd.told[1].skin) && await until(() => clawd.isSame().same), clawd.isSame());
      await clawd.key('e'); await clawd.stroke([body]);
      check('and his own color again', seen(clawd, body) !== rgb(BLUE) && seen(clawd, eye) === rgb(GREEN));
      clawd.close();
    },

    async opened() {
      const one = await open('medusa'), jacket = one.find({ key: 'front', letter: 'D' });
      await one.ready(); await one.color(RED); await one.stroke([jacket]); await until(() => one.told.length);
      const { skin } = one.told[0];
      one.close();
      const kept = await open('medusa', { skin }), line = me => me.one('.ed-preview > .ed-words').textContent;
      await kept.ready();
      check('one that is kept goes on with its colors, can be used as it is, and nothing is said', seen(kept, jacket) === rgb(RED) && line(kept) === '' && kept.editor.now().skin === skin && !kept.one('[data-focus="use"]').hasAttribute('aria-disabled') && kept.one('.ed-name').value === skin.name, { line: line(kept) });
      kept.close();
      const other = await open('bit', { skin });
      await other.ready();
      await other.click('[data-focus="use"]'); await until(() => other.done.length);
      check('when its companion is another character, it’s a new skin, and a line says so', line(other) === 'Bit is another character now, so this is a new skin. The old one stays.' && other.done[0]?.skin.id !== skin.id && passes(other.done[0]?.skin), { line: line(other) });
      other.close();
      // Whoever goes on with what was kept has the last stroke, however soon somebody leaves.
      const order = [], quick = await open('medusa', { onChange: async skin => { order.push(skin ? 'kept' : 'none'); }, onBack: () => order.push('back'), onDone: () => order.push('done') }), first = quick.find({ key: 'front', letter: 'D' });
      await quick.ready(); await quick.key('b');
      quick.send('pointerdown', first); quick.send('pointerup', first); quick.one('.ed-back').click();
      check('a stroke is told before “Back”, also in the same moment', order.join() === 'kept,back', { order });
      quick.send('pointerdown', quick.find({ key: 'front', letter: 'D' }, 'front', 4)); quick.send('pointerup', first); dispatchEvent(new PageTransitionEvent('pagehide'));
      check('and before the page is left', order.join() === 'kept,back,kept', { order });
      await frame(); await frame();
      quick.send('pointerdown', quick.find({ key: 'front', letter: 'D' }, 'front', 8)); quick.send('pointerup', first); quick.one('[data-focus="use"]').click();
      check('and before “Use it” is done', await until(() => order.includes('done')) && order.slice(3).join() === 'kept,done', { order });
      const undoing = () => quick.one('[data-focus="undo"]');
      undoing().focus();
      while (!undoing().disabled) { undoing().click(); await frame(); }
      check('with nothing left to take back the keyboard is on Redo, not at the start of the page', quick.one('[data-focus="undo"]').getRootNode().activeElement?.dataset.focus === 'redo', { on: document.activeElement?.className });
      quick.close();
      const moves = await open('medusa', { from: 'rainbow' });
      await moves.ready();
      check('one that starts from a skin that moves says what came along', line(moves) === 'The skin you started from moves. Yours has only its still colors.', { line: line(moves) });
      moves.close();
      const many = await open('medusa'), squares = Array.from({ length: 66 }, (_, n) => many.find({ key: 'front' }, 'front', n));
      await many.ready(); await many.key('b'); await many.key('m');
      for (const [i, square] of squares.entries()) { await many.click('.ed-plus'); const field = many.one('.ed-code'); field.value = `#${(0x401020 + i * 0x010203).toString(16)}`; field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new Event('change', { bubbles: true })); await many.click('[data-focus="chooser:done"]'); await many.stroke([square]); }
      check('with more than 64 colors “Use it” says why it can’t', await until(() => many.one('[data-focus="use"]').title.startsWith('A skin can have 64 colors')) && many.one('[data-focus="use"]').getAttribute('aria-disabled') === 'true' && many.told.at(-1).skin === null, { use: many.one('[data-focus="use"]').title });
      check('the host hears why, and the bar doesn’t say that it’s kept', await until(() => many.told.at(-1).why === 'colors' && many.one('.ed-state').textContent === 'Not kept'), { why: many.told.at(-1).why, says: many.one('.ed-state').textContent });
      await many.key('z', undo); await many.key('z', undo);
      check('and one color less, it can', await until(() => !many.one('[data-focus="use"]').hasAttribute('aria-disabled')));
      many.close();
    },

    async skinSizes() {
      const bad = [];
      for (const [theme, dir] of [['light', 'ltr'], ['dark', 'rtl']]) for (const size of SIZES) {
        applyTheme(place, { theme, colors: 'blue', density: 'comfortable' }); place.dir = dir;
        const named = `${size.join('x')} ${theme}`, seeing = (me, when) => bad.push(...look(me, { size, name: `${named} ${when}` }));
        for (const id of ['medusa', 'kratt', 'clawd']) {
          let me = null;
          try {
            me = await open(id, { size }); await until(() => me.one('.ed-color')); await frame(); seeing(me, `${id}`);
            if (id === 'clawd') continue;
            // (So little that the side and some poses ask for a look.)
            await me.click('[data-focus="tool:pencil"]'); await me.stroke([me.find({ key: 'front' }, 'front', 60), me.find({ key: 'front' }, 'front', 63)]); await until(() => me.told.length); await frame(); seeing(me, `${id}, the pencil`);
            await me.click('[data-focus="view:side"]'); seeing(me, `${id}, its side`);
            await me.click('.ed-pose'); seeing(me, `${id}, a pose`);
            if (me.one('[data-focus="do:plain"]')) { await me.click('[data-focus="do:plain"]'); await frame(); } seeing(me, `${id}, in plain colors`);
            await me.click('.ed-plus'); await frame(); seeing(me, `${id}, a color`);
          } catch (e) { bad.push(`${named} ${id}: ${e.message}`); } finally { me?.close(); }
        }
      }
      applyTheme(place, { theme: 'light', colors: 'blue', density: 'comfortable' }); place.dir = 'ltr';
      check('a skin’s editor: in every size nothing is cut off or covered, and only narrow pages scroll', !bad.length, { bad: [...new Set(bad)].slice(0, 24) });
    },

    async skinSpeed() {
      for (const id of ['medusa', 'qubit']) {
        const me = await open(id), times = [], held = [];
        await me.ready(); await pause(400); await me.key('b'); await me.key('m');
        for (let n = 0; n < 8; n++) {
          await me.color([RED, BLUE][n % 2]);
          const square = me.find({ key: 'front' }, 'front', 20 + 3 * n), had = me.skinOf(), told = me.told.length;
          me.send('pointerdown', square);
          const from = performance.now();
          me.send('pointerup', square);
          held.push(performance.now() - from);
          while (me.skinOf() === had && performance.now() - from < 4000) await new Promise(done => requestAnimationFrame(done));
          times.push(performance.now() - from);
          await until(() => me.told.length > told); await pause(200);
        }
        const middle = list => Math.round([...list].sort((a, b) => a - b)[list.length >> 1] * 10) / 10;
        check(`${id}: a stroke that is let go of is on the companion beside it`, Math.max(...times) < 4000, { ms: middle(times), most: Math.round(Math.max(...times)), 'letting go itself': middle(held) });
        me.close();
      }
    },

    async skinClose() {
      const first = await open('bit'); await pause(300); first.close(); await pause(500);
      const count = () => ({ timers: running.timers.size, listeners: running.listeners, sizes: running.sizes, elements: document.querySelectorAll('*').length, sheets: document.adoptedStyleSheets.length }), before = JSON.stringify(count());
      let last = null;
      for (let i = 0; i < 6; i++) {
        const me = await open(['bee', 'bit', 'clawd'][i % 3]);
        if (i % 2) await me.ready();
        await me.key('b'); await me.color(RED);
        if (i % 3 === 1) { const square = me.find({ key: 'front' }, 'front', 9 + i); me.send('pointerdown', square); me.close(); last = me.told.at(-1)?.skin; } else me.close();
      }
      await pause(800);
      check('a stroke that is still held when it’s closed is kept and told', passes(last));
      check('opened and closed, nothing is left', JSON.stringify(count()) === before && !place.childElementCount, { before, after: JSON.stringify(count()) });
    },
  };
}
