// The checks of the editor in which somebody makes an animation for a companion (maker/editor/play-editor.js), run by editor.js in
// its page:
//   playStart    the page it begins on: nobody asks what it's for, and the other movements come with one press
//   plays        a hop with one click, one pixel of it, how fast it is, there and back, Undo, "Use it"
//   playRow      a picture opened, added, moved with the buttons and by dragging, deleted, and 24 of them
//   playTime     how long a picture stays, typed, for one and for all of them
//   playSame     the same in all pictures with one click
//   playSide     a walk from the side, and begun again from there
//   playClawd    a hop and a walk for Clawd, whose body is a block and no drawing
//   playKeys     all of it with the keyboard alone
//   playOpened   one that is kept, and what the host is told, however soon somebody leaves
//   playSizes    every size of the window, light and dark, small ones with wider letters, and with the narrowest
//   playSpeed    from letting go of a stroke to the companion that does it, with 24 large pictures
//   playClose    opened and closed, nothing is left
// and how the companion does it by itself, in itself.js: itself, itselfCold, itselfColors, itselfSizes
// kit: what editor.js has for all of them (see its open()).
import { asDrawing } from '/engine/block.js';
import { wayRound } from '/maker/editor/canvas.js';
import { cleanAnimation } from '/engine/own-file.js';
import { itselfParts } from './itself.js';
import { SIZES, WIDER, look } from './look.js';
import { readPicture } from './read-canvas.js';

const ID = 'my-000000000001', RED = '#e5484d', BLUE = '#3db4f5';

