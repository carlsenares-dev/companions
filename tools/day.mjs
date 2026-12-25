// Days by chance: real work.js + carrying.js + play-work.js + play-draft.js. Each press is held against somebody who opens the companion fresh in the step that began that animation.
import { fileURLToPath } from 'node:url';
const W = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const { createCarrying } = await import(`${W}/maker/editor/carrying.js`);
const { createWork } = await import(`${W}/maker/editor/work.js`);
const { createPlayWork } = await import(`${W}/maker/editor/play-work.js`);
const { createPlayDraft } = await import(`${W}/maker/editor/play-draft.js`);
const { build } = await import(`${W}/maker/plans/free.js`);
const { playToOpen, cleanSource } = await import(`${W}/maker/source.js`);
const { drawing, marked } = await import(`${W}/tools/lib/drawn-sources.mjs`);
const { playId } = await import(`${W}/tools/lib/made-plays.mjs`);
const { randomFrom, seedOf } = await import(`${W}/preview/gallery/random.js`);
import { readFileSync } from 'node:fs';
const SHAPES = JSON.parse(readFileSync(`${W}/maker/shapes.json`, 'utf8'));
const ROWS = ['...HHHHHH...', '..HHHHHHHH..', '..HSSSSSSH..', '..SSKSSKSS..', '..SSKSSKSS..', '...SSSSSS...', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '.SSRRRRRRSS.', '...TTTTTT...', '...TT..TT...', '...TT..TT...', '...OO..OO...'];
export const person = drawing(ROWS, { kind: 'legs', colors: { H: '#5a3a22', S: '#f0c49a', K: '#1b2a40', R: '#e0a030', T: '#3d5a80', O: '#33272a' },
  eyes: marked([4, 3, 4, 4], [7, 3, 7, 4]), legs: marked([3, 11, 4, 13], [7, 11, 8, 13]), arms: marked([1, 6, 2, 9], [9, 6, 10, 9]) });

export function somebody(source, { used = null } = {}) {
  const waits = [];
  const kept = [];
  const work = createWork({ source, name: 'Bo' }, { kept(about) { kept.push(about); carrying.kept(about); }, carry: keep => carrying.press(keep) });
  const carrying = createCarrying({ first: work.now(), used, build, isFree: () => !work.isOpen(), changed() {}, later(does) { waits.push(does); return () => { waits.splice(waits.indexOf(does), 1); }; } });
  return { work, carrying, kept, now: () => work.now().source, says: carrying.says, rest() { do { carrying.goOn(); waits.shift()?.(); } while (waits.length); return carrying.says(); } };
}
// One visit to the editor of animations, really.
export function visit(me, { id, as, does, use }) {
  me.work.end();
  const start = me.now(), given = playToOpen(start, build(start, { name: 'Bo' }).design, id.isNew ? null : id.id);
  if (!given) return false;
  const { play, ...rest } = given, its = createPlayWork({ ...rest, play, as: play?.as ?? as, name: play?.name ?? 'It', id: id.id }), draft = createPlayDraft({ source: start, name: 'Bo', id: id.id, tell() {} });
  const tell = () => { const { out, problem, begun } = its.result(); draft.take(out, problem, begun)?.catch?.(() => {}); };
  does(its, tell); its.settle(); tell();
  if (draft.problem()) return false;
  const got = use ? draft.used(its.result().out) : draft.back();
  if (got.problem) return false;
  const was = me.work.now();
  me.work.visited({ source: got.source, id: id.id, used: use, says: got.says, begun: got.begun });
  return me.work.now() !== was;
}
export const only = (source, id) => { if (!source) return null; const { plays, picks, ...rest } = source, mine = plays?.filter(one => one.id === id) ?? []; return mine.length ? { ...rest, plays: mine, picks: {} } : { ...rest, picks: {} }; };
export const looks = (source, id) => { const play = source.plays?.find(one => one.id === id); return play ? play.pictures.map(({ art }) => art.map(row => [...row].map(ch => (ch === '.' ? '.' : source.colors[ch] ?? ch)).join(' ')).join('\n')).join('\n\n') : null; };
const artOf = (source, id) => JSON.stringify(source.plays?.find(one => one.id === id)?.pictures.map(({ art }) => art));

