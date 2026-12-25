// The checks of the animations somebody draws for a companion of their own, from that companion's editor and back
// (maker/editor/own-rows.js, play-visit.js), run by editor.js in its page:
//   ownMoves     from the button over the rows to an animation that the preview plays: Escape, Back, Undo, "Use it", Change, Delete. And
//                its small picture: in the colors of now, and there again when the browser has lost it
//   ownDances    one to dance: from its row, or chosen on its screen, to the switch that has it on, in a wide window and in a narrow one
//                with long names for the moments. Opened again it's still a dance
//   ownDrafts    what the host has while one is drawn, whichever way somebody leaves, and what the bar says
//   ownKeys      all of it with the keyboard alone, and where it is afterwards
//   ownSizes     every size of the window, light and dark, left to right and the other way
//   ownCarry     what is colored on the companion once it has some: the line that offers to put it into them, its button, "See them", Undo,
//                with the mouse and with the keyboard alone, and in every size, without anything moving when it comes and goes
//   ownClose     the companion's editor rests meanwhile and is as it was, a host closes all of it while it's told the last step, and
//                nothing is left when both are closed
// kit: what editor.js has for all of them (see its open()).
import { animated, flat, given, heaviest, playId } from '/tools/lib/made-plays.mjs';
import { tr as translated } from '/engine/i18n.js';
import { look as lookAgain } from '/engine/lost.js';
import { added, tinted } from '/maker/editor/marks.js';
import { setKind } from '/maker/source.js';
import { SIZES, WIDER, look } from './look.js';

const RED = '#e5484d', LIME = '#00ff01', undo = { metaKey: true }, redo = { metaKey: true, shiftKey: true }, WAIT = 25000;

