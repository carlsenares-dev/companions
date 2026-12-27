// The apps on this computer as tiles, for somebody to pick one (app-icons.js): a search field, and every app with its small
// icon. The elements are made once and stay the same: a search only hides tiles.
//
// An icon is asked for when its tile comes near what can be seen, a few at a time. It lives on its canvas and nowhere else.
import { t } from './strings.js';
import { h, icon, nextIn } from './dom.js';
import { whenLost } from './lost.js';
import { isIn } from './search.js';

const SHOWN = 36, LARGEST = 256;               // an icon's side: css pixels here; the most pixels there are to ask for
const AT_ONCE = 4, AHEAD = 200;                // icons on their way at once; how near its tile has to be, in css pixels
const LIST_WAITS = 15000, ICON_WAITS = 5000;   // ms: until the list is given up; until the next icon gets the turn of one that doesn't come
const QUICK = 150, TYPING = 600;               // ms: what is there sooner needs no word that it's coming; without a key for this long nobody types

// In the place of an icon that can't be had: the first letter of the app's name.
export const letterOf = name => h('span', { class: 'app-letter', 'aria-hidden': 'true' }, [...name.trim()][0]?.toUpperCase() || '?');
// An icon on a canvas of its own, { width, height, data } as the host gives it. How large it stands there is the styles' (menu/css/make.js).
export function drawn({ width, height, data }) {
  const canvas = h('canvas', { width, height, 'aria-hidden': 'true' });
  canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  return canvas;
}

