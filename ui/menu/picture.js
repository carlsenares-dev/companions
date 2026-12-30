// The big picture on top of a page: the companions it is about, alive. A page only leaves a place free (.little-place) and says what
// is to be seen there; this lies over that place, whichever page is open, because what is in it would begin anew if it were
// moved in the document or taken out.
//
// Alive it is a frame with a runtime of its own, which the host brings (`scene`: createScene in maker/scene-link.js). A host may
// have none, and a frame can come late, never, or be lost. Then the same companions stand there in a still picture (still.js),
// in which clothes and skins are tried on all the same, and the menu goes on. Only moves can't be shown then.
//
//   const picture = createPicture(root, { scene, label, pick, nameOf, onState })
//   picture.put(place, wants)      after every change: the free place (null: this page has none) and what is to be seen (null:
//                                  nothing now), as scene.show takes it, and `pick`: whether a click on one leads to its page
//   picture.play(id, key, how)     a move: { played, reason }, as scene.play; reason 'still' when nothing can move in here
//   picture.halt(), picture.snow(on)
//   picture.shows(id, key)         false for the few moves that can't be seen in here
//   picture.lives                  whether a move can be shown now
//   picture.retry()                whoever couldn't be shown is asked for anew
//   picture.dress()                the menu's colors are other ones now
//   picture.rest(on)               covered by something, or in the background
//   picture.destroy()
//
//   root        what it is laid into, positioned, with the menu's custom properties (TOKENS)
//   pick(id)    one of them was clicked. nameOf(id): what stands over one that the pointer is on
//   onState({ state, missing })      every state of the scene, as in scene-link.js, for whoever has to wait for "shown" (may be left out)
//
// Nothing in the frame can be clicked: a file dropped on it, a turn of the wheel or the keyboard after a click would be gone from
// the menu. So this element takes the pointer, asks the frame who is there, and everything else goes on as on the page around it.
import { whenLost } from '../lost.js';
import { createStill } from './still.js';

const LATE = 1200;               // ms another scene may take to come until the still picture is shown for it
const CLICK = 6;                 // how far a pointer moves in a click, at most
const TOKENS = { color: ['stage', 'cloud', 'floor', 'shelf', 'stage-window', 'stage-window-bar', 'stage-text', 'stage-shade'], height: ['floor-high', 'stage-window-edge'] };

