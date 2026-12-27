// The page on which somebody begins with a picture they have (start.js puts it in the place of the first question). First it
// asks for one: chosen, dropped or pasted. Then the picture stands on the left, with a frame around the part that's used, and
// on the right the drawing that comes of it, as it changes. The picture is opened by ../picture-file.js, and worked out by
// ../picture-reader.js beside the page. It never leaves the computer.
import { labeledSwitch } from '../../ui/dom.js';
import { takeDrops } from '../../ui/files.js';
import { whenLost } from '../../ui/lost.js';
import { nameFromFile } from '../companions.js';
import { checkPicture, openPicture } from '../picture-file.js';
import { createReader } from '../picture-reader.js';
import { COLORS, SIZES } from '../picture.js';
import { isSkinSize } from '../skin/file.js';
import { looksLikeSkin, normalize } from '../skin/read.js';
import { foundAgain } from '../guess.js';
import { cleanSource, emptySource } from '../source.js';
import { createCrop } from './crop.js';
import { h, icon } from './kit.js';

const NAMED = 5;                                               // files that aren't used: so many are named, for more there are dots
const TYPES = 'image/png,image/jpeg,image/webp,image/gif', FOR_SIZE = 1024 * 1024;   // (its size is among its first bytes)
const PASTE = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '') ? '⌘V' : 'Ctrl+V';
const isField = node => !!node?.closest?.('input:not([type="range"]):not([type="file"]), textarea, [contenteditable]');

// Whether a file is a player skin: by its size, and by where something is painted in it (many icons have the size of one, too).
// picture: what is in it, when that is known. Else it's opened to see, but only one with the size of a skin.
export async function isSkin(file, picture = null) {
  try {
    const { kind, width, height } = checkPicture(new Uint8Array(await file.slice(0, FOR_SIZE).arrayBuffer()), file.size);
    if (kind !== 'png' || !isSkinSize(width, height)) return false;
    const its = picture ?? (await openPicture(file)).picture;
    return !!its && looksLikeSkin(normalize(its)) !== 'no';
  } catch { return false; }
}

// Of files that were dropped at once: [the one that is used here, the others]. It's the first picture, or without any the first file.
export function oneOf(files) {
  const file = files.find(one => one.type.startsWith('image/')) ?? files[0];
  return [file, files.filter(one => one !== file)];
}

// The drawing as a source, with its eyes, legs and arms found as in any drawing that is colored (../guess.js).
export function sourceOf({ art, colors }, kind) {
  const empty = emptySource(kind, art[0].length, art.length);
  return cleanSource(foundAgain({ ...empty, colors, front: { ...empty.front, art } }, 'front', empty));
}

