// For which companions somebody has made something (whose()), and whether there can be one more animation or skin (noMore()), against what `list`
// and `use` say of each companion, after steps by chance on both hosts: they never disagree. And what goes out as a file meanwhile is always that very
// skin or animation, as it's kept.
//   node --test tools/own-whose-from-outside-chance.test.mjs
//   WHOSE_RUNS=100 WHOSE_FROM=0 node --test tools/own-whose-from-outside-chance.test.mjs      so many, from that number on (or behind the file's name: node … 100 0)
import { BIT, JELLY, drawn, fileOf, idFor, inFile, scenario } from './lib/animation-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import { CLAWD, HOSTS, hostWorld, insideOf, kindOf as kindIn, madeFile, madeSource, settle, skinFile } from './lib/own-hosts-outside.mjs';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { isMadeId, kindOf } from '../engine/made-file.js';
import { openColoring } from '../maker/coloring.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const FILE = import.meta.url, [, , MANY, FIRST] = process.argv, RUNS = Number(process.env.WHOSE_RUNS ?? MANY ?? 8), FROM = Number(process.env.WHOSE_FROM ?? FIRST ?? 0), STEPS = 90;
// Ghost is one the runtime knows and loads only when something asks for it. Nobody has the last one: this version doesn't know that companion.
const GHOST = 'ghost', AWAY = 'zeppelin', PEBBLE = idFor(7001), MOSS = idFor(7002), LANTERN = idFor(7003), ALL = [BIT, CLAWD, JELLY, GHOST, AWAY, PEBBLE, MOSS, LANTERN];
const KINDS = ['skins', 'animations'], one = (random, list) => list[Math.floor(random() * list.length)];
const others = text => JSON.stringify({ ...JSON.parse(text), for: AWAY });

const somethingIn = list => (list.skins ?? list.animations).length + list.drafts.length + (Array.isArray(list.missing) ? list.missing.length : list.missing ? 1 : 0);
function agree(window, when) {
  for (const what of KINDS) {
    const whose = window[what].whose(), about = `${what}, ${when}: whose() says ${JSON.stringify(whose)}`;
    assert.equal(new Set(whose).size, whose.length, `${about}, one of them twice`);
    // (A companion taken in a second time, with other things in it, is there under an id of its own.)
    for (const id of new Set([...ALL, ...whose])) {
      const list = window[what].list(id), isOnItsPage = what === 'animations' && isMadeId(id);   // (those of a companion somebody made are said by its own page alone)
      assert.equal(whose.includes(id), !isOnItsPage && somethingIn(list) > 0, `${about}, and list('${id}') ${JSON.stringify(list)}`);
    }
  }
}

// Any skin or animation, asked for under any companion: what comes is what is kept of that one, or a no that canSave knew of.
async function savesRightOne(w, window, what, companion, id, finish) {
  const can = window[what].canSave(companion, id), before = w.savedAs.length, answer = await finish(window[what].saveFile(companion, id)), about = `${what}.saveFile('${companion}', '${id}')`;
  assert.equal(!answer.refused, can, `${about}: canSave says ${can}, and the answer is ${JSON.stringify(answer.refused ?? 'a file')}`);
  if (window[what].list(companion)[what].some(row => row.id === id)) assert.equal(can, !companion.startsWith('my-'), `${about}: it’s in the list`);
  if (answer.refused) { assert.equal(w.savedAs.length, before, `${about} was refused, and a file went out`); return; }
  const text = w.app ? w.savedAs.at(-1) : answer.text, { format, for: whose } = JSON.parse(text);
  assert.deepEqual([text, format, whose], [w.made().get(id), kindIn(what), companion], about);
}