// ctx: { apps: the host's (menu/menu.js), main: the element that scrolls the page, pick(app), back(), say(text) for screen readers,
//   goTo(key) as in made.js, isSeen(): whether the list is what is seen now, usePicture(file) begins with a picture somebody has, or
//   null: there is no way to }.
export function createAppList(ctx) {
  const { apps, main, say } = ctx;
  let state = 'looking', isSlow = false;       // looking, there, failed (also when the list is empty: a computer without any app is one that couldn't tell)
  let tiles = [];                              // { app, tile, button, place, words, hasIcon: null until it's known }
  let found = 0, asked = null, stop = null;    // how many the search leaves; the one a click had to say something about; the one the Tab key lands on
  let tries = 0, over = false, typing = 0;

  const back = h('span'), title = h('h1'), about = h('p', { class: 'hint' }), why = h('p', { class: 'app-why', hidden: true });
  const find = h('input', { type: 'search', 'data-focus': 'apps:find', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', oninput: search });
  const says = h('p'), again = h('button', { type: 'button', class: 'btn', 'data-focus': 'apps:again', onclick: () => { load(); ctx.goTo('apps:find'); } });
  const file = ctx.usePicture && h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true, tabindex: '-1', 'aria-hidden': 'true', 'data-files': 'picture',
    onchange: () => { const [picture] = file.files; if (picture) ctx.usePicture(picture); file.value = ''; } });   // (emptied: the same file can be chosen again)
  const own = file && h('p'), choose = file && h('button', { type: 'button', class: 'btn', 'data-focus': 'apps:picture', onclick: () => file.click() });
  const instead = h('div', { class: 'empty' }, says, own, h('div', { class: 'app-does' }, again, choose), file), grid = h('div', { class: 'tiles', role: 'group' });
  const el = h('section', { class: 'card app-list' }, h('button', { type: 'button', class: 'btn quiet app-back', 'data-focus': 'apps:back', onclick: ctx.back }, icon('back'), back), title, about, h('div', { class: 'app-find' }, h('label', { class: 'search' }, icon('search'), find), why), instead, grid);

  // Everything it says, in the language of now, and what of it there is to see.
  function write() {
    const isStuck = state === 'failed';
    back.textContent = t('apps.back');
    title.textContent = t('apps.which');
    about.textContent = t('apps.about');
    find.placeholder = t('apps.find');
    find.setAttribute('aria-label', t('apps.find'));
    grid.setAttribute('aria-label', t('apps.yours'));
    again.textContent = t('tryAgain');
    says.textContent = state === 'there' ? t('apps.findNone', { q: find.value.trim() }) : isStuck ? t('apps.failed') : isSlow ? t('apps.looking') : '';
    for (const node of [again, own, choose]) if (node) node.hidden = !isStuck;
    if (file) { own.textContent = t('apps.ownPicture'); choose.textContent = t('apps.choosePicture'); }
    instead.hidden = state === 'there' && found > 0;
    why.hidden = !asked;
    why.textContent = asked ? t('apps.no.icon', { name: asked.app.name }) : '';
    for (const { words, hasIcon } of tiles) if (hasIcon === false) words.textContent = t('apps.noIcon');
    if (state === 'looking') el.setAttribute('aria-busy', 'true'); else el.removeAttribute('aria-busy');
  }

  // ---------- which ones there are ----------
  // An answer that comes after its time still counts, for as long as there is no list.
  function load() {
    const mine = ++tries, isLooking = () => !over && state === 'looking' && mine === tries;
    const word = setTimeout(() => { if (!isLooking()) return; isSlow = true; write(); if (ctx.isSeen()) say(says.textContent); }, QUICK);
    const limit = setTimeout(() => { if (isLooking()) stuck(); }, LIST_WAITS);
    state = 'looking';
    isSlow = false;
    write();
    (async () => apps.list())().then(list => {
      if (over || state === 'there') return;
      if (list.length) show(list); else if (isLooking()) stuck();
    }).catch(error => { console.warn(error); if (isLooking()) stuck(); }).finally(() => { clearTimeout(word); clearTimeout(limit); });
  }
  function stuck() {
    state = 'failed';
    write();
    if (ctx.isSeen()) say(says.textContent);
  }
  function show(list) {
    tiles = list.map(tileOf);
    grid.replaceChildren(...tiles.map(({ tile }) => tile));
    state = 'there';
    sift();
    for (const { place } of tiles) watcher.observe(place);
    if (ctx.isSeen()) say(t('apps.count', { n: tiles.length }));
  }
  function tileOf(app) {
    const place = h('span', { class: 'tile-pic' }), words = h('small', { hidden: true });
    const button = h('button', { type: 'button', class: 'tile-pick', title: app.name, tabindex: '-1', 'data-focus': `apps:app:${app.id}`, onclick: () => pick(one) },
      place, h('span', { class: 'tile-name', dir: 'auto' }, app.name), words);
    const one = { app, tile: h('div', { class: 'tile' }, button), button, place, words, hasIcon: null };
    return one;
  }
  function pick(one) {
    stopAt(one);
    asked = one.hasIcon === false ? one : null;
    write();
    if (asked) say(why.textContent); else ctx.pick(one.app);
  }

  // ---------- their icons ----------
  const near = new Set();                      // those whose icon is wanted: near what can be seen, and not asked for yet
  let under = 0;                               // how many are on their way
  const watcher = new IntersectionObserver(entries => {
    const places = new Map(tiles.map(one => [one.place, one]));
    for (const { target, isIntersecting } of entries) if (isIntersecting) near.add(places.get(target)); else near.delete(places.get(target));
    ask();
  }, { root: main, rootMargin: `${AHEAD}px 0px` });
  // Those that can be seen first.
  function ask() {
    while (!over && under < AT_ONCE && near.size) {
      const view = main.getBoundingClientRect(), all = [...near];
      const one = all.find(({ place }) => { const at = place.getBoundingClientRect(); return at.bottom > view.top && at.top < view.bottom; }) ?? all[0];
      near.delete(one);
      watcher.unobserve(one.place);
      bring(one);
    }
  }
  // (One that takes too long lets the next one go, and is there when it comes.)
  function bring(one) {
    let isDone = false;
    const done = () => { if (isDone) return; isDone = true; clearTimeout(limit); under--; ask(); }, limit = setTimeout(done, ICON_WAITS);
    under++;
    (async () => apps.picture(one.app.id, Math.min(LARGEST, Math.ceil(SHOWN * (globalThis.devicePixelRatio || 1)))))().then(picture => { if (!over) one.place.replaceChildren(drawn(picture)); })
      .catch(() => { if (!over) hasNone(one); }).finally(done);
  }
  function hasNone(one) {
    one.hasIcon = false;
    one.place.replaceChildren(letterOf(one.app.name));
    one.button.setAttribute('aria-disabled', 'true');
    one.words.hidden = false;
    write();
  }
  // What was drawn is gone: each is asked for again when it's near.
  const unheard = whenLost(() => { for (const { place, hasIcon } of tiles) if (hasIcon !== false) { watcher.unobserve(place); watcher.observe(place); } });

  // ---------- the search ----------
  function search() {
    asked = null;
    main.scrollTop = 0;
    sift();
    clearTimeout(typing);
    typing = setTimeout(() => { if (state === 'there') say(found ? t('apps.count', { n: found }) : says.textContent); }, TYPING);
  }
  const seen = () => tiles.filter(({ tile }) => !tile.hidden);
  function sift() {
    for (const { app, tile } of tiles) tile.hidden = !isIn(app.name, find.value);
    found = seen().length;
    stopAt(stop);
    write();
  }
  // The list is one stop for the Tab key: the last one the keyboard was on or that was picked, or the first there is.
  function stopAt(one) {
    stop = one && !one.tile.hidden ? one : seen()[0] ?? null;
    for (const { button } of tiles) button.tabIndex = button === stop?.button ? 0 : -1;
  }

  // ---------- keys ----------
  const go = one => { if (one) one.button.focus(); };
  find.addEventListener('keydown', e => {
    if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape' && find.value) { find.value = ''; search(); } else if (e.key === 'ArrowDown') go(stop); else if (e.key === 'Enter' && find.value.trim()) go(seen()[0]); else return;
    e.preventDefault();
    e.stopPropagation();
  });
  grid.addEventListener('focusin', e => stopAt(tiles.find(({ button }) => button === e.target) ?? stop));
  grid.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const from = e.target.closest('.tile-pick');
    if (!from) return;
    e.preventDefault();
    const isLeft = getComputedStyle(grid).direction === 'rtl', key = isLeft ? { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' }[e.key] ?? e.key : e.key;
    const to = nextIn(seen().map(({ button }) => button), from, key, { grid: true });
    if (to) to.focus(); else if (e.key === 'ArrowUp') find.focus();
  });

  load();
  return {
    el, write,
    // This app has no icon that can be read, as it turned out when it was picked.
    hasNone(id) { const one = tiles.find(({ app }) => app.id === id); if (one) hasNone(one); },
    // Where the keyboard goes when somebody comes back from this app: its tile, or where the list can be used.
    keysOf(id) { const one = tiles.find(({ app }) => app.id === id); if (one) stopAt(one); return [`apps:app:${id}`, 'apps:find']; },
    stop() { over = true; clearTimeout(typing); watcher.disconnect(); unheard(); },
  };
}