// t: the editor's texts; kind(): the kind of body that was chosen; onStart(source, { name }); onSkin(file) or null. state:
// what state() gave when it was left before; file: a picture that is there already, others: the files that came with it.
// title(text): what the page asks or shows by now. reader: how drawings are worked out (tests give their own).
export function createFromPicture({ t, kind, onStart, onSkin = null, title = () => {}, state = null, file: given = null, others = [], open = openPicture, reader: readerFor = createReader }) {
  let its = state?.its ?? null;                                // { picture, name, part, size, colors, background, drawing, problem }: the picture that is worked on
  let asks = state?.asks ?? null, opening = 0, opens = null, why = null, reader = null, working = false, goes = false, gone = false;   // asks: { file, picture }: is it a skin? opens: the file that is being opened
  let parts = null, slow = 0, later = 0, unused = [];          // unused: the names of the files that came with the last one, which aren't used

  const chooser = h('input', { type: 'file', accept: TYPES, class: 'ed-file', tabindex: '-1', 'aria-hidden': 'true', onchange: () => { const [file] = chooser.files; chooser.value = ''; if (file) take(file); } });
  const place = h('div', { class: 'ed-picture-in' }), said = h('div', { class: 'said', role: 'status' }), dropHere = h('div', { class: 'drop-here', hidden: true }, h('div', {}, icon('picture'), h('b', {}, t('picture.dropNow'))));
  const element = h('div', { class: 'ed-from-picture' }, chooser, place, said, dropHere);
  const say = text => said.replaceChildren(h('span', {}, text));   // (a new element, so the same words are read again)
  const choose = () => chooser.click();

  // ---------- opening one ----------
  // The one that is there stays until there is another. (But a "Go on" that still waits was about the one that is there.)
  // others: what came with it. Only one is used here, so they are named.
  async function take(file, others = []) {
    const mine = ++opening;
    opens = file; why = null; goes = false;
    unused = others.map(({ name }) => name);
    parts?.waits(false);
    show(); say([t('picture.opening'), ...unusedWords()].join(' '));
    const { picture, refused } = await open(file);
    const skin = picture && await isSkin(file, picture);
    if (gone || mine !== opening) return;
    opens = null;
    if (refused) { fail(refused.code); return; }
    if (skin) { asks = { file, picture }; show(); say(t('picture.skin')); focusOn('picture:asPicture'); return; }
    begin(file, picture);
  }
  function fail(code) { opens = null; why = code; show(); say(whyWords()); }
  function begin(file, picture) {
    asks = null; why = null; parts = null;
    its = { picture, name: nameFromFile(file.name), part: null, size: SIZES.usual, colors: COLORS.usual, background: undefined, drawing: null, problem: null };
    listen(); show(); ask(); focusOn('picture:go');
  }
  function listen() {
    reader?.close();
    const mine = its;
    reader = readerFor(its.picture, (got, isNewest) => { if (its === mine) came(got, isNewest); });
  }

  // ---------- the drawing ----------
  function ask() {
    const { part, size, colors, background } = its;
    working = true;
    clearTimeout(slow);
    slow = setTimeout(() => parts?.busy(true), 150);           // (most are there sooner, and a sign that only flashes is none)
    reader.ask({ part, size, colors, background });
  }
  function came(got, isNewest) {
    its.problem = got.problem ?? null;
    if (!got.problem) its.drawing = got;
    if (isNewest) { working = false; clearTimeout(slow); parts?.busy(false); }
    parts?.update();
    if (!isNewest) return;
    if (goes) { goes = false; parts?.waits(false); if (!its.problem) { go(); return; } }
    clearTimeout(later);
    later = setTimeout(() => say(wordsNow()), 500);            // (once nothing moves any more)
  }
  const problemWords = () => { const { problem, part } = its; return t(`picture.no.${{ broken: 'damaged', nothing: part ? 'part' : 'empty' }[problem] ?? (part ? { narrow: 'part-narrow', slow: 'slow' }[problem] ?? 'part' : problem)}`); };
  function wordsNow() {
    if (its.problem) return problemWords();
    const { kept } = its.drawing;
    return [kept.as !== 'small' && t('picture.isPixels', { w: kept.width, h: kept.height }), t('picture.now', { w: kept.width, h: kept.height, n: kept.colors })].filter(Boolean).join(' ');
  }
  function go() {
    if (opens) return;                                        // (they wanted another one, and that is seen first)
    if (working) { goes = true; parts.waits(true); return; }                      // (what was asked for last is what they want)
    if (its.problem || !its.drawing) return;
    onStart(sourceOf(its.drawing, kind()), { name: its.name });
  }

  // ---------- what is on the page ----------
  function focusOn(...keys) { for (const key of keys) { const one = place.querySelector(`[data-focus="${key}"]`); if (one) { one.focus({ preventScroll: true }); return; } } }
  const button = (key, text, press, cls = 'btn') => h('button', { type: 'button', class: cls, 'data-focus': key, onclick: press }, text);
  const unusedWords = () => (unused.length ? [t('picture.onlyOne', { names: [...unused.slice(0, NAMED), ...unused.length > NAMED ? ['…'] : []].join(', ') })] : []);
  const whyWords = () => [...why ? [t(`picture.no.${why}`)] : [], ...unusedWords()].join(' ');
  const whyNot = () => { const words = whyWords(); return words ? h('p', { class: 'ed-why' }, words) : null; };
  // One of three: the place for a picture, the question whether it's a skin, the picture with its drawing.
  function show() {
    const on = place.getRootNode().activeElement, key = place.contains(on) ? on.dataset.focus : null;
    if (asks) { parts = null; place.replaceChildren(skin()); } else if (its) { if (!parts) { parts = work(); place.replaceChildren(parts.element); } parts.note(); parts.update(); } else { parts = null; place.replaceChildren(empty()); }
    title(t(asks || !its ? 'picture.which' : 'picture.becomes'));
    if (key && !place.contains(place.getRootNode().activeElement)) focusOn(key, 'picture:choose', 'picture:go');
  }
  const empty = () => h('div', { class: 'drop' }, icon('picture', 'drop-ic'), whyNot(),
    button('picture:choose', opens ? t('picture.opening') : t('picture.choose'), choose, 'btn primary'),
    h('p', {}, t('picture.orDrop', { keys: PASTE })), h('p', { class: 'hint' }, t('picture.kinds'), ' ', t('picture.stays')));
  function skin() {
    const { file, picture } = asks;
    return h('div', { class: 'ed-is-skin' }, h('span', { class: 'ed-skin-pic' }, canvasOf(picture)), h('p', { class: 'ed-says' }, t('picture.skin')), whyNot(), onSkin ? null : h('p', { class: 'ed-hint' }, t('picture.skinWhere')),
      h('div', { class: 'ed-way-does' }, onSkin && button('picture:asSkin', t('picture.asSkin'), () => onSkin(file)), button('picture:asPicture', t('picture.asPicture'), () => begin(file, picture)), button('picture:other', t('picture.other'), choose, 'btn quiet')));
  }
  function work() {
    const mine = its, whole = button('picture:whole', t('picture.whole'), () => { its.part = null; crop.show(null); change(); parts.update(); crop.focus(); });
    const crop = createCrop({ width: mine.picture.width, height: mine.picture.height, label: t('picture.part'), onChange(part) { its.part = part; change(); } });
    crop.element.prepend(canvasOf(mine.picture));
    crop.show(mine.part);
    const drawn = h('canvas', { class: 'spr' }), no = h('p', { class: 'ed-says' }), busy = h('span', { class: 'ed-busy', hidden: true }, t('picture.working')), note = h('p', { class: 'ed-why', hidden: true });
    const how = h('p', { class: 'ed-hint' }), about = h('p', { class: 'ed-hint' });
    const slider = (key, { least, most }, text, says) => {
      const number = h('output', {}), input = h('input', { type: 'range', min: least, max: most, step: 1, 'data-focus': `picture:${key}`, 'aria-label': text, oninput: () => { its[key] = Number(input.value); mark(); change(); } });
      const mark = () => { input.value = String(its[key]); number.textContent = String(its[key]); input.setAttribute('aria-valuetext', says(its[key])); input.style.setProperty('--at', `${100 * (its[key] - least) / (most - least)}%`); };
      return { mark, element: h('label', { class: 'ed-slide' }, h('span', {}, text), input, number) };
    };
    const size = slider('size', SIZES, t('picture.size'), n => t('picture.squares', { n })), colors = slider('colors', COLORS, t('picture.colors'), n => String(n)), sliders = h('div', { class: 'ed-slides' }, size.element, colors.element), ground = h('div', { class: 'ed-behind' });
    const next = button('picture:go', t('picture.goOn'), go, 'btn primary');
    const element = h('div', { class: 'ed-picture-work' },
      h('h2', {}, t('picture.its')), h('div', { class: 'ed-view' }, crop.element), h('div', { class: 'ed-beneath' }, how, whole),
      h('h2', {}, t('picture.drawn'), busy), h('div', { class: 'ed-view' }, drawn, no), h('div', { class: 'ed-beneath' }, about, sliders, ground),
      h('div', { class: 'ed-way-does' }, note, h('span', { class: 'ed-grow' }), button('picture:other', t('picture.other'), choose), next));
    let shown = null;
    return {
      element,
      drawAgain() { if (shown) paint(drawn, shown); },
      waits(on) { if (on) next.setAttribute('aria-busy', 'true'); else next.removeAttribute('aria-busy'); },
      busy(on) { busy.hidden = !on; drawn.classList.toggle('ed-old', on); },
      note() { note.textContent = [opens ? t('picture.opening') : '', whyWords()].filter(Boolean).join(' '); note.hidden = !note.textContent; },
      update() {
        const { drawing, problem, part } = its, kept = drawing?.kept, small = kept?.as === 'small';
        how.hidden = !!part; how.textContent = t(small && kept.background === 'mixed' ? 'picture.partClose' : 'picture.partHow'); whole.hidden = !part;
        no.hidden = !problem; no.textContent = problem ? problemWords() : '';
        drawn.hidden = !!problem || !drawing;
        if (drawing && drawing !== shown) { shown = drawing; paint(drawn, drawing); }
        about.textContent = problem || !kept ? '' : small ? t('picture.rough') : t('picture.isPixels', { w: kept.width, h: kept.height });
        sliders.hidden = !small || !!problem; size.mark(); colors.mark();
        // One color around it that was taken away, or could be. (In pixel art also where the figure reaches the edge. Behind the
        // figure on a photo there is more than one: taking one of them away would leave the rest.)
        const found = !problem && kept && (['gone', 'back', 'kept'].includes(kept.background) || (kept.background === 'mixed' && !small)), is = found ? its.background ?? kept.background === 'gone' : null;
        if (String(is) !== ground.dataset.is) {
          const had = ground.contains(ground.getRootNode().activeElement);
          ground.dataset.is = String(is);
          ground.replaceChildren(...is === null ? [] : [labeledSwitch({ on: is, text: t('picture.background'), focus: 'picture:background', onToggle: on => { its.background = on; change(); } })]);
          if (had) focusOn('picture:background', 'picture:go');
        }
        if (problem || opens) next.setAttribute('aria-disabled', 'true'); else next.removeAttribute('aria-disabled');
      },
    };
  }
  function change() { ask(); parts.update(); }

  // ---------- dropped and pasted ----------
  const pasted = e => {
    if (e.defaultPrevented || isField(e.composedPath?.()[0] ?? e.target)) return;
    const [file] = e.clipboardData?.files ?? [];               // (one picture can come as several files, one for each kind it was copied as: nothing to say about those)
    e.preventDefault();
    if (file) take(file); else { unused = []; fail('nothing-pasted'); }
  };
  // (Safari pastes where nothing can be typed only when it's told so before.)
  const mayPaste = e => { if (!isField(e.composedPath?.()[0] ?? e.target)) e.preventDefault(); };
  let ends = [];
  // Once it's on the page. Files are taken all over the editor, and nobody around it hears of them: the menu takes every
  // file that is dropped on it for a skin.
  function shown() {
    const all = element.closest('.companion-editor') ?? element, page = element.ownerDocument ?? document, mine = new AbortController(), { signal } = mine;
    ends = [takeDrops(all, { over(on) { dropHere.hidden = !on; }, take: files => take(...oneOf(files)) }), () => mine.abort()];
    for (const type of ['dragenter', 'dragover', 'dragleave', 'drop']) all.addEventListener(type, e => e.stopPropagation(), { signal });
    page.addEventListener('paste', pasted, { signal });
    page.addEventListener('beforepaste', mayPaste, { signal });
    if (its && !asks) { listen(); ask(); }
    if (given) take(given, others); else if (state?.opens) take(state.opens);
  }
  show();
  const unheard = whenLost(() => {                             // (the browser lost what is on them)
    const photo = place.querySelector('.ed-photo');
    if (photo) develop(photo, (asks ?? its).picture);
    parts?.drawAgain();
  });

  return {
    element, shown, take, focus: () => focusOn('picture:asPicture', 'picture:go', 'picture:choose'),
    state: () => ({ its, asks, opens }),
    destroy() { gone = true; opening++; unheard(); reader?.close(); clearTimeout(slow); clearTimeout(later); for (const end of ends) end(); },
  };
}

const canvasOf = picture => develop(h('canvas', { class: 'ed-photo', 'aria-hidden': 'true' }), picture);
function develop(canvas, { width, height, data }) {
  canvas.width = width; canvas.height = height;
  canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  return canvas;
}
// A square a pixel; the page shows them large (ways-styles.js), as wide as they fit.
function paint(canvas, { art, colors }) {
  canvas.width = art[0].length; canvas.height = art.length;
  canvas.style.setProperty('--ratio', String(art[0].length / art.length));
  const g = canvas.getContext('2d');
  art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') { g.fillStyle = colors[ch]; g.fillRect(c, r, 1, 1); } }));
}
