// Follow a drawing through each host request, with a second window working while the request waits.
// SKIN_PARTS=4 SKIN_PART=1 node --test tools/skins-handed-over.test.mjs   (parts start at 1)
import { crossing, settle } from './lib/skin-windows.mjs';               // first, for the page the engine loads with
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { openColoring } from '../maker/coloring.js';
import { writeMade } from '../engine/made-file.js';
import { paint } from '../maker/source.js';
import { designOf, ID, NAME, put, shade, small, withTinted } from './lib/drawn-skins.mjs';
import { ONE, TWO, inColor, keeps, ok, uses } from './lib/skins-outside.mjs';
import { quietly, refusal, stopAt, world } from './lib/skin-hosts.mjs';
import { watch } from './lib/handed-over.mjs';

mock.timers.enable({ apis: ['setTimeout'] });
const parts = Number(process.env.SKIN_PARTS ?? 1), part = Number(process.env.SKIN_PART ?? 1);
assert.ok(Number.isInteger(parts) && Number.isInteger(part) && part >= 1 && part <= parts);
const start = withTinted(small(), [ONE, 11], [TWO, 22]);
const stroke = (source, x) => paint(source, 'front', [[x, 0]], '#ff5fa2');
const tick = async ms => { mock.timers.tick(ms); await settle(2); };
const moves = [
  'first use', 'retry first use', 'retry after coloring', 'retry before B hears',
  'later use', 'later use after autosave', 'use as new', 'go on as new', 'discard', 'undo discard', 'delete', 'restore', 'undo to start',
];
const changes = ['add', 'change', 'delete', 'restore', 'stroke', 'rename'];
const replies = ['done', 'refused', 'lost'];

// As in crossing, but stop by position (the same request can come twice), and wait for the other
// window's answer and the next autosave before letting the request through.
function pause(kind) {
  const delayed = new Set(), news = [], calls = [], gate = {};
  let from, at, release, refuse;
  const w = world(kind, {
    tells(give, window, what) {
      if (delayed.has(window) && (window === from || what === 'made')) news.push(give);
      else give();
    },
    async hook(go, what, args, window) {
      // (Asked for, and once more when it's done: the other window can have changed something in between.)
      const isOlder = () => what === 'drafts.remove' && disk.removing(args, window);
      isOlder();
      const first = what === 'made.save' && args[0] === ID && !w.made().has(ID) && disk.draft(ID);
      if (what === refuse) throw refusal('write-failed');
      const run = async () => {
        const is = isOlder(), answer = await go();
        if (/\.(save|remove|restore)$/.test(what) && what !== 'settings.save') disk.numbered(what.split('.')[0], args[0], answer);
        if (is) disk.tookNewer(args);
        if (first?.was === null) disk.copied(ID, first.source);
        if (what !== 'settings.save') await disk.check(what);
        return answer;
      };
      if (window !== from) return run();
      if (gate.hook) return gate.hook(run, what);
      calls.push(what);
      if (calls.length - 1 !== at) return run();
      const how = await new Promise(resolve => { release = resolve; });
      if (how === 'done') return run();
      if (/^(made|drafts)\.(save|remove|restore)$/.test(what)) {
        const stop = {};
        stopAt(stop, 0, how);
        return stop.hook(run, what);
      }
      if (how === 'refused') throw refusal('write-failed');
      await run();
      return new Promise(() => {});
    },
  });
  const disk = watch(w);
  return {
    w, disk, calls, gate,
    begin(window, index) { from = window; at = index; },
    hold(window) { delayed.add(window); },
    tell() { delayed.clear(); for (const give of news.splice(0)) give(); },
    resume(how) { assert.ok(release, 'the request was never made'); release(how); },
    async refuseFirst(a, what) {
      refuse = what;
      const answer = await uses(a, start);
      refuse = null;
      await settle(2);
      if (what === 'made.save') assert.ok(answer.refused);
    },
  };
}

