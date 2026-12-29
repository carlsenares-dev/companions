// Many fights of the page, of everybody: does the thing come, and how soon? Prints what didn't.   node tools/page-sweep.mjs big|friend|together|skins
import { spawnSync } from 'node:child_process';
import { designs, play } from './lib/page-fight.mjs';
import { testDesign } from './skin/test-design.mjs';
const { settled, placesFor, rowsFor, whoFor, write, isGod } = await import('../preview/fights/choices.js'), { friendsOf } = await import('../engine/friends.js');
for (const key of ['courier', 'soot', 'reefling', 'knight']) { const design = testDesign(key); designs[design.id] = design; }
const { loadAbilities } = await import('../engine/abilities.js');
await loadAbilities(designs);
const [what, ...more] = process.argv.slice(2), gods = Object.keys(designs).filter(id => isGod(designs[id])), skins = Object.keys(designs).filter(id => id.startsWith('skin-'));
const lists = { wide: [], narrow: [] }, add = c => { for (const [desk, list] of Object.entries(lists)) { const s = settled(designs, c, desk); for (const p of placesFor(designs, s, desk)) list.push(settled(designs, { ...s, on: p.id }, desk)); } };
const next = (all, i) => all[(i + 1) % all.length];
if (what === 'big') {
  [...gods, 'clawd'].forEach((me, i) => { for (const which of [].concat(designs[me].fight.ultra)) for (const [foe, end] of [['cat', 'hits'], ['cthulhu', 'hits'], [next(gods, i), 'hits'], [next(gods, i), 'past'], [next(gods, i + 4), 'past'], ['skin-soot', 'hits']]) {
    if (foe === me) continue;
    add({ left: me, right: foe, do: 'big', by: 'left', which, end }); if (end === 'past') add({ left: foe, right: me, do: 'big', by: 'right', which, end });
  } });
} else if (what === 'friend') {
  const small = Object.keys(designs).filter(id => !designs[id].fight?.god && id !== 'clawd' && friendsOf(id).some(o => !isGod(designs[o])));
  small.forEach((id, i) => { for (const winner of ['left', 'right']) add({ left: next(gods, i), right: id, do: 'friend', winner }); });
  ['duck', 'skin-soot', 'cthulhu', 'bee'].forEach((id, i) => { for (const third of ['clawd', 'skin-keeper', 'pegasus']) for (const winner of ['left', 'right']) add({ left: id, right: next(gods, i + 3), third, do: 'friend', winner }); });
} else if (what === 'together') {
  for (let k = 0; k < 3; k++) for (const foe of gods) add({ right: foe, do: 'together', which: 'bit+byte' });
  for (let k = 0; k < 3; k++) for (const foe of ['cat', 'cerberus', 'ghost', 'cthulhu', 'bee', 'skin-soot', 'pegasus', 'duck', 'kitsune', 'snail', 'baby-dragon', 'dino']) add({ right: foe, do: 'together', which: 'apollo+artemis' });
  for (const foe of [...gods, 'clawd', 'cat', 'cthulhu', 'skin-soot', 'bee']) if (!['aphrodite', 'ares'].includes(foe)) add({ right: foe, do: 'together', which: 'aphrodite+ares' });
} else skins.forEach((me, i) => { for (const foe of ['cat', 'clawd', next(gods, i), next(skins, i)]) for (const thing of ['weapon', 'drink', 'armor', 'charm', 'big']) {
  const c = settled(designs, { left: me, right: foe, do: thing, by: 'left' });
  if (c.do !== thing || c.by !== 'left') continue;
  for (const which of rowsFor(designs, c).which?.map(o => o.id) ?? [null]) add({ ...c, which });
} });
let bad = 0, n = 0;
const when = [];
for (const [desk, list] of Object.entries(lists)) for (const c of list) {
  n++; const seed = String(1 + (n + Math.floor(n / 7)) % 7), at = `${desk} ${write(designs, { ...c, seed })}`;
  try {
    const saw = await play(c, { desk, seed }), me = c[c.by], foe = c[c.by === 'left' ? 'right' : 'left'], [first, second] = saw.big, wrong = [];
    let ms = saw.came.big;
    if (what === 'big' || c.do === 'big') {
      if (first?.by !== me) wrong.push(`first by ${first?.by}`);
      else if (rowsFor(designs, c).end && c.end === 'past') { if (first.struck.length || second?.by !== foe || saw.winner !== foe) wrong.push(`struck ${first.struck}, then ${second?.by}, won by ${saw.winner}`); }
      else if (first.struck[0] !== foe || saw.winner !== me) wrong.push(`struck ${first.struck}, won by ${saw.winner}`);
    } else if (what === 'friend') { ms = saw.came.help; if (saw.helper !== c.third || !saw.helped || saw.winner !== c[c.winner]) wrong.push(`helper ${saw.helper}, helped ${saw.helped}, won by ${saw.winner}`); }
    else if (what === 'together') { if (!first?.with || first.struck[0] !== c.right || saw.winner !== c.left) wrong.push(`by ${first?.by} with ${first?.with}, helper ${saw.helper}, struck ${first?.struck}, won by ${saw.winner}`); }
    else { ms = saw.came[c.do === 'weapon' ? `${me} ${c.which}` : `${me} uses ${c.do === 'drink' ? c.which : c.do}`]; if (ms === undefined) wrong.push(JSON.stringify(saw.came)); }
    if (saw.errors.length) wrong.push(`errors: ${saw.errors.map(e => String(e.stack ?? e).slice(0, 300)).join(' / ')}`);
    if (ms !== undefined) when.push([ms, at]);
    if (wrong.length) { bad++; console.log(`WRONG ${at}: ${wrong.join('; ')}`); }
  } catch (e) { bad++; console.log(`THREW ${at}: ${e.message.slice(0, 300)}`); }
}
when.sort((a, b) => a[0] - b[0]);
console.log(`${what}: ${n} fights, ${bad} wrong. It comes after ${when[0]?.[0]} to ${when.at(-1)?.[0]} ms, half of them by ${when[when.length >> 1]?.[0]}, nine of ten by ${when[Math.floor(when.length * 0.9)]?.[0]}`);
for (const [ms, at] of when.slice(-6)) console.log(`late: ${ms} ${at}`);
for (const one of more) spawnSync(process.execPath, ['tools/page-sweep.mjs', one], { stdio: 'inherit' });
