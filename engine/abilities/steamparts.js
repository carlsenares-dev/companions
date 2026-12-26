// Steam's white exhaust and small client cards, shared by its own moves.
import { clockNow } from '../clock.js';
import { env } from '../core.js';
import { aboveHead } from '../companion.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { drawPill, unitOf } from './badge.js';
import { wisp } from './smokering.js';

export const VAPOR = ['#EEF5FA', '#C8DAE6', '#A7C1D3', '#FFFFFF'];
export const CLOUD = sprite('..WWW..\n.WWWWW.\nWWWWWWW\n.WWWww.\n..www..', { W: '#F4FAFF', w: '#C4D9E7' }, -3, -2);
export function exhaust(me, n = 3) {
  wisp(me, { x: me.x - (me.face || 1) * 4 * me.s, y: me.y - me.jump + me.bob - 7 * me.s }, n, VAPOR);
}

// A piston cycles as one bearing turns. The icon itself keeps its clean silhouette.
export function crank(me, phase = clockNow() / 100) {
  me.pose.variant = 'crank' + ((Math.floor(phase) % 4 + 4) % 4);
}

export function clientCard(me, opts = {}) {
  const card = { kind: 'steamCard', redraw: 'still', owner: me, k: 0, alpha: 1, icon: 'star', text: '',
    color: '#263C50', ink: '#D9E8F3', iconInk: '#F4D36D', ...opts,
    drawFront() {
      const q = card.at?.() || aboveHead(me) || { x: me.x, y: me.y - 15 * me.s };
      drawPill(env.ctx, { x: q.x, y: q.y - 2 * me.s, u: unitOf(me.s), k: card.k,
        color: card.color, ink: card.ink, icon: card.icon, iconInk: card.iconInk, text: card.text });
    } };
  props.add(card);
  return card;
}

export function cloudAt(x, y, s, now) { blit(CLOUD, x, y, s, now, null); }
