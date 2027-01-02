// The menu's part for trying things, only in test versions (../has-trials.js): a row in Settings that opens a window over the menu. There one chooses
// who and what, and Start makes it happen at once. Its words are English only.
//
//   designs()            everybody's, by id      nameOf(id)            as the menu calls them
//   isOn(id)             on the screen?          putOnScreen(id, on)   the menu's own switch
//   ask(id, key, how)    a Show me of the app's: { played, reason }
import { h } from '../../ui/dom.js';
import { options } from './fight-choices.js';
import { MODES, pack } from './choice.js';

const COMES = 15000, AGAIN = 500;                           // ms: so long somebody may take to come on the screen, and how often it is asked for meanwhile
const CALM = [{ id: 'spread', word: 'Calm modes: somebody sets out for a roomier place' }];
const WHY = {
  absent: who => `${who} isn't on that screen.`, busy: who => `${who} is busy (held, asleep, at home or in a fight). Try again in a moment.`, impossible: () => "These two can't do that.",
  fights: () => "The fights couldn't be loaded.", mode: () => 'Only in Ambient and Relaxed (Ruhig, Entspannt).', room: () => 'There is no roomier place just now.', paused: () => 'The companions are hidden or paused.',
};

export function createTrials({ designs, nameOf, isOn, putOnScreen, ask, wait = ms => new Promise(go => setTimeout(go, ms)), now = () => performance.now() }) {
  let choice = {}, dialog = null, says = '', running = false;

  // What there is to choose now. Whatever doesn't go together has been put right by `options`.
  function there() {
    const all = options(designs(), MODES.includes(choice.do) ? { ...choice, do: undefined } : choice);
    choice = MODES.includes(choice.do) ? { ...all.choice, do: choice.do } : all.choice;
    return all;
  }
  const picks = (label, key, list) => h('label', {}, h('span', {}, label), h('select', { onchange: ({ target }) => { choice = { ...choice, [key]: target.value || null }; draw(); } },
    list.map(({ id, word, disabled }) => h('option', { value: id ?? '', selected: (choice[key] ?? '') === (id ?? ''), disabled: Boolean(disabled) }, word))));
  const people = ids => ids.map(id => ({ id, word: nameOf(id) }));
  function draw() {
    if (!dialog) return;
    const { things, doers = [], rows = {}, thirds = [], who } = there(), calm = MODES.includes(choice.do), side = at => nameOf(choice[at]);
    dialog.querySelector('form').replaceChildren(
      picks('What', 'do', [...things, ...CALM]),
      ...(calm ? [] : [
        picks('On the left', 'left', people(who.left)), picks('On the right', 'right', people(who.right)),
        doers.length ? picks('Who does it', 'by', doers.map(at => ({ id: at, word: side(at) }))) : null,
        ...Object.entries(rows).map(([key, list]) => picks(key[0].toUpperCase() + key.slice(1), key, list)),
        thirds.length ? picks('And', 'third', people(thirds)) : null,
        picks('Who wins', 'winner', [{ id: null, word: 'Chance' }, ...['left', 'right'].map(at => ({ id: at, word: side(at) }))]),
      ].filter(Boolean)),
      h('button', { type: 'submit', disabled: running }, 'Start'), h('p', { role: 'status' }, says));
  }

  // Whoever is needed comes on the screen first, as with the menu's switch, and stays there.
  async function start() {
    if (running) return;
    running = true; says = 'Starting …'; draw();
    try {
      const calm = MODES.includes(choice.do), asked = { ...choice }, needed = calm ? [] : [asked.left, asked.right, asked.third].filter(Boolean);
      for (const id of needed) if (!isOn(id)) await putOnScreen(id, true);
      const id = calm ? Object.keys(designs()).find(isOn) : asked.left, until = now() + COMES;
      if (!id) { says = 'Nobody is on the screen.'; return; }
      for (;;) {
        const answer = await ask(id, 'trial', { with: calm ? null : asked.right, what: pack(calm ? { do: asked.do } : asked) });
        if (answer?.played) { says = 'There it is.'; return; }
        const [why, about] = String(answer?.reason ?? 'error').split(':');
        if (why === 'absent' && now() < until) { await wait(AGAIN); continue; }
        says = WHY[why]?.(about ? nameOf(about) : 'Somebody') ?? `It didn't work (${why}).`;
        return;
      }
    } catch { says = "It didn't work."; } finally { running = false; draw(); }
  }

  function open() {
    if (document.querySelector('dialog')) return;            // (clicked twice)
    says = '';
    dialog = h('dialog', { class: 'licenses trials', 'aria-label': 'Try something', lang: 'en', onclose: () => { dialog.remove(); dialog = null; } },
      h('link', { rel: 'stylesheet', href: new URL('trials.css', import.meta.url).href }),
      h('header', {}, h('h2', {}, 'Try something'), h('button', { type: 'button', onclick: () => dialog.close() }, 'Close')),
      h('form', { onsubmit: event => { event.preventDefault(); start(); } }));
    draw();
    document.body.append(dialog);
    dialog.showModal();
  }
  return { start, open, choose: more => { choice = { ...choice, ...more }; }, said: () => says,
    row: { key: 'trials', label: 'Try something', hint: 'Only in test versions', text: 'Open', go: open } };
}