export function ownParts({ open: openAny, check, until: soon, frame, pause, place, figure, ready }) {
  const at = name => `[data-focus="${name}"]`, own = (id, what = '') => at(`own:${what && `${what}:`}${id}`);
  // (A slow computer takes long for what a fast one does at once.)
  const until = async (done, what) => { if (!await soon(done, WAIT)) throw new Error(`never: ${what}`); return true; };

  function open(source, more = {}) {
    const me = openAny({ source, ...more }), asked = [];
    const top = () => me.one('.companion-editor'), frames = () => me.all('iframe'), frameOf = el => (el.matches('.ed-play') ? frames()[0] : frames().at(-1));
    return Object.assign(me, {
      asked, top, visits: () => top().matches('.ed-play'), hers: () => me.all('.companion-editor').at(-1),
      plays: () => me.now().source.plays ?? [], picks: () => me.now().source.picks, says: as => me.one(`${at(`moment:${as}`)} small`).textContent, focus: () => me.on()?.dataset?.focus,
      bar: () => me.one('.ed-state').textContent, can: el => me.one(el).getAttribute('aria-disabled') !== 'true',
      hears() { frames()[0].contentWindow.addEventListener('message', ({ data }) => { if (data.type === 'play') asked.push(data.key); }); },
      // Who is on the page in the frame of the editor that is seen: see skin-editor.js.
      companion() {
        const page = frameOf(top())?.contentDocument;
        if (page?.querySelector('canvas') && !page.querySelector('[src*="see-cast"]')) page.head.append(Object.assign(page.createElement('script'), { type: 'module', src: '/tools/webkit/see-cast.js' }));
        return page?.defaultView?.cast?.[0];
      },
      // Whether it's seen doing all the pictures of that animation.
      async does(id) {
        const all = new Set(), steps = () => me.companion()?.design.plays?.find(one => one.id === id)?.steps ?? [];
        return soon(() => { all.add(me.companion()?.pose.variant); return steps().length > 0 && steps().every(([one]) => all.has(one)); }, WAIT);
      },
      async moves() { await me.click(at('tab:moves')); await until(() => me.one(at('moment:sleep')), 'the rows'); },
      // On the screen of an animation, until its first picture is on the grid.
      async begins(way = 'still') { await until(() => me.one(at(`begin:${way}`)), 'the beginnings'); const had = me.told.length; await me.click(at(`begin:${way}`)); await until(() => me.told.length > had, 'the draft of its pictures'); },
      // Colors the first square of the picture on the grid that shows something.
      async dab(hex) {
        const id = me.plays().at(-1).id, { colors } = me.now().source, i = me.all('.ed-picture').findIndex(el => el.getAttribute('aria-pressed') === 'true'), { art } = me.plays().find(one => one.id === id).pictures[i];
        const r = art.findIndex(row => [...row].some(ch => ch !== '.' && colors[ch].slice(0, 7).toLowerCase() !== hex)), c = [...art[r]].findIndex(ch => ch !== '.' && colors[ch].slice(0, 7).toLowerCase() !== hex), had = me.told.length;
        await me.color(hex); await me.stroke([[c, r]]); await until(() => me.told.length > had, 'the draft of a stroke');
      },
      // A click on its name. (In the middle of it are its two buttons.)
      pick: id => me.click(`${own(id)} b`),
      async use() { await until(() => me.can(at('use')), '“Use it”'); await me.click(at('use')); await until(() => !me.visits(), 'the companion'); await frame(); },
      async back() { await me.click(at('back')); await until(() => !me.visits(), 'the companion'); await frame(); },
    });
  }
  // What the small picture of one of theirs shows: its pixels, and the colors that are in it.
  function small(me, id) {
    const canvas = me.one(`${own(id)} canvas`), { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height), all = [canvas.width, canvas.height], colors = new Set();
    for (let i = 0; i < data.length; i += 4) { const one = data[i + 3] ? `#${[0, 1, 2].map(k => data[i + k].toString(16).padStart(2, '0')).join('')}` : ''; all.push(one); colors.add(one); }
    return { pixels: all.join(), colors };
  }
  const has = (me, n, hex) => { const { source } = me.now(); return source.plays[n].pictures.some(({ art }) => [...art.join('')].some(ch => source.colors[ch]?.slice(0, 7).toLowerCase() === hex)); };

  return {
    async ownMoves() {
      const me = open(figure());
      await ready(me); await me.moves();
      const make = me.one(at('own:make')), card = me.one('.ed-moves').getBoundingClientRect(), spot = make.getBoundingClientRect();
      check('the way to an animation of one’s own is the first thing in the tab, seen at once', make.textContent === 'Make your own animation' && spot.top >= card.top && spot.bottom <= card.bottom && spot.bottom <= me.one(at('moment:walk')).getBoundingClientRect().top && me.can(at('own:make')), { top: Math.round(spot.top - card.top) });

      // There, and back with nothing done.
      await me.click(at('own:make'));
      await until(() => me.one('.ed-begin'), 'the beginnings');
      check('a click opens the screen for one in the place of the companion’s', me.visits() && me.all('.companion-editor').length === 2 && !me.hers().getBoundingClientRect().height && me.one('.ed-name').value === 'My animation 1' && me.focus().startsWith('begin:') && place.contains(me.on()), { on: me.focus(), name: me.one('.ed-name').value });
      await me.key('Escape');
      check('Escape goes back to the companion, on that button, and nothing was told', !me.visits() && me.all('.companion-editor').length === 1 && me.focus() === 'own:make' && !me.told.length && !me.outs() && !me.one('.ed-moves').hidden, { on: me.focus(), told: me.told.length, outs: me.outs() });

      // Drawn, and back.
      await me.click(at('own:make')); await until(() => me.one(at('when:sleep')), 'the moments');
      await me.click(at('when:sleep')); await me.begins(); await me.dab(RED);
      const drafted = me.told.at(-1).source, [{ id }] = drafted.plays;
      check('each step is a draft of the companion with it, not picked yet', me.told.length === 2 && drafted.plays.length === 1 && drafted.plays[0].as === 'sleep' && !drafted.picks.sleep && me.told.every(({ name }) => name === me.told[0].name), { told: me.told.length, picks: drafted.picks });
      await me.back();
      const face = me.one(own(id));
      check('Back: it’s in the row of its moment with its name and its picture, the keyboard on it, and it isn’t on', !!face && me.focus() === `own:${id}` && me.one(at('moment:sleep')).getAttribute('aria-expanded') === 'true' && face.textContent === 'My animation 1' && face.getAttribute('aria-pressed') === 'false' && face.querySelector('canvas').width > 20 && !me.picks().sleep, { on: me.focus(), row: face?.textContent });
      const steps = me.told.length;
      await me.key('z', undo); const without = me.plays().length; await me.key('z', redo);
      check('all of that is one step: Undo takes it back, Redo brings it again', !without && me.plays().length === 1 && has(me, 0, RED) && me.told.length === steps + 2 && me.one(at('undo')).disabled === false, { without, told: me.told.length - steps });

      // Picked.
      me.hears(); await me.pick(id);
      check('a click on it: it sleeps that way now, alone, and the row says so', me.picks().sleep === id && await until(() => me.one(own(id)).classList.contains('on'), 'it to be on') && me.says('sleep') === 'My animation 1' && !me.all('.ed-tiles .ed-tile.on').length, { picks: me.picks(), says: me.says('sleep') });
      check('and the preview shows it once', await until(() => me.asked.includes('nap'), 'the preview to be asked') && await me.does(id), { asked: me.asked });
      await me.click(at('move:sleep:dig'));
      check('a ready one takes its place, and it stays there to be picked again', me.picks().sleep === 'dig' && await until(() => me.says('sleep') === 'Digs into the ground', 'the row') && me.one(own(id)).getAttribute('aria-pressed') === 'false' && me.plays().length === 1, { picks: me.picks() });

      // Changed and used.
      const was = me.told.length; me.asked.length = 0;
      await me.click(own(id, 'change')); await until(() => me.visits() && me.all('.ed-picture').length, 'its pictures');
      check('Change opens it where it was', !me.one('.ed-play-start') && me.one('.ed-name').value === 'My animation 1' && me.one(at('when:sleep')).getAttribute('aria-checked') === 'true');
      const field = me.one('.ed-name'); field.focus(); field.value = 'Snore'; field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await frame();
      await me.dab('#3db4f5'); await me.use();
      check('“Use it”: it’s back with it on, and it plays', me.picks().sleep === id && me.focus() === `own:${id}` && await until(() => me.says('sleep') === 'Snore', 'its name in the row') && await until(() => me.asked.includes('nap'), 'the preview to be asked') && await me.does(id), { picks: me.picks(), says: me.says('sleep'), asked: me.asked });
      check('and none of it was the companion’s own “Use it”', !me.done.length && !me.outs());
      await me.key('z', undo);
      check('one Undo and it is as before Change, name and pick too', me.picks().sleep === 'dig' && me.plays()[0].name === 'My animation 1' && me.told.length > was, { picks: me.picks(), name: me.plays()[0].name });
      await me.key('z', redo);

      // Deleted.
      me.one(own(id, 'delete')).focus(); me.on().click(); await frame();
      check('Delete: it’s gone at once, it sleeps as it does by itself, and the keyboard is on the way to a new one', !me.one(own(id)) && !me.plays().length && !('sleep' in me.picks()) && me.focus() === 'own:make:sleep' && await until(() => me.says('sleep') === 'Lies down to sleep', 'the row'), { on: me.focus(), picks: me.picks() });
      await me.key('z', undo);
      check('Undo brings it back, and it’s on again', me.picks().sleep === id && await until(() => me.one(own(id))?.classList.contains('on'), 'it to be on'));

      // Now and then: beside the others.
      await me.click(at('moment:idle')); await me.click(at('own:make:idle')); await until(() => me.one(at('when:idle')), 'the moments');
      const chosen = me.one(at('when:idle')).getAttribute('aria-checked') === 'true', called = me.one('.ed-name').value; me.asked.length = 0;
      await me.begins(); await me.dab(RED); await me.use();
      const second = me.plays().at(-1), three = me.picks().idle;
      check('from a row it’s for that moment, and used it joins what the companion does now and then', chosen && second.as === 'idle' && three.length === 4 && three.at(-1) === second.id && await until(() => /^My animation 1 and 3 more$/.test(me.says('idle')), 'the row') && called === 'My animation 1', { picks: three, says: me.says('idle'), called });
      check('and the preview plays that one', await until(() => me.asked.length, 'the preview to be asked') && await me.does(second.id), { asked: me.asked });
      me.asked.length = 0; await me.pick(second.id); await pause(300);
      check('one more click takes it off, plays nothing, and leaves what was there', me.picks().idle === undefined && !me.asked.length && me.plays().length === 2, { picks: me.picks(), asked: me.asked });
      await me.click(at('own:make:idle')); await until(() => me.one('.ed-begin'), 'the beginnings');
      check('the next one has a name that isn’t there yet', me.one('.ed-name').value === 'My animation 2' || me.one('.ed-name').value === 'My animation 1' && !me.plays().some(({ name }) => name === 'My animation 1'), { name: me.one('.ed-name').value, names: me.plays().map(({ name }) => name) });
      await me.key('Escape');
      me.close();

      // One that floats, and one that doesn't any more.
      const legs = figure(), floats = setKind(legs, 'floats'), flying = open(given(floats, animated(floats, 'fly', 1, { name: 'Glide' })));
      await ready(flying); await flying.moves(); await until(() => flying.says('fly') === 'Glide', 'how it flies'); await flying.click(at('moment:fly'));
      const plain = flying.one(at('move:fly:plain')); flying.hears();
      check('one that floats has a row for flying, with theirs and with how it does it by itself', plain.textContent === 'As it does by itself' && flying.one(own(playId(1))).classList.contains('on') && !plain.classList.contains('on'));
      await flying.click(at('move:fly:plain'));
      check('and a click on that is the way back', !('fly' in flying.picks()) && await until(() => flying.says('fly') === 'As it does by itself' && plain.classList.contains('on'), 'the row') && await until(() => flying.asked.includes('far'), 'the preview to be asked'), { picks: flying.picks(), asked: flying.asked });
      flying.close();
      const walked = open(setKind(given(legs, animated(legs, 'walk', 2, { name: 'March' })), 'floats'));
      await ready(walked); await walked.moves();
      const gone = walked.all('.ed-owns:not([hidden])').at(-1);
      check('one for a moment it hasn’t any more is under the rows, with the reason, Change and Delete', gone.textContent.includes('March') && gone.textContent.includes('It floats now') && !walked.one(own(playId(2))) && gone.querySelectorAll('button').length === 2, { text: gone.textContent });
      await walked.click(own(playId(2), 'change')); await until(() => walked.visits() && walked.all('.ed-picture').length, 'its pictures');
      const moments = walked.all('.ed-when [role="radio"]');
      check('Change opens it, and the keyboard gets to the moments there are', moments.length > 2 && !moments.some(el => el.getAttribute('aria-checked') === 'true') && moments.filter(el => el.tabIndex === 0).length === 1);
      await walked.click(at('when:sleep')); await walked.back();
      check('given another moment there it’s in that row', walked.focus() === `own:${playId(2)}` && walked.plays()[0].as === 'sleep' && walked.one(at('moment:sleep')).getAttribute('aria-expanded') === 'true', { on: walked.focus(), as: walked.plays()[0].as });
      walked.close();

      // Its small picture. Ready legs have a color that no letter of the drawing is: in the row they have the one of now.
      const standing = tinted(added(legs, 'front', 'legs', 'block2'), 'front', 'legs', RED), one = playId(3), stands = given(standing, animated(standing, 'sleep', 3, { does() {} }));
      const row = async source => { const me = open(source); await ready(me); await me.moves(); await me.click(at('moment:sleep')); await until(() => me.one(own(one)), 'the row'); await frame(); return me; };
      const before = await row(stands), earlier = small(before, one); before.close();
      const now = await row(tinted(stands, 'front', 'legs', LIME)), is = small(now, one), colors = [earlier, is].map(({ colors }) => [RED, LIME].map(color => colors.has(color)).join());
      check('in the small picture ready legs have the color they have now, as in the preview', colors.join(' ') === 'true,false false,true', { colors });
      // (In WebKit the process that draws really ends: page.swift. In Chrome the picture is emptied, and everybody is told.)
      const real = window.webkit?.messageHandlers.drawing, canvas = now.one(`${own(one)} canvas`);
      if (real) { await pause(2100); await real.postMessage('end'); await pause(300); } else canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      const empty = small(now, one).colors.size === 1;
      if (real) window.dispatchEvent(new Event('focus')); else lookAgain(true);
      await until(() => small(now, one).colors.size > 1, 'the picture again');
      check('the browser has lost it, and it’s there again, every pixel as before', empty && small(now, one).pixels === is.pixels, { empty });
      now.close();
    },

    async ownDances() {
      // (As long as they are in German. Only what is asked for here is another language.)
      const LONG = { 'when.idle': 'Ab und zu', 'when.dance': 'Tänze', 'when.walk': 'Wenn es geht', 'when.sleep': 'Wenn es schläft', 'when.attack': 'Wenn ein Käfer auftaucht' }, ORANGE = '#f58f3c';
      const long = (key, text, vars) => LONG[key.replace('menu.editor.', '')] ?? translated(key, text, vars);
      for (const [size, tr] of [[[1040, 782]], [[760, 520], long]]) {
        const name = `${size[0]} px wide${tr ? ', with long names' : ''}`, me = open(figure(), { size, ...(tr && { tr }) }), dance = tr ? LONG['when.dance'] : 'Dances';
        await ready(me); me.hears(); await me.moves(); await until(() => me.says('dance'), 'the rows');
        const rows = me.all('.ed-known').map(el => el.dataset.part);
        check(`${name}: the dances have a row after now and then, and without one of its own it says that it dances as by itself`, rows.indexOf('dance') === rows.indexOf('idle') + 1 && me.says('dance') === 'As it does by itself', { rows, says: me.says('dance') });
        await me.click(at('moment:dance'));
        check(`${name}: opened there is only the way to a new one`, me.can(at('own:make:dance')) && !me.one('.ed-known.open .ed-tiles') && !me.one('.ed-known.open .ed-tile'));
        await me.click(at('own:make:dance')); await until(() => me.one('.ed-begin'), 'the beginnings');
        // Nothing of a name is cut off, none lies over another one, and all are in their card.
        const fit = () => { const all = me.all('.ed-moments [role="radio"]'), boxes = all.map(el => el.getBoundingClientRect()), room = me.one('.ed-moments').parentElement.getBoundingClientRect(); return all.length === 5 && all.every((el, i) => el.scrollWidth <= el.clientWidth + 1 && boxes[i].left >= room.left - .5 && boxes[i].right <= room.right + .5 && boxes.every((b, k) => k === i || b.right <= boxes[i].left + .5 || b.left >= boxes[i].right - .5 || b.bottom <= boxes[i].top + .5 || b.top >= boxes[i].bottom - .5)); };
        const chosen = () => me.all('.ed-moments [aria-checked="true"]').map(el => el.textContent).join();
        check(`${name}: its screen is for dances then, says when that is, and has them beside now and then`, chosen() === dance && me.one('.ed-hint').textContent.startsWith('It does this at parties, to the beat.') && me.all('.ed-moments [role="radio"]').map(el => el.dataset.focus).join() === 'when:idle,when:dance,when:walk,when:sleep,when:attack' && fit(), { chosen: chosen(), hint: me.one('.ed-hint').textContent });
        await me.begins('hop'); await me.dab(RED);
        const [{ id }] = me.plays();
        check(`${name}: beside the pictures the moments are all there, too, in two rows as when there were four, and the preview dances`, chosen() === dance && fit() && new Set(me.all('.ed-when [role="radio"]').map(el => el.offsetTop)).size === 2 && !me.one('.ed-times') && await me.does(id));
        me.asked.length = 0; await me.use();
        const face = () => me.one(own(id)), isOn = () => until(() => face().classList.contains('on'), 'it to be on');
        check(`${name}: used, it is on, with a switch like those for now and then, and the row says so`, me.picks().dance?.join() === id && me.plays()[0].as === 'dance' && !('times' in me.plays()[0]) && await isOn() && !!face().querySelector(':scope > i') && face().getAttribute('aria-pressed') === 'true' && me.says('dance') === 'My animation 1', { picks: me.picks(), says: me.says('dance') });
        check(`${name}: and the preview dances just that one`, await until(() => me.asked.includes(`stage.${id}`), 'the preview to be asked') && await me.does(id), { asked: me.asked });
        me.asked.length = 0; await me.pick(id); await pause(300);
        check(`${name}: a click takes it off, plays nothing, and it stays there`, !me.picks().dance && !me.asked.length && me.plays().length === 1 && me.says('dance') === 'As it does by itself', { picks: me.picks(), asked: me.asked });
        await me.pick(id); await isOn();
        await me.click(own(id, 'change')); await until(() => me.visits() && me.all('.ed-picture').length, 'its pictures');
        const opened = chosen(); await me.dab(ORANGE); await me.back();
        check(`${name}: opened again and changed it is still a dance, and still on`, opened === dance && me.plays()[0].as === 'dance' && me.picks().dance?.join() === id && has(me, 0, ORANGE), { opened, as: me.plays()[0].as, picks: me.picks() });
        // One from the button on top, chosen there.
        await me.click(at('own:make')); await until(() => me.one(at('when:dance')), 'the moments'); await me.click(at('when:dance')); await me.begins(); await me.dab(RED); await me.use();
        const second = me.plays().at(-1).id;
        check(`${name}: a second one is on beside it`, me.picks().dance?.join() === [id, second].join() && await until(() => me.says('dance') === 'My animation 2 and 1 more' || me.says('dance') === 'My animation 1 and 1 more', 'the row') && me.all('.ed-known.open .ed-own .ed-tile.on').length === 2, { picks: me.picks(), says: me.says('dance') });
        me.close();
      }
    },

    async ownDancing() {
      const LONG = { 'when.idle': 'Ab und zu', 'when.dance': 'Tänze', 'when.walk': 'Wenn es geht', 'when.fly': 'Wenn es fliegt', 'when.sleep': 'Wenn es schläft', 'when.attack': 'Wenn ein Käfer auftaucht' };
      const long = (key, text, vars) => LONG[key.replace('menu.editor.', '')] ?? translated(key, text, vars), note = (what, seen) => check(what, true, { ms: 1, ...seen });
      const wider = new CSSStyleSheet(); wider.replaceSync('* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }');
      const words = me => me.all('.ed-moments [role="radio"]').map(el => { const span = el.querySelector('span'), range = document.createRange(); range.selectNodeContents(span); const r = range.getBoundingClientRect(), b = el.getBoundingClientRect(), card = el.closest('.card').getBoundingClientRect(); return `${el.dataset.focus.slice(5)} ${Math.round(b.width)}x${Math.round(b.height)} lines ${Math.round(r.height / parseFloat(getComputedStyle(span).lineHeight) || 0)} over ${Math.max(0, Math.round(r.right - b.right), Math.round(b.left - r.left), Math.round(r.bottom - b.bottom))}/${el.scrollWidth - el.clientWidth} card ${Math.max(0, Math.round(b.right - card.right))}`; });
      for (const letters of ['usual', 'wide']) for (const [lang, tr] of [['en', undefined], ['de', long]]) for (const size of [[320, 640], [360, 700], [420, 760], [520, 760], [700, 520], [760, 520], [1040, 782]]) {
        document.adoptedStyleSheets = [...document.adoptedStyleSheets.filter(sheet => sheet !== wider), ...(letters === 'wide' ? [wider] : [])];
        const me = open(figure(), { size, ...(tr && { tr }) }); await ready(me); await me.moves(); await me.click(at('own:make')); await until(() => me.one('.ed-begin'), 'the beginnings'); await me.click(at('when:dance')); const first = words(me); await me.begins('hop'); await frame();
        const all = words(me), tops = new Set(me.all('.ed-when [role="radio"]').map(el => el.offsetTop)).size;
        note(`${letters} ${lang} ${size.join('x')}`, { bad: [...first, ...all].some(one => !/over 0\/0 card 0$/.test(one)) , rows: tops, begin: first, card: all });
        me.close();
      }
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== wider);

      // The arrow keys through the moments, with an animation for now and then that takes longer than a dance can.
      {
        const me = open(figure()); await ready(me); await me.moves(); await me.click(at('moment:idle')); await me.click(at('own:make:idle')); await me.begins('still'); await me.dab(RED);
        for (let i = 0; i < 21; i++) await me.click(at('row:add')); await me.click(at('fast:slow')).catch(() => {});
        const set = me.all('[data-focus^="fast:"], [data-focus^="time:"], [data-focus^="stays:"]').map(el => el.dataset.focus), play = () => me.plays().at(-1), tell = () => ({ as: play().as, ms: play().pictures.map(one => one.ms).join('/'), times: play().times, on: me.focus(), checked: me.one('.ed-moments [aria-checked="true"]')?.dataset.focus, says: me.one('.ed-preview .ed-words')?.textContent });
        note('buttons for how long', { set });
        me.one(at('when:idle')).focus(); const seen = [tell()];
        for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowRight']) { await me.key(key); await pause(400); seen.push({ key, ...tell() }); }
        note('the arrow keys', { seen });
        await me.click(at('when:dance')); await pause(300); const id = play().id;
        const pictures = async ms => { const all = new Set(), end = performance.now() + ms; while (performance.now() < end) { all.add(me.companion()?.pose.variant); await pause(16); } return [...all].join(); };
        const plays = await pictures(4500); await me.click(me.all('.ed-play [data-focus^="play:"]').find(el => /stop/i.test(el.textContent))); await pause(500); const stopped = await pictures(1500), view = me.companion()?.view;
        await me.click(me.all('.ed-play [data-focus^="play:"]').find(el => /play/i.test(el.textContent))); const again = await pictures(4500); note('plays, stopped, plays again', { plays, stopped, view, again });
        // Back, what is there, and one step back.
        await me.back(); note('back', { plays: me.plays().map(({ as, times }) => [as, times]), picks: me.picks(), focus: me.focus(), row: me.one('.ed-known.open')?.dataset.part });
        const draft = me.told.at(-1).source; await me.key('z', undo); note('Undo', { n: me.plays().length }); await me.key('z', redo); note('Redo', { n: me.plays().length, as: me.plays()[0]?.as }); me.close();
        const next = open(draft); await ready(next); await next.moves(); await next.click(at('moment:dance')); await next.click(own(id, 'change')); await until(() => next.visits() && next.all('.ed-picture').length, 'its pictures');
        note('the draft opened again', { checked: next.one('.ed-moments [aria-checked="true"]')?.dataset.focus, ms: next.plays()[0].pictures.map(one => one.ms).join('/') }); await next.back();
        // With the keyboard alone: its row, on and off, Delete.
        const press = async name => { const el = next.one(at(name)); if (!el || el.tabIndex < 0) { note(`the Tab key doesn't get to ${name}`, {}); return; } el.focus(); el.click(); await frame(); };
        const stops = () => next.all('.ed-moves button').filter(el => el.tabIndex === 0 && el.getBoundingClientRect().width).map(el => el.dataset.focus);
        note('stops of the Tab key', { stops: stops() }); await press(`own:${id}`); const on = next.picks(); await press(`own:${id}`); const off = next.picks(); await press(`own:delete:${id}`); note('with keys', { on, off, focus: next.focus(), n: next.plays().length });
        await press('moment:dance'); note('its row shut', { focus: next.focus(), open: next.one('.ed-known.open')?.dataset.part }); await press('moment:dance'); await press('own:make:dance'); await until(() => next.one('.ed-begin'), 'the beginnings'); note('made from there', { focus: next.focus(), checked: next.one('.ed-moments [aria-checked="true"]')?.dataset.focus }); await next.key('Escape'); note('Escape', { focus: next.focus() }); next.close();
      }
      // Twelve on, sixteen there.
      {
        let source = figure(); for (let n = 1; n <= 16; n++) source = given(source, { play: flat('dance', [source.front.art, source.front.art], { n }), colors: source.colors, follows: {} }); source = { ...source, picks: { dance: source.plays.slice(0, 12).map(one => one.id) } };
        const me = open(source); await ready(me); await me.moves(); await me.click(at('moment:dance')); await until(() => /and 11 more/.test(me.says('dance')) || /more/.test(me.says('dance')), 'the row');
        const row = () => ({ says: me.says('dance'), words: me.one('.ed-known.open > .ed-words')?.textContent, on: me.all('.ed-known.open .ed-own .ed-tile.on').length, all: me.all('.ed-known.open .ed-own').length, no: [...new Set(me.all('.ed-known.open .ed-own small').map(el => el.textContent))], n: me.picks().dance?.length, can: me.can(at('own:make:dance')), make: me.one('.ed-known.open .ed-make')?.textContent, notKept: me.bar() });
        const before = row(); await me.pick(playId(13)); note('twelve on, sixteen there', { before, thirteenth: row() });
        await me.pick(playId(2)); await me.pick(playId(13)); note('one off, the thirteenth on', row()); me.close();
      }
      // A skin or a dance from the side: the companion's own preview after a click, and that of its screen from the front to the side.
      {
        const me = open(figure()); await ready(me); await me.moves(); await me.click(at('own:make')); await until(() => me.one('.ed-begin'), 'the beginnings'); await me.click(at('when:dance')); await me.click(at('view:side')); await me.begins('still'); await me.dab(RED); await me.click(at('row:add')); await me.dab(LIME); const id = me.plays()[0].id;
        const goes = await me.does(id); await me.use(); const did = await me.does(id); await pause(6000); note('from the side', { goes, did, view: me.companion()?.view, variant: me.companion()?.pose.variant }); me.close();
      }
    },

    async ownDrafts() {
      // What the host was told last is what it has, whichever way somebody goes.
      const last = me => me.told.at(-1).source, count = me => last(me).plays?.length ?? 0;
      const me = open(figure()); await ready(me); await me.moves();
      await me.click(at('own:make')); await me.begins(); await me.color(RED);
      check('the bar says that the draft is kept, on this screen too', await until(() => me.bar() === 'Draft kept', 'the draft'));
      me.send('pointerdown', [8, 8]); const now = me.editor.now();
      check('asked for what there is, it’s with the stroke that is still held', now.source.plays.length === 1 && now.source === last(me) && me.visits());
      me.send('pointerup', [8, 8]); await frame(); me.send('pointerdown', [9, 8]); me.close();
      check('closed in the middle of a stroke, the host has the animation with it', count(me) === 1 && last(me) !== now.source && !place.childElementCount);

      // A host that can't keep it.
      let answer = async () => false; const other = open(figure(), { host: (...what) => answer(...what) }); await ready(other); await other.moves();
      await other.click(at('own:make')); await other.begins(); await until(() => other.bar() === 'Not kept', 'the host to refuse');
      other.editor.kept(true); check('refused, the bar says so, and that it’s kept once the host managed it later', other.bar() === 'Draft kept');
      answer = async () => { throw new Error('No room on this computer'); }; await other.dab(RED);
      check('with the host’s own words for it', await until(() => other.bar() === 'Not kept: No room on this computer', 'the words'));
      answer = async () => {}; const told = other.told.length; await other.back();
      check('back, the host is told once more, and the companion’s bar has its answer', other.told.length > told && count(other) === 1 && await until(() => other.bar() === 'Draft kept', 'the draft'), { told: other.told.length - told });
      // Everything taken back there: the very drawing from the beginning, and no step.
      const before = other.now().source, id = before.plays[0].id; await other.click(own(id, 'change')); await until(() => other.all('.ed-picture').length, 'its pictures'); await other.dab('#3db4f5'); await other.key('z', undo); const drafts = other.told.length; await other.back();
      check('changed and taken back is no step, and the host hears of the companion as it is', other.now().source === before && other.told.length === drafts + 1 && last(other) === before, { same: other.now().source === before, told: other.told.length - drafts });
      other.close();

      // While the companion's own "Use it" is under way.
      let finish; const using = open(figure(), { onDone: () => new Promise(done => { finish = done; }) }); await ready(using); await using.moves();
      await until(() => using.can(at('use')), '“Use it”'); await using.click(at('use')); await until(() => finish, 'the host');
      check('while the companion is taken over nobody can go there, and the button says why', !using.can(at('own:make')) && using.one(at('own:make')).title === 'Keeping…' && !!using.editor.using(), { title: using.one(at('own:make')).title });
      using.one(at('own:make')).click(); await frame(); const stayed = !using.visits(); finish(); await until(() => using.can(at('own:make')), 'the way there');
      await using.click(at('own:make')); check('afterwards it’s open again', stayed && using.visits());
      await using.begins(); await until(() => using.can(at('use')), '“Use it”'); using.one(at('use')).click(); const through = using.editor.using();
      check('the animation’s own “Use it” is one to wait for, too', !!through); await through; check('and then it’s back', !using.visits() && using.plays().length === 1 && using.picks().idle.length === 4, { picks: using.picks() });
      using.close();

      // A companion whose file is full already.
      const { source: filled } = heaviest(), heavy = open(filled), tooMuch = /^Not kept: There’s no room left for that\./; await ready(heavy); await heavy.moves();
      await heavy.click(at('own:make')); await heavy.begins(); await until(() => tooMuch.test(heavy.bar()), 'the words');
      const stays = []; await heavy.click(at('back')); stays.push(heavy.visits()); await heavy.key('Escape'); stays.push(heavy.visits());
      await until(() => heavy.can(at('use')), '“Use it”'); await heavy.click(at('use')); await until(() => !heavy.editor.using(), 'it to be over'); stays.push(heavy.visits());
      check('with no room in the file the bar says so, Back, Escape and “Use it” stay, and the host has it all the same', stays.join() === 'true,true,true' && tooMuch.test(heavy.bar()) && count(heavy) === filled.plays.length + 1, { stays, bar: heavy.bar(), plays: count(heavy) });
      await heavy.key('z', undo); await until(() => heavy.one('.ed-play-start'), 'the beginnings'); await heavy.key('Escape');
      check('taken back it’s the way out again, and nothing is different', !heavy.visits() && heavy.now().source === filled && last(heavy) === filled);
      heavy.close();

      // Nothing to draw it for.
      const empty = open({ ...figure(), front: { ...figure().front, art: figure().front.art.map(row => '.'.repeat(row.length)), legs: { how: 'auto', boxes: [] } } }); await empty.moves();
      check('without a pixel the button says what is missing', !empty.can(at('own:make')) && empty.one(at('own:make')).title.length > 10 && empty.one('.ed-make .ed-words').textContent === empty.one(at('own:make')).title && empty.one(at('own:make')).title === empty.one(at('use')).title, { title: empty.one(at('own:make')).title });
      empty.close();
    },

    async ownKeys() {
      let source = figure(); for (const n of [1, 2]) source = given(source, animated(source, 'sleep', n)); source = { ...source, picks: {} };
      const me = open(source); await ready(me); await me.moves();
      const press = async name => { const el = me.one(at(name)); if (!el || el.tabIndex < 0) throw new Error(`the Tab key doesn't get to ${name}`); el.focus(); el.click(); await frame(); };
      await press('moment:sleep');
      const stops = () => me.all('.ed-owns .ed-own button').filter(el => el.tabIndex === 0).map(el => el.dataset.focus), [one, two] = [playId(1), playId(2)];
      check('of all of them the Tab key gets to one, with its Change and its Delete', stops().join() === `own:${one},own:change:${one},own:delete:${one}`, { stops: stops() });
      me.one(own(one)).focus(); await me.key('ArrowDown');
      check('the arrows go to the next, and its buttons are the next stops', me.focus() === `own:${two}` && stops().join() === `own:${two},own:change:${two},own:delete:${two}`, { on: me.focus() });
      await press(`own:${two}`); check('picked with a key the keyboard stays on it', me.picks().sleep === two && me.focus() === `own:${two}`);
      const names = ['change', 'delete'].map(what => me.one(own(two, what)).getAttribute('aria-label'));
      check('a screen reader hears which one a button is for', names.join() === 'Change “Animation 2”,Delete “Animation 2”', { names });
      await press(`own:change:${two}`); await until(() => me.visits() && me.all('.ed-picture').length, 'its pictures');
      check('Change, with a key: the keyboard is on the grid of that screen', me.on() === me.paper());
      await me.key('a'); await me.key('Escape'); await frame();
      check('Escape from there: on that animation again', !me.visits() && me.focus() === `own:${two}`, { on: me.focus() });
      await press(`own:delete:${two}`); check('deleted, the keyboard goes to its neighbor', me.focus() === `own:${one}`, { on: me.focus() });
      await press('own:make:sleep'); await until(() => me.focus()?.startsWith('begin:'), 'the beginnings');
      const chosen = me.one(at('when:sleep')).getAttribute('aria-checked') === 'true'; me.on().click(); await until(() => me.told.at(-1).source.plays?.length === 2, 'its pictures'); await until(() => me.can(at('use')), '“Use it”');
      await press('use'); await until(() => !me.visits(), 'the companion');
      check('a new one, all of it with keys', chosen && me.plays().length === 2 && me.focus() === `own:${me.plays().at(-1).id}` && me.picks().sleep === me.plays().at(-1).id, { on: me.focus() });
      const unnamed = me.all('button, input').filter(el => el.getBoundingClientRect().width && !(el.getAttribute('aria-label') || el.title || el.textContent.trim() || el.closest('label')?.textContent.trim()));
      check('every button has a name', !unnamed.length, { unnamed: unnamed.map(el => el.outerHTML.slice(0, 80)) });
      me.close();
    },

    async ownSizes() {
      const bad = [], legs = figure(); let source = given(legs, animated(legs, 'walk', 1, { name: 'March' })); source = setKind(source, 'floats');
      for (const [n, name] of [[2, 'Snore'], [3, 'A nap that has quite a long name']]) source = given(source, animated(source, 'sleep', n, { name }));
      const all = [...SIZES, [760, 520], [360, 700]], small = all.filter(([wide]) => wide < 1000), wider = new CSSStyleSheet();
      wider.replaceSync(WIDER);
      for (const [theme, dir, sizes, letters] of [['light', 'ltr', all], ['dark', 'rtl', all], ['light', 'ltr', small, 'wide letters']]) for (const size of sizes) {
        document.adoptedStyleSheets = [...document.adoptedStyleSheets.filter(sheet => sheet !== wider), ...(letters ? [wider] : [])];
        applyTheme(place, { theme, colors: 'blue', density: 'comfortable' }); place.dir = dir;
        const name = `${size.join('x')} ${letters ?? theme}`; let me = null;
        try {
          me = open(source, { size }); await ready(me); await me.moves();
          const box = me.one('.ed-moves'), make = me.one(at('own:make')), stacked = size[0] < 700, inside = el => { const b = el.getBoundingClientRect(), room = (stacked ? me.one('.ed-body') : box).getBoundingClientRect(); return b.width > 0 && b.top >= room.top - .5 && b.bottom <= room.bottom + .5 && b.left >= room.left - .5 && b.right <= room.right + .5; };
          if (!stacked && !inside(make)) bad.push(`${name}: the way to a new one isn't seen at once`);
          await me.click(at('moment:sleep')); await until(() => me.one(own(playId(3))), 'both of theirs'); await frame();
          // (Lower than the smallest window of the app the card has room for its head and a part of that.)
          if (size[1] >= 456 || stacked) if (!inside(me.one(own(playId(2)))) || !inside(me.one(own(playId(2), 'delete')))) bad.push(`${name}: opened, the row doesn't show the first of theirs`);
          for (const el of me.all('.ed-own, .ed-make')) { const b = el.getBoundingClientRect(), all = [...el.querySelectorAll('button, .ed-tile, canvas, b, small')].filter(one => one.getBoundingClientRect().width).map(one => [one, one.getBoundingClientRect()]);
            for (const [one, c] of all) if (c.left < b.left - .5 || c.right > b.right + .5 || c.top < b.top - .5 || c.bottom > b.bottom + .5) bad.push(`${name}: ${one.dataset.focus || one.localName} is outside of ${el.className}`);
            for (const word of el.querySelectorAll('.ed-called > *')) for (const button of el.querySelectorAll('.ed-does button')) { const w = word.getBoundingClientRect(), c = button.getBoundingClientRect(); if (w.width && w.left < c.right && c.left < w.right && w.top < c.bottom - .5 && c.top < w.bottom - .5) bad.push(`${name}: words over ${button.dataset.focus}`); } }
          for (const el of me.all('.ed-owns button, .ed-make button')) {
            if (!el.getBoundingClientRect().width) continue;
            el.scrollIntoView({ block: 'nearest' });
            const b = el.getBoundingClientRect(), there = document.elementFromPoint(b.left + b.width / 2, b.top + (el.matches('.ed-tile') ? 12 : b.height / 2)), least = matchMedia('(pointer: coarse)').matches ? 40 : 32;
            if (!el.contains(there)) { const from = me.one('.ed-body'), y = one => Math.round(one.getBoundingClientRect().bottom - from.getBoundingClientRect().top); bad.push(`${name}: ${el.dataset.focus} is under ${there?.className} (it ends at ${y(el)}, the line on top at ${y(me.one('.ed-top'))}, room is kept for ${getComputedStyle(from).scrollPaddingTop})`); }
            if (b.height < least) bad.push(`${name}: ${el.dataset.focus} is ${b.height} px high`);
          }
          if (box.scrollWidth > box.clientWidth + 1) bad.push(`${name}: the card is ${box.scrollWidth - box.clientWidth} px too wide`);
          await me.click(own(playId(3), 'change')); await until(() => me.visits() && me.all('.ed-picture').length, 'its pictures'); await frame(); bad.push(...look(me, { size, name: `${name}, the animation`, row: '.ed-pictures' }));
          await me.back(); if (!inside(me.one(own(playId(3))))) bad.push(`${name}: back, the one that was changed isn't seen`);
        } catch (e) { bad.push(`${name}: ${e.message}`); } finally { me?.close(); }
      }
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== wider);
      applyTheme(place, { theme: 'light', colors: 'blue', density: 'comfortable' }); place.dir = 'ltr';
      check('their animations: in every size the way to one and the first of the open row are seen, nothing is cut off or covered', !bad.length, { n: bad.length, bad: Object.entries(Object.groupBy([...new Set(bad)], one => one.replace(/^.*?: /, '').replace(/-?\d+/g, '#'))).map(([, all]) => `${all.length} times, ${all[0]}`).slice(0, 25) });
    },

    async ownCarry() {
      const plain = { does() {} }, start = figure(); start.front.eyes = { how: 'painted', boxes: [[5, 5, 5, 6], [10, 5, 10, 6]] };
      let two = start; for (const [n, as] of [[1, 'sleep'], [2, 'idle']]) two = given(two, animated(two, as, n, plain));
      const NOSE = [[7, 7]], CHEEK = [[5, 8]], offer = '.ed-preview .ed-carry button', see = at('carry:see'), ORANGE = '#f58f3c', OFFER = 'Your 2 animations don’t have your changes yet.', DONE = 'Your 2 animations have your changes now.';
      const says = me => (me.one('.ed-preview .ed-words').hidden ? '' : me.one('.ed-preview .ed-carries, .ed-preview .ed-carried')?.textContent ?? me.one('.ed-preview .ed-words').textContent), offered = me => until(() => me.one(offer), 'the offer');
      // Where what is under a pointer stands: the tabs with what is in them, the grid, and the buttons over it.
      const spots = me => ['.ed-tabbed', '.ed-paper', '.ed-stage-place', '.ed-top', at('use')].map(what => { const { left, top, width, height } = me.one(what).getBoundingClientRect(), box = place.getBoundingClientRect(); return [left - box.left, top - box.top, width, height].map(Math.round).join(' '); }).join(', ');
      const all = (me, hex) => [0, 1].every(n => { const { source } = me.now(); return source.plays[n].pictures.every(({ art }) => [...art.join('')].some(ch => source.colors[ch]?.slice(0, 7).toLowerCase() === hex)); });

      // With the mouse.
      const me = open(two, { size: [1280, 800], used: two }); await ready(me); await pause(300);
      check('nothing is said about its animations as long as they have everything', !says(me) && !me.one(offer) && !me.told.length, { says: says(me) });
      await me.color(RED); const at1 = spots(me); me.send('pointerdown', NOSE[0]); me.send('pointerup', NOSE[0]); me.send('pointerdown', CHEEK[0]); await pause(700);
      check('while somebody holds a pointer on the grid nothing comes', !me.one(offer)); me.send('pointerup', CHEEK[0]);
      await offered(me); const told = me.told.length;
      check('a stroke later it says that they don’t have it, and one button puts it in', says(me) === OFFER && me.one(`${offer} .ed-full`).textContent === 'Change them, too' && !has(me, 0, RED) && told === 2, { says: says(me), told });
      check('nothing moved when that came', spots(me) === at1, { before: at1, now: spots(me) });
      await me.click(offer);
      check('pressed, every picture of both has it, in one step, and it says so', me.told.length === told + 1 && all(me, RED) && says(me) === DONE && me.focus() === 'carry:see', { told: me.told.length - told, says: says(me), on: me.focus() });
      check('nothing moved then either', spots(me) === at1, { before: at1, now: spots(me) });
      await me.click(see);
      check('“See them”: the tab “Animations”, the row of the first one open, the keyboard on it', me.focus() === `own:${playId(1)}` && me.one(at('moment:sleep')).getAttribute('aria-expanded') === 'true' && !me.one('.ed-moves').hidden && !me.one(see) && says(me) === DONE, { on: me.focus(), says: says(me) });
      check('and the preview still plays', await until(() => me.can(at('use')), 'the preview'));
      await me.key('z', undo); const back = [has(me, 0, RED), says(me)]; await me.key('z', redo);
      check('Undo takes all of it back and offers it again, Redo brings it', !back[0] && back[1] === OFFER && all(me, RED) && says(me) === DONE, { back, says: says(me) });
      await me.color(ORANGE); await me.stroke([[7, 8]]); await offered(me);
      check('colored on, it is offered again', says(me) === OFFER && !has(me, 1, ORANGE));
      await until(() => me.can(at('use')), '“Use it”'); await me.click(at('use')); await until(() => me.done.length, 'the companion');
      check('“Use it” asks nothing: the companion has it, its animations don’t', me.done.length === 1 && !has(me, 0, ORANGE) && me.done[0].source.plays.length === 2, { done: me.done.length });
      me.close();
      const none = open(start, { size: [1280, 800] }); await ready(none); await none.color(RED); await none.stroke(NOSE); await pause(500);
      check('for a companion without animations there is no such line and no place for one', !none.one(offer) && none.one('.ed-preview .ed-words').getBoundingClientRect().height === 0); none.close();

      // With the keyboard alone.
      const keys = open(two, { size: [1280, 800], used: two }); await ready(keys); await keys.color(RED); keys.paper().focus();
      const colorAt = async (c, r) => { for (let i = 0; i < 48; i++) { await keys.key('ArrowLeft'); await keys.key('ArrowUp'); } for (let i = 0; i < c; i++) await keys.key('ArrowRight'); for (let i = 0; i < r; i++) await keys.key('ArrowDown'); await keys.key(' '); };
      await colorAt(7, 7); await offered(keys);
      const button = keys.one(offer); check('the Tab key gets to the button', button.tabIndex >= 0 && !button.hasAttribute('aria-disabled')); button.focus(); button.click(); await frame();
      check('pressed with a key the keyboard is on “See them”', keys.focus() === 'carry:see' && all(keys, RED), { on: keys.focus() });
      keys.on().click(); await frame(); check('and from there on the first of them', keys.focus() === `own:${playId(1)}`, { on: keys.focus() });
      await keys.key('z', undo); await offered(keys); keys.one(offer).focus(); keys.one(offer).click(); await frame();
      check('with that row open there is nothing to go to: the keyboard is on the grid', !keys.one(see) && keys.on() === keys.paper(), { on: keys.focus() }); keys.close();

      // In every size, light and dark, left to right and the other way, and with wide letters: nothing moves, and nothing is cut off.
      const bad = [], sizes = [...SIZES, [760, 520], [390, 760], [360, 700]], wider = new CSSStyleSheet(); wider.replaceSync(WIDER);
      let part = start; for (const [n, as] of [[1, 'sleep'], [2, 'idle'], [3, 'idle']]) part = given(part, animated(part, as, n, plain));
      for (const [theme, dir, letters] of [['light', 'ltr'], ['dark', 'rtl'], ['light', 'ltr', 'wide letters']]) for (const size of sizes) {
        document.adoptedStyleSheets = [...document.adoptedStyleSheets.filter(sheet => sheet !== wider), ...(letters ? [wider] : [])];
        applyTheme(place, { theme, colors: 'blue', density: 'comfortable' }); place.dir = dir;
        const name = `${size.join('x')} ${letters ?? theme}`, small = size[0] < 700; let me = null;
        try {
          me = open(part, { size, used: part }); await ready(me); await me.color(RED);
          const seen = el => { const b = el?.getBoundingClientRect(); return !!b?.width && getComputedStyle(el).clipPath !== 'inset(50%)'; }, first = spots(me), words = () => me.one('.ed-preview .ed-words').getBoundingClientRect();
          const looks = when => {
            if (spots(me) !== first) bad.push(`${name}: ${when} something moved: ${first} -> ${spots(me)}`);
            for (const el of me.all('.ed-preview .ed-words, .ed-preview .ed-words *')) if (seen(el) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth) bad.push(`${name}: ${when} ${el.className} is cut off`);
            if (small && words().height > 46) bad.push(`${name}: ${when} the line is ${words().height} px high`);
            const line = words(), room = me.one('.ed-preview').getBoundingClientRect(), tabs = me.one('.ed-tabbed').getBoundingClientRect(), all = place.getBoundingClientRect();
            if (line.width && (line.left < room.left - .5 || line.right > room.right + .5 || line.bottom > room.bottom + .5)) bad.push(`${name}: ${when} the line is outside of its card`);
            if (!small && size[1] >= 456 && (tabs.bottom > all.bottom || tabs.height < 130)) bad.push(`${name}: ${when} the card under it has ${Math.round(tabs.height)} px and ends ${Math.round(all.bottom - tabs.bottom)} px over the edge`);
            for (const el of me.all('.ed-preview .ed-words button')) {
              const b = el.getBoundingClientRect(), there = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), least = matchMedia('(pointer: coarse)').matches ? 40 : 32;
              if (b.width && (b.height < least || (size[1] >= 456 && !el.contains(there)))) bad.push(`${name}: ${when} ${el.dataset.focus} is ${b.height} px high, and on top there is ${there?.className}`);
            }
          };
          // (The longest there can be: with twelve of them.)
          const longest = (what, text) => { const el = me.one(what), was = [...el.childNodes]; el.textContent = text; looks(`${what} as long as it can be`); el.replaceChildren(...was); };
          await me.stroke(NOSE); await offered(me); looks('offered'); if (!small) longest('.ed-carries', '11 of your 12 animations don’t have your changes yet.'); else if (!letters) longest(`${offer} .ed-brief`, 'Change one of your 12 animations, too');
          if (seen(me.one('.ed-carries')) === small || seen(me.one(`${offer} .ed-brief`)) !== small) bad.push(`${name}: ${small ? 'the sentence is there beside the button' : 'the sentence is missing'}`);
          me.one(offer).click(); await frame(); looks('pressed'); if (!small || !letters) longest('.ed-carried', `11 of your 12 animations have your changes now.${small ? '' : ' 24 pictures didn’t get all of it.'}`);
          if (!seen(me.one('.ed-carried')) || seen(me.one(see)) === small) bad.push(`${name}: pressed, ${small ? '“See them” lies over the preview' : 'there is no “See them”'}`);
          if (small && me.on() !== me.paper()) bad.push(`${name}: pressed, the keyboard is on ${me.focus()}`);
          await me.key('z', undo); await me.key('z', undo); await until(() => !me.one(offer), 'nothing to say'); looks('undone');
        } catch (e) { bad.push(`${name}: ${e.message}`); } finally { me?.close(); }
      }
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== wider); applyTheme(place, { theme: 'light', colors: 'blue', density: 'comfortable' }); place.dir = 'ltr';
      check('in every size the line comes and goes without moving anything, all of it can be read, and where the preview is small it is one row', !bad.length, { n: bad.length, bad: Object.entries(Object.groupBy([...new Set(bad)], one => one.replace(/^.*?: /, '').replace(/-?\d+/g, '#'))).map(([, all]) => `${all.length} times, ${all[0]}`).slice(0, 12) });
    },

    async ownClose() {
      let source = figure(); source = given(source, animated(source, 'sleep', 1)); const id = playId(1);
      // As it was: the tool, the color, the view, what is selected, where it was scrolled to.
      const me = open(source, { size: [760, 520] }); await ready(me); await me.color(RED); await me.key('e'); await me.moves();
      await me.click(at('moment:sleep')); await until(() => me.all('.ed-tiles canvas.ed-drawn').length > 2, 'the pictures');
      const box = me.one('.ed-moves'); me.one(own(id)).scrollIntoView({ block: 'start' }); box.scrollTop -= 7; const how = () => JSON.stringify({ tool: me.all('.ed-tool[aria-pressed="true"]').map(el => el.dataset.focus), color: me.all('.ed-palette .on').map(el => el.dataset.color), scrolled: Math.round(box.scrollTop), open: me.all('.ed-moves [aria-expanded="true"]').map(el => el.dataset.focus), tiles: me.all('.ed-tiles .ed-tile').length }), was = how();
      me.one(own(id, 'change')).click(); await until(() => me.visits() && me.all('.ed-picture').length, 'its pictures');
      const hers = me.all('iframe').at(-1).contentWindow; let looks = 0; const again = hers.requestAnimationFrame.bind(hers); hers.requestAnimationFrame = does => { looks++; return again(does); }; await pause(700); const meanwhile = looks, workers = running.workers.size;
      check('while it’s hidden the companion’s preview rests', meanwhile <= 2, { frames: meanwhile, workers });
      await me.key('Escape'); await until(() => !me.visits(), 'the companion'); await frame(); looks = 0; await pause(500);
      check('back, everything is as it was, and the preview moves again', how() === was && box.scrollTop > 0 && looks > 5 && me.focus() === `own:${id}`, { was, now: how(), frames: looks });
      me.close();

      const first = open(source); await ready(first); first.close(); await pause(500);
      const count = () => ({ timers: running.timers.size, listeners: running.listeners, sizes: running.sizes, elements: document.querySelectorAll('*').length, sheets: document.adoptedStyleSheets.length }), before = JSON.stringify(count());
      // The host may close all of it while it's told something (the head of editor.js): the last step too, once the companion is back.
      const wrong = [], heard = e => wrong.push(e.message); window.addEventListener('error', heard);
      for (const way of ['use', 'back']) {
        const one = open(source, { host() { if (one.top() && !one.visits()) one.close(); } }); await ready(one); await one.moves(); await one.click(at('own:make')); await one.begins();
        if (way === 'use') await until(() => one.can(at('use')), '“Use it”');
        one.one(at(way)).click(); await one.editor.using()?.catch(error => wrong.push(`it was refused: ${error.message}`)); await frame();
        if (place.childElementCount || one.told.at(-1).source.plays.length !== 2) wrong.push(`${way}: ${place.childElementCount} left, ${one.told.at(-1).source.plays.length} animations`);
      }
      window.removeEventListener('error', heard);
      check('a host closes it while it’s told the last step, of “Use it” and of Back: it has the animation, and nothing goes wrong', !wrong.length, { wrong });
      for (let i = 0; i < 3; i++) { const one = open(source); await ready(one); await one.moves(); await one.click(at('own:make')); if (i) await one.begins(); if (i > 1) await one.back(); one.close(); }
      await pause(800);
      check('closed with the screen of an animation open or not, nothing is left', JSON.stringify(count()) === before && !place.childElementCount, { before, after: JSON.stringify(count()) });
    },
  };
}
