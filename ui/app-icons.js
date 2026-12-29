// "From an app": somebody picks one of the apps on this computer, sees up to three companions made of its icon, all moving, and
// uses one or changes it in the editor. A page of the menu (menu/menu.js), in two steps: the list of apps (app-list.js), and the app
// that was picked. The host brings this file beside what makes the companions (maker/app-icon/reader.js), so a menu without apps
// loads neither: nothing else in ui/ imports it, and it imports nothing from maker/.
//
// The elements of the page are made once for each time it's opened, and the panel leaves them where they are when it draws:
// making some hundred tiles anew would be slow, and would take the field from under whoever types in it.
//
// Answers come late, or never. What the list asks for counts until the page is left; what is asked for one app counts until
// another one is picked, or none (`one` below). A "Use it" that was pressed goes on whatever happens to the page (addMade in made.js).
// The names, ids and icons of the apps are nowhere but in this page, and gone with it.
//
// Known limits, all seen at once and over with the next click: a window that is closed while a dropped app is still looked up (over
// 0.7 s) stays open once and speaks of changes that aren't saved; "make a skin" pressed meanwhile is forgotten when the app's page
// comes; an icon that couldn't be read once says "No icon" until the page is opened again.
import { language } from '../engine/i18n.js';
import { t } from './strings.js';
import { h } from './dom.js';
import { createAppList, drawn, letterOf } from './app-list.js';
import { whenLost } from './lost.js';
import { movingPictures } from './moving.js';

const LARGE = 256;                             // pixels a side of the icon that companions are made of
const PICTURE_WAITS = 10000;                   // ms for it to come (the reader has a limit of its own)
const QUICK = 150;                             // ms: what is there sooner needs no word that it's coming
const SETTLES = 400;                           // ms after a step came in which no click with the mouse counts: a double click's second one would press what came
const LEAST = 64, MOST = 148, AROUND = 20, GAP = 10;   // css pixels: a companion's place, what is around it, and between two (menu/css/make.js)

// ctx: { apps (menu/menu.js), read(picture, { name, category }, answer) → { close() } (maker/app-icon/reader.js), made, main: the element that
//   scrolls the page, say(text) for screen readers, redraw(), focus(…keys) and goTo(key) as in made.js, back() to "Make your own",
//   addMade({ design, source, name }, isHere) (made.js), change({ source, name }) opens the editor with it, usePicture(file) with a
//   picture somebody has; both null: there is no editor }.
export function createIconsMenu(ctx) {
  let at = null;                               // the page, while it's open: { list, elements, picked (the one app, or null), isFromList (whether it was picked there), since, top, isDrawn, code }

  function begin() {
    const place = h('section', { class: 'card app-one', hidden: true });
    at = { list: null, place, picked: null, isFromList: false, since: 0, top: 0, isDrawn: false, code: language() };
    at.list = createAppList({ apps: ctx.apps, main: ctx.main, say: ctx.say, goTo: ctx.goTo, usePicture: ctx.usePicture, back: () => ctx.back(), pick, isSeen: () => !!at && !at.picked });
    at.elements = [at.list.el, place];
    for (const el of at.elements) {
      el.addEventListener('click', e => { if (e.detail && Date.now() - at.since < SETTLES) { e.preventDefault(); e.stopPropagation(); } }, true);
      el.addEventListener('keydown', keys);
    }
  }
  // (A key that is held presses nothing again: Enter on a tile would go on to "Use it", and Escape past the list.)
  function keys(e) {
    if (e.isComposing) return;
    if (e.key === 'Enter' && e.repeat) e.preventDefault();
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat && !back()) ctx.back();
  }
  // What is seen now: the list, or the app that was picked. (It changes when the panel draws, which looks first where the keyboard is.)
  function step(picked) {
    at.picked?.stop();
    at.picked = picked;
    at.since = Date.now();
    ctx.redraw();
  }
  function pick(app) {
    at.isFromList = !at.picked && at.isDrawn;
    if (at.isFromList) at.top = ctx.main.scrollTop;
    step(createPicked(ctx, app, { toList, hasNone: () => at.list.hasNone(app.id) }));
    ctx.goTo('apps:use');
  }
  function toList() {
    const { id } = at.picked.app;
    step(null);
    ctx.focus(...at.list.keysOf(id));
  }
  // From the app that was picked to the list it was picked in. false: there is no such step, so the page is left.
  function back() {
    if (!at?.picked || !at.isFromList) return false;
    toList();
    return true;
  }

  return {
    // app: one that is picked already (it was dropped on the menu).
    open(app = null) {
      const isNew = !at;
      if (isNew) begin();
      if (app) pick(app);
      else if (at.picked) toList();
      else if (isNew) { step(null); ctx.goTo('apps:find'); }
    },
    page() {
      const code = language();
      if (at.code !== code) { at.code = code; at.list.write(); at.picked?.write(); }
      const { picked } = at, el = picked?.el ?? null;
      at.list.el.hidden = !!picked;
      at.place.hidden = !picked;
      if (at.place.firstChild !== el) at.place.replaceChildren(...el ? [el] : []);
      at.isDrawn = true;
      return at.elements;
    },
    back,
    get step() { return at?.picked ? 'one' : 'list'; },
    get top() { return at && !at.picked ? at.top : 0; },   // where the page is scrolled to when this step comes
    rest(on) { at?.picked?.rest(on); },        // nobody can see it now: nothing moves
    // Another page is open now.
    left() {
      at?.picked?.stop();
      at?.list.stop();
      at = null;
    },
  };
}