async function prepare(p, move, change) {
  const { w, disk } = p, a = await w.open(), first = move === 'first use', retry = move.startsWith('retry');
  await put(a, start, { isNew: first || retry });
  const b = await w.open();
  const original = ok(await a.drafts.open(ID)).source;
  if (retry) {
    await b.drafts.open(ID);
    if (move === 'retry first use') await p.refuseFirst(a, 'drafts.remove');
    else {
      // The first save was refused. Another window used a different picture of the same draft.
      // Let B learn about draft writes, but keep the news of that companion on the way.
      if (move === 'retry before B hears') p.hold(b);
      await p.refuseFirst(a, 'made.save');
      const source = stroke(original, 6), design = { ...designOf(source), id: ID };
      await a.host.save(ID, writeMade({ source, design, built: true }), 0);
      await settle(2);
    }
    assert.ok(disk.made(ID) && disk.draft(ID)?.was === null, 'the companion and its first draft');
  }
  if (!first) start.skins.forEach(disk.finish);
  let back;
  if (change === 'restore') {
    // Begin with one skin already in Recently deleted. The other one stays throughout.
    disk.forget(TWO);
    back = ok(await b.skins.remove(ID, TWO)).rev;
    assert.ok(back !== undefined);
    disk.removed(TWO);
  }
  let mine = move === 'retry first use' ? original : stroke(original, 1);
  if (!first && move !== 'retry first use') await keeps(a, mine);
  let theirs = retry ? original : ok(await b.drafts.open(ID)).source;
  let action = () => uses(a, mine), expected = 'kept', drawing = true;
  switch (move) {
    case 'retry after coloring':
    case 'retry before B hears':
      expected = 'as-new';
      break;
    case 'later use':
      // Here the change still has to be sent when Use it is pressed.
      mine = stroke(mine, 2);
      break;
    case 'use as new': {
      const source = stroke(original, 6);
      ok(await b.made.changeDrawn(ID, { source, design: designOf(source) }, () => true));
      expected = 'as-new';
      break;
    }
    case 'go on as new':
      theirs = stroke(theirs, 6);
      await keeps(b, theirs);
      mine = stroke(mine, 2);
      expected = 'as-new';
      action = () => a.drafts.keep(ID, mine, NAME);
      break;
    case 'discard':
      action = () => a.drafts.discard(ID);
      drawing = false;
      break;
    case 'undo discard':
      ok(await a.drafts.discard(ID));
      action = () => a.drafts.undoDiscard(ID);
      drawing = false;
      break;
    case 'delete':
      action = () => a.drafts.remove(ID);
      drawing = false;
      break;
    case 'restore': {
      const { rev } = ok(await a.drafts.remove(ID));
      action = () => a.drafts.restore(ID, rev);
      drawing = false;
      break;
    }
    case 'undo to start':
      mine = original;
      action = () => a.drafts.keep(ID, mine, NAME);
      break;
  }
  await settle(2);
  await disk.check('before the move');
  return { a, b, theirs, mine, back, action, expected, drawing };
}

// A new skin, or a new version of one, has its own unmistakable color. Keep the whole
// skin for comparison from then on, including what was painted on and the name.
async function interrupt({ b, theirs, back }, disk, change) {
  if (change === 'stroke') {
    const source = stroke(theirs, 7), answer = await keeps(b, source);
    disk.saved(answer, source, 'B’s stroke');
    return;
  }
  const visible = !!b.made.get(ID)?.source;
  if (change === 'rename') {
    const { refused } = await b.made.change(ID, { name: 'Moss' });
    if (refused && visible) disk.fail('another name refused', refused.code);
    return;
  }
  const before = disk.draft(ID)?.source;
  let answer, skin;
  if (change === 'restore') {
    disk.forget(TWO);
    answer = await b.skins.restore(ID, TWO, back);
    if (answer.refused) disk.removed(TWO);
    skin = start.skins[1];
  } else if (change === 'delete') {
    const wasFinished = disk.forget(ONE);
    answer = await b.skins.remove(ID, ONE);
    if (answer.refused) { if (wasFinished) disk.finish(start.skins[0]); }
    else if (!disk.made(ID)?.source.skins?.some(one => one.id === ONE)) disk.removed(ONE);
  } else {
    const editing = change === 'change', name = editing ? 'Ocean' : 'Dawn';
    const { editor, id, refused } = await b.skins.open(ID, editing ? { skin: ONE } : {});
    if (refused) {
      if (visible) disk.fail('skin editor refused', refused.code);
      if (before !== disk.draft(ID)?.source) disk.fail('a refused change is in the draft', change);
      return;
    }
    const it = openColoring(editor.design, editor.skin ? { skin: editor.skin } : { id, name });
    inColor(editing ? 12 : 33)(it);
    skin = it.result();
    if (editing) disk.forget(ONE);
    answer = await b.skins.use(ID, id, { skin, name });
    if (editing && (answer.refused || answer.id !== ONE)) disk.finish(start.skins[0]);
  }
  if (answer.refused) {
    if (visible) disk.fail('skin refused', answer.refused.code);
    if (before !== disk.draft(ID)?.source) disk.fail('a refused change is in the draft', change);
    return;
  }
  const owner = disk.made(ID)?.source;
  if (!owner || (!visible && before !== disk.draft(ID)?.source)) disk.fail('skin changed in a draft', change);
  if (skin) {
    const kept = owner?.skins?.find(one => one.id === answer.id && shade(one) === shade(skin));
    disk.finish(kept ?? skin);
    if (!kept) disk.fail('finished skin missing from its companion', change);
  } else if (owner?.skins?.some(one => one.id === ONE)) disk.fail('deleted skin still in companion', change);
}

