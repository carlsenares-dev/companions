// The checks of how a companion does by itself what somebody makes an animation of (maker/editor/itself.js), in the editor of an animation, run
// by editor.js in its page:
//   itself        opened, looked through, played and closed, on the page it begins on and beside the paper, with the mouse and with the
//                 keyboard, in both sizes: nothing in the editor moves out of its place, nothing is kept, and what was there goes on
//   itselfCold    the very first click, when the picture has yet to come: another one meanwhile, and the editor closed meanwhile
//   itselfColors  somebody colors while it plays, and the preview has that afterwards
//   itselfSizes   every size of the window, light and dark, small ones with wider letters: nothing cut off, nothing covered
// The picture is the real one, with its frame. What the menu gives the editor for it is in page-itself.js, and what a late answer or one of
// each refusal does in tools/play-itself.test.mjs. open: play-editor.js's, with a companion's editor.
import { createScene } from '/maker/scene-link.js';
import { wear } from '/ui/menu/css/look.js';
import { SIZES, WIDER, look } from './look.js';

const RED = '#e5484d', THRUST = 'itself:attack.hoplite.thrust:attack.hoplite.thrust', BASH = 'itself:attack.hoplite.shieldbash:attack.hoplite.shieldbash';
const row = (key, label) => ({ id: key, key, label });
// Some of Ares' moves, as its tab has them.
const ARES = [
  { key: 'walk', title: 'Movement', moments: ['walk', 'fly', 'hop'], rows: [row('near', 'Marches')] },
  { key: 'sleep', title: 'Sleep', moments: ['sleep'], rows: [row('nap', 'Sleeps leaning on its spear')] },
  { key: 'travel', title: 'Travel', moments: ['travel'], rows: [row('chariot', 'Rides its chariot'), row('warleap', 'War leap')] },
  { key: 'free', title: 'Free time', moments: ['idle', 'pointer'], rows: [row('whet', 'Sharpens its spear'), row('polish', 'Polishes its shield'), row('vulture', 'Vulture visits'), row('lounge', 'Lounges'), row('chair', 'Sits in a deck chair')] },
  { key: 'attacks', title: 'Attacks', moments: ['fight', 'attack', 'win', 'lose'], rows: [row('attack.hoplite.thrust', 'Spear thrust'), row('attack.hoplite.shieldbash', 'Shield bash'), row('attack.hoplite.spearthrow', 'Spear throw')] },
];