// The words for what didn't work: the codes of marked.js and reader.js in maker/app-icon/, and "no-icon". Any other is "failed".
const WHY = { 'no-icon': 'apps.no.icon', broken: 'apps.no.icon', empty: 'apps.no.empty', failed: 'apps.no.empty', slow: 'apps.no.slow' };

// One app and what is made of its icon. { app, el, write(), rest(on), stop() }
function createPicked(ctx, app, { toList, hasNone }) {
  let state = 'making', isSlow = false;        // making, there, or a code of WHY
  let characters = [], chosen = 0, moving = null, ways = [];
  let isUsing = false, no = null;              // no: why "Use it" didn't work
  let one = {}, reading = null, rests = false; // one: this try, null: over
  let word = 0, limit = 0;                     // timers: until it's said that it takes a moment, and until the icon is given up

  // (Three beside one another, on a phone too. 80: what the page and the card leave free at their sides.)
  const size = Math.max(LEAST, Math.min(MOST, Math.floor((ctx.main.clientWidth - 80 - 2 * GAP) / 3) - AROUND));
  const button = (key, does, cls = '') => h('button', { type: 'button', class: `btn${cls}`, 'data-focus': `apps:${key}`, onclick: does });
  const its = h('span', { class: 'app-icon' }), line = h('p', { class: 'app-line' }), three = h('div', { class: 'app-ways' }), stays = h('p', { class: 'app-no', hidden: true });
  const useIt = button('use', use, ' primary'), change = ctx.change && button('change', () => { if (canUse()) ctx.change({ source: characters[chosen].source, name: ctx.made.freeName(app.name) }); });
  const again = button('retry', () => { make(); ctx.goTo('apps:use'); }, ' primary'), other = button('other', toList);
  const el = h('div', { class: 'app-in' }, h('div', { class: 'app-head' }, its, h('div', {}, h('h1', { dir: 'auto' }, app.name), line)), three, stays, h('div', { class: 'app-does' }, useIt, change, again, other));
  three.addEventListener('keydown', arrows);

  const canUse = () => state === 'there' && !isUsing;
  const isStuck = () => state !== 'making' && state !== 'there';
  const off = (node, on) => { if (on) node.setAttribute('aria-disabled', 'true'); else node.removeAttribute('aria-disabled'); };
  function write() {
    const all = characters.length;
    line.textContent = state === 'there' ? t(all > 1 ? 'apps.whichOne' : 'apps.onlyOne') : isStuck() ? t(WHY[state], { name: app.name }) : isSlow ? t('apps.making') : '';
    useIt.textContent = t('apps.use');
    useIt.hidden = isStuck();
    off(useIt, !canUse());
    if (isUsing || state === 'making') useIt.setAttribute('aria-busy', 'true'); else useIt.removeAttribute('aria-busy');
    if (change) { change.textContent = t('apps.change'); change.hidden = isStuck(); off(change, !canUse()); }
    again.textContent = t('tryAgain');
    again.hidden = state !== 'slow';
    other.textContent = t('apps.other');
    other.className = `btn${isStuck() && state !== 'slow' ? ' primary' : ''}`;
    three.hidden = isStuck();
    if (state === 'there') three.setAttribute('aria-label', line.textContent);
    ways.forEach((way, i) => {
      way.setAttribute('aria-label', t('apps.nth', { n: i + 1, all }));
      way.setAttribute('aria-checked', String(i === chosen));
      way.tabIndex = i === chosen ? 0 : -1;
      off(way, isUsing);
    });
    stays.hidden = !no;
    stays.textContent = no ?? '';
  }

  // ---------- from its icon to the companions ----------
  function make() {
    end();
    const mine = one = {}, isNow = () => one === mine;
    [state, isSlow, no] = ['making', false, null];
    for (const name of ['role', 'aria-label']) three.removeAttribute(name);
    three.replaceChildren(...[0, 1, 2].map(() => h('span', { class: 'app-way', style: { width: `${size + AROUND}px`, height: `${size + AROUND}px` } })));
    write();
    word = setTimeout(() => { isSlow = true; write(); ctx.say(line.textContent); }, QUICK);
    limit = setTimeout(() => stuck('slow'), PICTURE_WAITS);
    (async () => ctx.apps.picture(app.id, LARGE))().then(picture => {
      if (!isNow()) return;
      clearTimeout(limit);
      its.replaceChildren(drawn(picture));
      reading = ctx.read(picture, { name: app.name, category: app.category }, answer => { if (isNow()) came(answer); });
    }, () => { if (isNow()) { hasNone(); stuck('no-icon'); } }).catch(error => { console.error(error); if (isNow()) stuck('failed'); });
  }
  function came(answer) {
    if (!answer?.characters?.length) { stuck(Object.hasOwn(WHY, answer?.problem) ? answer.problem : 'failed'); return; }
    clearTimeout(word);
    [state, chosen, characters] = ['there', 0, answer.characters];
    const canvases = characters.map(() => h('canvas', { width: size, height: size, 'aria-hidden': 'true' }));
    ways = canvases.map((canvas, i) => h('button', { type: 'button', role: 'radio', class: 'app-way', 'data-focus': `apps:way:${i}`, onclick: () => choose(i),
      onpointerenter: () => moving?.point(i), onpointerleave: () => moving?.point(null), onfocus: () => moving?.point(i), onblur: () => moving?.point(null) }, canvas));
    three.setAttribute('role', 'radiogroup');
    three.replaceChildren(...ways);
    write();
    moving = movingPictures(characters.map(({ design }, i) => ({ canvas: canvases[i], design })));
    moving.rest(rests);
    ctx.say(t('apps.came', { n: characters.length }));
  }
  // Nothing comes of it, or not now: what was asked for doesn't count any more.
  function stuck(why) {
    const had = el.contains(el.getRootNode().activeElement);
    end();
    state = why;
    if (!its.firstChild) its.replaceChildren(letterOf(app.name));
    write();
    ctx.say(line.textContent);
    if (had) ctx.goTo(why === 'slow' ? 'apps:retry' : 'apps:other');   // (a button that is hidden has lost the focus by the time the panel draws)
  }
  function end() {
    one = null;
    clearTimeout(word);
    clearTimeout(limit);
    reading?.close();
    moving?.stop();
    [reading, moving, ways, characters] = [null, null, [], []];
  }

  // ---------- one of them ----------
  function choose(i) {
    if (isUsing) return;
    chosen = i;
    write();
  }
  function arrows(e) {
    const from = ways.indexOf(e.target.closest('[role="radio"]')), isRight = getComputedStyle(three).direction !== 'rtl';
    const by = { ArrowDown: 1, ArrowUp: -1, ArrowRight: isRight ? 1 : -1, ArrowLeft: isRight ? -1 : 1 }[e.key];
    if (from < 0 || !by || isUsing || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const to = (from + by + ways.length) % ways.length;
    choose(to);
    ways[to].focus();
  }
  async function use() {
    if (!canUse()) return;
    const mine = one, { design, source } = characters[chosen];
    [isUsing, no] = [true, null];
    write();
    const { refused } = await ctx.addMade({ design, source, name: ctx.made.freeName(app.name) }, () => one === mine);
    if (one !== mine) return;                  // (its page is open now, or somebody went elsewhere)
    isUsing = false;
    if (refused) { no = refused.text; ctx.say(no); }
    write();
  }

  const unheard = whenLost(() => { const mine = one; if (its.firstChild?.getContext) ctx.apps.picture(app.id, LARGE).then(picture => { if (mine && one === mine) its.replaceChildren(drawn(picture)); }, () => {}); });
  make();
  return { app, el, write, rest(on) { rests = on; moving?.rest(on); }, stop() { end(); unheard(); } };
}
