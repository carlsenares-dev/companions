// One more tab (Chromie). A tab opens over its head, with a little picture on it. And another one, and another
// one, ever faster, and they get narrower and narrower until they're slivers. And then one of them plays music.
// Which one? It looks through them from the left to the right, and it's the very last one. It presses the little
// cross, and all the others fold up, one after the other, like dominoes. Only the one with the music is left.
// Oh well. It dances to it. And opens one more tab.

import { clockNow } from '../clock.js';
import { may, env, wait, animate, clamp, isCurrent, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { drawTab, half, ICONS, MUSIC, TAB, ringAt, ringHome } from './chromeparts.js';

const WIDE = 16, ALL = 54;                     // a tab, and all of them together at most (half pixels)
const MANY = 15;
const BEAT = 380;                              // ms, of the music
const TUNE = ['#E8425A', '#F4B400', '#0F9D58', '#4285F4', '#7B3FE4'];

// The row of tabs over its head: each { icon, k (how far it has opened), fold (how far it has fallen), look (how far
// it has come out so that one can see it) }. The row is never wider than ALL: they share what there is.
function tabRow(me) {
  const row = { kind: 'tabRow', owner: me, tabs: [], front: null, alpha: 1, at: () => null, drawFront() {
    const places = row.places();
    if (!places) return;
    const u = half();
    places.forEach(({ x, w, y }, i) => {
      const t = row.tabs[i], bounce = t.icon === MUSIC && row.music ? Math.round(Math.abs(Math.sin((clockNow() - row.music) / BEAT * Math.PI)) * 1.4) * u : 0;
      drawTab(env.ctx, { x, y: y - bounce, w, u, icon: t.icon, open: t === row.front, h: 1 - t.fold });
    });
  } };
  row.places = () => {
    const b = me.bbox, u = half();
    if (!b) return null;
    const want = row.tabs.map(t => t.k * (1 - t.fold * t.fold) * WIDE), looked = row.tabs.reduce((a, t) => a + t.look * WIDE, 0);
    const rest = want.reduce((a, w, i) => a + w * (1 - row.tabs[i].look), 0), scale = Math.min(1, (ALL - looked) / Math.max(1, rest));
    const wide = want.map((w, i) => (w * (1 - row.tabs[i].look) * scale + row.tabs[i].look * WIDE) * u), all = wide.reduce((a, w) => a + w, 0);
    const over = b.t - (TAB + 4) * u >= 2, mid = clamp((b.l + b.r) / 2, all / 2 + 2, Math.max(all / 2 + 2, env.W - all / 2 - 2));
    const y = Math.round(over ? me.y - me.shapes.normal.bh * me.s - me.shapes.normal.leg * me.s - 4 * u : b.t + TAB * u);
    let x = mid - all / 2;
    return wide.map(w => { const at = { x, w, y }; x += w; return at; });
  };
  row.add = pic => { const t = { icon: pic, k: 0, fold: 0, look: 0 }; row.tabs.push(t); row.front = t; return t; };
  row.middle = t => { const p = row.places()?.[row.tabs.indexOf(t)]; return p && { x: p.x + p.w / 2, y: p.y - TAB * half(), r: p.x + p.w }; };
  props.add(row);
  return row;
}

// A music tab opens, bobs with it for a while, and closes.
async function quiet(g) {
  const me = g.me, p = me.pose, eyes = p.eyes, bob = me.bob;
  if (!me.anchor) return;
  const tab = { kind: 'tabRow', owner: me, k: 0, bob: 0, drawFront() {
    const b = me.bbox;
    if (!b || !tab.k) return;
    const s = me.s, ctx = env.ctx, w = WIDE * 0.55 * s, u = 0.55 * s;
    const x = (b.l + b.r) / 2, y = Math.max(TAB * u, b.t - s - tab.bob * s);
    ctx.save();
    ctx.translate(x, y); ctx.scale(tab.k, 1);
    ctx.globalAlpha *= tab.k;
    drawTab(ctx, { x: -w / 2, y: 0, w, u, icon: MUSIC, open: true, cross: false });
    ctx.restore();
  } };
  props.add(tab);
  try {
    p.eyes = 'up';
    await animate(1250, g, t => { tab.k = easeInOut(t); });
    p.eyes = 'closed';
    await animate(4500, g, t => {
      tab.bob = 0.55 * Math.sin(3 * Math.PI * t) ** 2;
      me.bob = bob - 0.45 * me.s * Math.sin(3 * Math.PI * t) ** 2;
    });
    p.eyes = 'up';
    await animate(1200, g, t => { tab.k = 1 - easeInOut(t); });
  } finally {
    props.delete(tab);
    me.bob = bob; p.eyes = eyes;
  }
}

export default {
  label: 'Too many tabs',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    const row = tabRow(me), first = Math.floor(Math.random() * ICONS.length);
    const open = async (pic, ms) => {
      const t = row.add(pic);
      await animate(ms, g, q => { t.k = easeOut(q); });
      return t;
    };
    let noteAt = 0;
    const sing = () => {
      const now = clockNow(), at = row.music && now - noteAt > BEAT && row.middle(row.tabs.at(-1));
      if (!at) return;
      noteAt = now;
      const n = Math.floor((now - row.music) / BEAT), color = TUNE[n % TUNE.length];
      fx.emit({ kind: 'sprite', art: NOTES[n % 2].map(([c, r]) => [c, r, color]), x: at.x - 2 * half(), y: at.y - 7 * half(), vx: (n % 2 ? 5 : -5) * me.s, vy: -7 * me.s, life: 1000, scale: half() });
    };
    const listen = (ms, fn = () => {}) => animate(ms, g, t => { sing(); fn(t); });
    try {
      // One. And one more. And one more.
      p.eyes = 'up';
      await wait(200, g);
      for (let i = 0; i < MANY; i++) {
        const arm = i % 2 ? 'armL' : 'armR';
        p[arm] = 'up';
        if (i < 5) pulse(me, 'stretch');
        await open(i === MANY - 1 ? MUSIC : ICONS[(first + i) % ICONS.length], Math.max(70, 260 - 32 * i));
        await wait(Math.max(20, 330 - 60 * i), g);
        p[arm] = 'side';
      }
      row.front = null;
      p.eyes = 'closed';
      await wait(280, g);
      // One of them plays something. Which one?
      row.music = clockNow() - BEAT;
      row.front = null;
      p.eyes = 'wide';
      await listen(520);
      for (const eyes of ['left', 'right']) { p.eyes = eyes; await listen(260); }
      const last = row.tabs.at(-1);
      for (const [i, t] of row.tabs.entries()) {
        const f = i / (MANY - 1);
        p.eyes = f < 0.34 ? 'left' : f < 0.67 ? 'up' : 'right';
        row.front = t;
        await listen(t === last ? 160 : 125, q => { t.look = q; if (i) row.tabs[i - 1].look = 1 - q; });
      }
      p.eyes = 'wide';
      pulse(me, 'stretch');
      await listen(620);
      // The little cross.
      p.eyes = 'right'; p.armR = 'up';
      await listen(330);
      const at = row.middle(last);
      if (at) fx.star(at.r - 4 * half(), at.y + 4 * half(), 300, { color: '#5F6368' });
      pulse(me, 'squash');
      await listen(260);
      p.armR = 'side'; p.eyes = 'left';
      // Down they go, one after the other. All but one.
      const rest = row.tabs.slice(0, -1), each = 62, falls = 230;
      await listen(each * rest.length + falls, t => {
        const ms = t * (each * rest.length + falls);
        rest.forEach((tab, i) => { tab.fold = clamp((ms - i * each) / falls, 0, 1); });
        p.eyes = t < 0.45 ? 'left' : t < 0.8 ? 'up' : 'right';
      });
      row.tabs = [last];
      p.eyes = 'up';
      await listen(560);
      p.eyes = 'center';
      await listen(280);
      // Well then.
      p.eyes = 'closed';
      const beats = 5, t0 = clockNow();
      await listen(BEAT * beats, t => {
        const beat = (clockNow() - t0) / BEAT, n = Math.floor(beat), f = beat - n;
        me.rot = (n % 2 ? -0.13 : 0.13) * Math.sin(f * Math.PI);
        me.jump = Math.round(Math.sin(f * Math.PI) * 1.6) * me.s;
        p.armL = n % 2 ? 'up' : 'side'; p.armR = n % 2 ? 'side' : 'up';
        ringAt(me, t * 2);
      });
      me.rot = me.jump = 0; ringHome(me);
      p.armL = p.armR = 'side';
      // One more.
      p.eyes = 'up';
      await listen(260);
      p.armL = 'up';
      last.look = 0;
      const more = { icon: ICONS[(first + MANY) % ICONS.length], k: 0, fold: 0, look: 0 };
      row.tabs = [more, last]; row.front = more;
      await listen(220, t => { more.k = easeOut(t); });
      p.armL = 'side';
      await listen(620);
      row.music = 0;
      await animate(260, g, t => { for (const tab of row.tabs) tab.fold = t; });
    } finally {
      props.delete(row);
      ringHome(me);
      if (isCurrent(g)) { Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' }); me.rot = me.jump = 0; }
    }
  },
};
