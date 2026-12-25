// Many duels on one kind of desk: how they end, how long the two are over each other, whether they tremble, whether they get apart
// afterwards, and what an attack does after it has missed.     node small.mjs <desk> <seconds> <from seed> [far]
const T = new URL('../../', import.meta.url).href;
const { live, ids } = await import(`${T}tools/lib/live.mjs`);
const { duelOn } = await import(`${T}engine/duel.js`);
const { duel, rangeOf } = await import(`${T}engine/fights.js`);
const { overSomebody } = await import(`${T}engine/apart.js`);
const { randomFrom, seedOf } = await import(`${T}preview/gallery/random.js`);
const { overlap } = await import(`${T}tools/fights/squares.mjs`);
const [desk, secs, from = '1', far = ''] = process.argv.slice(2);
const edge = (id, x1, x2, y) => ({ id, kind: 'edge', x1, x2, y });
const DESKS = {
  tiny: { make: rnd => [edge('a', 600, 600 + 70 + 60 * rnd(), 450)], at: s => [['a', s[0].x1 + 34], ['a', s[0].x2 - 34]] },
  narrow: { make: rnd => [edge('a', 600, 600 + 90 + 170 * rnd(), 450)], at: s => [['a', s[0].x1 + 40], ['a', s[0].x2 - 40]] },
  narrows: { make: rnd => [edge('a', 500, 500 + 90 + 170 * rnd(), 450), edge('b', 800, 800 + 90 + 170 * rnd(), 380)], at: s => [['a', (s[0].x1 + s[0].x2) / 2], ['b', (s[1].x1 + s[1].x2) / 2]] },
  corner: { make: () => [edge('a', 0, 170, 400)], at: () => [['a', 45], ['a', 125]] },
  wide: { make: () => [edge('a', 100, 1500, 500)], at: () => [['a', 500], ['a', 950]] },
};
const t = { fights: 0, off: 0, never: 0, errors: [], ends: {}, ms: [], over: [], shake: [], after: [], stillOver: 0, twice: 0, runsOn: [], lateHits: [], left: [], idleFights: 0, lost: [] }, t0 = Date.now();
for (let seed = Number(from); Date.now() - t0 < Number(secs) * 1000; seed++) {
  const rnd = randomFrom(seedOf(`desks:${desk}:${seed}`)), any = () => ids[Math.floor(rnd() * ids.length)], [a, b] = [any(), any()];
  if (a === b) continue;
  const s = DESKS[desk].make(rnd), name = `${desk} ${seed} ${a} ${b}${s[0].x2 - s[0].x1 < 300 ? ' ' + Math.round(s[0].x2 - s[0].x1) + ' px' : ''}`;
  const world = await live([a, b], { surfaces: s, width: 1600, height: 900, size: 5, seed: name, alive: true, options: { gatherings: 'never' } });
  try {
    const at = DESKS[desk].at(s), [A, B] = [a, b].map(world.me);
    if (far && (rangeOf(A) !== 'far' || (far === 'both' && rangeOf(B) !== 'far'))) continue;
    world.place(a, ...at[0]); world.place(b, ...at[1]);
    const start = world.now;
    world.runtime.commands.runPair(A, B, (gA, gB) => duel(gA, gB, {}));
    let D = null, overFrom = null, longest = 0, wide = 0, turns = [0, 0], most = 0, was = [null, null], step = [0, 0];
    const shots = new Map();
    world.runtime.on('drawn', now => {
      D ??= duelOn();
      if (!D || D.over) return;
      const held = [A, B].some(me => D.f.get(me).heldBy), o = held ? { n: 0 } : overlap(A, B, now);
      if (o.n > 2) { overFrom ??= now; longest = Math.max(longest, now - overFrom); wide = Math.max(wide, o.wide); } else overFrom = null;
      [A, B].forEach((me, i) => {
        const dx = was[i] === null || me.moving ? 0 : me.x - was[i];
        turns[i] = Math.abs(dx) >= 1 && dx * step[i] < 0 && Math.abs(step[i]) >= 1 ? turns[i] + 1 : 0;
        most = Math.max(most, turns[i]); step[i] = dx; was[i] = me.x;
        const S = D.f.get(me).attack;
        if (!S) return;
        const q = shots.get(S) ?? { misses: 0, by: me.design.id, id: S.id, close: S.close, conn: false };
        shots.set(S, q);
        if (S.misses > 1 && q.twice === undefined) q.twice = now;
        if (S.connected && !q.conn && q.misses > 0) t.lateHits.push(`${name}: ${q.by} ${S.id} hit after ${q.misses} misses`);
        Object.assign(q, { misses: S.misses, conn: !!S.connected, last: now });
      });
    });
    while (world.now - start < 90000 && !(D && !duelOn() && world.now - start > 1000)) { await world.frame(25); if (!D && world.now - start > 20000) break; }
    const ms = world.now - start;
    t.fights++; t.ms.push(ms);
    if (ms >= 90000) t.never++;
    const how = Object.keys(D?.result ?? { none: 1 })[0]; t.ends[how] = (t.ends[how] ?? 0) + 1;
    if (D?.result?.off) { t.off++; t.lost.push(`${name}: ${[A, B].map(me => `${me.design.id} ${D.f.get(me).doing} ${Math.round(me.x)},${Math.round(me.y)}`).join('; ')}`); }
    if (shots.size === 0) t.idleFights++;
    t.over.push([longest, wide, name]); t.shake.push([most, name]);
    for (const q of shots.values()) if (q.twice !== undefined && !q.close) { t.twice++; t.runsOn.push(q.last - q.twice); }
    // Afterwards they live on: how long they rest over each other.
    let since = null, worst = 0;
    const c0 = world.now;
    while (world.now - c0 < 40000) {
      if ((world.now - c0) % 4000 < 40) world.touch();
      await world.frame(40);
      if (overSomebody(A)) { since ??= world.now; worst = Math.max(worst, world.now - since); } else since = null;
      if (world.now - c0 > 8000 && since === null) break;
    }
    t.after.push([worst, name]); if (since !== null) t.stillOver++;
    if (duelOn() === D) t.left.push(`${name}: the duel is still on`);
    for (const me of [A, B]) if (me.tint || (me.alpha !== 1 && me.idle)) t.left.push(`${name}: ${me.design.id} alpha ${me.alpha} tint ${!!me.tint}`);
    for (const e of world.errors) t.errors.push(`${name}: ${String(e?.stack ?? e).split('\n').slice(0, 3).join(' | ')}`);
  } catch (e) { t.errors.push(`${name}: THROWN ${String(e?.stack ?? e).split('\n').slice(0, 3).join(' | ')}`); } finally { await world.close(); }
}
const top = (list, n = 4) => [...list].sort((p, q) => q[0] - p[0]).slice(0, n).map(q => q.join(' / ')).join(' ; '), mid = list => [...list].sort((p, q) => p - q)[Math.floor(list.length / 2)];
console.log(`== ${desk}${far && ` ${far}`}: ${t.fights} fights; stopped by themselves ${t.off}; never over ${t.never}; ends ${JSON.stringify(t.ends)}; ms mid ${mid(t.ms)} most ${Math.max(...t.ms)}; without an attack ${t.idleFights}; errors ${t.errors.length}; left ${t.left.length}`);
console.log(`   over each other in a fight, longest ms / columns: mid ${mid(t.over.map(q => q[0]))}, over 3 s in ${t.over.filter(q => q[0] > 3000).length}; ${top(t.over)}`);
console.log(`   to and fro, frames in a row: ${top(t.shake)}`);
console.log(`   afterwards resting over each other, ms: ${top(t.after)}; still after 40 s: ${t.stillOver}`);
console.log(`   from afar, missed twice: ${t.twice}; went on for ms: most ${Math.max(0, ...t.runsOn)}, mid ${mid(t.runsOn)}; hits after a miss ${t.lateHits.length}`);
for (const line of [...t.errors, ...t.left, ...t.lateHits, ...t.lost].slice(0, 8)) console.log('   ! ' + line);
