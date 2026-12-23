// The editor in which somebody colors a companion that is there already: a click makes its jacket red, the pencil colors single
// pixels, and beside the grid it walks about with that at once. It stands in an element or a ShadowRoot, is made once and
// keeps itself up to date.
//
//   const editor = createSkinEditor(root, { design, skin, from, id, name, check, onChange, onDone, onBack, others, tr, nonce })
//   editor.now()              { skin, name }, with everything that is on the grid. skin: null as long as there is none to keep
//   editor.using(), editor.kept(value), editor.focus(), editor.destroy()      as in editor.js
//
// design: the companion, one of ours or a made one. skin: a kept one to go on with, from: the key of one of the companion's skins to
// start from; neither: the companion as it is. id: for a new skin (newMadeId in engine/made-file.js). name: "" until it has one.
// check(design): the check the preview and "Use it" go through (../stage-check.js).
// onChange(skin, name, why): after every step, once it's worked out what the skin is: strokes made quickly one after the other are told
//     once, and nothing is ever left untold before now(), "Use it", onBack, destroy(), or when the page is hidden or left. skin is
//     null while there is nothing to keep, and why says which: 'unchanged' (a new one as it began: what was kept of it before can go)
//     or 'colors' (more than 64: what was kept before stays, and the bar says that this isn't). What a promise it gives means is in
//     editor.js.
// onDone({ skin, name }): "Use it". Its id is another one than that of the kept skin when that doesn't fit any more, because the
//     companion became another character: then it's a new skin, and the old one stays.
// onBack(): the way out.
// Where a skin is kept, and who else has it on, is the host's.
//
// The screen is screen.js, the same for every editor; skin-work.js has the companion and every action. Here is what is seen
// of that: the grid with what lights up under the pointer, the line over it, its other poses, and what there is to say.
import { seg } from '../../ui/dom.js';
import { createGlow } from './glow.js';
import { button, colorName, h, redraw, textsWith } from './kit.js';
import { createStrip, poseName } from './pose-strip.js';
import { createScreen } from './screen.js';
import { createSkinWork } from './skin-work.js';

const TOOLS = { part: 'A', pencil: 'B', fill: 'G', eraser: 'E', picker: 'I' }, WHOLE = { part: 'A', eraser: 'E', picker: 'I' };   // (one without a drawing has no single pixels)
const FLOATS = ['none', 'fly'];                                // how one gets about that doesn't walk ("walk" in its moves)
// What has another name here than where somebody makes a companion.
const HERE = { part: 'skin.part', eraser: 'skin.eraser', nameIt: 'skin.title', thisDrawing: 'skin.colors', changeHow: 'skin.changeHow', tipOf: 'skin.tipOf' };

