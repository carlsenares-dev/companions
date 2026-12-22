// moved-things.mjs <keys> : every move on a window that moves in the middle of it, compared with the same move on one that stays
import { fileURLToPath } from 'node:url';
const repo = fileURLToPath(new URL('../..', import.meta.url)), [only = '', withWho = ''] = process.argv.slice(2);
const { BoundsCanvas, BoundsContext } = await import(`${repo}/tools/lib/bounds-canvas.mjs`);
globalThis.document = { createElement: () => new BoundsCanvas() };
const { live, designs } = await import(`${repo}/tools/lib/live.mjs`);
const { ability, importMoves } = await import(`${repo}/engine/abilities.js`);
const { props } = await import(`${repo}/engine/stage.js`);
const { env } = await import(`${repo}/engine/core.js`);
const { travelTo } = await import(`${repo}/engine/travel.js`);
const { spawnPest } = await import(`${repo}/engine/pests.js`);
const { discoverLedges } = await import(`${repo}/engine/world.js`);
const { readFileSync } = await import('node:fs');
const files = only.split(',');
const JOBS = [];
for (const d of Object.values(designs)) for (const f of files) if (JSON.stringify(d.moves || {}).includes(`"${f}"`)) JOBS.push([d.id, f]);
const X1 = 200, X2 = 1200, Y = 560;
async function play(id, key, friend, change, at, opts = {}) {
  const world = await live(friend ? [id, friend] : [id], { surfaces: [{ id: 'window', kind: 'edge', x1: X1, x2: X2, y: Y }, { id: 'high', kind: 'edge', x1: 900, x2: 1400, y: 260 }], seed: key + (opts.seed || '') });
  const frames = [], win = () => world.screen.surfaces.find(s => s.id === (opts.which || 'window'));
  try {
    await world.play(600);
    const ctx = Object.preventExtensions(new BoundsContext({})); env.ctx = ctx;
    const me = world.me(id), F = friend && world.me(friend);
    world.place(id, 'window', opts.x ?? 600); if (F) world.place(friend, 'window', opts.fx ?? 840);
    await world.play(200);
    let now = {};
    const wrapped = new WeakSet(), no = new Map(), serial = new Map();
    const wrap = () => { for (const p of props) for (const k of ['draw', 'drawFront']) {
      const own = p[k]; if (!own || wrapped.has(own)) continue;
      if (!serial.has(p)) { const n = (no.get(p.kind) || 0) + 1; no.set(p.kind, n); serial.set(p, `${p.kind}#${n}`); }
      const f = function (...a) { const was = ctx.bounds; ctx.bounds = [Infinity, Infinity, -Infinity, -Infinity]; try { return own.apply(this, a); } finally {
        const b = ctx.bounds; if (b[0] < b[2]) { const name = serial.get(p), o = now[name]; now[name] = o ? [Math.min(o[0], b[0]), Math.min(o[1], b[1]), Math.max(o[2], b[2]), Math.max(o[3], b[3])] : b; }
        ctx.bounds = was; } };
      wrapped.add(f); p[k] = f;
    } };
    const kind = ability(key).idle ? 'idle' : ability(key).travel ? 'travel' : 'attack';
    const high = discoverLedges().find(l => l.id === 'high');
    world.runtime.commands.run(me, kind === 'idle' ? g => ability(key).idle(g) : kind === 'travel' ? g => travelTo({ ledge: high, dx: 250, rest: 'stand' }, g, key)
      : async g => { const mite = spawnPest(g, me.anchor, 'bug'); delete mite.rise; await ability(key).attack(g, mite); });
    await world.play(64);
    let moved = -1, n = 0, off = 0;
    const cast = F ? [me, F] : [me];
    while (n < 2500) {
      if (change && n === at) { const w = win(); if (change === 'side') { w.x1 += 200; w.x2 += 200; } else w.y -= 140; moved = n; }
      now = {}; wrap();
      await world.play(16);
      const q = win();
      frames.push({ q: { x1: q.x1, y: q.y }, who: cast.map(o => ({ x: o.x, y: o.y, jump: o.jump, a: o.alpha, s: o.s, moving: o.moving, on: (o.dest || o.anchor)?.ledge?.id, h: (o.shape.bh + o.shape.leg) * o.s, idle: o.idle })), props: now });
      n++;
      if (cast.every(o => o.idle)) break;
    }
    const over = n;
    const took = cast.every(o => o.idle);
    await world.play(600);
    const end = cast.map(o => { const b = o.anchor && (o.anchor.base || o.anchor.ledge), g = b?.geom(); return { id: o.design.id, on: b?.id, dx: g && o.x - g.x1 - o.anchor.dx, dy: g && o.y - g.y, rot: o.rot, jump: o.jump, alpha: o.alpha, moving: o.moving, s: o.s, S: env.S, variant: o.pose.variant, swap: o.pose.swap, x: g && o.x - g.x1 }; });
    return { frames, over, took, end, errors: world.errors.map(e => e.stack || String(e)), left: [...props].map(p => p.kind) };
  } finally { await world.close(); }
}
const rel = (f, b) => [(b[0] + b[2]) / 2 - f.q.x1, (b[1] + b[3]) / 2 - f.q.y];
const t0 = performance.now(); let plays = 0;
const extra = process.env.WHICH ? { which: process.env.WHICH } : {};
if (process.env.X) extra.x = +process.env.X; if (process.env.FX) extra.fx = +process.env.FX;
for (const [id, key] of JOBS) {
  if (only && only !== 'all' && !only.split(',').includes(key)) continue;
  if (extra.which === 'high' && !ability(key)?.travel && process.env.TRAVEL) continue;
  for (const friend of [null, withWho || (id === 'clawd' ? 'gopher' : 'clawd')]) {
    if (process.env.SOLO && friend) continue;
    if (friend && !/playWith|takeAlong/.test(readFileSync(`${repo}/engine/abilities/${key}.js`, 'utf8'))) continue;
    const base = await play(id, key, friend, null, 0, extra); plays++;
    const wrong = [];
    if (base.errors.length) wrong.push('whole: ' + base.errors[0].slice(0, 200));
    if (!base.took) wrong.push('whole: no end');
    if (friend && !base.frames.some(f => !f.who[1].idle)) wrong.push('whole: the friend takes no part');
    for (const change of ['side', 'up']) for (const part of (process.env.PARTS || '0.333,0.667').split(',').map(Number)) {
      const at = Math.floor(base.over * part), r = await play(id, key, friend, change, at, extra); plays++;
      const runs = new Map();
      const see = (what, bad, n, far) => { const o = runs.get(what) || { from: null, most: 0, first: 0, far: 0 }; if (bad) { o.from ??= n; if (n - o.from + 1 > o.most) { o.most = n - o.from + 1; o.first = o.from; o.far = far; } } else o.from = null; runs.set(what, o); };
      for (let n = at + 1; n < r.frames.length; n++) {
        const f = r.frames[n], b = base.frames[n];
        f.who.forEach((w, i) => {
          const name = i ? 'friend' : 'me', B = b?.who[i];
          const dy = Math.abs(w.y - f.q.y), dx = Math.max(f.q.x1 - w.x, w.x - (f.q.x1 + (X2 - X1)), 0), was = B ? Math.max(Math.abs(B.y - b.q.y), 0) : 0;
          if (ability(key).idle) see(`${name} off its surface`, w.a > 0 && w.on === 'window' && (dy > w.h || dx > w.h) && was <= w.h, n, [Math.round(dx), Math.round(w.y - f.q.y)]);
          if (B) { const d = [w.x - f.q.x1 - (B.x - b.q.x1), w.y - f.q.y - (B.y - b.q.y)]; see(`${name} elsewhere`, w.a > 0 && Math.hypot(...d) > 12, n, d.map(Math.round)); }
        });
        if (b) for (const k of Object.keys(f.props)) if (b.props[k]) { const p = rel(f, f.props[k]), q = rel(b, b.props[k]), d = [p[0] - q[0], p[1] - q[1]]; see(`prop ${k}`, Math.hypot(...d) > 12, n, d.map(Math.round)); }
      }
      const news = [];
      for (const [k, o] of runs) if (o.most * 16 > (k.startsWith('prop') ? 100 : k.includes('elsewhere') ? 60 : 300)) news.push(`${k} ${o.most * 16} ms from ${o.first * 16} by ${o.far}`);
      for (const [i, e] of r.end.entries()) { const w = base.end[i]; if (!e.on || Math.abs(e.dx) > 1 || Math.abs(e.dy) > 1 || e.rot !== w.rot || e.jump || e.alpha !== 1 || e.moving || e.s !== w.s || e.variant !== w.variant || !!e.swap !== !!w.swap || e.on !== w.on || Math.abs(e.x - w.x) > 2) news.push(`${e.id} ends ${JSON.stringify(e)} not ${JSON.stringify(w)}`); }
      if (r.errors.length) news.push(r.errors[0].slice(0, 300));
      if (!r.took) news.push('no end');
      const extraLeft = r.left.filter(k => !base.left.includes(k)); if (extraLeft.length) news.push('left ' + extraLeft);
      if (news.length) wrong.push(`${change} at ${at * 16} of ${base.over * 16}${r.over !== base.over ? ` (took ${r.over * 16})` : ''}: ${news.join('; ')}`);
    }
    console.log(`${id} ${key}${friend ? ' +' + friend : ''}: ${wrong.length ? '\n   ' + wrong.join('\n   ') : 'ok ' + base.over * 16}`);
  }
}
console.log(plays, 'plays', Math.round((performance.now() - t0) / 100) / 10, 's');
process.exit(0);
