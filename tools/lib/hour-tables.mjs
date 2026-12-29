// What was heard (listen() in hour.mjs) as lines, and lines as tables. For tools/hour.mjs.
import { SIZES } from './hour-sizes.mjs';

const HOUR = 3600000, MINUTE = 60000, SECOND = 1000;
// Lines of one run: { level, person, who, seed, part, ms, still, able, short, habits, things: [[kind, id, whose, from, ms, with, far, more], ...] }
// (Everything that is counted for the whole run is in the first one. Each has a few things only: what reads a log can drop lines of more than 64 KB.)
const A_LINE = 500;
export function linesOf(heard, run) {
  const all = heard.things.map(o => [o.kind, o.id, o.who, Math.round(o.from), Math.round(o.to - o.from), [...o.with], +o.far.toFixed(1), o.kind === 'duel' ? o.big : o.kind === 'party' ? +o.music : o.own === false ? 0 : 1]);
  const able = Object.fromEntries(Object.entries(heard.able).map(([k, v]) => [k, Math.round(v)]));
  return Array.from({ length: Math.max(1, Math.ceil(all.length / A_LINE)) }, (_, part) => ({ ...run, part, ...(!part && { ms: Math.round(heard.for), still: Math.round(heard.still), able, short: heard.short, habits: heard.habits }),
    things: all.slice(part * A_LINE, (part + 1) * A_LINE) }));
}

// Three or more in it, a fight, a party, bugs, babies and evil ones are big; two in it are never small unless it says so.
const RANK = ['small', 'medium', 'big?', 'big'], ALWAYS_BIG = ['bug', 'babies', 'party', 'duel', 'evil'];
const larger = (a, b) => RANK[Math.max(RANK.indexOf(a), RANK.indexOf(b))];
export function sizeOf([kind, id, , , ms, others]) {
  if (kind === 'nap') return null;
  if (ALWAYS_BIG.includes(kind) || others.length > 1) return 'big';
  if (kind === 'ball' || kind === 'pointer') return 'medium';
  const said = SIZES[id] ?? 'big', [alone, both] = [typeof said === 'function' ? said(ms) : said].flat();
  return kind === 'far' ? larger(alone, 'medium') : others.length ? both ?? larger(alone, 'medium') : alone;
}
// (One of its own things that was over before anybody could see it didn't come about.)
const isBig = t => /^big/.test(sizeOf(t) ?? '');
const cameAbout = ([kind, , , , ms, , , more]) => (kind === 'own' ? ms >= 400 : kind === 'party' ? more === 1 : true);