export function playParts({ open: openAny, check, until, frame, pause, place, seen, rgb, arrows, along, mouse, ask, hand, pressOn }) {
  const load = async id => (await fetch(`/companions/${id}/design.json`)).json();
  // The editor for a companion, and what is asked of it here.
  async function open(id, more = {}) {
    const design = typeof id === 'string' ? await load(id) : id, told = [];
    const me = Object.assign(openAny({ create: createPlayEditor, design, id: ID, onChange: async (out, name, why) => { told.push({ out, name, why }); }, ...more }), { told });
    // Who is on the page in the frame: see skin-editor.js.
    function companion() {
      const page = me.one('iframe')?.contentDocument;
      if (page?.querySelector('canvas') && !page.querySelector('[src*="see-cast"]')) page.head.append(Object.assign(page.createElement('script'), { type: 'module', src: '/tools/webkit/see-cast.js' }));
      return page?.defaultView?.cast?.[0];
    }
    const laid = () => companion()?.design.plays?.find(one => one.id === ID), art = () => { const { colors, art: rows } = picture(); return { colors, rows }; };
    // The picture on the grid, as the row has it.
    const picture = () => { const { out } = me.editor.now(), i = me.cards().findIndex(el => el.getAttribute('aria-pressed') === 'true'); return { colors: out.colors, art: out.play.pictures[i].art }; };
    // The paper has room around a picture: how far in that is, its middle over the middle and its feet at the bottom.
    const size = () => me.one('[data-focus="grid"]').getAttribute('aria-label').match(/\d+/g).slice(-2).map(Number);
    const around = rows => { const [wide, high] = size(); return [Math.floor(wide / 2) - Math.floor(rows[0].length / 2), high - rows.length]; };
    return Object.assign(me, {
      design, companion, laid,
      // The rows of a picture with the room there is around it on the paper.
      onPaper(rows) { const [wide, high] = size(), [dc, dr] = around(rows), empty = '.'.repeat(wide); return [...Array(dr).fill(empty), ...rows.map(row => ('.'.repeat(dc) + row).padEnd(wide, '.'))].slice(0, high); },
      cards: () => me.all('.ed-picture'), canvas: el => el.querySelector('canvas'), at: me.at,
      opened: () => me.cards().findIndex(el => el.getAttribute('aria-pressed') === 'true') + 1,
      begins: () => !!me.one('.ed-play-start'),
      // The first square on the grid that shows a color, from the n-th on.
      find(hex, n = 0) { const { rows, colors } = art(), [dc, dr] = around(rows); return rows.flatMap((row, r) => [...row].flatMap((ch, c) => (colors[ch]?.slice(0, 7).toLowerCase() === hex ? [[c + dc, r + dr]] : [])))[n]; },
      // The color the companion beside the grid has there in its n-th picture.
      shows(n, [c, r]) { const play = laid(); if (!play?.steps[n]) return null; const { body } = asDrawing(companion().design), { art } = (play.view === 'side' ? body.side : body).variants[play.steps[n][0]], [dc, dr] = around(art); return body.palette[art[r - dr]?.[c - dc]]?.slice(0, 7).toLowerCase() ?? null; },
      // How many of its pictures were seen on it in that many ms.
      async moves(ms = 1500) { const all = new Set(), end = performance.now() + ms; while (performance.now() < end) { all.add(companion()?.pose.variant); await pause(16); } return laid() ? laid().steps.filter(([one]) => all.has(one)).length : 0; },
      async begin(way) { await until(() => me.one('.ed-begin')); await me.click(`[data-focus="begin:${way}"]`); await until(() => !me.begins() && me.cards().length); },
      ready: async () => await until(() => me.one('.ed-cover').hidden, 15000) && until(() => laid()),
      async drag(from, to, short = false) {
        const row = me.one('.ed-pictures'), at = n => { const b = me.cards()[n].getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + 20 }; }, [a, b] = [at(from), at(to)], by = Math.sign(b.x - a.x) * 8;
        const send = (type, x, on = row) => on.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: a.y, pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true, bubbles: true, cancelable: true }));
        const el = me.cards()[from], x = short ? a.x + Math.sign(by) * 11 : b.x + by;
        send('pointerdown', a.x, el); send('pointermove', a.x + by); send('pointermove', x); await frame();
        const line = !me.one('.ed-drop').hidden; send('pointerup', x); el.click(); await pause(20); await frame();
        return line;
      },
    });
  }
  const passes = (out, design) => { const got = out && cleanAnimation(JSON.parse(JSON.stringify({ for: design.id, ...out }))); return !!got && !got.left && JSON.stringify(got.play) === JSON.stringify(out.play); };
  const undo = { metaKey: true }, arts = me => me.editor.now().out.play.pictures.map(({ art }) => art.join()), text = (me, what) => me.one(what)?.textContent ?? '', cant = (me, what) => me.one(what).getAttribute('aria-disabled') === 'true';
  const count = (me, hex) => { const { out } = me.editor.now(); return out.play.pictures.map(({ art }) => [...art.join('')].filter(ch => out.colors[ch]?.slice(0, 7).toLowerCase() === hex).length); };

  // A time is typed and doesn't count yet, and the next thing is one click with a real mouse. That takes the keyboard from the field before it
  // comes to the button.
  async function pressedWhileTyping(times, type, one, all) {
    const key = name => `[data-focus="${name}"]`, on = me => me.on()?.dataset?.focus, begun = async (more = {}) => { const me = await open('bit', more); if (!more.play) await me.begin('hop'); return me; };
    place.scrollIntoView();
    async function press(me, name) {
      const el = me.one(key(name)); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); await frame();
      const b = el.getBoundingClientRect(), there = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      if (!el.contains(there)) throw new Error(`a click on ${name} meets ${there?.outerHTML.slice(0, 60)}`);
      await pressOn(el);
    }
    let me = await begun();
    await type(me, one, '1.5'); await press(me, 'fast:quick');
    check('one click on Quick for all of them, while a time is typed for one', times(me).every(ms => ms === 100), { times: times(me) });
    me.close(); me = await begun();
    await type(me, one, '1.5'); await press(me, 'play:seconds');
    check('one click into the other field: the time that was typed counts, and the keyboard is in that one', on(me) === 'play:seconds' && times(me)[0] === 1500, { on: on(me), times: times(me) });
    me.close(); me = await begun();
    const { play, colors, follows } = me.editor.now().out; me.close(); me = await begun({ play, colors, follows });
    const was = times(me);
    await type(me, one, '2.25'); await press(me, 'undo');
    check('one click on Undo, in an animation that was only opened: the picture keeps the time it had', times(me).join() === was.join() && me.one(one).value === String(was[0] / 1000), { was, times: times(me), says: me.one(one).value });
    me.close(); me = await begun();
    await type(me, one, '1.5'); await press(me, 'use'); await until(() => me.done.length, 3000);
    check('one click on “Use it” takes the time that was typed along', me.done[0]?.play.pictures[0].ms === 1500, { done: me.done.map(({ play }) => play.pictures.map(({ ms }) => ms)) });
    me.close(); me = await begun();
    const first = times(me);
    await type(me, one, '0,13'); if (mouse) me.one(key('row:add')).focus(); else await ask({ key: 'Tab', code: 9 }); await pause(60); await frame();
    check('the Tab key goes on to the next button, and the time counts', on(me) === 'row:add' && times(me)[0] === 130, { on: on(me), times: times(me) });
    await type(me, one, '0.41'); await pressOn(me.cards()[1]);
    check('one click on another picture opens it, and the time stays with the one it was typed for', me.opened() === 2 && times(me).join() === [410, ...first.slice(1)].join(), { opened: me.opened(), times: times(me) });
    me.close();
    // (With less motion it stands still until somebody presses Play.)
    const media = window.matchMedia;
    window.matchMedia = query => (/reduced-motion/.test(query) ? { matches: true, addEventListener() {}, removeEventListener() {} } : media(query));
    try {
      me = await begun(); await me.ready(); await until(() => me.one(key('play:play')));
      const stood = me.one(key('play:play')).getAttribute('aria-pressed');
      await type(me, one, '1.5'); await press(me, 'play:play');
      check('one click on Play plays it', stood === 'false' && me.one(key('play:play')).getAttribute('aria-pressed') === 'true' && times(me)[0] === 1500, { stood, times: times(me) });
      me.close();
    } finally { window.matchMedia = media; }
    me = await begun({ as: 'dance' });
    await type(me, all, '5'); await me.key('Enter');
    const danced = times(me), shown = me.one(one).value;
    await type(me, one, shown.replace('.', ',')); await me.key('Enter');
    const same = times(me).join() === danced.join(), can = !me.one(key('undo')).disabled; await press(me, 'undo');
    check('the time that is shown, typed once more with a comma, changes nothing, and is no step of Undo', shown.includes('.') && danced[0] < 5000 && same && can && times(me).join() !== danced.join(), { shown, danced, same, can, times: times(me) });
    me.close();
    // Undo and Redo, in an animation in which there is a step to take back, and one to do again.
    me = await begun(); await press(me, 'pace:slow'); await press(me, 'fast:normal'); await press(me, 'undo');
    const before = times(me), can_ = () => ['undo', 'redo'].map(name => !me.one(key(name)).disabled).join();
    for (const name of ['undo', 'redo']) for (const field of [one, all]) {
      await type(me, field, '2.25'); await press(me, name);
      check(`one click on ${name} takes back what was typed, and nothing else`, before[0] === 400 && times(me).join() === before.join() && can_() === 'true,true' && me.one(field).value === (field === one ? '0.4' : ''), { field, before, times: times(me), can: can_(), says: me.one(field).value });
    }
    await press(me, 'redo'); const again = times(me); await press(me, 'undo'); await press(me, 'undo');
    check('and the next click is for the steps again', again.every(ms => ms === 200) && times(me).join() === was.join(), { again, times: times(me) });
    me.close(); me = await begun({ play, colors, follows });
    const none = can_(); await type(me, one, '2.25'); const typed = can_(); await press(me, 'redo');
    check('Undo can be pressed as soon as something is typed; a click on Redo takes that back too, also where it has nothing to do', none === 'false,false' && typed === 'true,false' && can_() === none && times(me).join() === was.join() && me.one(one).value === String(was[0] / 1000), { none, typed, now: can_(), times: times(me), says: me.one(one).value });
    await type(me, one, '2.25'); await me.key('Escape');
    check('and with Escape there is nothing left to take back', can_() === none, { now: can_() });
    me.close();
    // Whatever is pressed: what is drawn anew when the time counts takes no button away before it has its click.
    const lost = [], small = { size: [760, 560] }, names = async () => { const all = await begun(small), found = all.all('.ed-row-line button, .ed-picture, .ed-play-card button').map(el => el.dataset.focus); all.close(); return found.filter((name, i) => !name.startsWith('picture:') || found.filter(one => one.startsWith('picture:')).indexOf(name) < 2); };
    const every = await names();
    for (const [field, value] of [[one, '1.5'], [all, '1.9']]) for (const name of every) {
      me = await begun(small);
      const got = [], hears = e => got.push(e.target.closest('[data-focus]')?.dataset.focus);
      await type(me, field, value); document.addEventListener('click', hears, true);
      const el = me.one(key(name)); await press(me, name); document.removeEventListener('click', hears, true);
      const counted = me.begins() || name.startsWith(field === one ? 'pace:' : 'fast:') || name.startsWith('fast:') || name === 'row:trash' || times(me).includes(Number(value) * 1000);
      if (got.join() !== name || !counted) lost.push({ field, name, got, counted, isThere: el.isConnected });
      me.close();
    }
    check('any button of the row and of the card gets its click while a time is typed, and the time counts', every.length > 14 && !lost.length, { every, lost });
    // Not only a click: a picture that is dragged, and a stroke.
    me = await begun(); await type(me, one, '1.5');
    const cards = me.cards().map(el => { const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + 20 }; });
    await hand('down', cards[0]); for (const x of [cards[0].x + 10, cards[1].x, cards[2].x + 10]) await hand('move', { x, y: cards[0].y }); await hand('up', { x: cards[2].x + 10, y: cards[0].y });
    check('a picture that is dragged takes the time along that was typed for it', times(me).join() === [first[1], first[2], 1500, ...first.slice(3)].join(), { first, times: times(me) });
    await type(me, one, '0.7'); await me.color(RED); await type(me, one, '0.9');
    const [from, to] = [[2, 2], [6, 2]].map(square => { const { clientX: x, clientY: y } = me.at(square); return { x, y }; }), had = count(me, RED)[2];
    await type(me, one, '1.1'); await hand('down', from); await hand('move', to); await hand('up', to);
    check('and a stroke on the grid is whole', count(me, RED)[2] >= had + 5 && times(me)[2] === 1100, { red: count(me, RED), times: times(me) });
    me.close();
  }

  return {
    ...itselfParts({ open, check, until, frame, pause, place }),
    async forced() {
      if (!new URLSearchParams(location.search).has('run')) return;   // Chrome emulates forced colors
      const force = forced => fetch('/hand', { method: 'POST', body: JSON.stringify({ forced }) });
      await force('active');
      const me = await open('bit');
      try {
        await me.begin('hop');
        check('forced colors are on', matchMedia('(forced-colors: active)').matches);
        await me.click(me.cards()[1]);
        me.paper().focus();
        const frames = me.cards().map(el => getComputedStyle(el, '::before').borderTopWidth);
        check('only the second picture keeps a frame away from focus', frames.every((w, i) => i === 1 ? parseFloat(w) >= 2 : w === '0px'), { frames });
        const colors = me.all('.ed-color[data-color] i').slice(0, 6).map(el => getComputedStyle(el).backgroundColor);
        const ring = getComputedStyle(me.one('.ed-color.on i'));
        check('six different colors and a ring on the chosen one', new Set(colors).size === 6 && parseFloat(ring.outlineWidth) >= 2, { colors, ring: ring.outline });
        await me.click('.ed-plus');
        check('both color gradients remain', ['.ed-shades', '.ed-hues'].every(sel => getComputedStyle(me.one(sel)).backgroundImage.includes('linear-gradient')));
      } finally { me.close(); await force('none'); }
    },
    async playStart() {
      const ways = me => me.all('.ed-begin').map(el => el.dataset.focus.slice(6)), more = '[data-focus="begin:more"]', on = me => me.on().dataset?.focus;
      const sees = el => { const b = el.getBoundingClientRect(), box = place.getBoundingClientRect(); return b.width > 0 && b.top >= box.top && b.bottom <= box.bottom && el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); };
      for (const size of [[1040, 720], [760, 560]]) for (const keys of [false, true]) {
        const me = await open('neko', { size }), how = { size: size.join('x'), keys };
        await until(() => me.one('.ed-begin'));
        const first = ways(me); await until(() => on(me) === 'begin:still' && cant(me, '[data-focus="use"]'));
        check('it begins with how, and nobody is asked what it’s for', first.slice(0, 3).join() === 'still,still:side,hop' && !me.one('.ed-play-start [data-focus^="when:"]') && on(me) === 'begin:still' && cant(me, '[data-focus="use"]'), { ...how, first, on: on(me) });
        // With the mouse, or with the keyboard alone: the Tab key comes to it, and Enter presses it.
        const button = me.one(more), found = sees(button) && button.tabIndex === 0;
        if (keys) { button.focus(); button.click(); await frame(); } else await me.click(more);
        const all = ways(me), second = first.length;
        check('“More movements” is in sight at once, brings the others after those, and is gone', found && button.textContent === 'More movements' && all.length > first.length + 3 && all.slice(0, first.length).join() === first.join() && !me.one(more), { ...how, first, all });
        check('the keyboard is on the first of them, in sight', on(me) === `begin:${all[second]}` && sees(me.on()), { ...how, on: on(me) });
        const wide = new Set(me.all('.ed-begins:has([data-focus="begin:hop"]) .ed-begin').map(el => Math.round(el.getBoundingClientRect().width)));
        check('all of the movements are as large as each other, and the page never goes on to the side', wide.size === 1 && me.one('.ed-start').scrollWidth <= me.one('.ed-start').clientWidth, { ...how, wide: [...wide] });
        // One of them stands still, and plays once when the pointer or the keyboard comes onto it.
        const tile = me.all('.ed-begin')[second + 1], film = me.canvas(tile), seenIn = async ms => { const all = new Set(); for (const end = performance.now() + ms; performance.now() < end; await pause(30)) all.add(readPicture(film)); return all.size; };
        const alone = await seenIn(400); if (keys) await me.key('ArrowRight'); else tile.dispatchEvent(new PointerEvent('pointerenter')); const once = await seenIn(3000);
        check('one of them stands still, and plays under the pointer or with the keyboard on it', alone === 1 && once > 1 && (!keys || me.on() === tile), { ...how, alone, once, on: on(me) });
        await me.click('[data-focus="view:side"]');
        check('they are still there from the side', !me.one(more) && ways(me).includes('bump') && ways(me).length > first.length, { ...how, ways: ways(me) });
        const bump = me.one('[data-focus="begin:bump"]'); if (keys) { bump.focus(); await me.key('End'); const end = on(me); await me.key('Home'); check('End and Home go to the last of all of them and to the first', end === `begin:${ways(me).at(-1)}` && on(me) === `begin:${ways(me).find(one => !one.startsWith('still'))}`, { ...how, end, on: on(me) }); bump.focus(); bump.click(); await frame(); } else await me.click(bump);
        await until(() => !me.begins() && me.cards().length);
        const { play } = me.editor.now().out;
        check('a bump is for a bug without a word about that, and the card beside it says so', play.as === 'attack' && play.view === 'side' && text(me, '.ed-play-card .ed-for b') === 'When a bug turns up' && me.on() === me.paper(), { ...how, as: play.as, says: text(me, '.ed-play-card .ed-for') });
        await me.click('[data-focus="play:anew"]');
        check('begun again it offers all of it once more', ways(me).includes('hop') && !me.one('.ed-play-start [data-focus^="when:"]'), { ...how, ways: ways(me) });
        await me.click('[data-focus="view:front"]'); await me.begin('hop');
        check('and a hop is one for now and then', me.editor.now().out.play.as === 'idle' && text(me, '.ed-play-card .ed-for b') === 'Now and then', { ...how, says: text(me, '.ed-play-card .ed-for') });
        me.close();
      }
      // Where somebody has said it, that stands over them.
      const said = await open('neko', { as: 'sleep' }); await until(() => said.one('.ed-begin'));
      check('what somebody said it’s for stands there', text(said, '.ed-play-start .ed-for b') === 'When it sleeps' && !ways(said).includes('hop'), { says: text(said, '.ed-play-start .ed-for'), ways: ways(said) });
      await said.begin('breathe'); check('and it stays that', said.editor.now().out.play.as === 'sleep');
      said.close();
      // One whose arms or wings reach out of its pixels can't fly in a picture, from no side: nothing is there to be clicked, also not drawing it oneself.
      for (const id of ['ghost', 'camelia', 'cupid']) {
        const me = await open(id, { as: 'fly' }); await until(() => me.one('.ed-play-start'));
        const foot = text(me, '.ed-begin-foot'), { name } = me.design;
        check('a moment there is nothing to begin with stays, and one line says so', text(me, '.ed-play-start .ed-for b') === 'When it flies' && !ways(me).length && foot === `${name} is too big for a picture of that.`, { id, when: text(me, '.ed-play-start .ed-for'), ways: ways(me), foot });
        await me.click('[data-focus="when:change"]'); await me.click('[data-focus="when:sleep"]'); const offered = ways(me); await me.begin('still');
        check('and another moment can be chosen there', offered.includes('still') && offered.includes('breathe') && me.editor.now().out.play.as === 'sleep', { id, offered, as: me.editor.now().out?.play.as });
        me.close();
      }
      const god = await open('athena'); await until(() => god.one('.ed-begin')); await god.click(more);
      check('who doesn’t bend their knees isn’t asked to crouch', !ways(god).includes('crouch') && ways(god).includes('stretch'), { ways: ways(god) });
      god.close();
    },
    async plays() {
      const media = window.matchMedia;
      window.matchMedia = query => (/reduced-motion/.test(query) ? { matches: true, addEventListener() {}, removeEventListener() {} } : media(query));
      try {
        const still = await open('bit');
        await frame();
        const pictures = () => still.all('.ed-begin canvas').map(el => readPicture(el)).join();
        const first = pictures();
        for (const move of [false, true]) {
          if (move) await still.key('ArrowRight');
          const end = performance.now() + 4000;
          let same = !!first;
          while (same && performance.now() < end) { await pause(80); same = pictures() === first; }
          check('with reduced motion every beginning stands still', same, { move });
        }
        still.close();
      } finally { window.matchMedia = media; }
      const me = await open('bit');
      await until(() => me.one('.ed-begin'));
      const names = me.all('.ed-begin b').map(el => el.textContent), hop = me.one('[data-focus="begin:hop"]'), film = me.canvas(hop), seenIn = async ms => { const all = new Set(); for (const end = performance.now() + ms; performance.now() < end; await pause(30)) all.add(readPicture(film)); return all.size; };
      const alone = await seenIn(1200); hop.dispatchEvent(new PointerEvent('pointerenter')); const once = await seenIn(4000), after = await seenIn(1200);
      check('what the companion can do stands still, and plays once when the pointer comes onto it', alone === 1 && once > 2 && after === 1, { alone, once, after });
      check('drawing it yourself comes first, from both sides, then what the companion can do, and the keyboard is on the first', me.begins() && names.slice(0, 3).join() === 'Front,Side,Hop' && me.on().dataset.focus === 'begin:still' && !me.told.length && cant(me, '[data-focus="use"]'), { names, on: me.on().dataset?.focus });
      await me.click('[data-focus="begin:hop"]');
      check('one click: its first picture is on the grid, six are in the row, and the keyboard is on the grid', !me.begins() && me.cards().length === 6 && me.opened() === 1 && me.on() === me.paper() && seen(me, [9, 10]) !== '', { cards: me.cards().length });
      const ready = await me.ready();
      check('and it hops beside the grid without keeping a draft', ready && await me.moves(1800) >= 3 && !me.told.length && passes(me.editor.now().out, me.design), { ready, told: me.told.length });
      const row = () => me.cards().map(el => `${el.className} ${readPicture(me.canvas(el))} ${getComputedStyle(el, '::after').content}`).join(), stood = row();
      let still = true; for (const end = performance.now() + 1500; performance.now() < end; await pause(60)) still &&= row() === stood;
      check('and nothing in the row of its pictures moves meanwhile', still);
      const eye = me.find('#1b2a40'), before = arts(me);
      const symmetric = () => me.one('[data-focus="tool:mirror"]').getAttribute('aria-pressed') === 'true';
      check('symmetry starts off', !symmetric());
      await me.key('m'); await me.click(me.cards()[1]); await me.click(me.cards()[0]);
      check('a switch stays on from picture to picture', symmetric());
      await me.key('m');
      await me.color(RED); await me.stroke([eye]);
      check('one pixel is colored in the open picture only', seen(me, eye) === rgb(RED) && await until(() => me.told.length === 1) && arts(me).slice(1).join() === before.slice(1).join() && count(me, RED).join() === '1,0,0,0,0,0', { red: count(me, RED) });
      check('and it hops that way', await until(() => me.shows(0, eye) === RED) && me.shows(2, eye) !== RED && await me.moves(1800) >= 3);
      // (What is on beside the grid is looked at two frames after the new design is there: that picture stays long, or a computer that
      // draws slowly is at the next one by then.)
      const shown = () => (me.laid()?.steps ?? []).findIndex(([look]) => look === me.companion().pose.variant) + 1, spots = [[6, 14], [7, 14], [8, 14], [9, 14], [10, 14]], first = [];
      me.cards()[3].click(); await frame(); await me.click('[data-focus="pace:slow"]'); await frame();
      for (const spot of spots) { await me.stroke([spot]); await until(() => me.shows(3, spot) === RED); await frame(); await frame(); first.push(shown()); await pause(230); }
      check('after a stroke in the fourth picture it goes on at that one', first.filter(n => n === 4).length >= 4, { first: first.join() });
      for (const _ of ['pace', ...spots]) await me.key('z', undo);
      me.cards()[0].click(); await until(() => count(me, RED).join() === '1,0,0,0,0,0');
      const { times } = me.told.at(-1).out.play; await me.click('[data-focus="times:minus"]');
      check('how many times in a row', times > 1 && await until(() => me.told.at(-1).out.play.times === times - 1), { times, says: text(me, '.ed-times > span') });
      await me.click('[data-focus="fast:slow"]');
      check('slow, for all of them', await until(() => me.told.at(-1).out.play.pictures.every(({ ms }) => ms === 400)) && me.all('.ed-picture small').every(el => el.textContent === 'Long') && !me.one('.ed-fast small'));
      await me.click('[data-focus="pace:quick"]');
      check('quick, for this one, and then none is chosen for all', await until(() => me.told.at(-1).out.play.pictures[0].ms === 100) && !me.one('.ed-fast .on') && me.all('.ed-picture small').map(el => el.textContent).join() === 'Short,Long,Long,Long,Long,Long' && !!me.one('.ed-fast small'));
      await me.click('[data-focus="play:back"]');
      check('there and back, seen at the row’s end, too', await until(() => me.told.at(-1).out.play.back === true) && !me.one('.ed-row-end').hidden);
      await me.click('[data-focus="when:change"]'); await me.click('[data-focus="when:sleep"]');
      check('for another moment, where it isn’t said how often', await until(() => me.told.at(-1).out.play.as === 'sleep') && !me.one('.ed-times'));
      for (let i = 0; i < 6; i++) await me.key('z', undo);
      check('Undo takes all of it back and clears the draft', await until(() => arts(me).join() === before.join() && me.told.at(-1).why === 'none'), { why: me.told.at(-1).why });
      await me.key('z', undo);
      check('and the beginning, too: then it’s asked again, and there is nothing to use', me.begins() && await until(() => me.told.at(-1).out === null && me.told.at(-1).why === 'none') && cant(me, '[data-focus="use"]'), { why: me.told.at(-1).why });
      await me.key('z', { ...undo, shiftKey: true });
      check('Redo brings the pictures back without a draft', !me.begins() && !!me.editor.now().out && me.told.at(-1).out === null);
      const field = me.one('.ed-name'); field.focus(); field.value = 'Hoppla'; field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await frame();
      await until(() => !cant(me, '[data-focus="use"]')); await me.click('[data-focus="use"]'); await until(() => me.done.length);
      const [{ name, ...out }] = me.done;
      check('“Use it” gives an animation that a file takes', name === 'Hoppla' && out.play.name === 'Hoppla' && out.play.id === ID && passes(out, me.design), { name });
      me.close();
    },

    async playRow() {
      const blow = await open('bit', { as: 'fight' }), hit = '[data-focus="play:hit"]', use = '[data-focus="use"]';
      await blow.begin('still');
      for (let i = 0; i < 4; i++) await blow.click('[data-focus="row:add"]');
      await blow.click('[data-focus="fast:slow"]');
      check('a late hit waits for a change', await until(() => cant(blow, use) && text(blow, '.companion-editor').includes('1.5 seconds')));
      blow.cards()[1].click(); await frame(); await blow.click(hit);
      check('one picture hits and the card says what has to touch', await until(() => !cant(blow, use) && blow.told.at(-1).out.play.hit === 1)
        && blow.cards().filter(el => el.getAttribute('aria-label').includes('This picture hits')).length === 1
        && blow.cards()[1].textContent.includes('★') && text(blow, '.ed-play-card').includes('touch the other companion'));
      await blow.click('[data-focus="when:change"]'); await blow.click('[data-focus="when:attack"]');
      check('the same picture can hit a bug', await until(() => blow.told.at(-1).out.play.as === 'attack') && blow.told.at(-1).out.play.hit === 1
        && blow.one(hit).getAttribute('aria-pressed') === 'true' && !text(blow, '.ed-play-card').includes('touch the other companion'));
      blow.close();
      for (const dir of ['ltr', 'rtl']) {
        const row = await open('bit');
        row.one('.companion-editor').dir = dir;
        await row.begin('hop');
        const first = row.cards()[0];
        check('a short drag leaves the first picture in place', !await row.drag(0, 1, true) && row.cards()[0] === first, { dir });
        check('crossing one neighbor moves it one place', await row.drag(0, 1) && row.cards()[1] === first, { dir });
        await row.click(`[data-focus="row:${dir === 'rtl' ? 'right' : 'left'}"]`);
        check('the arrow pointing back moves it back', row.cards()[0] === first, { dir });
        row.close();
      }
      const me = await open('bit');
      await me.begin('hop'); await me.ready();
      const first = arts(me), key = el => el.dataset.focus;
      await me.click(me.cards()[2]);
      check('a click opens a picture, with the outline of the one before over it', me.opened() === 3 && text(me, '.ed-row-line .ed-label') === 'Picture 3 of 6' && me.one('[data-focus="do:before"]').getAttribute('aria-pressed') === 'true');
      const alpha = ([c, r]) => { const canvas = me.one('.ed-squares'), k = canvas.width / was[0].length; return canvas.getContext('2d').getImageData(Math.floor((c + 0.5) * k), Math.floor((r + 0.5) * k), 1, 1).data[3]; };
      const [was, now] = [1, 2].map(i => me.onPaper(first[i].split(','))), low = was.flatMap((row, r) => [...row].flatMap((ch, c) => (ch !== '.' && now[r][c] === '.' ? [[c, r]] : [])))[0];
      const outline = () => { const el = me.one('.ed-outline'); return el.hasAttribute('hidden') ? '' : el.lastChild.getAttribute('d'); }, there = outline(); await me.click('[data-focus="do:before"]'); const none = outline(); await me.click('[data-focus="do:before"]');
      check('only the outline, nothing in the square itself, and none when that is switched off', there === wayRound(was) && alpha(low) === 0 && none === '' && outline() === there, { there, none });
      const keys = me.cards().map(key); await me.click('[data-focus="row:add"]');
      check('a picture is added after it, a copy, and is open', me.cards().length === 7 && me.opened() === 4 && await until(() => arts(me).length === 7) && arts(me)[3] === first[2] && me.cards().map(key).filter(one => keys.includes(one)).join() === keys.join());
      await me.click('[data-focus="row:left"]');
      check('it goes to the left', me.opened() === 3 && await until(() => me.told.at(-1)?.out?.play.pictures.length === 7));
      await me.click('[data-focus="row:trash"]');
      check('and is deleted: it’s the row from before', me.cards().length === 6 && await until(() => arts(me).join() === first.join()));
      const order = me.cards().map(key), line = await me.drag(0, 3);
      check('dragged along it comes after the one it’s let go of over, and a line shows where', line && me.cards().map(key).join() === [order[1], order[2], order[3], order[0], order[4], order[5]].join() && me.opened() === 4, { line, opened: me.opened(), order: me.cards().map(key), was: order });
      await me.key('z', undo);
      check('Undo has it where it was', me.cards().map(key).join() === order.join());
      for (let i = 0; i < 5; i++) await me.click('[data-focus="row:trash"]');
      check('the last one stays, and it says why', me.cards().length === 1 && (await me.click('[data-focus="row:trash"]'), text(me, '.ed-row-line p') === 'It needs a picture.'), { says: text(me, '.ed-row-line') });
      for (let i = 0; i < 23; i++) await me.click('[data-focus="row:add"]');
      // (What is told and how much room there is come a moment after the row.)
      await until(() => arts(me).length === 24 && cant(me, '[data-focus="row:add"]'));
      const row = me.one('.ed-pictures'), box = row.getBoundingClientRect(), last = me.cards()[23].getBoundingClientRect();
      check('with 24 the row goes on to the side, the open one is in sight, and there is no room for more', me.cards().length === 24 && row.scrollWidth > row.clientWidth && last.right <= box.right + 1 && cant(me, '[data-focus="row:add"]') && me.one('[data-focus="row:add"]').title === '24 pictures is the most.' && me.one('.ed-body').scrollWidth <= me.one('.ed-body').clientWidth, { cards: me.cards().length, title: me.one('[data-focus="row:add"]').title });
      const drawn = me.cards().map(el => readPicture(me.canvas(el))); await me.color(RED); await me.stroke([me.find('#8fdcff')]);
      const differ = me.cards().map((el, i) => readPicture(me.canvas(el)) !== drawn[i]);
      check('a stroke is on its own small picture at once', differ.at(-1) && !differ.slice(0, -1).some(Boolean));
      me.close();
      // On a narrow page a click below the grid shows it.
      const small = await open('bit', { size: [420, 760] }), body = small.one('.ed-body');
      await small.begin('hop'); body.scrollTop = 1e5; await frame(); small.cards()[1].click(); await frame(); await frame();
      const paper = small.paper().getBoundingClientRect();
      check('on a narrow page the grid comes into sight when a picture is opened', paper.top >= 0 && paper.top < place.getBoundingClientRect().bottom - 100, { top: paper.top });
      small.close();
    },

    async playTime() {
      const one = '[data-focus="row:seconds"]', all = '[data-focus="play:seconds"]', times = me => me.editor.now().out.play.pictures.map(({ ms }) => ms);
      const type = async (me, what, value) => { const field = me.one(what); field.focus(); field.value = value; field.dispatchEvent(new Event('input', { bubbles: true })); await frame(); return field; };
      for (const size of [[1040, 720], [760, 560]]) {
        const me = await open('bit', { size }), how = { size: size.join('x') };
        await me.begin('hop');
        const was = times(me), line = me.one('.ed-row-line'), high = line.offsetHeight, body = me.one('.ed-body');
        check('the time stands beside Short, Normal and Long, in the same line', me.one(one).value === String(was[0] / 1000) && me.one(all).value === '' && high <= 40 && body.scrollWidth <= body.clientWidth, { ...how, one: me.one(one).value, all: me.one(all).value, high });
        const words = document.createRange(); words.selectNodeContents(me.one('.ed-fast small')); const said = words.getBoundingClientRect(), paces = me.one('.ed-paces').getBoundingClientRect();
        check('“Each picture has its own” lies clear of the speeds', said.width > 0 && (said.right <= paces.left || said.bottom <= paces.top + 1), { ...how, said: said.toJSON(), paces: paces.toJSON() });
        const card = me.cards()[0].outerHTML; await type(me, one, '0,1'); const halfway = me.cards()[0].outerHTML === card; await type(me, one, '0,13'); await me.key('Enter');
        check('typed with a comma, it counts with Enter and not before', halfway && times(me).join() === [130, ...was.slice(1)].join() && me.one(one).value === '0.13' && me.on() === me.paper(), { ...how, was, halfway, times: times(me), says: me.one(one).value, on: me.on()?.dataset?.focus });
        await type(me, one, '0.01'); me.cards()[1].focus(); await frame(); const least = times(me)[0];
        await type(me, one, '99'); await me.click('[data-focus="tool:pencil"]'); me.paper().focus(); await frame();
        check('left, it counts too, and goes to the nearest there can be', least === 80 && times(me)[0] === 5000 && me.one(one).value === '5', { ...how, least, times: times(me) });
        for (const nothing of ['', 'soon']) { await type(me, one, nothing); await me.key('Enter'); }
        check('nothing or a word: the old one stays', times(me)[0] === 5000 && me.one(one).value === '5', { ...how, says: me.one(one).value });
        await type(me, one, '2'); await me.key('Escape'); const taken = me.one(one).value; await me.key('Escape');
        check('Escape takes back what was typed, then leaves the field, and the editor stays', taken === '5' && times(me)[0] === 5000 && me.on() !== me.one(one) && !me.outs(), { ...how, taken, on: me.on()?.dataset?.focus });
        await type(me, all, '0.3'); await me.key('Enter');
        check('all of them at once', times(me).every(ms => ms === 300) && me.one(one).value === '0.3' && me.one(all).value === '0.3', { ...how, times: times(me) });
        me.paper().focus(); for (let i = 0; i < 4; i++) await me.key('z', undo);
        check('each is one step of Undo', times(me).join() === was.join() && me.one(all).value === '', { ...how, was, times: times(me), all: me.one(all).value });
        // What was typed when the next thing is done.
        await type(me, one, '1.5'); const slow = me.one('[data-focus="pace:slow"]'); me.paper().focus(); slow.click(); await frame();
        check('a speed that is pressed right after typing counts', times(me)[0] === 400 && slow === me.one('[data-focus="pace:slow"]'), { ...how, times: times(me) });
        await me.click(me.cards()[3]); await type(me, one, '1.5'); me.cards()[5].focus(); await me.click(me.cards()[5]);
        check('one typed before another picture is opened stays with its own', times(me)[3] === 1500 && times(me)[5] === was[5] && me.one(one).value === String(was[5] / 1000), { ...how, times: times(me) });
        // Deleted with the button, which keeps the keyboard, and with it alone.
        const keys = me.cards().map(el => el.dataset.focus), trash = '[data-focus="row:trash"]', open_ = () => me.cards()[me.opened() - 1].dataset.focus;
        await me.click(me.cards()[3]); await me.click(trash); const before = open_(), stays = me.on()?.dataset?.focus;
        me.one(trash).focus(); me.on().click(); await frame(); const again = open_();
        await me.click(me.cards()[0]); await me.click(trash);
        check('after deleting a picture the one before it is open, after the first the next', before === keys[2] && again === keys[1] && open_() === keys[1] && me.cards().length === 3, { ...how, before, again, last: open_(), keys, stays });
        me.close();
      }
      if (mouse || new URLSearchParams(location.search).has('run')) await pressedWhileTyping(times, type, one, all);
    },

    async playSame() {
      const me = await open('bit'), offer = () => me.one('[data-focus="do:everywhere"]');
      await me.begin('hop'); await me.ready(); if (me.one('[data-focus="tool:mirror"]').getAttribute('aria-pressed') === 'true') await me.key('m');
      const eye = me.find('#1b2a40'), none = !offer(), was = arts(me);
      await me.color(RED); await me.stroke([eye]);
      check('after a stroke it’s offered to do that in all pictures', none && await until(offer) && offer().getAttribute('aria-label') === 'Do this in all 6 pictures', { says: offer()?.textContent });
      const el = offer(); await me.stroke([[eye[0], eye[1] + 1]]);
      check('and stays there while somebody goes on, the same button', offer() === el);
      const one = arts(me); await me.click(offer());
      check('one click, and it’s in all of them', await until(() => count(me, RED).join() === '2,2,2,2,2,2') && !offer() && text(me, '.ed-row-line p') === 'Done in 5 more pictures.', { red: count(me, RED), says: text(me, '.ed-row-line') });
      check('where the eye is there', me.told.at(-1).out.play.pictures.map(({ art }) => art.findIndex(row => [...row].some(ch => me.told.at(-1).out.colors[ch] === RED))).map((row, _, [first]) => row - first).join() === '0,1,-1,-2,-1,1', { rows: me.told.at(-1).out.play.pictures.map(({ art }) => art.findIndex(row => [...row].some(ch => me.told.at(-1).out.colors[ch] === RED)) - eye[1]) });
      await me.key('z', undo);
      check('and one Undo takes it back, and offers it again', await until(() => arts(me).join() === one.join()) && await until(offer) && was.join() !== one.join());
      await me.click(me.cards()[1]);
      check('it’s gone with another picture', !offer());
      me.close();
    },

    async playSide() {
      const me = await open('neko', { as: 'walk' });
      await until(() => me.one('.ed-begin'));
      check('for a walk it’s seen from the side first', text(me, '.ed-play-start .ed-for b') === 'When it walks' && !me.one('.ed-play-start .ed-moments') && (!me.one('[data-focus="view:side"]') || me.one('[data-focus="view:side"]').getAttribute('aria-checked') === 'true'));
      await me.begin('step'); await me.ready();
      const { play, colors } = me.editor.now().out;
      check('its walk from the side is there, and plays', play.view === 'side' && play.as === 'walk' && play.pictures.length >= 2 && await me.moves(1800) >= 2, { view: play.view, n: play.pictures.length });
      check('both sides at once isn’t there from the side', !me.one('[data-focus="tool:mirror"]'));
      const eye = me.find(colors[play.pictures[0].art.join('').replaceAll('.', '')[4]].slice(0, 7).toLowerCase());
      await me.color(RED); await me.stroke([eye]); await until(() => me.told.length === 1);
      const mine = arts(me);
      await me.click('[data-focus="play:anew"]');
      const says = text(me, '.ed-begin-foot'), stay = me.one('[data-focus="begin:stay"]');
      const preview = me.one('iframe').contentWindow, again = preview.requestAnimationFrame.bind(preview);
      let frames = 0;
      preview.requestAnimationFrame = draw => { frames++; return again(draw); };
      await pause(700);
      const hidden = frames;
      await me.click(stay);
      const back = await until(() => frames > hidden + 5);
      preview.requestAnimationFrame = again;
      check('the walk rests behind the choices and goes on afterwards', hidden <= 2 && back, { hidden, frames });
      check('beginning again says that the pictures go, and there is a way back', says.includes(`Your ${play.pictures.length} pictures go then.`) && !me.begins() && arts(me).join() === mine.join() && me.told.length === 1, { says });
      await me.click('[data-focus="play:anew"]'); await me.click('.ed-play-start [data-focus="when:change"]'); await me.click('.ed-play-start [data-focus="when:idle"]');
      if (me.one('[data-focus="view:front"]')) await me.click('[data-focus="view:front"]');
      await me.click('.ed-begin:not([data-focus^="begin:still"])');
      const other = me.editor.now().out.play;
      check('the edited walk is still the draft while the other template is untouched', me.told.length === 1 && me.told[0].out.play.view === 'side');
      await me.key('z', undo);
      check('from the front it’s other pictures, and Undo has the ones from the side again', other.view === 'front' && await until(() => arts(me).join() === mine.join()), { view: other.view });
      me.close();
    },

    async playKeys() {
      const choices = await open('bit');
      await along(choices, '.ed-begin-some:not([hidden]) .ed-begins button');
      await choices.begin('hop');
      await along(choices, '.ed-picture');
      choices.close();
      const said = await open('bit', { as: 'idle' });
      await said.click('.ed-play-start [data-focus="when:change"]');
      await along(said, '.ed-play-start .ed-moments button');
      said.close();
      for (const double of [false, true]) {
        const small = await open('bit', { size: [360, 600], double }), body = small.one('.ed-body');
        const visible = el => {
          const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
          return small.on() === el && el.contains(document.elementFromPoint(x, y));
        };
        await frame();
        check('the first choice is in sight when the editor opens', visible(small.one('[data-focus="begin:still"]')), { double });
        await small.begin('hop');
        body.scrollTop = body.scrollHeight;
        small.one('.ed-name').focus();
        await small.key('Enter');
        check('Enter at the name brings the grid into view', visible(small.paper()), { double });
        body.scrollTop = body.scrollHeight;
        await small.key('ArrowRight');
        check('the keyboard never works on a hidden grid', visible(small.paper()), { double });
        small.close();
      }
      const me = await open('bit');
      await until(() => me.on()?.dataset?.focus === 'begin:still');
      me.one('[data-focus="begin:hop"]').focus();
      await arrows(me, '.ed-begins:has([data-focus="begin:hop"])');
      await me.key('ArrowRight');
      const next = me.on().dataset.focus; await me.key('ArrowLeft'); me.on().click(); await frame(); await until(() => me.cards().length);
      check('the arrows go along the beginnings', next !== 'begin:hop' && me.cards().length === 6 && me.on() === me.paper(), { next });
      await me.key('.'); await me.key('.'); const third = me.opened(); await me.key(','); 
      check('point and comma go from picture to picture', third === 3 && me.opened() === 2);
      await me.key('a'); await me.key('ArrowDown'); await me.key('ArrowRight');
      const steps = me.told.length; await me.key('Enter');
      check('Enter colors the square under the cursor', await until(() => me.told.length === steps + 1) && /^Column \d+, row \d+: /.test(text(me, '.ed-place .ed-said')), { said: text(me, '.ed-place .ed-said') });
      await arrows(me, '.ed-colors');
      await arrows(me, '.ed-pictures');
      me.cards()[1].focus(); await me.key('ArrowRight');
      const on = me.cards().indexOf(me.on()); me.on().click(); await frame();
      check('in the row the arrows go along, and the one that is opened keeps the keyboard', on === 2 && me.opened() === 3 && me.cards().indexOf(me.on()) === 2, { on });
      me.one('[data-focus="row:right"]').focus(); me.on().click(); await frame(); me.on().click(); await frame();
      check('moved twice to the right the keyboard stays on that button', me.opened() === 5 && me.on().dataset.focus === 'row:right', { opened: me.opened(), on: me.on().dataset?.focus });
      await me.click('[data-focus="when:change"]'); me.one('[data-focus="when:idle"]').focus(); await me.key('ArrowDown'); await until(() => me.told.at(-1).out.play.as !== 'idle');
      check('the moment is chosen with the arrows', me.on().getAttribute('role') === 'radio' && me.on().getAttribute('aria-checked') === 'true', { on: me.on().dataset?.focus });
      me.one('[data-focus="play:anew"]').focus(); me.on().click(); await frame();
      const asks = me.begins() && me.on().dataset.focus.startsWith('begin:'); await me.key('Escape');
      check('Escape leads back from beginning again', asks && !me.begins() && me.cards().length === 6);
      const unnamed = me.all('button, input').filter(el => el.getBoundingClientRect().width && !(el.getAttribute('aria-label') || el.title || el.textContent.trim() || el.closest('label')?.textContent.trim()));
      check('every button has a name', !unnamed.length, { unnamed: unnamed.map(el => el.outerHTML.slice(0, 80)) });
      me.close();
    },

    async playOpened() {
      const one = await open('bit'); await one.begin('hop'); await one.color(RED); await one.stroke([[9, 10]]); await until(() => one.told.length === 1); const { out } = one.told[0]; one.close();
      const kept = await open('bit', out); await kept.ready();
      check('one that is kept goes on where it was, and can be used as it is', !kept.begins() && kept.cards().length === 6 && seen(kept, [9, 10]) === rgb(RED) && !kept.told.length && JSON.stringify(kept.editor.now().out) === JSON.stringify(out) && await until(() => !cant(kept, '[data-focus="use"]')));
      kept.close();
      const order = [], quick = await open('bit', { ...out, onChange: async got => { order.push(got ? 'kept' : 'none'); }, onBack: () => order.push('back'), onDone: () => order.push('done') });
      await quick.ready(); await quick.color(BLUE);
      quick.send('pointerdown', [9, 10]); quick.send('pointerup', [9, 10]); quick.one('.ed-back').click();
      check('a stroke is told before “Back”, also in the same moment', order.join() === 'kept,back', { order });
      await quick.color(RED); quick.send('pointerdown', [10, 10]); quick.send('pointerup', [10, 10]); dispatchEvent(new PageTransitionEvent('pagehide'));
      check('and before the page is left', order.join() === 'kept,back,kept', { order });
      quick.send('pointerdown', [11, 10]); quick.send('pointerup', [11, 10]); quick.one('[data-focus="use"]').click();
      check('and before “Use it” is done', await until(() => order.includes('done')) && order.slice(3).join() === 'kept,done', { order });
      // A picture with nothing in it.
      await quick.key('s'); await quick.stroke([[0, 0], [30, 30]]); await quick.key('Delete');
      check('with an empty picture “Use it” says which one', await until(() => quick.one('[data-focus="use"]').title.includes('picture 1')) && cant(quick, '[data-focus="use"]'), { title: quick.one('[data-focus="use"]').title });
      quick.close();
    },

    async playClawd() {
      const me = await open('clawd');
      await until(() => me.one('.ed-begin'));
      const names = me.all('.ed-begin b').map(el => el.textContent), asked = me.all('.ed-play-start [data-focus^="when:"]').length;
      check('Clawd can be drawn from both sides, and hop, breathe and wave', names.join() === 'Front,Side,Hop,Breathe,Wave' && !asked, { names, asked });
      await me.begin('hop');
      await me.click('[data-focus="when:change"]'); const moments = me.all('.ed-play-card .ed-moments [data-focus^="when:"]').map(el => el.dataset.focus.slice(5)); await me.click('[data-focus="when:change"]');
      check('and that at any moment but flying', moments.length === 11 && moments.includes('fight') && !moments.includes('fly'), { moments });
      const ready = await me.ready(), body = () => me.companion().design.body;
      check('he hops beside the grid, and is still a block', ready && me.cards().length === 6 && await me.moves(1800) >= 3 && body().kind === 'block' && !('side' in body()) && passes(me.editor.now().out, me.design), { ready, pictures: me.cards().length });
      const spot = me.find(me.design.colors.body.toLowerCase(), 9);
      if (me.one('[data-focus="tool:mirror"]').getAttribute('aria-pressed') === 'true') await me.key('m');
      await me.color(RED); await me.stroke([spot]);
      check('one pixel of the first picture is colored, and he hops that way', seen(me, spot) === rgb(RED) && await until(() => me.shows(0, spot) === RED) && count(me, RED).join() === '1,0,0,0,0,0' && me.shows(2, spot) !== RED && await me.moves(1800) >= 3, { spot, red: count(me, RED) });
      await until(() => !cant(me, '[data-focus="use"]')); await me.click('[data-focus="use"]'); await until(() => me.done.length);
      check('“Use it” gives an animation that a file takes', !!me.done[0] && me.done[0].play.as === 'idle' && passes((({ name, ...out }) => out)(me.done[0]), me.design));
      me.close();
      const walks = await open('clawd', { as: 'walk' });
      await walks.begin('step'); await walks.ready();
      const { play } = walks.editor.now().out, from = walks.find(walks.design.colors.body.toLowerCase(), 5);
      await walks.color(BLUE); await walks.stroke([from]);
      check('his walk is from the side, plays, and is colored there', play.view === 'side' && play.as === 'walk' && await until(() => walks.shows(0, from) === BLUE) && await walks.moves(1800) >= 2 && !('side' in walks.companion().design.body), { view: play.view, n: play.pictures.length });
      walks.close();
    },

    async playSizes() {
      const bad = [], all = [...SIZES, [360, 700]], small = all.filter(([wide]) => wide < 1000), wider = new CSSStyleSheet();
      wider.replaceSync(WIDER);
      for (const [theme, dir, sizes, letters] of [['light', 'ltr', all], ['dark', 'rtl', all], ['light', 'ltr', small, 'wide letters']]) for (const size of sizes) {
        document.adoptedStyleSheets = [...document.adoptedStyleSheets.filter(sheet => sheet !== wider), ...(letters ? [wider] : [])];
        wear(place, { theme, color: 'sky', density: 'comfortable' }); place.dir = dir;
        const seeing = (me, when) => bad.push(...look(me, { size, name: `${size.join('x')} ${letters ?? theme} ${when}`, row: '.ed-pictures' }));
        for (const [id, way] of [['bit', 'hop'], ['neko', 'step']]) {
          let me = null;
          try {
            me = await open(id, { size, as: way === 'step' ? 'walk' : undefined }); await until(() => me.one('.ed-begin')); await frame(); seeing(me, `${id}, beginning`);
            if (me.one('[data-focus="begin:more"]')) { await me.click('[data-focus="begin:more"]'); seeing(me, `${id}, more movements`); }
            await me.begin(way); await frame(); seeing(me, id);
            await me.color(RED); const { art } = me.editor.now().out.play.pictures[0], r = art.findIndex(row => /[^.]{3}/.test(row)), c = art[r].search(/[^.]{3}/); await me.stroke([[c, r], [c + 1, r]]); await until(() => me.one('.ed-offer'), 3000); await frame(); seeing(me, `${id}, a stroke`);
            if (way !== 'hop') continue;
            await me.click('[data-focus="do:more"]'); seeing(me, `${id}, more room`); await me.click('[data-focus="do:more"]');
            await me.key('s'); await me.stroke([[2, 2], [6, 6]]); seeing(me, `${id}, selected`); await me.key('b');
            for (let i = 0; i < 8; i++) await me.click('[data-focus="row:add"]'); seeing(me, `${id}, 14 pictures`);
            await me.click('.ed-plus'); await frame(); seeing(me, `${id}, a color`);
          } catch (e) { bad.push(`${size.join('x')} ${letters ?? theme} ${id}: ${e.message}`); } finally { me?.close(); }
        }
      }
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== wider);
      wear(place, { theme: 'light', color: 'sky', density: 'comfortable' }); place.dir = 'ltr';
      // Choosing a moment must leave its label and the other buttons on the same lines.
      const pointer = '.ed-when [data-focus="when:pointer"]';
      for (const size of [[1040, 752], [360, 640]]) {
        const me = await open('bit', { size }); await me.begin('hop'); await me.click('[data-focus="when:change"]'); await frame();
        const places = () => me.all('.ed-when .ed-moments button').map(el => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight, el.firstChild.offsetHeight].join()).join('|');
        const before = places();
        await me.click(pointer); await me.click('[data-focus="when:change"]'); await frame();
        const chosen = me.one(pointer), label = chosen.firstChild;
        if (chosen.getAttribute('aria-checked') !== 'true') bad.push(`${size[0]}: ${label.textContent} isn't chosen`);
        if (places() !== before) bad.push(`${size[0]}: ${label.textContent} moves the others`);
        if (label.offsetHeight > Math.ceil(parseFloat(getComputedStyle(label).lineHeight))) bad.push(`${size[0]}: ${label.textContent} takes more than a line (${label.offsetHeight} px high, ${chosen.clientWidth} px wide)`);
        me.close();
      }
      const narrow = [];
      for (const size of [[360, 700], [320, 640]]) {
        const me = await open('bit', { size }); await me.begin('hop'); await me.click('[data-focus="row:add"]'); await until(() => me.one('.ed-state svg')); await me.click('[data-focus="when:change"]'); await frame();
        const card = me.one('.ed-when').closest('.card').getBoundingClientRect(), inside = me.one('.ed-when').getBoundingClientRect().left - card.left, state = me.one('.ed-state').getBoundingClientRect(), tick = me.one('.ed-state svg').getBoundingClientRect();
        narrow.push(...me.all('.ed-when button, .ed-when label').filter(el => el.getBoundingClientRect().right > card.right - inside + .5).map(el => `${size[0]}: ${el.dataset.focus ?? el.className}`), ...(tick.left < state.left || tick.right > state.right || !tick.width ? [`${size[0]}: the tick`] : []));
        me.close();
      }
      check('on the narrowest pages the buttons of “When it plays” are in their card, and the tick is whole', !narrow.length, { narrow });
      check('an animation’s editor: in every size nothing is cut off or covered, and only narrow pages scroll', !bad.length, { n: bad.length, bad: Object.entries(Object.groupBy([...new Set(bad)], one => one.replace(/^.*?: /, '').replace(/-?\d+/g, '#'))).map(([what, all]) => `${all.length} times, ${all[0]}`).slice(0, 25) });
    },

    async playSpeed() {
      // One that somebody drew, on 48 by 48 squares, with 24 pictures that all differ.
      const art = Array.from({ length: 48 }, (_, r) => Array.from({ length: 48 }, (_, c) => (Math.hypot(c - 23.5, r - 23.5) < 24 ? 'ABCD'[(c >> 3) + (r >> 3) & 3] : '.')).join(''));
      const design = { id: 'my-000000000002', name: 'Big', body: { kind: 'art', art, palette: { A: '#8fdcff', B: '#3db4f5', C: '#2a95de', D: '#eaf9ff' }, main: 'B', eyes: { style: 'bead', at: [[16, 20], [30, 20]], color: '#1b2a40' }, arms: { style: 'none', row: 24 }, legs: { style: 'none', length: 0 }, head: { cols: [6, 41], top: 2 } } };
      for (const [id, what] of [['bit', 'bit, 6 pictures'], [design, '48 by 48, 24 pictures']]) {
        const me = await open(id), times = [], held = [], strokes = [];
        await me.begin(id === 'bit' ? 'hop' : 'still'); await me.ready();
        if (id !== 'bit') for (let i = 0; i < 23; i++) { await me.click('[data-focus="row:add"]'); await me.color([RED, BLUE][i % 2]); await me.stroke([[14 + i % 20, 12 + (i >> 1)]]); }
        await pause(1500);
        for (let n = 0; n < 6; n++) {
          await me.color([RED, BLUE][n % 2]);
          const square = id === 'bit' ? [4 + n, 6] : [16 + n, 30], hex = [RED, BLUE][n % 2], i = me.opened() - 1, told = me.told.length;
          me.send('pointerdown', square); const from = performance.now(); me.send('pointerup', square); held.push(performance.now() - from);
          while (me.shows(i, square) !== hex && performance.now() - from < 8000) await new Promise(done => requestAnimationFrame(done));
          times.push(performance.now() - from); await until(() => me.told.length > told); await pause(600);
        }
        // Strokes one after the other: the longest time without a new frame while one is drawn.
        let longest = 0, last = performance.now(), on = true;
        (function tick() { const now = performance.now(); longest = Math.max(longest, now - last); last = now; if (on) requestAnimationFrame(tick); })();
        for (let n = 0; n < 12; n++) { await me.color([RED, BLUE][n % 2]); me.send('pointerdown', [14, 20 + n % 3]); for (let c = 15; c < 24; c++) { me.send('pointermove', [c, 20 + n % 3]); await new Promise(done => requestAnimationFrame(done)); } const from = performance.now(); me.send('pointerup', [23, 20 + n % 3]); strokes.push(performance.now() - from); }
        on = false;
        const middle = list => Math.round([...list].sort((a, b) => a - b)[list.length >> 1] * 10) / 10;
        check(`${what}: a stroke that is let go of is in what the companion does`, Math.max(...times) < 8000, { ms: middle(times), most: Math.round(Math.max(...times)), 'letting go itself': middle(held), 'letting go, one stroke after the other': middle(strokes), 'longest without a frame while coloring': Math.round(longest) });
        me.close();
      }
    },

    async playClose() {
      const first = await open('bit'); await pause(300); first.close(); await pause(500);
      const count = () => ({ timers: running.timers.size, listeners: running.listeners, sizes: running.sizes, elements: document.querySelectorAll('*').length, sheets: document.adoptedStyleSheets.length }), before = JSON.stringify(count());
      let last = null;
      for (let i = 0; i < 5; i++) {
        const me = await open(['bit', 'neko'][i % 2]);
        if (i) await me.click('.ed-begin:not([data-focus^="begin:still"])'); if (i === 2) await me.ready();
        if (i === 4) { await me.color(RED); me.send('pointerdown', [6, 6]); me.close(); last = me.told.at(-1)?.out; } else me.close();
      }
      await pause(800);
      check('a stroke that is still held when it’s closed is kept and told', !!last);
      check('opened and closed, nothing is left', JSON.stringify(count()) === before && !place.childElementCount, { before, after: JSON.stringify(count()) });
    },
  };
}
