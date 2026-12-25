// The strip under a skin's editor's grid: a companion's other poses (poses.js), each a small picture of it as it's colored now. Several
// pictures of one pose are shown in turn. A press puts that pose on the grid. With fifty of them the page stays quick:
// only what is in sight is drawn, and a picture of a pose that moves when its turn comes.
//
//   const strip = createStrip(parent, { t, seen, on: { open(id), bring(id) } })
//   strip.show({ states, about, open })     states: the poses in their order, with the state of each (statesOf in poses.js).
//                                           about: the skin they wear, as seen() takes it. open: the id of the one on the grid, or null
//   strip.destroy()
//
// seen(about, pose) → { figure, colors }, see skin-work.js.
import { oneStop } from '../../ui/dom.js';
import { whenLost } from '../../ui/lost.js';
import { button, h } from './kit.js';

const TURN = 260, WIDE = 64;                                   // ms a picture of a pose that moves stays; how wide one may be, in CSS pixels

// "Asleep, from the side", and shorter where there is a picture of it.
export function poseName(t, { name, view }, isShort = false) {
  const word = name.text ?? (name.word ? t(`pose.${name.word}`) : t('pose.n', { n: name.n })), called = name.nth ? t('pose.nth', { pose: word, n: name.nth }) : word;
  return isShort || view === 'front' ? called : t(`pose.from.${view}`, { pose: called });
}

export function createStrip(parent, { t, seen, on }) {
  const row = h('div', { class: 'ed-poses', role: 'group', 'aria-label': t('skin.poses') }), cards = new Map();   // id -> { el, one, pictures, i, drawn, isSeen }
  parent.append(h('h2', { class: 'ed-label' }, t('skin.poses')), row);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let now = null, timer = 0;

  const watch = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) { const card = [...cards.values()].find(({ el }) => el === target); if (card) card.isSeen = isIntersecting; }
    drawAll(); go();
  }, { root: row, rootMargin: '0px 40px' });

  function draw(card) {
    const { pictures, i, canvas, pic } = card, what = seen(now.about, pictures[i]), done = `${pictures[i]} ${pic.clientHeight} ${devicePixelRatio}`;
    if (!what || (card.about === now.about && card.done === done)) return;
    Object.assign(card, { about: now.about, done });
    // (All of them as large as it is when it stands, if they fit.)
    const { figure: { w, h: tall, squares }, colors } = what, dpr = devicePixelRatio || 1, high = pic.clientHeight * dpr, front = seen(now.about, 'front').figure;
    const k = Math.max(1, Math.floor(Math.min(high / Math.max(tall, front.h), WIDE * dpr / w)));
    canvas.width = w * k; canvas.height = tall * k;
    Object.assign(canvas.style, { width: `${w * k / dpr}px`, height: `${tall * k / dpr}px` });
    const pen = canvas.getContext('2d');
    squares.forEach(({ c, r }, n) => { pen.fillStyle = colors[n]; pen.fillRect(c * k, r * k, k, k); });
  }
  const drawAll = () => { if (now) for (const card of cards.values()) if (card.isSeen) draw(card); };
  const unheard = whenLost(() => { for (const card of cards.values()) card.done = null; drawAll(); });
  function go() {
    if (timer || still.matches || ![...cards.values()].some(card => card.isSeen && card.pictures.length > 1)) return;
    timer = setTimeout(() => {
      timer = 0;
      for (const card of cards.values()) if (card.isSeen && card.pictures.length > 1) { card.i = (card.i + 1) % card.pictures.length; draw(card); }
      go();
    }, TURN);
  }

  function cardOf(one) {
    const canvas = h('canvas', { 'aria-hidden': 'true', width: 1, height: 1 }), pic = h('span', { class: 'ed-pose-pic' }, canvas), name = poseName(t, one, true), full = poseName(t, one);
    const press = h('button', { type: 'button', class: 'ed-pose', 'data-focus': `pose:${one.id}`, title: full, 'aria-label': full, onclick: () => on.open(one.id) }, pic, h('b', {}, name));
    const el = h('div', { class: 'ed-pose-card', 'data-pose': one.id }, press);
    // (Shown in turn with how it stands: that is one of its pictures.)
    return { el, press, pic, canvas, one, full, pictures: one.stands ? [one.view, ...one.poses] : one.poses, i: 0, isSeen: false, state: null, more: null };
  }
  // Beside those in plain colors: why, or what to do about it.
  function say(card, state) {
    if (card.state === state) return;
    const had = card.more?.contains(card.el.getRootNode().activeElement);
    card.state = state; card.more?.remove();
    const bring = () => button({ label: `${t('skin.colorToo')}: ${card.full}`, text: t('skin.colorToo'), cls: 'btn', focus: `bring:${card.one.id}`, press: () => on.bring(card.one.id) });
    card.more = state === 'unsure' ? bring() : state === 'plain' ? h('small', {}, t('skin.plain')) : null;
    card.el.dataset.state = state;
    if (card.more) card.el.append(card.more);
    if (had) card.press.focus({ preventScroll: true });
  }

  return {
    show({ states, about, open }) {
      const isFirst = !now;
      now = { about };
      for (const one of states) if (!cards.has(one.id)) { const card = cardOf(one); cards.set(one.id, card); row.append(card.el); watch.observe(card.el); }
      // (Moved only where the order is another one: what the keyboard is on keeps it.)
      const active = row.getRootNode().activeElement, at = row.scrollLeft;
      states.forEach(({ id }, i) => { const { el } = cards.get(id); if (row.children[i] !== el) row.insertBefore(el, row.children[i] ?? null); });
      for (const one of states) {
        const card = cards.get(one.id);
        say(card, one.state);
        card.press.setAttribute('aria-pressed', String(one.id === open));
      }
      row.scrollLeft = at;
      if (row.contains(active) && row.getRootNode().activeElement !== active) active.focus({ preventScroll: true });
      if (isFirst) oneStop(row);
      drawAll(); go();
    },
    destroy() { clearTimeout(timer); timer = -1; unheard(); watch.disconnect(); },
  };
}