export function createSkinEditor(root, { design, skin, from, id, name = '', check, others = () => [], onChange = () => {}, onDone = () => {}, onBack = () => {}, tr, nonce } = {}) {
  const texts = textsWith(tr), t = (key, vars) => texts(HERE[key] ?? key, { name: design.name, ...vars });
  const work = createSkinWork({ design, skin, from, id, name }, { kept: about => screen.tell(about), changed: what => screen.changed(what), release: () => screen.release() });
  const screen = createScreen(root, { t, nonce, check, others, onBack() { tellNow(); onBack(); }, tools: work.isDrawn ? TOOLS : WHOLE, wears: work.id,
    now: work.now, typing: work.typing, undo: work.undo, can: work.can, onStep, onUse(_, about) { tellNow(); return onDone({ skin: about.skin, name: about.name }); },
    design: about => work.dressed(work.workedOut(about)), reason: about => reasons[work.workedOut(about).problem]?.() ?? null, knows: about => !!about.worn, show,
    draw, line, beside: words, describe, locked: () => null, mirrors: () => work.picture().axis, hat() {},
    grid: { over: square => point(square), cursor: square => point(square) }, escape, keys: () => false });
  const reasons = { unchanged: () => t('skin.no.unchanged'), colors: () => t('skin.no.colors') };

  // ---------- what the host is told ----------
  // A step waits for what the skin is with it. Only the newest is told.
  let waits = null;
  function onStep(about) { waits?.done(null); return new Promise((done, fail) => { waits = { about, done, fail }; }); }
  function tellNow() {
    if (!waits) return;
    const { about, done, fail } = waits;
    waits = null;
    try {
      const { skin: made, problem = null } = work.workedOut(about), answer = onChange(made, about.name, problem);
      done(problem === 'colors' ? Promise.resolve(answer).then(() => false) : answer);
    } catch (error) { fail(error); }
  }

  // ---------- showing it ----------
  // After the next frame, when no pointer is held: what a stroke makes of it is worked out only here.
  function show(about) {
    const isTrial = about !== work.now(), isNew = !about.worn;
    if (!isTrial) {
      work.workedOut(about);
      tellNow();
      if (work.now() !== about) return;                        // (whoever was told did something)
      if (isNew) { screen.changed('color'); line(); }
      poses();
    }
    if (about.problem === 'colors') parts.preview.hold(t('skin.no.colors')); else parts.preview.show(work.dressed(about), about);
  }
  // What the grid shows, and what lights up on it.
  let pointed = null;                                          // the square the pointer or the keyboard is on
  function draw() {
    const { key, w, h: tall, colors, held } = work.picture(), own = Object.fromEntries(colors.flat().filter(Boolean).map(color => [color, color]));
    parts.grid.show({ key, art: colors.map(row => row.map(color => color ?? '.')), colors: own, tools: true, label: t('skin.grid', { w, h: tall }) });
    for (const { squares, color } of held) parts.grid.hold(squares, color);
    light();
  }
  function light() {
    const { w, h: tall, axis } = work.picture(), { tool, tip, color, mirror } = work.state(), aim = work.aim(pointed), paints = ['pencil', 'eraser', 'fill'].includes(tool);
    parts.glow.show({ w, h: tall }, aim, tool === 'eraser' ? null : color);
    parts.grid.pen({ color: paints && tool !== 'eraser' ? color : null, tip: aim || tool === 'part' ? 0 : ['pencil', 'eraser'].includes(tool) ? tip : 1, mirror: paints && axis && mirror });
  }
  function point(square) { pointed = square; light(); }
  function describe(square) { return t('at', { c: square[0] + 1, r: square[1] + 1, color: colorName(t, work.colorAt(square)) }); }

  // ---------- its other poses ----------
  function poses() { if (parts.strip && work.now().worn) parts.strip.show({ states: work.states(), about: work.now(), open: work.state().pose?.id ?? null }); }

  // ---------- the line over the grid ----------
  // From which side, or which pose. Then what the tool has to choose or to say, and what there is to do about plain colors.
  let here = 'colored', todo = [], hasPixels = false;          // how the one on the grid is, the sides with something to do, and whether the open pose has paint (skin-work.js)
  function line() {
    const { view, pose, picture, tool, message } = work.state();
    if (work.now().worn) { here = work.here(); todo = work.unsureSides(); hasPixels = work.hasPixels(); }
    const step = (called, by) => button({ name: called, label: t(`skin.picture.${called}`), cls: 'ed-small', focus: `turn:${called}`, press: () => work.turn(by) });
    const where = pose ? [button({ name: 'back', label: t('skin.back'), text: t('skin.back'), cls: 'btn ed-to-front', focus: 'to:front', press: work.back }), h('b', { class: 'ed-label', title: poseName(t, pose) }, poseName(t, pose, true)),
      pose.poses.length > 1 && h('span', { class: 'ed-turns' }, step('left', -1), h('span', { class: 'ed-label' }, t('skin.picture.of', { i: picture + 1, n: pose.poses.length })), step('right', 1))]
      : work.views.length > 1 ? seg({ label: t('view'), focus: 'view', value: view, options: work.views.map(one => { const called = t(one === 'left' ? 'skin.left' : one); return todo.includes(one) ? [one, h('span', { class: 'ed-todo' }, called), t('skin.unsure')] : [one, called]; }), onPick: work.look }) : null;
    const isUnsure = here === 'unsure', does = (called, text, title, press, on) => h('button', { type: 'button', class: 'btn', 'data-focus': `do:${called}`, 'aria-pressed': on === undefined ? null : String(on), title, onclick: press }, text);
    const tip = message?.at === 'top' ? h('p', { class: 'ed-words', role: 'status' }, t(message.key)) : isUnsure && !pose ? h('p', { class: 'ed-hint' }, t('skin.unsure'))
      : tool === 'part' ? !pose && h('p', { class: 'ed-hint' }, t(work.isDrawn ? 'skin.partHow' : 'skin.wholeHow')) : !work.isDrawn && tool === 'eraser' ? h('p', { class: 'ed-hint' }, t('skin.eraserHow')) : screen.choices();
    redraw(parts.top, where, tip, h('span', { class: 'ed-grow' }), isUnsure && does('bring', t(pose ? 'skin.colorToo' : 'skin.bring'), null, () => work.bring()),
      // (Only where it makes a difference.)
      pose && !pose.stands && (here !== 'colored' || hasPixels) && does('plain', t('skin.plain'), t('skin.plainHow'), () => work.plain(here !== 'plain'), here === 'plain'));
    poses();
  }

  // ---------- what there is to say about it ----------
  // Poses whose paint has no place any more, because the companion looks different since then: each until somebody has looked at it.
  const toLook = new Set(work.poses.filter(({ keys }) => keys.some(key => work.lost.includes(key))).map(({ id: one }) => one));
  let said = null;
  function words() {
    const about = work.now(), { pose } = work.state();
    toLook.delete(pose?.id);
    const all = screen.fault() === about ? [t('fault')] : [work.another && t('skin.another'), work.lost.length && !work.another && (toLook.size ? t('skin.lost', { n: toLook.size }) : t('skin.lostHere')), work.moving && t('skin.moving')].filter(Boolean);
    if (all.join(' ') !== said) { said = all.join(' '); parts.preview.say(said || null); }
  }
  // The innermost thing first.
  function escape() {
    if (work.state().message) work.no(); else if (work.state().pose) work.back(); else return false;
    return true;
  }

  // (A page that isn't seen draws no next frame. After the screen's own listeners, which end what is held.)
  const leaving = () => { if (document.hidden) tellNow(); };
  addEventListener('pagehide', tellNow);
  document.addEventListener('visibilitychange', leaving);

  const parts = screen.begin(work);
  Object.assign(parts, { glow: createGlow(parts.grid.over), strip: work.poses.length ? createStrip(parts.under, { t, seen: work.seen, on: { open(one) { work.pose(one); parts.grid.reveal(); }, bring: work.bring } }) : null });
  parts.preview.kind(FLOATS.includes(design.moves?.walk) ? 'floats' : 'legs');
  screen.element.classList.add('ed-skin');
  screen.changed(); screen.focus();

  return {
    now() { work.settle(); const { skin: made, name: called } = work.workedOut(); tellNow(); return { skin: made, name: called }; },
    using: screen.using, kept: screen.kept, focus: screen.focus,
    destroy() {
      removeEventListener('pagehide', tellNow);
      document.removeEventListener('visibilitychange', leaving);
      screen.destroy(); tellNow(); parts.strip?.destroy();
    },
  };
}