export function day(seed, { steps = 14, shapes = false, wild = true, lazy = false } = {}) {
  const random = randomFrom(seedOf(seed)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)], chance = p => random() < p;
  const palette = ['#fe0102', '#fe01c2', '#0044ff', '#00aa33', '#aa00ff', '#ffee00'];
  const base = shapes ? one(Object.values(SHAPES)) : person;
  let n = 0;
  const log = [], out = { presses: 0, checked: 0, bad: [], log, offered: 0, anew: 0 };
  // ops: { name, does(me) -> changed?, about: id or null (only this animation), begins: id }
  const newId = () => playId(++n);
  const stroke = me => {
    const { art } = me.now().front, h = art.length, w = art[0].length, color = one(palette), way = chance(0.5), mirror = chance(0.6), size = whole(1, 4), squares = [];
    let c = whole(0, w - 1), r = whole(0, h - 1);
    // begin beside or on something that's drawn
    for (let k = 0; k < 40; k++) { if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => (art[r + b]?.[c + a] ?? '.') !== '.')) break; c = whole(0, w - 1); r = whole(0, h - 1); }
    for (let k = 0; k < size; k++) { squares.push([c, r]); if (way) c = Math.min(w - 1, c + 1); else r = Math.min(h - 1, r + 1); }
    return { name: `color ${color} ${squares.join(' ')} ${mirror ? 'mirrored' : ''}`, does(me) { const { work } = me; work.tab('body'); if (work.state().about) work.known(work.state().about); if (work.state().mirror !== mirror) work.mirror(); work.tool('pencil'); for (const square of squares) { work.choose(color); work.press(square); } } };
  };
  const edits = (its, tell, plan) => { for (const [what, a, b, color] of plan) {
    const about = its.now(), count = about.pictures.length;
    if (!count) continue;
    if (what === 'spot' || what === 'all') { its.show(a % count); const { art } = its.picture(), drawn = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]]))); if (!drawn.length) continue; its.tool?.('pencil'); its.choose(color); its.press(drawn[b % drawn.length]); if (what === 'all') its.repeat(); }
    if (what === 'add') its.add(a % count);
    if (what === 'remove') its.remove(a % count);
    if (what === 'anew') { its.anew(); const ways = its.ways(); if (ways.length) { const way = ways[a % ways.length].id; its.begin(way); } else its.stay(); }
    if (what === 'undo') its.undo();
    if (what === 'redo') its.redo();
    if (b % 2) tell();
  } };
  const planOf = kinds => Array.from({ length: whole(1, 2) }, () => [one(kinds), whole(0, 50), whole(0, 400), one(palette)]);
  let used = null, start = base;
  // Begin with one or two animations.
  const first = somebody(base);
  for (let k = whole(1, 2); k > 0; k--) { const id = newId(), a = whole(0, 9); visit(first, { id: { id, isNew: true }, as: one(['idle', 'walk', 'sleep', 'attack']), use: true, does(its) { const ways = its.ways(); if (ways.length) its.begin(ways[a % ways.length].id); } }); }
  start = first.now(); used = chance(0.5) ? start : null;
  let me = somebody(start, { used }), lazyMe = somebody(start, { used });
  let path = [{ op: null, source: me.now() }], redo = [];
  const session = () => ({ start, used });
  function expected(id) {
    let i = path.length - 1;
    while (i > 0 && path[i].op.begins !== id) i--;
    const isFirst = i === 0, from = path[i].source, { used } = session();
    const usable = isFirst && used?.plays?.length && start.plays?.every(play => { const u = used.plays.find(one => one.id === play.id); return !u || artOf(used, play.id) === artOf(start, play.id) || looks(used, play.id) === looks(start, play.id); }) ? used : null;
    const hers = somebody(only(from, id), { used: usable && usable.plays.some(one => one.id === id) ? only(usable, id) : null });
    for (const { op } of path.slice(i + 1)) if (op.about === undefined || op.about === id) { hers.rest(); op.does(hers); }
    return hers.now();
  }
  const act = op => {
    const was = me.work.now(), count = me.kept.length;
    op.does(me); me.work.end(); const more = me.kept.length - count;
    op.does(lazyMe); lazyMe.work.end();
    if (me.work.now() !== was && more) { path.push({ op, source: me.now(), more }); redo = []; log.push(op.name); return true; }
    return false;
  };
  for (let s = 0; s < steps; s++) {
    const has = me.now().plays?.map(({ id }) => id) ?? [], p = random();
    let op;
    if (p < 0.34) op = stroke(me);
    else if (p < 0.42 && has.length < 4) { const id = newId(), as = one(['idle', 'walk', 'sleep', 'attack', 'idle']), a = whole(0, 9), use = chance(0.5), plan = chance(0.3) ? planOf(['spot', 'all', 'add']) : []; op = { name: `begin ${id.slice(-1)} (${as}, ${a}) ${JSON.stringify(plan)}`, about: id, begins: id, does: me => visit(me, { id: { id, isNew: true }, as, use, does(its, tell) { const ways = its.ways(); if (ways.length) its.begin(ways[a % ways.length].id); edits(its, tell, plan); } }) }; }
    else if (p < 0.56 && has.length) { const id = one(has), a = whole(0, 9), use = chance(0.5), before = chance(0.3) ? planOf(['spot', 'add']) : [], after = chance(0.4) ? planOf(['spot', 'all', 'add', 'remove']) : [], plan = [...before, ['anew', a, whole(0, 1), ''], ...after, ...(chance(0.2) ? [['undo', 0, 1, ''], ['redo', 0, 1, '']] : [])]; op = { name: `anew ${id.slice(-1)} ${JSON.stringify(plan)}`, about: id, begins: id, does: me => visit(me, { id: { id }, use, does: (its, tell) => edits(its, tell, plan) }) }; }
    else if (p < 0.66 && has.length) { const id = one(has), use = chance(0.5), plan = chance(0.3) ? [['anew', whole(0, 9), whole(0, 1), ''], ['undo', 0, 0, ''], ...planOf(['spot', 'all', 'add'])] : planOf(['spot', 'all', 'add', 'remove']); op = { name: `edit ${id.slice(-1)} ${JSON.stringify(plan)}`, about: id, does: me => visit(me, { id: { id }, use, does: (its, tell) => edits(its, tell, plan) }) }; }
    else if (p < 0.69 && has.length) { const id = one(has); op = { name: `delete ${id.slice(-1)}`, about: id, does: me => me.work.removeOwn(id) }; }
    else if (p < 0.72) { const name = `Bo ${s}`; op = { name: `rename ${name}`, does(me) { me.work.typing(name); me.work.end(); } }; }
    else if (p < 0.75 && wild) { const next = one(['floats', 'legs', 'floats']); op = { name: `kind ${next}`, does: me => me.work.kind(next) }; }
    else if (p < 0.78 && wild) { const by = one([1, -1]); op = { name: `eyes ${by}`, does(me) { me.work.known('eyes'); me.work.hold('eyes:0'); me.work.nudge([0, by]); me.work.end(); me.work.known('eyes'); } }; }
    else if (p < 0.81) { const edge = one(['left', 'right', 'top', 'bottom']); op = { name: `edge ${edge}`, does: me => me.work.edge(edge, 1) }; }
    else if (p < 0.86 && path.length > 1) {
      const by = whole(1, Math.min(3, path.length - 1));
      for (let k = 0; k < by; k++) { const gone = path.pop(); redo.push(gone); for (let j = 0; j < gone.more; j++) { me.work.undo(); lazyMe.work.undo(); } }
      log.push(`undo ${by}`);
      if (JSON.stringify(me.now()) !== JSON.stringify(path.at(-1).source)) { out.bad.push({ seed, why: 'driver: undo is off', log: [...log] }); return out; }
      if (chance(0.4)) { let k = 0; while (redo.length && k < by) { const back = redo.pop(); path.push(back); for (let j = 0; j < back.more; j++) { me.work.redo(); lazyMe.work.redo(); } k++; } log.push(`redo ${k}`); }
      if (!lazy) me.rest();
      continue;
    } else if (p < 0.88) {
      const now = me.now(), older = path[whole(0, path.length - 1)].source;
      used = chance(0.7) ? older : null; start = now;
      me = somebody(start, { used }); lazyMe = somebody(start, { used }); path = [{ op: null, source: me.now() }]; redo = []; log.push(`reopened, used: ${used ? 'an older one' : 'none'}`); me.rest();
      continue;
    } else {
      // The press.
      const offer = me.rest();
      const op = { name: 'press', does(me) { me.rest(); me.work.carry(); } };
      out.presses++;
      const had = lazyMe.now();
      const done = act({ ...op, does(one) { if (one === me) me.work.carry(); else if (one === lazyMe) lazyMe.work.carry(); else { one.rest(); one.work.carry(); } } });
      if (JSON.stringify(lazyMe.now()) !== JSON.stringify(me.now())) out.bad.push({ seed, why: 'lazy gave something else', log: [...log] });
      if ((!!offer && !offer.isDone) !== done) out.bad.push({ seed, why: `offer ${JSON.stringify(offer)} and press ${done}`, log: [...log] });
      if (done) out.offered++;
      for (const { id } of me.now().plays ?? []) {
        out.checked++;
        const hers = expected(id);
        if (looks(hers, id) !== looks(me.now(), id)) {
          const steps = path.map(({ op }) => op?.name ?? 'start');
          out.bad.push({ seed, why: `animation ${id.slice(-1)} differs`, id, offer, steps, log: [...log], real: me.now(), hers, path: path.map(({ source }) => source) });
        }
      }
      const again = me.now(); me.work.carry();
      if (me.now() !== again) out.bad.push({ seed, why: 'a second press did more', log: [...log] });
      continue;
    }
    if (op) { act(op); if (op.begins && path.at(-1).op === op) out.anew++; if (!lazy) me.rest(); }
    if (JSON.stringify(lazyMe.now()) !== JSON.stringify(me.now())) { out.bad.push({ seed, why: 'driver: lazy is off', log: [...log] }); return out; }
  }
  const [a, b] = [me.rest(), lazyMe.rest()];
  if (JSON.stringify(a) !== JSON.stringify(b)) out.bad.push({ seed, why: `at the end: ${JSON.stringify(a)} / lazy ${JSON.stringify(b)}`, log: [...log] });
  return out;
}


export function days(from, to, more = {}) {
  const end = Date.now() + (more.time ?? 50000), sums = { days: 0, presses: 0, offered: 0, checked: 0, anew: 0, bad: 0 }, whys = {}, show = more.show ?? 4; let shown = 0;
  for (let i = from; i < to && Date.now() < end; i++) {
    let got; try { got = day(`${more.name ?? 'day'} ${i}`, more); } catch (error) { if (shown++ < show) console.log('THROWN', i, error.stack.split('\n').slice(0, 5).join('\n')); sums.bad++; whys.thrown = (whys.thrown ?? 0) + 1; continue; }
    sums.days++; for (const key of ['presses', 'offered', 'checked', 'anew']) sums[key] += got[key]; sums.bad += got.bad.length;
    for (const one of got.bad) { const why = one.why.replace(/\d+/g, 'n').slice(0, 60); whys[why] = (whys[why] ?? 0) + 1; if (shown++ < show) console.log(i, one.why, JSON.stringify(one.offer ?? null), '\n   ', (one.steps ?? one.log).join('\n    ')); }
  }
  console.log(JSON.stringify(more), JSON.stringify(sums), JSON.stringify(whys));
}
