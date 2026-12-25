// A companion's source when an animation becomes a dance and back, and with twelve and sixteen of them: it prints what is picked.
const R = new URL('..', import.meta.url).href.slice(0, -1);
const { drawing, marked } = await import(`${R}/tools/lib/drawn-sources.mjs`);
const { animated, given, playId, flat } = await import(`${R}/tools/lib/made-plays.mjs`);
const S = await import(`${R}/maker/source.js`), { cleanSource, same } = await import(`${R}/engine/made-source.js`);
const { createPlayWork } = await import(`${R}/maker/editor/play-work.js`), { createPlayDraft } = await import(`${R}/maker/editor/play-draft.js`);
const { build } = await import(`${R}/maker/plans/free.js`), { momentsOf } = await import(`${R}/maker/editor/moves.js`), { ownMoves, ownPicked } = await import(`${R}/maker/editor/own-moves.js`);
const src = drawing(['..BBBBBB..', '.BBBBBBBB.', '.BWKBBWKB.', '.BBBBBBBB.', '.BBBBBBBB.', '..BB..BB..', '..BB..BB..'], { eyes: marked([2, 2, 3, 2], [6, 2, 7, 2]), kind: 'legs', legs: marked([2, 5, 3, 6], [6, 5, 7, 6]) });
const design = s => build(s, { name: 'Bo' }).design;
function visit(source, id, does, how = 'use') {
  const about = S.playToOpen(source, design(source), id), draft = createPlayDraft({ source, name: 'Bo', id: id ?? playId(99), tell: () => null });
  const w = createPlayWork({ ...about, id: id ?? playId(99), name: 'X' }, { kept(a) { const r = w.result(a); const p = draft.take(r.out, r.problem, r.begun); p?.catch?.(() => {}); } });
  does(w);
  return how === 'use' ? draft.used(w.result().out) : draft.back();
}
const say = (what, { source, says }) => console.log(what.padEnd(46), JSON.stringify({ says, picks: source.picks, plays: source.plays.map(p => [p.id.slice(-2), p.as, p.times ?? '', p.pictures.map(x => x.ms).join('/')].join(' ')).slice(0, 4), n: source.plays.length, clean: same(cleanSource(source), source), rows: design(source) && ownMoves(source, build(source, { name: 'Bo' })).rows.dance.map(o => `${o.on}/${o.plays}/${o.why}`).join() }));
const idle = S.keepPlay(src, animated(src, 'idle', 1)).source, id = playId(1);
say('idle on', { source: idle });
const d = visit(idle, id, w => w.moment('dance')); say('idle -> dance, used', d);
say('.. back', visit(idle, id, w => w.moment('dance'), 'back'));
const again = visit(d.source, id, w => w.moment('idle')); say('dance -> idle, used', again); console.log('same source as the first:', same(again.source, idle));
say('idle -> dance -> idle in one visit, back', visit(idle, id, w => { w.moment('dance'); w.moment('idle'); }, 'back')); console.log('the very source:', visit(idle, id, w => { w.moment('dance'); w.moment('idle'); }, 'back').source === idle);
const only = { ...idle, picks: { idle: [id] } }; say('only its own for now and then', { source: only }); say('.. becomes a dance', visit(only, id, w => w.moment('dance')));
const off = S.pickPlay(d.source, id, false); say('dance off', { source: off }); say('.. opened, a square, back', visit(off, id, w => w.time(400), 'back')); say('.. opened, used', visit(off, id, w => w.time(400)));
say('.. off, becomes now and then, back', visit(off, id, w => w.moment('idle'), 'back'));
// twelve dances and more
const one = n => ({ play: flat('dance', [src.front.art, src.front.art], { n }), colors: src.colors, follows: {} });
let many = src; for (let n = 1; n <= 16; n++) { const got = S.keepPlay(many, one(n)); if (got.problem) throw new Error(got.problem); many = got.source; if (n === 12 || n === 13) console.log(n, 'picked', got.picked, many.picks.dance.length); }
const rows = s => { const b = build(s, { name: 'Bo' }), o = ownMoves(s, b); return `${o.rows.dance.map(x => `${+x.on}${+x.plays}${x.why ?? ''}`).join(' ')} full ${o.isFull}, in the design ${b.design.plays?.length}`; };
console.log('sixteen', rows(many), 'clean', same(cleanSource(many), many));
console.log('a click on the thirteenth', ownPicked(many, playId(13)).full, 'a seventeenth', S.keepPlay(many, one(17)).problem);
const r13 = visit(many, playId(13), w => w.time(400)); console.log('the thirteenth opened and used', r13.says, r13.source.picks.dance.length, r13.source.plays[12].pictures[0].ms);
const r12 = visit(many, playId(12), w => w.moment('idle')); console.log('the twelfth becomes now and then', r12.says, JSON.stringify(r12.source.picks.idle), r12.source.picks.dance.length, rows(r12.source));
const on13 = ownPicked(r12.source, playId(13)); console.log('then the thirteenth on', on13.full, on13.source.picks.dance.length);
const r1 = visit(on13.source, playId(12), w => w.moment('dance')); console.log('and the twelfth a dance again', r1.says, r1.source.picks.dance.length, JSON.stringify(r1.source.picks.idle), r1.source.plays.length, r1.source.plays[11].as);
const back1 = visit(on13.source, playId(12), w => w.moment('dance'), 'back'); console.log('.. back', back1.says, back1.source.picks.dance.length);
console.log('moments', JSON.stringify(momentsOf(d.source, design(d.source)).find(r => r.as === 'dance')), design(d.source).moves.dance);
