// The living graph: free friends stay where they are while their nodes connect and exchange light.
import { clockNow } from '../clock.js';
import { env, wait, animate, isCurrent } from '../core.js';
import { cast } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { friendNow } from './bitride.js';
import { crown, edge, node, colorsOf } from './obsidianparts.js';

const AGAIN = 3 * 60000;

export async function livingGraph(gs) {
  const [g, ...others] = gs, me = g.me, col = colorsOf(me), s = me.s;
  for (const token of gs) standHere(token.me);
  const here = () => gs.filter(token => isCurrent(token) && token.me.anchor && token.me.alpha > 0.5);
  if (!me.anchor) return;
  const virtual = [[-9, -10], [11, -7], [4, -17]];
  const positions = () => others.length ? here().map(token => crown(token.me)) : [crown(me), ...virtual.map(([x, y]) => ({ x: me.x + x * s, y: crown(me).y + y * s }))];
  const graph = { kind: 'obsidiangraph', owner: me, k: 0, alpha: 1, signal: -1, draw() {
    const pts = positions(), ctx = env.ctx, base = ctx.globalAlpha;
    ctx.globalAlpha = base * graph.alpha;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[0], b = pts[i], k = Math.min(1, Math.max(0, graph.k * (pts.length - 1) - i + 1));
      edge(a, b, col[2], s, k, 0.35);
      if (k >= 1 && graph.signal >= 0) node({ x: a.x + (b.x - a.x) * graph.signal, y: a.y + (b.y - a.y) * graph.signal }, col[1], s, 1.3);
      if (i > 1) edge(pts[i - 1], b, col[2], s, k, 0.2);
    }
    pts.forEach((at, i) => { if (i === 0 || graph.k * (pts.length - 1) >= i - 0.5) node(at, col[i ? 2 : 1], s, i ? 1.4 : 2); });
    ctx.globalAlpha = base;
  } };
  props.add(graph);
  try {
    for (const token of here()) { token.me.pose.eyes = 'up'; token.me.pose.armR = 'up'; }
    await animate(1000, g, t => { graph.k = t; });
    for (const token of here()) token.me.pose.armR = 'side';
    for (let i = 0; i < 3; i++) {
      await animate(650, g, t => { graph.signal = i % 2 ? 1 - t : t; });
      for (const at of positions()) fx.star(at.x, at.y, 280);
      graph.signal = -1;
      await wait(330, g);
    }
    await Promise.all(here().map(token => happyHop(token, 1)));
    await animate(450, g, t => { graph.alpha = 1 - t; });
  } finally {
    props.delete(graph);
    for (const token of gs) if (isCurrent(token)) { token.me.pose.eyes = 'center'; token.me.pose.armR = 'side'; }
  }
}

export default {
  label: 'Connects friends',
  size: 'medium',
  partners: ['vscode', 'clippy', 'chrome'],
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.obsidianGraphAt ?? -Infinity) > AGAIN * gatherings().wait;
    let friends = due ? cast.filter(o => free(me, o) && (!me.idle || Math.hypot(o.x - me.x, o.y - me.y) < 110 * me.s)) : [];
    if (me.idle) friends = friends.slice(0, 3);
    if (due && !me.idle && !friends.length) {
      const friend = await friendNow(g, 'vscode');
      if (friend) friends = [friend];
    }
    // One in the crowd may be busy, at Still, or reserved for a different Show me. A willing
    // friend can still join when the whole crowd cannot (in particular the requested visitor).
    const groups = friends.length > 1 ? [friends, ...friends.map(o => [o])] : [friends];
    if (!g.together) for (const group of groups) {
      if (group.length && hooks.playWith?.(me, group, livingGraph)) { me.obsidianGraphAt = clockNow(); return; }
    }
    await livingGraph([g]);
  },
};
