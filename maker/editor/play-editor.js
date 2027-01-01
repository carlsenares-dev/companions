// The editor in which somebody makes an animation of a companion, picture by picture: they click "Hop", their companion hops
// beside the grid at once, and whatever they change in one of its pictures, it hops that way. It stands in an element or a
// ShadowRoot, is made once and keeps itself up to date.
//
//   const editor = createPlayEditor(root, { design, play, colors, follows, reserved, later, on, others, as, name, id, floats,
//                                           check, itself, atHand, clipboard, onChange, onDone, onBack, tr, nonce })
//   editor.now()              { out, name }, with everything that is on the grid. out: null as long as there is none to keep
//   editor.back()             one screen back within it: from the pictures to where they were chosen, if that was in here, and from there to the
//                             pictures if "Begin again" led there. false: there is none, so the host leaves
//   editor.using(), editor.kept(value), editor.focus(), editor.destroy()      as in editor.js. While a step wasn't told yet,
//                             kept() is about an older one, and nothing is said of that
//
// design to floats: what play-work.js takes, and what it says about them. Only the design has to be there: then it's a new one,
// and somebody chooses first how it begins.
// check(design): the check the preview and "Use it" go through (../stage-check.js).
// itself: what itself.js needs to show how the companion does it by itself, from a host that can (may be left out).
// atHand: () => [{ name, colors }], whose colors are at hand in the chooser. clipboard: what is copied, as in editor.js.
// onChange(out, name, why, begun): after every step, once it's worked out what comes of it: strokes made quickly one after the other
//     are told once, and nothing is ever left untold before now(), "Use it", onBack, destroy(), or when the page is hidden or
//     left. out: { play, colors, follows, on }, see play-work.js, or null while there is nothing to keep. why: null, or a
//     `problem` of play-work.js. Without an out, "none" is one nobody has begun, and with any other the one that was kept before
//     stays, and the bar says that this isn't. With both it's to be kept, and can't play as the companion is now. What a promise it gives means is in editor.js.
//     begun: whether all of its pictures were made in here.
// onDone({ ...out, name }, isCurrent): "Use it". isCurrent() says whether that state is still on the grid.
// onBack(): Back was pressed: the host asks back() first.
// Where an animation is kept, and what else the companion does at that moment, is the host's.
//
// The screen is screen.js, the same for every editor; play-work.js has the pictures and every action. Here is what is seen of
// that: the page it begins on (play-start.js), the grid with the outline of the picture before, the line over it, the row of
// pictures (picture-row.js), the card with what is to be said about all of it (play-card.js), and what there is to tell. How the companion
// does it by itself (itself.js) can be seen in the place of the preview, and of the page it begins on.
import { same } from '../../engine/made-source.js';
import { sentences } from '../../ui/strings.js';
import { createItself } from './itself.js';
import { textsWith, button, colorName, h, redraw } from './kit.js';
import { createRow } from './picture-row.js';
import { createPlayCard } from './play-card.js';
import { createPlayStart } from './play-start.js';
import { createPlayWork } from './play-work.js';
import { createScreen } from './screen.js';
import { createTelling } from './telling.js';

const TOOLS = { pencil: 'B', eraser: 'E', fill: 'G', picker: 'I', select: 'S' }, PAINTS = ['pencil', 'eraser', 'fill'];
const HEAVY = 40, CALM = 350, AGAIN = 120, SOME = 8;           // ms what comes of a step may take to be worked out right after it; else it waits for such a pause; looks again so soon while a pointer is held; and looks through other pictures for so long at a time
// What has another name here than where somebody makes a companion.
const HERE = { nameIt: 'play.title', thisDrawing: 'play.colors', changeHow: 'play.changeHow', tipOf: 'skin.tipOf', selectHow: 'play.selectHow', tooMany: 'play.tooMany', tooManyPasted: 'play.tooManyPasted', most: 'play.widest' };