async function play(kind, move, { at, what, change, hear, extra, reply } = {}) {
  const p = pause(kind), { disk, w } = p;
  try {
    const scene = await prepare(p, move, change), { a, b, mine, action, drawing } = scene;
    let answer, strokeAnswer, before = false;
    p.begin(a, at);
    const main = action().then(got => {
      answer = got;
      if (drawing) disk.saved(got, mine, move);
    });
    await settle(2);
    await tick(850);
    if (at === undefined) {
      ok(answer);
      if (drawing && answer.became !== scene.expected) disk.fail(`expected ${scene.expected}, got ${answer.became}`, move);
      assert.ok(p.calls.length, move + ' issued no requests');
    } else {
      assert.equal(p.calls[at], what);
      if (!hear) p.hold(a);
      await interrupt(scene, disk, change);
      await settle(2);
      await disk.check('B finished');
      if (extra) {
        const source = stroke(mine, 3);
        a.drafts.keep(ID, source, NAME).then(got => {
          strokeAnswer = got;
          disk.saved(got, source, 'A’s next stroke');
        });
        await tick(850);
        // A save already in flight can force this stroke to wait. Count only those confirmed before release.
        before = ['as-new', 'kept'].includes(strokeAnswer?.became);
        await disk.check('A colored again');
      }
      p.resume(reply);
      await settle(2);
    }
    p.tell();
    await settle(2);
    for (const ms of [850, 5000, 5000]) {
      await tick(ms);
      await disk.check('autosave');
    }
    if (reply !== 'lost') {
      assert.ok(answer, 'no answer');
      await main;
    }
    disk.shown(a, 'A');
    disk.shown(b, 'B');
    await disk.lost();
    // A draft that the host didn't take away stays until somebody opens it, or until the next start. No list shows it meanwhile.
    disk.hidden(a, 'A');
    disk.hidden(b, 'B');
    if (reply === 'lost' || what === 'drafts.remove' || (at !== undefined && p.calls.slice(0, at).includes('made.save'))) {   // (B has saved the companion after A)
      disk.restarts();
      const next = await w.restart();
      await tick(5000);
      await disk.check('restart');
      await disk.lost();
      disk.shown(next, 'next start');
    }
    disk.quiet();
    return { calls: p.calls, before, problems: disk.problems };
  } finally {
    for (const window of [...w.windows]) window.close();
  }
}

// Before first use, or before B hears of it, B has no earlier skin deletion to undo.
async function* grid(kind, move) {
  // A deletion before the move can change the number of requests made during it.
  for (const restoring of [false, true]) {
    if (restoring && ['first use', 'retry before B hears'].includes(move)) continue;
    const { calls, problems } = await play(kind, move, { change: restoring ? 'restore' : undefined });
    if (problems.size) yield { baseline: problems };
    for (const [at, what] of calls.entries()) for (const change of changes) {
      if ((change === 'restore') !== restoring) continue;
      for (const hear of [true, false]) for (const extra of [true, false]) for (const reply of replies) {
        yield { at, what, change, hear, extra, reply };
      }
    }
  }
}

