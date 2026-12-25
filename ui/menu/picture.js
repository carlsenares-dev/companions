// The big picture on top of a page: the companions it is about. A page only leaves a place free (.little-place) and says what is to be
// seen there; this lies over that place, whichever page is open, because what is in it would begin anew if it were moved in the document.
// Here they stand still, in which clothes and skins are tried on all the same.
//
//   const picture = createPicture(root, { scene, label, pick, nameOf })
//   picture.put(place, wants)      after every change: the free place (null: this page has none) and what is to be seen (null: nothing
//                                  now): { scene, cast: [{ id, design, settings }], front, size, hidden, pick }
//   picture.play(id, key, how)     a move: { played, reason }, reason 'still' when nothing can move in here
//   picture.halt(), picture.snow(on)
//   picture.shows(id, key)         false for the few moves that can't be seen in here
//   picture.lives                  whether a move can be shown now
//   picture.dress()                the menu's colors are other ones now
//   picture.rest(on)               covered by something, or in the background
//   picture.destroy()
//
//   root        what it is laid into, positioned, with the menu's custom properties
//   pick(id)    one of them was clicked. nameOf(id): what stands over one that the pointer is on
import { lookFor } from '../../engine/skins.js';
import { whenLost } from '../lost.js';
import { pic } from './pics.js';
import { draw, h } from './tree.js';

export function createPicture(root, { pick = () => {}, nameOf = id => id } = {}) {
  const host = Object.assign(document.createElement('div'), { className: 'little away' });
  host.setAttribute('aria-hidden', 'true');                    // (whoever is there stands in the list and on the page, too)
  root.append(host);
  let place = null, wants = null;

  function lay() {
    const base = host.offsetParent;
    if (!place || !base) return;
    const at = place.getBoundingClientRect(), from = base.getBoundingClientRect();
    Object.assign(host.style, { left: `${at.left - from.left}px`, top: `${at.top - from.top}px`, width: `${at.width}px`, height: `${at.height}px` });
  }
  // One alone is as large as fits, several as large as they are on the screen.
  function show() {
    host.classList.toggle('away', !place || !wants);
    if (!place || !wants) return;
    const { cast, size, hidden } = wants, high = Math.max(40, host.clientHeight - 56), wide = Math.min(high * 1.4, host.clientWidth / cast.length - 12);
    draw(host, cast.map(({ id, design, settings }) => h('span', { key: id, class: `stands${hidden ? ' off' : ''}`, title: wants.pick ? nameOf(id) : null, onclick: () => { if (wants.pick) pick(id); } },
      pic({ design }, { w: Math.floor(wide), h: high, look: lookFor(design, (settings.worn ?? settings).skin, settings.paint), outfit: settings.outfit, most: cast.length > 1 ? size : 8 }))));
  }
  const sizes = new ResizeObserver(() => { lay(); show(); }), unheard = whenLost(show);
  sizes.observe(root);

  return {
    put(where, next) { if (where !== place) { if (place) sizes.unobserve(place); if (where) sizes.observe(where); place = where; } wants = where ? next : null; lay(); show(); },
    play: async () => ({ played: false, reason: 'still' }),
    halt() {}, snow() {}, dress() {}, rest() {},
    shows: () => true,
    lives: false,
    destroy() { unheard(); sizes.disconnect(); host.remove(); },
  };
}
