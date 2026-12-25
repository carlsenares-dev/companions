// A drawn attack in duels: long ones, the hit first or last; and one that breaks, goes or is changed before it or in the middle.
const T = new URL('../../', import.meta.url).href;
const { markedMoments, picksOf, read, stand } = await import(`${T}tools/lib/marked-plays.mjs`);
const { duelOn } = await import(`${T}engine/duel.js`);
const { clockNow } = await import(`${T}engine/clock.js`);
const timed = (id, times, hit, version = 1) => { const files = markedMoments(read(id), version), { play } = files.attack; files.attack = { ...files.attack, play: { ...play, hit, pictures: play.pictures.map((picture, i) => ({ ...picture, ms: times[i] ?? 100 })) } }; return files; };
const give = (live, id, files, plays = picksOf(files)) => { live.runtime.setOwn(id, { animations: Object.values(files) }); live.runtime.setCompanion(id, { plays }); };
const WAYS = {
  'whole': () => {},
  'asked throws': (live, id, files) => live.broken(id, files.attack.play.id, 'asked'),
  'drawn throws': (live, id, files) => live.broken(id, files.attack.play.id, 'drawn'),
  'taken out': (live, id, files) => { const { attack, ...rest } = files; live.runtime.setOwn(id, { animations: Object.values(rest) }); },
  'not picked': (live, id, files) => { const { attack, ...rest } = picksOf(files); live.runtime.setCompanion(id, { plays: rest }); },
  'changed': (live, id, files) => give(live, id, timed(id, [300, 300], 1, 2)),
};
const CASES = [
  ['dog', 'duck', [5000, 5000], 1, 'whole', 0, 4], ['dog', 'duck', [5000, 5000], 0, 'whole', 0, 4], ['clawd', 'bee', [5000, 5000], 1, 'whole', 0, 3], ['bee', 'dog', [5000, 5000], 1, 'whole', 0, 3], ['ares', 'duck', [5000, 5000], 1, 'whole', 0, 3], ['snowman', 'duck', [5000, 5000], 1, 'whole', 0, 2],
  ...['asked throws', 'drawn throws', 'taken out', 'not picked', 'changed'].flatMap(way => [['dog', 'duck', [5000, 2200], 1, way, -1, 2], ['dog', 'duck', [5000, 2200], 1, way, 1500, 2], ['dog', 'duck', [2500, 4700], 0, way, 3500, 2]]),
];
for (const [id, other, times, hit, way, at, n] of CASES) {
  const r = { duels: 0, off: 0, never: 0, shown: 0, last: 0, connected: 0, missed: 0, answered: [], most: 0, longest: 0, mark: 0, own: [], next: 0 }, says = [];
  await stand([id, other], async (live, me, foe) => {
    for (let k = 0; k < n; k++) {
      const files = timed(id, times, hit);
      give(live, id, files);
      await live.until(() => me.idle && foe.idle, 3000);
      let mend = null, did = way === 'whole', from = null, S = null, on = null, one = null;
      const act = () => { did = true; const it = WAYS[way](live, id, files); if (typeof it === 'function') mend = it; };
      if (at < 0) act();
      live.runtime.commands.startDuel(k % 2 ? me : foe, k % 2 ? foe : me);
      if (!await live.until(() => duelOn(), 300)) { says.push('no duel'); break; }
      const D = duelOn(), f = D.f.get(me), o = D.f.get(foe), t0 = clockNow();
      r.duels++;
      const done = await live.until(() => {
        const now = clockNow();
        if (f.attack !== S) {
          if (one) { r.longest = Math.max(r.longest, now - one.t); if (one.mark) { r.shown++; if (one.last.endsWith('.1')) r.last++; r[one.S.connected ? 'connected' : 'missed']++; if (one.dodge !== undefined) r.answered.push(Math.round(one.hitAt - one.dodge)); } else if (did && way !== 'whole') r.next++; }
          S = f.attack; one = S && { S, t: now, mark: false, last: '' };
        }
        const on = me.pose.variant?.startsWith(files.attack.play.id) ? me.pose.variant.split('-').at(-1) : null, seen = on === null ? null : `attack.${on}`;
        if (seen && one) { if (!one.mark) { one.mark = true; one.hitAt = now + (hit ? times[0] : 0); } one.last = seen; if (o.dodging && one.dodge === undefined) one.dodge = now; from ??= now; }
        if (!did && from !== null && now - from >= at) act();
        return duelOn() !== D;
      }, 4000);
      r.most = Math.max(r.most, clockNow() - t0);
      if (!done) { r.never++; says.push(`never over: ${f.doing} / ${o.doing}`); break; }
      if (D.result?.off) { r.off++; says.push('off'); }
      mend?.();
      if (!await live.until(() => me.idle && foe.idle, 1500)) { says.push('not idle afterwards'); break; }
      if (live.seen().length) says.push(`still on: ${live.seen()}`);
      for (const q of [me, foe]) if (q.alpha !== 1 || q.tint || q.moving || !q.anchor || Math.abs(q.rot) > 0.001) says.push(`${q.design.id}: ${live.looksLike(q)}`);
    }
    const bad = live.errors.filter(e => !/broken when/.test(String(e)));
    says.push(...bad.map(e => String(e?.stack ?? e).split('\n').slice(0, 3).join(' | ')));
    r.errors = live.errors.length;
  }, { throws: true }).catch(e => says.push(`THROWN ${String(e?.stack ?? e).split('\n').slice(0, 3).join(' | ')}`));
  console.log(`${id} on ${other}, ${times} hit ${hit}, ${way}${way === 'whole' ? '' : at < 0 ? ' before' : ` at ${at}`}: duels ${r.duels}, off ${r.off}, never ${r.never}, most ${Math.round(r.most)} ms; drawn attack seen ${r.shown}, to its last picture ${r.last}, hit ${r.connected}, missed ${r.missed}; got away so long before its hit ${r.answered}; longest attack ${Math.round(r.longest)}; attacks after it went ${r.next}; errors ${r.errors}${says.length ? ' !! ' + says.slice(0, 3).join(' ;; ') : ''}`);
}