export function createPlayEditor(root, { design, check, itself: its = null, atHand = () => [], clipboard = { piece: null }, onChange = () => {}, onDone = () => {}, onBack = () => {}, tr, nonce, ...given } = {}) {
  const texts = textsWith(tr), t = (key, vars) => texts(HERE[key] ?? key, { name: design.name, ...vars });
  const work = createPlayWork({ design, ...given }, { kept: about => screen.tell(about), changed: what => screen.changed(what), release: () => screen.release(), clipboard });
  const screen = createScreen(root, { t, nonce, check, others: atHand, onBack() { telling.now(); onBack(); }, tools: TOOLS,
    now: work.now, typing: work.typing, undo: orTyped(work.undo), redo: orTyped(work.redo), isTyped, can() { const can = work.can(); return { ...can, undo: can.undo || isTyped() }; }, onStep: step, onUse(_, about) {
      telling.now();
      const keep = work.toKeep(about), draft = keep !== about || keep === work.opening ? draftOf(keep) : undefined;
      told = null;
      const answer = onDone({ ...work.result(about).out, name: about.name, ...(draft && { draft }) }, () => work.now() === about);
      if (!gone && work.now() !== about) { screen.tell(work.now()); telling.now(); }
      return answer;
    },
    design: about => work.result(about).design, reason: about => wrong(work.result(about)), knows: work.known, show,
    draw, line, beside: words, describe, locked: () => (work.state().begins ? t('play.no.none') : null), mirrors: () => work.state().mirrors, hat: work.hat,
    holds(on) { if (on) roomy = null; }, escape, keys });
  let told = work.opening;
  function draftOf(about) {
    if (about === work.opening) return { out: null, name: about.name, why: given.play ? 'opening' : 'none' };
    const { out, draft, problem, begun } = work.result(about);
    return { out: out ?? draft ?? null, name: about.name, why: problem, begun };
  }
  const telling = createTelling(shown => {
    const about = work.toKeep(shown);
    if (told === about) return null;
    told = about;
    const { out, name, why, begun } = draftOf(about), answer = onChange(out, name, why, begun);
    return out || about === work.opening ? answer : Promise.resolve(answer).then(() => false);
  });
  let gone = false, roomy = null;                              // roomy: the tool there was when somebody began to make the pictures larger; that ends with another tool, and with a stroke

  // ---------- showing it ----------
  // After the next frame, when no pointer is held. What comes of a step can take a third of a second to work out, with many
  // large pictures: then it waits until somebody pauses, so that no stroke ever waits for it.
  let took = 0, waits = 0;
  function show(about) {
    clearTimeout(waits); waits = 0;
    if (took > HEAVY && !work.known(about)) waits = setTimeout(late, CALM, about); else build(about);
  }
  function late(about) {
    waits = 0;
    if (gone || about !== (work.trial() ?? work.now())) return;   // (a newer one is on its way)
    if (parts.grid.busy()) { waits = setTimeout(late, AGAIN, about); return; }
    build(about); screen.changed();
  }
  function build(about) {
    const from = performance.now(), isNew = !work.known(about), { design: next, problem, out } = work.result(about);
    if (isNew) took = performance.now() - from;
    if (about === work.now()) {
      telling.now();
      if (work.now() !== about || gone) return;                // (whoever was told did something)
      findElsewhere();
    }
    if (problem === 'none') { played = null; parts.preview.empty(t('play.no.none')); return; }
    if (!next) { played = null; parts.preview.hold(wrong({ problem, at: work.result(about).at })); return; }
    parts.preview.show(next, about);
    if (!same(played, out)) parts.preview.loop(work.id, about, { picture: beginsWith(about) });
    played = out;
    seen = about.pictures;
    if (!itself?.isOpen) recent = null;
  }
  // The animation goes on with the picture that was colored last, so whoever colors sees it at once, also when they have chosen another one
  // since. While the preview can't be seen, that one counts until it is there again. What isn't a step yet is always on the grid.
  let seen = [], played = null, last = work.now().pictures;   // the last paper shown, the file the preview is playing, and the paper after the last step
  let recent = null;                                           // the key of the one that was colored last, until it was seen
  function colored(was, { pictures }) {
    const now = pictures[work.state().open], then = was.find(({ key }) => key === now?.key);
    return then && then.art !== now.art ? now.key : null;
  }
  function step(about) {
    recent = colored(last, about) ?? recent;
    last = about.pictures;
    return telling.step(about);
  }
  function beginsWith(about) {
    const open = colored(seen, about), one = about === work.now() ? recent ?? open : open ?? recent, at = about.pictures.findIndex(({ key }) => key === one);
    return at < 0 ? undefined : at;
  }
  // Why there is nothing to use, in words, or null.
  const numbers = at => at.map(i => i + 1).join(', ');
  const wrong = ({ problem, at, late }) => (!problem ? (late ? t('play.late') : null) : problem === 'wrong' ? t('play.fault') : t(`play.no.${problem}`, { n: at.length, at: numbers(at) }));

  // ---------- the grid ----------
  function draw() {
    const picture = work.picture(), { tool, tip, color, mirror, open, mark } = work.state();
    screen.element.classList.toggle('ed-to-begin', !picture);
    if (!picture) return;
    const { key, w, h: tall, art, colors, before, held } = picture, paints = PAINTS.includes(tool);
    parts.grid.show({ key, art, colors, before, tools: true, label: t('play.grid', { w, h: tall, i: open + 1, n: work.now().pictures.length }) });
    if (held) parts.grid.hold(held.squares, held.color);
    parts.grid.pen({ color: tool === 'eraser' || !paints ? null : color, tip: !paints ? (tool === 'picker' ? 1 : 0) : tool === 'fill' ? 1 : tip, mirror: paints && mirror });
    parts.grid.select(work.selected());
    parts.grid.marks(work.marks().map(one => ({ ...one, label: t('mark.head'), name: t('row.head'), away: t('putBack') })), mark);
  }
  function describe([c, r]) { return t('at', { c: c + 1, r: r + 1, color: colorName(t, work.colorAt([c, r])) }); }

  // ---------- the same in all pictures ----------
  // How many more pictures have the place somebody just colored. It's looked for only once the stroke is shown, a little at a
  // time, and stays there while they go on coloring this picture.
  let elsewhere = null, looks = 0;                             // elsewhere: { run, n, all }
  function findElsewhere() {
    clearTimeout(looks);
    if (gone || parts.grid.busy() || work.trial()) return;     // (once it's free again this is asked anew)
    const was = elsewhere, next = work.elsewhere(SOME);
    if (next === undefined) { looks = setTimeout(findElsewhere); return; }
    elsewhere = next && { run: work.state().run, ...next };
    if (elsewhere?.run !== was?.run || elsewhere?.n !== was?.n || elsewhere?.all !== was?.all) line();
  }

  // ---------- the line over the grid ----------
  function line() {
    if (work.state().begins) { begins(); return; }
    const { tool, message, before, run } = work.state(); if (roomy !== tool) roomy = null;
    const plain = (called, label, press, title) => button({ name: called, label, title, cls: 'ed-small', focus: `do:${called}`, press }), paste = work.canPaste() && plain('paste', t('paste'), pasted);
    const larger = (where, text) => { const why = work.fits(where); return button({ name: 'plus', label: text, text, cls: 'btn ed-larger', focus: `more:${where}`, why: why && t(why === 'fly' ? 'play.flyRoom' : 'most', { n: 48 }), press: () => work.more(where) }); };
    let choices;
    if (message?.at === 'top') choices = h('p', { class: 'ed-words', role: 'status' }, t(message.key, message.vars));
    else if (roomy) choices = [larger('top', t('play.moreTop')), larger('sides', t('play.moreSides'))];
    else if (tool === 'select') choices = work.selected() ? h('div', { class: 'ed-chosen' }, [plain('across', t('flipAcross'), () => work.flip('across')), plain('over', t('flipOver'), () => work.flip('down')), plain('copy', t('copy'), () => work.copy(), t('copyHow')), plain('cut', t('cutOut'), () => work.copy(true)), paste, plain('trash', t('empty'), work.empty)])
      : [h('p', { class: 'ed-hint' }, t('selectHow')), paste];
    else choices = screen.choices();
    const offer = !roomy && message?.at !== 'top' && run && elsewhere?.run === run ? elsewhere : null, how = offer?.all ? 'play.inAll' : 'play.inMore', about = offer && { n: offer.all ? work.now().pictures.length : offer.n };
    redraw(parts.top, choices, offer && button({ name: 'becomes', label: t(how, about), title: t('play.inAllHow'), text: [h('span', { class: 'ed-full' }, t(how, about)), h('span', { class: 'ed-brief' }, t(`${how}Short`, about))], cls: 'btn ed-offer', focus: 'do:everywhere', press: () => work.repeat() }), h('span', { class: 'ed-grow' }),
      button({ name: 'behind', label: t('play.before'), title: t('play.beforeHow'), text: t('play.before'), cls: 'btn ed-short', focus: 'do:before', on: before, press: () => work.before(!work.state().before) }),
      button({ name: 'size', label: t('play.more'), title: t('play.moreHow'), text: t('play.more'), cls: 'btn ed-short', focus: 'do:more', on: !!roomy, press: () => { roomy = roomy ? null : work.state().tool; work.no(); } }));
    pictures();
  }
  function pasted() { work.paste(); parts.grid.focus(); }

  // ---------- its pictures, and all that is one for all of them ----------
  function pictures() {
    const { message, as } = work.state(), about = work.now(), at = message?.at === 'row' ? message : null, forMoment = at?.key.startsWith('play.not.'), says = at && t(at.key, at.vars);
    const row = work.row(), [{ pace, ms }] = row.pictures, isOne = row.pictures.every(one => one.ms === ms);
    parts.row.show(row, { says: forMoment ? null : says });
    parts.card.show({ moments: work.moments(), as, hit: row.hit, open: row.open, alone: row.pictures.length < 2, pace: isOne ? pace : null, ms: isOne ? ms : null, back: about.back, clock: work.clock(), says: forMoment ? says : null, hidden: !!work.open('color') });
  }

  // What is typed for a time and doesn't count yet goes with Undo and with Redo, and nothing else does.
  function isTyped() { return parts.row.isTyped() || parts.card.isTyped(); }
  function orTyped(does) { return () => { if (isTyped()) { parts.row.forget(); parts.card.forget(); } else does(); }; }

  // ---------- how it begins ----------
  let start = null, isChosen = false, isAnew = false;          // isChosen: its pictures were chosen in here; isAnew: “Begin again” led to the choice
  function begins() {
    const { as, isSaid, message } = work.state(), n = work.now().pictures.length, moments = work.moments(), isNew = !start;
    const no = (key, vars) => t(key === 'play.not.size' ? 'play.not.sizeYet' : key, vars), why = moments.find(one => one.as === as)?.why ?? 'kind';
    start ??= createPlayStart(screen.body, { t, name: design.name, on: { moment: work.moment, look: work.look, stay: work.stay, begin(id, from) { isChosen = true; work.begin(id, from); parts.grid.focus(); } } });
    start.show({ ...work.templates(), free: work.free(), moments, as: isSaid ? as : null, goes: n, says: message?.at === 'row' ? no(message.key, message.vars) : null, none: moments.every(one => one.why) ? t('play.cant') : no(`play.not.${why}`) });
    if (isNew) { itself?.close(); itself?.at({ ...start.room, key: 'begin:itself' }); parts.preview.rest(true); start.focus(); }
  }

  // (The pictures stay as they are behind the choice, and are kept when somebody leaves from there.)
  function back() {
    if (start && itself?.isOpen) { itself.close(true); return true; }
    if (work.state().begins) { if (!isAnew || !work.now().pictures.length) return false; work.stay(); return true; }
    if (!isChosen || screen.using()) return false;
    isAnew = false;
    work.anew();
    return true;
  }

  // ---------- what there is to say about it ----------
  let said = null;
  function words() {
    if (start && !work.state().begins) { const had = start.hasKeyboard(); itself?.close(); start.destroy(); start = null; parts.preview.rest(false); if (had) parts.grid.focus(); }
    const about = work.now();
    if (work.state().begins || !work.known(about)) return;
    const { problem, at, less, late, seconds, eyes, mirrored } = work.result(about);
    const all = screen.fault() === about ? t('play.fault') : problem ? wrong({ problem, at }) : sentences(
      late && t('play.late'), seconds && t('play.seconds', { n: Math.round(seconds) }), less.includes('ms') && t('play.less.ms'), less.includes('times') && t('play.less.times'),
      eyes && t(eyes.all ? 'play.stares' : 'play.staresIn', { n: eyes.at.length, at: numbers(eyes.at) }), mirrored && t('play.mirrored'));
    if (all !== said) { said = all; parts.preview.say(said || null); }
  }

  // ---------- keys ----------
  // The innermost thing first.
  function escape() {
    const { message, mark, begins: isStart } = work.state();
    if (isStart) return back();
    if (message) work.no(); else if (mark) work.hold(null); else if (work.selected()) work.unselect(); else if (roomy) { roomy = null; work.no(); } else return false;
    return true;
  }
  function keys(e, key, command) {
    if (work.state().begins) return !command && !e.altKey && key.length === 1 && key !== ' ';   // (there is no tool to take yet)
    // Copying, in the editor's own clipboard. (Without anything to copy or to paste the keys are the browser's.)
    if (command && !e.altKey && !e.shiftKey && (key === 'v' ? work.canPaste() : ['c', 'x'].includes(key) && work.selected())) { if (!e.repeat) { if (key === 'v') pasted(); else work.copy(key === 'x'); } return true; }
    if (command || e.altKey) return false;
    if (key === ',' || key === '.') { work.turn(key === ',' ? -1 : 1); return true; }
    if (e.repeat || !['Delete', 'Backspace'].includes(e.key)) return false;
    if (work.state().mark) work.away(); else if (work.selected()) work.empty(); else return false;
    return true;
  }

  const parts = screen.begin(work), itself = its && createItself({ t, its, moment: () => (start && !work.state().isSaid ? null : work.state().as), element: screen.element });
  Object.assign(parts, { row: createRow(parts.under, { t, on: { open(i) { work.show(i); parts.grid.reveal(); }, add: () => work.add(), shift(i, to) { settle(); work.shift(i, to); }, remove: work.remove, time: work.time, done: toGrid, typed: screen.showBar } }), card: createPlayCard(parts.beside, { t, on: { moment: work.moment, hit: work.hit, time: ms => work.time(ms), done: toGrid, typed: screen.showBar, back: work.thereAndBack, often: work.often, anew() { isAnew = true; work.anew(); } } }) });
  itself?.at({ ...parts.preview.room, key: 'itself', back: t('itself.back'), covers(on) { if (!on && seen === work.now().pictures) recent = null; parts.preview.room.covers(on); } });
  screen.element.classList.add('ed-play');
  screen.changed(); focus();

  function focus() { if (start) start.focus(); else screen.focus(); }
  function toGrid() { parts.grid.focus({ stays: true }); }
  function settle() { parts.row.settle(); parts.card.settle(); work.settle(); }
  return {
    now() { settle(); const { out, draft, problem, begun } = work.result(); telling.now(); return { out: out ?? draft ?? null, name: work.now().name, problem, begun }; },
    loss() {
      const about = work.toKeep(work.now());
      return about !== work.opening && work.known(about) && work.result(about).problem === 'wrong' ? t('play.fault') : null;
    },
    using: screen.using, kept(value) { if (!telling.waits()) screen.kept(value); }, focus, back,
    destroy() { settle(); gone = true; clearTimeout(waits); clearTimeout(looks); telling.end(); itself?.destroy(); parts.preview.loop(null); screen.destroy(); telling.now(); parts.row.destroy(); start?.destroy(); },
  };
}
