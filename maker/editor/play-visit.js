// Drawing an animation for the companion that is being made: the editor of animations (play-editor.js) in the place of the
// companion's whole editor (editor.js), until somebody is through with it. That stays on the page meanwhile, hidden, since the frame of
// its preview would be empty once it was taken off. The other one stands before it, so whoever looks for the editor on the page
// finds the one that can be seen. The menu around both (ui/drawing.js) goes on as if there were one.
//
//   const visits = createVisits({ t, tr, nonce, check, others, clipboard, element, leave, built, tell, hide, back })
//   visits.open(id, as, from)       to the one with that id, or to a new one (null), for the moment `as` if there is one already.
//                                   from: the key (data-focus) of what was pressed
//   visits.now()                    the companion with the animation in it, all that is on the grid included. null: nobody is there
//   visits.using(), visits.kept(value), visits.focus(), visits.destroy()      as in editor.js, for as long as somebody is there
//
// tr to clipboard: as in editor.js. element: the companion's editor. Besides:
//   leave()          what is open there is kept. Gives the companion as it is then, { source, name }, or null: nobody can go now
//   built(about)     what the build step makes of it
//   tell(about)      tells the host of a draft, and gives its answer. No step of the companion's
//   hide(on)         it can't be seen from now on, or can be again: whatever moves there rests
//   back({ source, id, used, says, begun, isTold, from })      somebody is through with it. source: the companion with it, the very one from the
//                    beginning when nothing is different. The rest is for visited in work.js; isTold: the host was told of drafts meanwhile
//
// What the host is told, and what stays on every way out, is in play-draft.js. Back and "Use it" stay here for as long as the
// companion can't have the animation as it is: the bar says why, and somebody can make it smaller.
import { newMadeId } from '../../engine/made-name.js';
import { h } from '../../ui/dom.js';
import { playToOpen } from '../source.js';
import { nextName } from './own-moves.js';
import { createPlayDraft } from './play-draft.js';
import { createPlayEditor } from './play-editor.js';
import { GO_BACK } from './start.js';

const WORDS = { colors: 'own.colors', file: 'own.file' };      // why the companion can't have it as it is

export function createVisits({ t, tr, nonce, check, others, clipboard, element, leave, built, tell, hide, back }) {
  let visit = null;                                            // { place, editor, draft, id, from, name, scrolled }

  function open(id, as, from) {
    const about = visit ? null : leave(), given = about && playToOpen(about.source, built(about).design, id);
    if (!given) return;
    const { play } = given, which = play?.id ?? newMadeId(), name = play?.name ?? nextName(about.source, n => t('own.name', { n }));
    // (As large as what it stands in, without being anything itself.)
    const place = h('div', { style: { display: 'contents' } }), mine = { place, editor: null, id: which, from, name: about.name, scrolled: scrolledIn(element) };
    mine.draft = createPlayDraft({ source: about.source, name: about.name, id: which, tell: source => tell({ source, name: about.name }) });
    const isOpen = () => visit === mine;
    place.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();                                     // (whatever is around it would take it for the companion's)
      if (e.defaultPrevented || e.isComposing || e.repeat) return;
      e.preventDefault();
      goBack(mine);
    });
    // Escape where nothing of the editor has the keyboard, while it is asked how it begins: as if it had. (It's told to that page alone, and
    // it doesn't travel up.)
    place.addEventListener(GO_BACK, e => { e.preventDefault(); e.target.dispatchEvent(new e.target.ownerDocument.defaultView.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); }, true);
    visit = mine;
    element.before(place);
    element.hidden = true; hide(true);
    try {
      mine.editor = createPlayEditor(place, { ...given, as: play?.as ?? as ?? undefined, name, id: which, check, atHand: others, clipboard, tr, nonce,
        onChange: (out, _, why, begun) => (isOpen() ? answerOf(mine, out, why, begun) : null), onDone: () => { if (isOpen()) use(mine); }, onBack: () => { if (isOpen()) goBack(mine); } });
    } catch (error) { shut(mine); throw error; }
  }

  // What the bar says of a step, as onChange in editor.js: a host that gives no promise has nothing said about it.
  async function answerOf(mine, out, why, begun) {
    try { const answer = mine.draft.take(out, why, begun); return typeof answer?.then === 'function' ? await answer : null; }
    catch (error) { throw error.problem ? new Error(t(WORDS[error.problem] ?? 'play.fault')) : error; }
  }

  // ---------- back ----------
  function shut(mine) {
    const { place, editor, scrolled } = mine;
    visit = null;                                              // (first: closing it says once more what there is)
    editor?.destroy(); place.remove();
    element.hidden = false;
    for (const [el, left, top] of scrolled) { el.scrollLeft = left; el.scrollTop = top; }
    hide(false);
  }
  function through(mine, { source, used = false, says = null, begun = false }) {
    const { id, from, draft } = mine;
    shut(mine);
    back({ source, id, used, says, begun, isTold: draft.isTold(), from });
  }
  // (While "Use it" is under way it goes back by itself in a moment, and with everything there is.)
  function goBack(mine) {
    if (mine.editor.using()) return;
    mine.editor.now();
    if (visit !== mine) return;                                // (whoever was told of the last stroke closed it all)
    if (!mine.draft.problem()) through(mine, mine.draft.back());
  }
  function use(mine) {
    const { out } = mine.editor.now(), { source, says, problem, begun } = mine.draft.used(out);   // (what was colored since it was pressed is part of it, as far as it can be shown)
    if (!problem && visit === mine) through(mine, { source, used: true, says, begun });
  }

  return {
    open, isOpen: () => !!visit,
    loss() { const why = visit?.draft.problem(); return why ? t(WORDS[why] ?? 'play.fault') : null; },
    now() { const mine = visit; mine?.editor?.now(); return mine && { source: mine.draft.now(), name: mine.name }; },
    using: () => visit?.editor?.using() ?? null,
    // (While the companion can't have it, or it can't be shown, that is what the bar says, whatever became of a draft from before.)
    kept(value) { if (visit.draft.isNewest()) visit.editor?.kept(value); },
    focus() { visit.editor?.focus(); },
    // (The host has to hear of the last stroke, and may close it once more when it does.)
    destroy() {
      const mine = visit;
      mine?.editor?.now();
      if (!mine || visit !== mine) return;
      visit = null;
      mine.editor?.destroy(); mine.place.remove();
    },
  };
}
// Where everything in it is scrolled to: a browser forgets that of what it doesn't show.
const scrolledIn = element => [...element.querySelectorAll('*')].filter(el => el.scrollLeft || el.scrollTop).map(el => [el, el.scrollLeft, el.scrollTop]);