export function createPicture(root, { scene: createScene = null, label = '', pick = () => {}, nameOf = id => id, onState = () => {} } = {}) {
  const make = (tag, name) => Object.assign(document.createElement(tag), { className: name });
  const host = make('div', 'little away'), live = make('div', 'little-live'), canvas = make('canvas', 'little-still'), sign = make('div', 'little-name'), probe = make('div', '');
  host.setAttribute('aria-hidden', 'true');                    // (whoever is there stands in the list and on the page, too)
  sign.hidden = true; probe.hidden = true;
  host.append(live, canvas, sign, probe);
  root.append(host);
  const still = createStill(canvas);
  let place = null, wants = null, tokens = {};                 // the free place, what is to be seen there, and the look as it is now
  let state = 'loading', missing = [], mode = 'still', resting = false, due = 0, late = 0;   // of the frame, and which of the two is seen: 'live', 'still' or for a moment 'changing', neither
  let pressed = null;

  let scene = null;
  try { scene = createScene?.(live, { label, onState: heard, onOver: over => { if (mode === 'live') tell(over.id ? over : null); } }) ?? null; } catch (e) { console.error(e); }   // (then there is none)
  function heard(now) {
    ({ state, missing = [] } = now);
    due = state === 'changing' ? Date.now() + LATE : 0;
    waitForScene();
    onState(now);
  }
  // Time out of sight counts too. When it comes back the still picture can be due already.
  function waitForScene() {
    clearTimeout(late);
    if (resting || document.hidden) return;
    const left = due - Date.now();
    if (left > 0) late = setTimeout(() => { due = Date.now(); show(); }, left);
    show();
  }
  document.addEventListener('visibilitychange', waitForScene);

  // ---------- which of the two is seen ----------
  const canLive = () => !!scene && !!wants && state !== 'loading' && !wants.cast.every(({ id }) => missing.includes(id));
  function show() {
    if (canLive() && state === 'shown') mode = 'live'; else if (!canLive() || (due && Date.now() >= due) || mode === 'still') mode = 'still'; else mode = 'changing';
    host.classList.toggle('away', !place || !wants);
    host.classList.toggle('changing', mode === 'changing');
    host.toggleAttribute('data-still', mode === 'still');
    if (mode !== 'live') tell(null);
    if (mode === 'still') draw();
  }
  function draw() {
    if (!wants || resting || document.hidden) return;
    const { width, height } = host.getBoundingClientRect();
    still.draw(wants, { width, height, floorHigh: Number.parseFloat(tokens['floor-high']) || 0, shade: tokens['stage-shade'], shelf: tokens.shelf });
  }

  // ---------- where it lies ----------
  function lay() {
    const base = host.offsetParent;
    if (!place || !base) return;
    const at = place.getBoundingClientRect(), from = base.getBoundingClientRect(), was = [host.style.width, host.style.height].join();
    // (From the side where reading begins, as everything else on the page: so it goes to the other side with it.)
    const left = at.left - from.left - base.clientLeft + base.scrollLeft, start = getComputedStyle(base).direction === 'rtl' ? base.clientWidth - left - at.width : left;
    Object.assign(host.style, { insetInlineStart: `${start}px`, top: `${at.top - from.top - base.clientTop + base.scrollTop}px`, width: `${at.width}px`, height: `${at.height}px` });
    if (mode === 'still' && was !== [host.style.width, host.style.height].join()) draw();
  }
  const sizes = new ResizeObserver(lay);
  sizes.observe(root);
  function put(where, next) {
    if (where !== place) { if (place) sizes.unobserve(place); if (where) sizes.observe(where); place = where; }
    wants = where ? next : null;
    lay();
    scene?.show(wants);
    show();
  }

  // ---------- the pointer ----------
  const inHere = ({ clientX, clientY }) => { const { left, top } = host.getBoundingClientRect(); return [clientX - left, clientY - top]; };
  // Who the pointer is on says its name, where a click leads to its page.
  function tell(over) {
    const named = over && wants?.pick ? nameOf(over.id) : null;
    host.classList.toggle('on-one', !!named);
    sign.hidden = !named;
    if (!named) return;
    sign.textContent = named;
    const { x, y, width } = over.box, half = sign.offsetWidth / 2 + 4;
    Object.assign(sign.style, { left: `${Math.max(half, Math.min(x + width / 2, host.clientWidth - half))}px`, top: `${Math.max(sign.offsetHeight + 2, y - 3)}px` });
  }
  host.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;                 // (a finger isn't over anything: it's gone when it lets go)
    const at = inHere(event);
    if (mode === 'still') tell(still.at(...at)); else scene.points(at);
  });
  host.addEventListener('pointerleave', () => { scene?.points(null); tell(null); });
  host.addEventListener('pointerdown', event => { pressed = inHere(event); });
  host.addEventListener('click', async event => {
    const at = inHere(event), from = pressed ?? at;
    pressed = null;
    if (!wants?.pick || Math.hypot(at[0] - from[0], at[1] - from[1]) > CLICK) return;
    const found = mode === 'still' ? still.at(...at) : await scene.at(at);
    if (found && wants?.pick) pick(found.id);
  });

  // ---------- the look ----------
  // The tokens as they come out here: one can be made of others, or be another in the dark.
  function dress() {
    const all = getComputedStyle(host), its = getComputedStyle(probe);
    tokens = {};
    for (const [side, names] of [['color', TOKENS.color], ['height', TOKENS.height]]) for (const name of names) {
      if (!all.getPropertyValue(`--${name}`).trim()) continue;
      probe.style[side] = `var(--${name})`;
      tokens[name] = its[side];
    }
    scene?.dress(tokens);
    if (mode === 'still') draw();
  }
  const systems = ['(prefers-color-scheme: dark)', '(forced-colors: active)'].map(one => matchMedia(one)), unheard = whenLost(() => { if (mode === 'still') draw(); });
  for (const one of systems) one.addEventListener('change', dress);
  dress(); show();

  return {
    put, dress,
    async play(id, key, how) { return canLive() ? scene.play(id, key, how) : { played: false, reason: 'still' }; },
    halt() { scene?.halt(); },
    retry() { scene?.retry(); },
    snow(on) { scene?.snow(on); },
    shows: (id, key) => scene?.shows(id, key) ?? true,
    get lives() { return canLive(); },
    rest(on) {
      if (resting !== on) {
        resting = on;
        waitForScene();
      }
      scene?.rest(on);
    },
    destroy() {
      clearTimeout(late);
      document.removeEventListener('visibilitychange', waitForScene);
      for (const one of systems) one.removeEventListener('change', dress);
      unheard(); sizes.disconnect();
      scene?.destroy();
      host.remove();
    },
  };
}