export function itselfParts({ open: openAny, check, until, frame, pause, place }) {
  // An editor for a companion that brings its moves along. scenes: what every picture was asked to play, and how that ended.
  async function open(design, { groups = ARES, scene = createScene, ...more } = {}) {
    const scenes = [], settings = {};
    const me = await openAny(design, { ...more, itself: { id: design.id, isReady: () => true, ready: async () => {}, moves: () => groups, wants: () => ({ scene: 'close', hidden: false, cast: [{ id: design.id, design, settings }] }),
      scene(where, options) {
        const made = scene(where, options), play = made.play, plays = [];
        scenes.push(plays);
        made.play = async (id, key, how) => { const one = { key, end: null }; plays.push(one); const got = await play(id, key, how); one.end = got.played || got.reason; return got; };
        return made;
      } } });
    const inFrame = () => {
      const page = me.one('.ed-itself iframe')?.contentDocument;
      if (page?.querySelector('canvas') && !page.querySelector('[src*="see-cast"]')) page.head.append(Object.assign(page.createElement('script'), { type: 'module', src: '/tools/webkit/see-cast.js' }));
      return page?.defaultView?.cast?.find(one => one.design.id === design.id);
    };
    const box = what => { const b = me.one(what).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round).join(); };
    return Object.assign(me, {
      scenes, inFrame, named: name => me.one(`[data-focus="${name}"]`), focus: () => me.on()?.dataset?.focus ?? me.on()?.className ?? '',
      // The mouse clicks where a button is. The keyboard is on it and presses Enter, which is a click as well.
      async does(name, keys) { const el = me.named(name); if (!keys) { await me.click(el); return; } el.focus(); if (me.on() !== el) throw new Error(`the keyboard can’t get onto ${name}`); el.click(); await frame(); },
      seen: () => (!me.one('.ed-itself') ? 'none' : me.one('.ed-itself-list').inert ? 'move' : 'list'), tiles: () => me.all('.ed-itself .ed-tile').map(el => el.dataset.focus.split(':')[2]),
      places: () => [box('.ed-paper'), box('.ed-preview'), box('.ed-play-card')].join(' | '),
      // What the Tab key can get onto in the card with the preview, but for what lies over it.
      behind: () => me.all('.ed-preview button').filter(el => !el.closest('.ed-itself, [inert]')).length,
      // Whether the list lies over the card with the preview alone or over all of that column, down to its end, with nothing under it to be reached.
      lies() {
        const its = box('.ed-itself'), isReached = me.all('.ed-play-card button').some(el => getComputedStyle(el).visibility !== 'hidden');
        return its === box('.ed-preview') && isReached ? 'card' : its === box('.ed-beside') && !isReached ? 'column' : `${its}, ${isReached}`;
      },
      // How many rows of tiles can be seen whole.
      rows() { const { top, bottom } = me.one('.ed-itself-moves').getBoundingClientRect(); return new Set(me.all('.ed-itself .ed-tile').map(el => el.getBoundingClientRect()).filter(one => one.top >= top - 1 && one.bottom <= bottom + 1).map(one => Math.round(one.top))).size; },
      plays: () => scenes.flat().map(({ key }) => key), alive: () => until(() => me.one('.ed-itself .little') && !me.one('.ed-itself .little[data-still]') && inFrame(), 20000),
      // How many of its looks were seen in that many ms.
      async looks(ms) { const all = new Set(); for (const end = performance.now() + ms; performance.now() < end; await pause(16)) { const { pose = {}, x } = inFrame() ?? {}; all.add(JSON.stringify([x, pose.variant, ...Object.values(pose).filter(one => typeof one === 'number')].map(one => (typeof one === 'number' ? Math.round(one * 10) : one)))); } return all.size; },
    });
  }
  const load = async id => (await fetch(`/companions/${id}/design.json`)).json(), kept = () => JSON.stringify(Object.entries(localStorage).sort());
  const begins = async me => { await until(() => me.one('.ed-begin')); await me.click(me.one('.ed-begin')); await until(() => !me.begins() && me.cards().length); };

  return {
    async itself() {
      const ares = await load('ares');
      for (const size of [[1040, 720], [760, 560]]) for (const keys of [false, true]) {
        const how = { size: size.join('x'), keys }, stored = kept(), me = await open(ares, { size });
        // On the page it begins on.
        await until(() => me.one('.ed-begin'));
        if (me.named('begin:more')) await me.does('begin:more', keys);
        await me.does('view:side', keys);
        const start = me.one('.ed-play-start'), had = me.all('.ed-begin').map(el => el.dataset.focus).join();
        start.scrollTop = 0; await frame();
        await me.does('begin:itself', keys);
        check('where a new one begins, the list lies in the place of that page', me.seen() === 'list' && me.one('.ed-play-start > .card').hidden && me.tiles().length === 6 && me.tiles()[0] === 'near' && !me.scenes.length && (!keys || me.focus() === 'itself:near:near'), { ...how, tiles: me.tiles(), focus: me.focus() });
        await me.does('itself:whet:whet', keys);
        check('and one of them plays there', await me.alive() && await until(() => me.plays().length === 1) && me.seen() === 'move', { ...how, plays: me.plays() });
        await me.does('itself:other', keys); await me.does('itself:all', keys);
        const edge = place.getBoundingClientRect(), page = me.one('.ed-itself-moves').getBoundingClientRect();
        check('all of them have the page there, down to the lower edge of the window', me.tiles().length === 12 && Math.abs(page.bottom - edge.bottom) < 1 && Math.abs(page.width - edge.width) < 1, { ...how, page: [page.width, page.bottom], edge: [edge.width, edge.bottom] });
        check('there is one Back, in the bar', me.all('button').filter(el => el.textContent.trim() === 'Back' && el.getClientRects().length).length === 1, how);
        await me.does('back', keys);                           // (it asks the host, and that one asks the editor: ui/visits.js)
        const own = me.outs() === 1 && me.editor.back(); await frame();
        check('Back goes to that page, with all that was chosen, and the keyboard to the way there', own && me.focus() === 'begin:itself' && me.seen() === 'none' && me.begins() && !start.querySelector('.card').hidden && !me.all('.ed-itself iframe').length && me.all('.ed-begin').map(el => el.dataset.focus).join() === had && me.named('view:side').getAttribute('aria-checked') === 'true', { ...how, had });
        await me.does('begin:itself', keys); await me.key('Escape');
        check('so does Escape, and the keyboard is where it was', me.seen() === 'none' && me.begins() && (!keys || me.focus() === 'begin:itself'), { ...how, focus: me.focus() });
        await me.click('[data-focus="view:front"]'); await me.begin('hop');
        check('the way there is under the preview', me.named('itself')?.textContent === 'How Ares does it' && await me.ready(), how);

        // Beside the paper.
        await pause(600);
        const places = me.places(), told = me.told.length, way = me.named('itself'), undo = me.named('undo').disabled;
        const still = () => me.places() === places && !me.behind();
        if (!keys) me.paper().focus();
        await me.does('itself', keys);
        check('it opens in the place of the preview: six moves, and nothing else is anywhere else', me.seen() === 'list' && me.tiles().length === 6 && me.tiles()[0] === 'whet' && still() && !me.one('.ed-itself iframe'), { ...how, was: places, is: me.places(), behind: me.behind(), tiles: me.tiles() });
        check('the keyboard goes along only when it was in there', me.focus() === (keys ? 'itself:whet:whet' : 'grid'), { ...how, focus: me.focus() });
        const fits = me.one('.ed-itself-moves'), room = fits.scrollHeight - fits.clientHeight;
        check('the six are there without scrolling', room <= 1, { ...how, room });
        await me.does('itself:all', keys);
        check('“All” has all of them in their groups, those of the moment first', me.tiles().length === 12 && me.all('.ed-itself h3').map(el => el.textContent).join() === 'Free time,Movement,Sleep,Travel,Attacks' && me.tiles()[0] === 'whet' && !me.all('[data-focus="itself:all"]').some(el => el.getBoundingClientRect().width), { ...how, tiles: me.tiles() });
        check('they have the whole column, and nothing under them moves or can be reached', me.lies() === 'column' && me.rows() > 2 && still(), { ...how, lies: me.lies(), rows: me.rows(), was: places, is: me.places(), behind: me.behind() });
        await me.click('[data-focus="color:+"]'); await frame();
        const card = me.one('.ed-itself').getBoundingClientRect(), mixes = me.one('.ed-chooser')?.getBoundingClientRect();
        check('while a color is chosen there they keep to the card', !!mixes && card.bottom <= mixes.top + 1 && getComputedStyle(me.one('.ed-chooser')).visibility === 'visible' && me.tiles().length === 12, { ...how, card: card.bottom, mixes: mixes?.top });
        await me.click('[data-focus="chooser:cancel"]'); await frame();
        check('and have the column again once it’s chosen', !me.one('.ed-chooser') && me.lies() === 'column' && still(), { ...how, lies: me.lies(), is: me.places() });
        me.named(THRUST).scrollIntoView({ block: 'nearest' }); await frame();
        const down = fits.scrollTop;
        await me.does(THRUST, keys);
        const came = await me.alive() && await until(() => me.plays().at(-1) === 'attack.hoplite.thrust');
        check('a click on one plays it there, once, and nothing else moves out of its place', came && me.all('.ed-itself iframe').length === 1 && me.one('.ed-itself-line b').textContent === 'Spear thrust' && me.lies() === 'card' && still(), { ...how, plays: me.plays(), lies: me.lies(), is: me.places() });
        check('the companion in it does something', await me.looks(1500) > 8, how);
        const film = me.one('.ed-itself iframe'), n = me.scenes.at(-1).length;
        await me.does('itself:again', keys);
        check('“Again” begins it anew', await until(() => me.scenes.at(-1).length === n + 1) && me.scenes.at(-1).at(-1).key === 'attack.hoplite.thrust' && await until(() => me.scenes.at(-1)[n - 1].end) && me.one('.ed-itself-line p').textContent === '' && (!keys || me.focus() === 'itself:again'), { ...how, plays: me.scenes.at(-1), focus: me.focus() });
        await me.does('itself:other', keys);
        check('“Another one” ends it, and the list is as it was left', me.seen() === 'list' && me.tiles().length === 12 && me.lies() === 'column' && Math.abs(fits.scrollTop - down) < 2 && await until(() => me.scenes.at(-1).at(-1).end) && (!keys || me.focus() === THRUST), { ...how, down, is: fits.scrollTop, focus: me.focus() });
        await me.does(BASH, keys);
        check('the next one plays in the same picture', await until(() => me.plays().at(-1) === 'attack.hoplite.shieldbash') && me.one('.ed-itself iframe') === film, { ...how, plays: me.plays() });
        await me.does('itself:back', keys); await frame();
        check('“Back to yours”: the preview is there again, and the picture is gone', me.seen() === 'none' && !film.isConnected && me.places() === places && me.behind() > 0 && (!keys || me.on() === way), { ...how, focus: me.focus() });
        check('and it goes on', await me.moves(2500) > 1, how);

        // Escape, from the paper and from a move.
        if (!keys) me.paper().focus();
        await me.does('itself', keys); const from = me.focus(); await me.key('Escape');
        const list = me.seen(); await me.does('itself', keys); await me.does('itself:polish:polish', keys); await me.key('Escape'); await frame();
        check('Escape closes it, and the editor is still there', list === 'none' && me.seen() === 'none' && !me.one('.ed-itself iframe') && !!me.paper() && me.outs() === 1 && me.focus() === (keys ? 'itself' : 'grid'), { ...how, from, focus: me.focus() });
        check('nothing was kept of it', me.told.length === told && kept() === stored && me.named('undo').disabled === undo, { ...how, told: me.told.length - told });
        me.close();
      }
      const without = await openAny(ares); await until(() => without.one('.ed-begin')); const none = !without.one('[data-focus="begin:itself"]'); await without.begin('hop');
      check('where nothing alive can be shown there is no such button', none && !without.one('[data-focus="itself"]')); without.close();
      const bat = await load('bat'), me = await open(bat, { as: 'idle', groups: [{ key: 'free', title: 'Free time', moments: ['idle'], rows: [row('dangle', 'Hangs upside down')] }] });
      await begins(me); await me.click(me.named('itself')); await me.click(me.named('itself:dangle:dangle'));
      check('one that needs more of a screen says so, and no picture is made for it', me.one('.ed-itself-line p').textContent === 'No preview' && !me.one('.ed-itself iframe') && !me.one('.ed-itself-instead').hidden && me.named('itself:again').getAttribute('aria-disabled') === 'true', { says: me.one('.ed-itself-line').textContent });
      me.close();
    },

    async itselfCold() {
      const ares = await load('ares'), me = await open(ares, { size: [1040, 720], as: 'attack' }); await begins(me);
      await me.click(me.named('itself')); await me.click(me.named(THRUST));
      check('the first click is answered at once', me.seen() === 'move' && me.one('.ed-itself-line b').textContent === 'Spear thrust' && !me.plays().length, { plays: me.plays() });
      await me.click(me.named('itself:other')); await me.click(me.named(BASH));
      check('of two before the companion is there only the last one plays', await me.alive() && await until(() => me.plays().length) && await pause(600) === undefined && me.plays().join() === 'attack.hoplite.shieldbash' && me.scenes.length === 1, { plays: me.plays() });
      me.close();
      await pause(300);
      const wrong = [], hear = event => wrong.push(String(event.reason ?? event.message));
      window.addEventListener('error', hear); window.addEventListener('unhandledrejection', hear);
      for (const ms of [0, 60, 250]) { const soon = await open(ares, { as: 'attack' }); await begins(soon); await soon.click(soon.named('itself')); await soon.click(soon.named(THRUST)); await pause(ms); soon.close(); }
      await pause(1500);
      window.removeEventListener('error', hear); window.removeEventListener('unhandledrejection', hear);
      check('the editor closed while the picture is on its way leaves nothing', !wrong.length && !place.childElementCount && !document.querySelector('iframe'), { wrong });
    },

    async itselfColors() {
      const ares = await load('ares');
      for (const size of [[1040, 720], [760, 560]]) {
        const how = { size: size.join('x') }, me = await open(ares, { size }); await me.begin('hop'); await me.ready();
        await me.click(me.cards()[2]); await me.color(RED);
        const { art } = me.editor.now().out.play.pictures[2], r = art.findIndex(line => /[^.]{3}/.test(line)), c = art[r].search(/[^.]{3}/), rows = me.onPaper(art), at = rows.findIndex(line => /[^.]{3}/.test(line)), square = [rows[at].search(/[^.]{3}/), at];
        me.paper().focus();
        await me.click(me.named('itself')); await me.click(me.named('itself:whet:whet')); await me.alive(); await until(() => me.plays().length);
        const plays = me.plays().length, told = me.told.length;
        await me.stroke([square]);
        check('while it plays, coloring goes on, and is kept', await until(() => me.told.length > told) && me.editor.now().out.play.pictures[2].art[r][c] !== art[r][c] && me.seen() === 'move' && me.plays().length === plays && me.on() === me.paper(), { ...how, told: me.told.length - told, seen: me.seen() });
        await me.key('z', { metaKey: true }); const undone = me.editor.now().out.play.pictures[2].art[r][c] === art[r][c]; await me.key('z', { metaKey: true, shiftKey: true });
        check('Undo and the keyboard are the editor’s all the while', undone && me.editor.now().out.play.pictures[2].art[r][c] !== art[r][c] && me.seen() === 'move', how);
        await pause(500);
        await me.key('Escape');
        const has = await until(() => me.shows(2, square) === RED), first = me.laid()?.steps.findIndex(([look]) => look === me.companion().pose.variant);
        check('and then the preview has it, and begins with that picture', has && first === 2 && await me.moves(2500) > 1, { ...how, shows: me.shows(2, square), first });
        me.close();
      }
    },

    async itselfSizes() {
      const all = [...SIZES, [360, 700]], small = all.filter(([wide]) => wide < 1000), wider = new CSSStyleSheet(), bad = [], ares = { ...await load('ares'), name: 'Frankenstein’s Monster' };
      wider.replaceSync(WIDER);
      // (How the picture itself looks isn't asked here: it's there at once, with nobody in it. The third move can't be played.)
      let n = 0;
      const scene = (_, { onState }) => ({ show(wants) { if (wants) onState({ state: 'shown' }); }, retry() {}, play: async () => (n++ % 2 ? { played: false, reason: 'partner' } : { played: true, reason: null }), halt() {}, dress() {}, points() {}, rest() {}, snow() {}, shows: () => true, destroy() {} });
      for (const [theme, dir, sizes, letters] of [['light', 'ltr', all], ['dark', 'rtl', all], ['light', 'ltr', small, 'wide letters']]) for (const size of sizes) {
        document.adoptedStyleSheets = [...document.adoptedStyleSheets.filter(sheet => sheet !== wider), ...(letters ? [wider] : [])];
        wear(place, { theme, color: 'sky', density: 'comfortable' }); place.dir = dir;
        const name = `${size.join('x')} ${letters ?? theme}`;
        let me = null; n = 0;
        try {
          me = await open(ares, { size, scene });
          const seeing = when => bad.push(...look(me, { size, name: `${name} ${when}`, row: '.ed-pictures' }));
          await until(() => me.one('.ed-begin')); seeing('beginning');
          for (const where of ['begin:itself', 'itself']) {
            if (where === 'itself') { await me.begin('hop'); await frame(); seeing('the way there'); }
            const before = where === 'itself' && size[0] >= 700 ? me.places() : null, is = what => { seeing(`${where}, ${what}`); if (before && me.places() !== before) bad.push(`${name} ${where}, ${what}: something else moved`); };
            await me.click(me.named(where)); await frame(); is('six');
            await me.click(me.named('itself:all')); await frame(); is('all');
            await me.click(me.all('.ed-itself .ed-tile')[1]); await pause(20); await frame(); is('a move');
            await me.click(me.named('itself:again')); await pause(20); await frame(); is('one that needs somebody else');
            if (me.one('.ed-itself-instead').hidden || !me.one('.ed-itself-line p').textContent) bad.push(`${name} ${where}: it doesn’t say why`);
            if (where === 'itself') await me.click(me.named('itself:back')); else me.editor.back();
            await frame();
          }
        } catch (e) { bad.push(`${name}: ${e.message}`); } finally { me?.close(); }
      }
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== wider);
      wear(place, { theme: 'light', color: 'sky', density: 'comfortable' }); place.dir = 'ltr';
      check('how a companion does it by itself: in every size nothing is cut off or covered', !bad.length, { n: bad.length, bad: Object.entries(Object.groupBy([...new Set(bad)], one => one.replace(/^.*?: /, '').replace(/-?\d+/g, '#'))).map(([, same]) => `${same.length} times, ${same[0]}${same.length > 1 ? `; also ${same.slice(1).map(one => one.split(': ')[0]).join(' | ')}` : ''}`).slice(0, 25) });
    },
  };
}