for (const kind of ['app', 'preview']) {
  test(`the companion is deleted elsewhere while Use it waits (${kind})`, () => quietly(async () => {
    const p = pause(kind), { disk, w } = p;
    try {
      const { a, b, action, mine } = await prepare(p, 'later use');
      p.begin(a);
      const [used, gone] = await crossing(p.gate, action, 'made.save', () => b.drafts.remove(ID));
      ok(gone);
      assert.equal(ok(used).became, 'as-new');
      disk.saved(used, mine, 'use after deletion');
      await disk.check('deleted elsewhere');
      ok(await b.drafts.restore(ID, gone.rev));
      await tick(5000);
      await disk.check('brought back');
      disk.shown(a, 'A');
      disk.shown(b, 'B');
      disk.quiet();
      assert.deepEqual([...disk.problems], []);
    } finally {
      for (const window of [...w.windows]) window.close();
    }
  }));

  for (const isLater of [false, true]) test(`a skin is deleted, and the first draft of its companion, which still has it, is used ${isLater ? 'after a start' : 'at once'}: it stays deleted (${kind})`, () => quietly(async () => {
    const p = pause(kind), { disk, w } = p;
    try {
      const { a, b, mine } = await prepare(p, 'retry first use');
      disk.forget(ONE);
      ok(await b.skins.remove(ID, ONE));
      disk.removed(ONE);
      await disk.check('deleted');
      assert.deepEqual([disk.draft(ID).was, disk.draft(ID).source.skins.map(({ id }) => id)], [null, [ONE, TWO]]);
      if (isLater) disk.restarts();
      const window = isLater ? await w.restart() : a, source = isLater ? ok(await window.drafts.open(ID)).source : mine;
      assert.equal(ok(await uses(window, source)).became, 'kept');
      await tick(5000);
      await disk.check('used again');
      // (After a start only the draft says whose skins it has. One of them isn't in the companion, so it stays unfinished until somebody discards it.)
      assert.deepEqual([disk.made(ID).source.skins.map(({ id }) => id), w.drafts().size], [[TWO], Number(isLater)]);
      disk.shown(window, 'the window');
      disk.quiet();
      await disk.lost();
      assert.deepEqual([...disk.problems], []);
    } finally {
      for (const window of [...w.windows]) window.close();
    }
  }));

  test(`skins stay with their companions (${kind}, part ${part} of ${parts})`, t => quietly(async () => {
    let total = 0, tried = 0, red = 0, saved = 0;
    const failures = new Map();
    for (const move of moves) {
      const was = tried, failed = red, stops = new Set();
      for await (const row of grid(kind, move)) {
        if (row.baseline) {
          failures.set(move + ' alone', { count: 1, example: [...row.baseline].join(', ') });
          continue;
        }
        const stop = `#${row.at + 1} ${row.what}`;
        stops.add(stop);
        if (total++ % parts !== part - 1) continue;
        tried++;
        const label = `${stop}, B ${row.change}, ${row.hear ? 'heard' : 'late'}${row.extra ? ', A colors again' : ''}, ${row.reply}`;
        const { problems, before } = await play(kind, move, row).catch(error => {
          throw new Error(`${move}, ${label}: ${error.message}`, { cause: error });
        });
        if (before) saved++;
        if (problems.size) red++;
        for (const [problem, where] of problems) {
          const reason = `${move} / ${problem}`;
          if (problem.endsWith('gone for good')) t.diagnostic(`${reason} — ${label}, stroke saved before release: ${before}`);
          if (!failures.has(reason)) failures.set(reason, { count: 0, example: `${label}${before ? ' (stroke saved before release)' : ''} at ${where}` });
          failures.get(reason).count++;
        }
      }
      t.diagnostic(`${move} (${[...stops].join(', ')}), ${red - failed} red of ${tried - was}`);
    }
    t.diagnostic(`${tried} of ${total} cases, ${saved} strokes saved before release`);
    if (failures.size) assert.fail(`${red} red\n` + [...failures].map(([reason, { count, example }]) => `${count} ${reason} — ${example}`).join('\n'));
  }));
}
