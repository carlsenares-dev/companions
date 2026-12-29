// The same choices as in the body editor, read from the used drawing.
// Keep what was picked separate from what can be shown today.
import { importMoves } from '../engine/abilities.js';
import { MADE_MOVES } from '../engine/made-moves.js';
import { ATTACKS, SLEEPS, WALKS } from '../ui/content.js';
import { tileFrame } from './animation-still.js';
import { createFilms } from './editor/films.js';
import { keyOf, momentsOf, UP } from './editor/moves.js';
import { GENERAL, STAND, withMove } from './film-moves.js';

const styles = { walk: WALKS, sleep: SLEEPS, attack: ATTACKS };
function nameKey(as, id) {
  if (id === GENERAL) return 'editor.general';
  if (id === null) return as === 'pointer' ? 'editor.jumpsAtIt' : as === 'fly' ? 'editor.fliesItself' : 'style.walk.hop';
  return Object.hasOwn(styles[as] ?? {}, id) ? `style.${as}.${id}` : `ability.${id}`;
}

export function readyActions(source, design) {
  return momentsOf(source, design).map(({ as, several, tiles, on, waits, own }) => {
    const chosen = source.picks[as];
    const moves = [...tiles, ...waits.filter(wait => !tiles.some(tile => tile.id === wait.id))];
    return { as, several, fallback: on.map(id => nameKey(as, id)), tiles: moves.map(({ id, needs, stays, on }) => {
      const chosenHere = chosen === undefined ? on : id === GENERAL ? on && !own.length && !waits.length : [chosen].flat().includes(id);
      return { as, id, key: keyOf(as, id), nameKey: nameKey(as, id), needs, stays, on: !!chosenHere, plays: !!on };
    }) };
  });
}

let names;
export function loadActionNames() {
  return names ??= importMoves(Object.entries(MADE_MOVES).flatMap(([id, entry]) =>
    entry.as.map(as => ({ moves: { [as]: ['idle', 'travel'].includes(as) ? [id] : id } }))));
}

const moveOf = ({ as, id, needs }) => needs ? STAND : as === 'fly' ? { as: 'travel', id: UP } : { as, id };
export const showAction = (base, tile) => withMove(base, moveOf(tile));

// One worker for the visible page. Reuse the canvases when only a mark
// changed. The worker itself remembers pictures by body and move.
export function actionPictures(bare) {
  const films = typeof Worker === 'function' && typeof IntersectionObserver === 'function' ? createFilms() : null;
  const canvases = new Map();
  let last, shown;
  return {
    show(owner, rows) {
      const design = bare(owner), frame = tileFrame(design);
      if (design !== last) { films?.drawing(design); last = design; }
      const keys = rows.map(row => row.id + (row.ready.needs ? ' stand' : '')).join(' ');
      if (keys === shown?.keys && frame === shown.frame) return canvases;
      shown = { keys, frame };
      const tiles = rows.map(({ id, ready }) => {
        if (!canvases.has(id)) canvases.set(id, document.createElement('canvas'));
        const canvas = canvases.get(id);
        if (canvas.width !== frame.w || canvas.height !== frame.h) [canvas.width, canvas.height] = [frame.w, frame.h];
        const move = moveOf(ready);
        return { key: move === STAND ? 'stand' : id, move: { ...move, scale: frame.scale }, canvas };
      });
      films?.tiles(tiles);
      return canvases;
    },
    destroy() { films?.destroy(); },
  };
}