const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const at = (list, p) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))];
const pct = v => `${(100 * v).toFixed(v < 0.0995 ? 1 : 0)} %`;
const span = ms => (ms < 1.5 * MINUTE ? `${Math.round(ms / SECOND)} s` : ms < 90 * MINUTE ? `${(ms / MINUTE).toFixed(ms < 10 * MINUTE ? 1 : 0)} min` : `${(ms / HOUR).toFixed(1)} h`);
const every = (n, ms) => (n ? `every ${span(ms / n)}` : 'never');
const sure = n => (n ? `±${Math.round(100 / Math.sqrt(n))} %` : '');
// How long so many of these go on at once at least, and the stretches without any, in [0, ms].
function overlaps(things, ms) {
  const marks = things.flatMap(([, , , from, long]) => [[from, 1], [Math.min(ms, from + long), -1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const long = [0, 0, 0], quiet = [];
  let n = 0, last = 0;
  for (const [t, step] of [...marks, [ms, 0]]) { long[Math.min(2, n)] += t - last; if (!n && t > last) { if (quiet.at(-1)?.[1] === last) quiet.at(-1)[1] = t; else quiet.push([last, t]); } last = t; n += step; }
  return { long, quiet: quiet.map(([a, b]) => [a, b - a]) };
}

export function tables(lines) {
  const groups = new Map(), out = [];
  for (const line of lines) { const key = `${line.person}, ${line.who.join(' ')}, ${line.level}`; if (!groups.has(key)) groups.set(key, new Map()); const runs = groups.get(key), run = runs.get(line.seed) ?? runs.set(line.seed, []).get(line.seed); run.push(line); }
  for (const [key, bySeed] of groups) {
    const runs = [...bySeed.values()].map(all => { const first = all.find(l => l.ms); return { ...first, things: all.flatMap(l => l.things).filter(cameAbout), vain: all.flatMap(l => l.things).filter(t => !cameAbout(t)) }; });
    const ms = sum(runs, r => r.ms), hours = ms / HOUR, things = runs.flatMap(r => r.things), awake = sum(runs, r => r.able.awake), n = runs[0].who.length;
    const say = (...what) => out.push(what.join(''));
    say(`\n## ${key}: ${+hours.toFixed(2)} hours, by ${runs.length} chance${runs.length > 1 ? 's' : ''}; awake ${pct(awake / ms / n)} of the time`);
    // The screen's.
    const some = (kind, able, extra = () => '') => {
      const list = things.filter(([k]) => k === kind), time = able ? sum(runs, r => r.able[able]) : ms;
      const first = runs.map(r => r.things.find(([k]) => k === kind)?.[3]).filter(t => t !== undefined);
      say(`${kind.padEnd(9)} ${String(list.length).padStart(5)}  ${every(list.length, ms).padEnd(15)} ${sure(list.length).padEnd(7)}${list.length ? `each ${span(sum(list, t => t[4]) / list.length)}, the first after ${span(at(first, 0.5))}` : ''}`,
        able ? `; possible ${pct(time / ms)} of the time${list.length ? `, ${every(list.length, time)} of that` : ''}` : '', extra(list));
    };
    some('party', 'play', l => { const v = sum(runs, r => r.vain.filter(([k]) => k === 'party').length); return (l.length ? `; ${(1 + sum(l, t => t[5].length) / l.length).toFixed(1)} dance` : '') + (v ? `; ${v} broken off before the music` : ''); });
    some('ball', 'play'); some('duel', 'fight', l => (l.length ? `; big attacks ${sum(l, t => t[7])}, in ${pct(l.filter(t => t[7]).length / l.length)} of them` : ''));
    some('evil', 'evil'); some('bug'); some('babies'); some('pointer'); some('nap');
    const two = things.filter(t => ['own', 'together'].includes(t[0]) && t[5].length === 1), more = things.filter(t => ['own', 'together'].includes(t[0]) && t[5].length > 1);
    say(`with one friend ${two.length}, ${every(two.length, ms)}; with several ${more.length}, ${every(more.length, ms)}`);
    // By size, and what goes on at all.
    const own = things.filter(t => t[0] === 'own' || t[0] === 'together'), far = things.filter(t => t[0] === 'far');
    say(`own things ${own.length}: one companion ${every(own.length, awake)}, on the screen ${every(own.length, ms)}. ${RANK.map(s => { const l = own.filter(t => sizeOf(t) === s); return `${s} ${pct(l.length / own.length || 0)}: ${every(l.length, ms)}`; }).join('; ')}`);
    const bigs = list => { const all = list.filter(isBig), clear = all.filter(t => sizeOf(t) === 'big'); return `on the screen ${every(all.length, ms)} (without the doubtful ones ${every(clear.length, ms)}), one companion ${every(all.length, awake)}`; };
    say(`BIG OF ITS OWN: ${own.filter(isBig).length} things, ${bigs(own)}`);
    say(`... and with big ways to travel ${bigs([...own, ...far])}; with bugs, babies, parties and duels as well ${bigs(things)}`);
    say(`far trips ${far.length}, on the screen ${every(far.length, ms)}, one companion ${every(far.length, awake)}; ${pct(far.filter(t => !t[7]).length / far.length || 0)} because it had to go`);
    const share = (name, pick) => {
      const each = runs.map(r => overlaps(r.things.filter(t => t[0] !== 'nap' && pick(t)), r.ms)), [none, one, both] = [0, 1, 2].map(i => sum(each, e => e.long[i]) / ms);
      const longest = [];
      for (const [i, r] of runs.entries()) for (let h = 0; h < Math.floor(r.ms / HOUR + 1e-6); h++) longest.push(Math.max(0, ...each[i].quiet.map(([a, b]) => Math.min(a + b, (h + 1) * HOUR) - Math.max(a, h * HOUR))));
      say(`${name}: none ${pct(none)}, one ${pct(one)}, two or more at once ${pct(both)}; longest stretch without in an hour ${longest.length ? `${span(at(longest, 0.5))} (${span(Math.min(...longest))} to ${span(Math.max(...longest))})` : '-'}`);
    };
    say(`NOTHING AT ALL (everybody rests, looks around at most): ${pct(sum(runs, r => r.still) / ms)} of the time`);
    share('Something other than resting, short ways and habits', () => true);
    share('Something medium or big', t => sizeOf(t) !== 'small');
    share('Something big', isBig);
    // One by one.
    say('id | whose | size | how often | how long | with how many | how far');
    const by = new Map();
    for (const t of things.filter(([k]) => ['own', 'together', 'far'].includes(k))) { const k = `${t[0] === 'far' ? 'to ' : t[0] === 'together' ? 'with others: ' : ''}${t[1]} | ${t[2]}`; by.set(k, [...(by.get(k) ?? []), t]); }
    for (const [name, l] of [...by].sort((a, b) => b[1].length - a[1].length)) {
      const sizes = RANK.filter(s => l.some(t => sizeOf(t) === s)), friends = l.filter(t => t[5].length).length;
      say(`${name} | ${sizes.join('/')} | ${l.length}, ${every(l.length, ms)} | ${span(sum(l, t => t[4]) / l.length)} (${span(at(l.map(t => t[4]), 0.95))}) | ${friends ? `${pct(friends / l.length)}, up to ${Math.max(...l.map(t => t[5].length)) + 1}` : 'alone'} | ${sum(l, t => t[6]) / l.length < 0.15 ? 'stays' : (sum(l, t => t[6]) / l.length).toFixed(1)}`);
    }
    const vain = runs.flatMap(r => r.vain).filter(([k]) => k === 'own');
    if (vain.length) say(`not come about: ${vain.length} (${[...new Set(vain.map(t => t[1]))].join(', ')})`);
    const small = Object.fromEntries(runs[0].who.map(id => [id, {}]));
    for (const r of runs) for (const list of [r.short, r.habits]) for (const [id, all] of Object.entries(list)) for (const [name, [k]] of Object.entries(all)) small[id][name] = (small[id][name] ?? 0) + k;
    for (const [id, all] of Object.entries(small)) say(`${id}, an hour: ${Object.entries(all).map(([name, k]) => `${name} ${(k / hours).toFixed(k / hours < 10 ? 1 : 0)}`).join(', ')}`);
  }
  return out.join('\n');
}