const MOMENT = { [BIT]: ['walk', 'sleep', 'attack', 'idle', 'dance'], [CLAWD]: ['walk', 'sleep', 'attack', 'idle', 'dance'], [JELLY]: ['fly', 'sleep', 'attack', 'idle', 'dance'], [GHOST]: ['sleep', 'attack', 'idle', 'dance'] };
async function play(seed, kind, { finish, observed }) {
  const random = randomFrom(seedOf(`whose ${seed}`)), chance = p => random() < p, w = hostWorld(kind, { later: [GHOST] }), trail = [], undo = [];
  let n = 1000, wrong = null;
  const its = window => { if (!window.watched) { window.watched = true; for (const what of KINDS) window[what].on(() => { try { agree(window, `after step ${trail.length}, while it goes on`); } catch (error) { wrong ??= error; } }); } return window; };
  const some = (window, what, companion, also = () => true) => one(random, (window[what].list(companion)[what] ?? []).filter(also));
  const draws = async (window, what, companion, id, opened) => {
    if (what === 'animations') return drawn(++n, { companion, id, as: opened?.as });
    const { design, ...editor } = opened.editor, it = openColoring(design, { ...editor, id });
    it.choose([Object.keys(design.body.palette ?? {})[0] ?? 'B'], `#${(++n).toString(16).padStart(6, '0')}`);
    return it.result();
  };
  // Nothing here has to work: a companion can be away, an app can say no. It must only never throw.
  const DOES = {
    async begins(window, what, companion) {
      const as = one(random, MOMENT[companion] ?? ['idle']), opened = await window[what].open(companion, what === 'animations' ? { as } : {});
      if (opened.refused) return;
      const out = await draws(window, what, companion, opened.id, { ...opened, as }), name = `Nr ${n}`;
      if (chance(0.7)) await window[what].keep(companion, opened.id, out, name);
      if (chance(0.6)) await window[what].use(companion, opened.id, what === 'skins' ? { skin: out, name } : { ...out, name });
    },
    async changes(window, what, companion) {
      const row = some(window, what, companion) ?? one(random, window[what].list(companion).drafts);
      if (!row) return;
      const opened = await window[what].open(companion, { [what === 'skins' ? 'skin' : 'animation']: row.id });
      if (opened.refused) return;
      const out = await draws(window, what, companion, opened.id, { ...opened, as: row.as ?? opened.editor.play?.as }), name = `Nr ${n}`;
      await window[what].keep(companion, opened.id, out, name);
      if (chance(0.5)) await window[what].use(companion, opened.id, what === 'skins' ? { skin: out, name } : { ...out, name });
    },
    async renames(window, what, companion) { const row = some(window, what, companion); if (row) await window[what].rename(companion, row.id, `Other ${++n}`); },
    async deletes(window, what, companion) {
      const row = some(window, what, companion);
      if (!row) return;
      const { rev, refused } = await window[what][chance(0.85) ? 'remove' : 'removeForGood'](companion, row.id);
      if (!refused) undo.push(() => window.closed || window[what].restore(companion, row.id, rev));
    },
    async discards(window, what, companion) {
      const { [what]: rows, drafts } = window[what].list(companion), row = one(random, [...rows.filter(({ draft }) => draft), ...drafts]);
      if (row && !(await window[what].discard(companion, row.id)).refused) undo.push(() => window.closed || window[what].undoDiscard(companion, row.id));
    },
    async undoes() { if (undo.length) await undo.splice(Math.floor(random() * undo.length), 1)[0](); },
    async bringsBack(window) { const list = await window.drafts.deleted(), row = one(random, list?.rows ?? []); if (row) await window.drafts.restoreDeleted(row); },
    async chooses(window, what, companion) {
      const row = some(window, what, companion);
      if (what === 'skins') return window.skins.wear(companion, chance(0.3) ? null : row?.id ?? null);
      if (['idle', 'dance'].includes(row?.as)) return window.animations.turn(companion, row.id, chance(0.5));
      return window.animations.pick(companion, row?.as ?? 'sleep', chance(0.3) ? null : row?.id ?? null);
    },
    async replaces(window, what, companion) {
      const row = some(window, what, companion), text = row && w.made().get(row.id);
      if (!text || !MOMENT[companion]) return;
      const taken = await window.made.takeIn(text.replace(/"name":"[^"]*"/, `"name":"New ${++n}"`), { how: 'both', like: row.id });
      if (taken.id && !taken.ask) await window[what].replace(companion, row.id, taken.id);
    },
    async takesIn(window) {
      const id = idFor(100 + Math.floor(random() * 12)), text = chance(0.5) ? skinFile(++n, id, `In ${n}`, one(random, [BIT, CLAWD])) : fileOf(++n, { id, name: `In ${n}`, companion: one(random, [BIT, CLAWD]), as: 'walk' });
      await window.made.takeIn(chance(0.3) ? others(text) : text, { how: 'both' });
    },
    // (What is chosen can come before its file, and stay when that is gone.)
    async hearsOfOneThatIsAway(window) {
      const companion = one(random, [BIT, CLAWD, JELLY]), id = idFor(300 + Math.floor(random() * 5));
      window.runtime.setCompanion(companion, chance(0.5) ? { skin: id } : { plays: { sleep: id } });
      await window.runtime.isSaved(companion);
    },
    async deletesACompanion(window) { const id = one(random, [PEBBLE, MOSS, LANTERN]), { rev, refused } = await window.drafts.remove(id); if (!refused) undo.push(() => window.closed || window.drafts.restore(id, rev)); },
    async makesACompanion(window) { await window.made.takeIn(madeFile(LANTERN, 'Lantern', { skins: chance(0.5) ? [{ id: idFor(101), n: 11 }] : [], animations: chance(0.5) ? [{ id: idFor(102), n: 12 }] : [] })); },
    async loads(window) { await window.runtime.ready([GHOST]); },
    async startsAgain() { for (const window of [...w.windows]) await window.drafts.flush(); its(await w.restart()); },
    async opensAnother(window) { if (kind === 'preview' && w.windows.length < 3) its(await w.open()); else if (w.windows.length > 1) window.close(); },
    async saysNo() { if (w.refuse.size) w.refuse.clear(); else w.refuse.add(one(random, ['made.save', 'drafts.save', 'made.remove', 'drafts.remove', 'made.restore', 'settings.save'])); },
  };
  const OFTEN = ['begins', 'begins', 'begins', 'changes', 'changes', 'renames', 'deletes', 'deletes', 'discards', 'undoes', 'undoes', 'bringsBack', 'chooses', 'chooses', 'replaces', 'takesIn'], RARE = ['hearsOfOneThatIsAway', 'deletesACompanion', 'makesACompanion', 'loads', 'startsAgain', 'opensAnother', 'saysNo'];
  try {
    const first = its(await finish(w.open()));
    await finish(first.made.takeIn(madeFile(PEBBLE, 'Pebble', { skins: [{ id: idFor(103), n: 21 }], animations: [{ id: idFor(104), n: 22 }] })));
    await finish(Promise.all([first.drafts.keep(MOSS, madeSource({ skins: [{ id: idFor(105), n: 23 }] }), 'Moss'), first.drafts.flush()]));
    for (let i = 0; i < STEPS; i++) {
      const window = one(random, w.windows), step = one(random, chance(0.8) ? OFTEN : RARE), what = one(random, KINDS), any = one(random, ALL);
      // (A made companion's animations are in its own file, and what is done to them has tests of its own.)
      const companion = what === 'animations' && isMadeId(any) ? BIT : any;
      trail.push(`${step} ${what} ${companion}`);
      const does = DOES[step](window, what, companion), state = observed(does);
      if (!state.done && !window.closed) agree(window, `in the middle of step ${trail.length}, ${trail.at(-1)}`);
      await finish(does);
      await settle();
      if (wrong) throw wrong;
      for (const open of w.windows) agree(open, `after step ${trail.length}, ${trail.at(-1)}`);
      const open = one(random, w.windows), ids = [...w.made().keys(), ...ALL.flatMap(id => [...open.skins.list(id).skins, ...open.animations.list(id).animations, ...open.skins.list(id).drafts].map(row => row.id)), idFor(101 + i % 6)];
      for (let more = 0; more < 4; more++) await savesRightOne(w, open, one(random, KINDS), one(random, ALL), one(random, ids), finish);
    }
    // And what is on the disk says the same: whoever is here and has a file is among them. (Both hosts load every companion they know. As long as Ghost
    // isn't loaded, its animations are in the list, and its skins aren't.)
    w.refuse.clear();
    const last = its(await finish(w.restart()));
    agree(last, 'after another start');
    await finish(last.runtime.ready([GHOST]));
    await settle();
    agree(last, 'everybody is loaded');
    for (const [id, text] of w.made()) {
      const file = JSON.parse(text), what = { 'companion-skin': 'skins', 'companion-animation': 'animations' }[file.format];
      if (what && file.for !== AWAY && !file.after) assert.ok(last[what].whose().includes(file.for), `${id} is for ${file.for}`);
      if (!what && insideOf(text).skins.length) assert.ok(last.skins.whose().includes(id), `${id} has skins in its drawing`);
    }
  } catch (error) { error.message = `number ${seed} (WHOSE_FROM=${seed} WHOSE_RUNS=1): ${error.message}\n  last steps: ${trail.slice(-6).join('; ')}`; throw error; } finally { for (const window of [...w.windows]) window.close(); w.app?.restart(); }
}
for (const kind of HOSTS) for (let seed = FROM; seed < FROM + RUNS; seed++) {
  scenario(FILE, `Whatever somebody does, whose() names exactly the companions they have a skin or an animation for, and each file that goes out is the one that was asked for (${kind}, number ${seed}).`, tools => play(seed, kind, tools), { timeout: 120000 });
}

// ---------- is there room for one more ----------
const animationsIn = w => [...w.made().values()].filter(text => kindOf(text) === 'companion-animation').length, skinsIn = w => [...w.made().values()].filter(text => kindOf(text) === 'companion-skin').length;
// Whether one more is let in, for that companion: what `use` says of a new one, which goes away again.
async function tries(finish, window, what, companion, n) {
  const opened = await finish(window[what].open(companion, { as: 'idle' }));
  if (opened.refused) return opened.refused;
  const it = what === 'skins' ? openColoring(opened.editor.design, { id: opened.id, name: 'New' }) : null;
  it?.choose([Object.keys(opened.editor.design.body.palette ?? {})[0] ?? 'B'], '#123456');
  const answer = await finish(window[what].use(companion, opened.id, it ? { skin: it.result(), name: 'New' } : { ...drawn(n, { companion, id: opened.id }), name: 'New' }));
  if (answer.refused) { await finish(window[what].discard(companion, opened.id)); return answer.refused; }
  await finish(window[what].remove(companion, answer.id));
  return null;
}
for (const kind of HOSTS) scenario(FILE, `Whether there is room for one more animation is what “Use it” says then, in the same words, also after some were deleted, came back, or are for a companion that isn’t here (${kind}).`, async ({ finish }) => {
  const w = hostWorld(kind), random = randomFrom(seedOf(`room ${kind}`)), away = [];
  try {
    let window = await finish(w.open()), n = 0, most = 0;
    for (; n < 48; n++) {
      const text = fileOf(n, { id: idFor(n + 1), companion: [BIT, CLAWD, JELLY][n % 3], name: `Nr ${n}` });
      await finish(window.host.save(idFor(n + 1), n % 8 ? text : others(text), 0));
    }
    await finish(window.made.takeIn(madeFile(PEBBLE, 'Pebble', { animations: [{ id: idFor(402), n: 22 }] })));
    await settle();
    for (let step = 0; step < 14; step++) {
      const count = animationsIn(w), isFull = count >= 50;
      most = Math.max(most, count);
      for (const companion of [BIT, CLAWD, JELLY]) {
        const says = window.animations.noMore(companion), about = `step ${step}: ${count} are kept`;
        assert.equal(says?.code ?? null, isFull ? 'too-many' : null, about);
        const refused = await tries(finish, window, 'animations', companion, 3000 + step);
        assert.deepEqual(says && { code: says.code, text: says.text }, refused && { code: refused.code, text: refused.text }, about);
      }
      for (const other of [PEBBLE, AWAY, 'nobody']) assert.equal(window.animations.noMore(other), null);
      if (step === 9) { window = await finish(w.restart()); continue; }
      // One more, one less, or one that was deleted comes back: that is always let in.
      const rows = (await finish(window.drafts.deleted())).rows.filter(({ kind: its, name }) => its === 'companion-animation' && name !== 'New');
      if (step % 5 === 3 || (step % 5 === 4 && !rows.length)) {
        for (let less = 0; less < 2; less++) { const [id] = [...w.made()].filter(([, text]) => inFile(text) && JSON.parse(text).for === BIT)[0]; assert.equal((await finish(window.animations.remove(BIT, id))).refused, undefined); away.push(id); }
      } else if (rows.length && isFull) assert.equal((await finish(window.drafts.restoreDeleted(rows[0]))).refused, undefined, 'one that was deleted comes back, however many there are');
      else await finish(window.made.takeIn(fileOf(++n, { id: idFor(n + 1), companion: random() < 0.5 ? BIT : CLAWD, name: `Nr ${n}` })));
      await settle();
    }
    assert.ok(most >= 50, `it was full once: ${most}`);
  } finally { for (const window of [...w.windows]) window.close(); w.app?.restart(); }
}, { timeout: 120000 });

for (const kind of HOSTS) scenario(FILE, `Whether there is room for one more skin is what “Use it” says then: 100 for ours together, 12 for one that somebody made (${kind}).`, async ({ finish }) => {
  const w = hostWorld(kind);
  try {
    const window = await finish(w.open()), check = async (companion, isFull) => {
      const says = window.skins.noMore(companion), refused = await tries(finish, window, 'skins', companion, 1);
      assert.deepEqual([says?.code ?? null, says?.text ?? null], [refused?.code ?? null, refused?.text ?? null]);
      assert.equal(says?.code ?? null, isFull ? 'too-many' : null);
    };
    for (let n = 0; n < 99; n++) { const text = skinFile(n, idFor(n + 1), `Nr ${n}`, [BIT, CLAWD][n % 2]); await finish(window.host.save(idFor(n + 1), n % 9 ? text : others(text), 0)); }
    for (const [id, many] of [[PEBBLE, 11], [LANTERN, 12]]) await finish(window.made.takeIn(madeFile(id, id === PEBBLE ? 'Pebble' : 'Lantern', { skins: Array.from({ length: many }, (_, i) => ({ id: idFor(500 + i), n: i, name: `In ${i}` })) })));
    await settle();
    assert.equal(skinsIn(w), 99);
    for (const [companion, isFull] of [[BIT, false], [CLAWD, false], [PEBBLE, false], [LANTERN, true]]) await check(companion, isFull);
    await finish(window.made.takeIn(skinFile(777, idFor(777), 'The last')));
    for (const [companion, isFull] of [[BIT, true], [CLAWD, true], [PEBBLE, false], [LANTERN, true]]) await check(companion, isFull);
    assert.equal((await finish(window.skins.remove(LANTERN, idFor(500)))).refused, undefined);
    assert.equal((await finish(window.skins.remove(BIT, idFor(777)))).refused, undefined);
    for (const companion of [BIT, CLAWD, PEBBLE, LANTERN]) await check(companion, false);
  } finally { for (const window of [...w.windows]) window.close(); w.app?.restart(); }
}, { timeout: 120000 });
