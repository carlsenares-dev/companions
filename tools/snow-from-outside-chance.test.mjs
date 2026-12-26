// Everything that can happen to snow and snowballs at once, by chance, and what was promised to hold in every frame of it, never held against the code: windows open, close, move and cover each other, two to five companions
// of different sizes stand in the snow, and a person rests the pointer, works, takes balls, throws them, wants more snow, picks companions up, sends them off and changes the switches.
// The page and who looks at it: tools/lib/snow-outside.mjs. One seed again: OUTSIDE_SEED=7 node --test tools/snow-from-outside-chance.test.mjs; more of them: OUTSIDE_RUNS=200
// (The weather remembers some of what it did from page to page, so one that goes wrong only after others is repeated with those before it: OUTSIDE_SEED=6,7, or all up to it: OUTSIDE_RUNS=7.)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chance, eachSeed, env, hooks, OFTEN, open, props, SECOND, some, total } from './lib/snow-outside.mjs';
import { leftOn } from './lib/left-on.mjs';

const RUNS = Number(process.env.OUTSIDE_RUNS) || 8, LONG = 110 * SECOND;
const CAST = ['bit', 'clawd', 'fox', 'cat', 'duo', 'snail', 'ghost', 'cthulhu', 'santa', 'goldfish', 'glyph', 'docker'];

const ready = page => page.gifts()[0]?.at === 'page' && page.gifts()[0].ready;

test('whatever happens: no ball lies about that isn\'t the person\'s, one that is held out is one ball, no press takes snow away, nothing goes wrong, and afterwards everybody can do something again', async () => {
  const sum = {};
  await eachSeed(RUNS, async seed => {
    const { random, between, oneOf } = chance(seed), some = (lo, hi) => Math.round(between(lo, hi));
    const ids = Array.from({ length: 2 + seed % 4 }, (_, i) => CAST[(seed * 5 + i * 7) % 12]), alive = seed % 4 === 0, did = [], chosen = [];
    let windows = [[150, 1450, 640], [250, 800, 420, 560], [900, 1350, 300, 460]];
    const page = await open(ids, { seed, alive, windows, numbers: OFTEN }), { desk, runtime, mouse } = page;
    const says = what => `seed ${seed}, ${page.t.toFixed(1)} s: ${what} (before it: ${did.slice(-6).join('; ')})`;
    try {
      // (What the person can't do just now, as no snow lies there or somebody stands in the way, they soon give up.)
      const { until } = desk;
      desk.until = cond => until(cond, 4 * SECOND);
      const throws = async (id, how) => { if (page.me(id).bbox) await desk.throwsAt(id, how); else mouse.up(); };
      const tries = async does => { try { await does(); return true; } catch (e) { if (!/^Still waiting/.test(e.message)) throw e; if (desk.ball()?.state === 'inHand') mouse.up(); return false; } };
      const on = new Set(ids), hands = new Map();
      for (const [i, id] of ids.entries()) { page.stand(id, i % 3, [500, 420, 1050, 1000, 640][i]); if (i % 2) runtime.setCompanion(id, { size: oneOf([-2, -1, 1, 2]) }); }
      if (!alive) page.rests(...ids);

      // ---------- what holds in every frame ----------
      const theirs = new WeakSet(), lay = new Map();
      let pressed = null, changed = -Infinity;
      const columns = () => { const all = new Map(); for (const s of page.screen.surfaces) for (let x = s.x1 + env.S / 2; x < s.x2; x += env.S) all.set(`${s.id} ${Math.floor(x / env.S)}`, { x, s, h: hooks.weather.depthAt({ id: s.id, ownerId: s.ownerId, geom: () => s }, x) }); return all; };
      const near = x => page.runtime.getOptions().companions.some(id => { const b = page.me(id)?.bbox; return b && x > b.l - 30 * env.S && x < b.r + 30 * env.S; }) || [desk.ball(), ...props].some(p => p && /ball/i.test(p.kind ?? 'ball') && Math.abs(p.x - x) < 40 * env.S);
      page.each = () => {
        const ball = desk.ball(), gifts = page.gifts();
        assert.ok(gifts.length <= 1, says(`${gifts.length} balls that are held out or were: ${gifts.map(one => `${one.who}'s (${one.at})`)}`));
        total(sum, { [gifts.length ? gifts[0].at : 'none']: 1 });
        if (ball && !ball.from && !ball.offer && ['inHand', 'forming'].includes(ball.state)) theirs.add(ball);
        if (ball?.state === 'inHand') theirs.add(ball);
        if (ball && ['lying', 'stuck'].includes(ball.state) && !theirs.has(ball)) {
          assert.ok(ball.from, says('one lies there that the person never had'));
          if (!lay.has(ball)) { lay.set(ball, page.t); total(sum, { 'thrown back': 1 }); }
          assert.ok(page.t - lay.get(ball) < 13.3, says(`one that was thrown back lies there for ${(page.t - lay.get(ball)).toFixed(1)} s`));
        }
        for (const p of props) if (p.kind === 'snowball' && p.owner && !on.has(page.name(p.owner))) assert.fail(says(`${page.name(p.owner)} was sent off, and its ball is there`));
        // (For two seconds after a press, wherever the windows have been still for a while and nobody treads there.)
        if (pressed && (page.t > pressed.t + 2 || changed > pressed.t || !hooks.weather?.depthAt)) pressed = null;
        if (pressed && page.frames % 6 === 0) for (const [key, { h }] of columns()) {
          const was = pressed.columns.get(key);
          if (!was || pressed.trodden.has(key)) continue;
          if (near(was.x)) { pressed.trodden.add(key); continue; }
          assert.ok(h > was.h - 0.3, says(`a press for more snow, and column ${key} has ${h.toFixed(2)} instead of ${was.h.toFixed(2)}`));
          total(sum, { columns: 1 });
        }
        assert.deepEqual(page.errors, [], says('an error'));
      };

      // ---------- what happens ----------
      const sent = () => runtime.setOptions({ companions: ids.filter(id => on.has(id)) });
      const again = id => { if (!alive) page.rests(id); };
      const here = () => ids.filter(id => on.has(id) && !hands.has(id) && page.me(id).bbox);
      const beside = id => { const { x, y, s } = page.me(id); mouse.to({ x: x + oneOf([-1, 1]) * some(16, 32) * s, y: y - some(5, 20) * s }); };
      const moves = (i, to) => { windows = windows.map((w, k) => (k === i ? to : w)); desk.let(windows); changed = page.t; };
      const things = {
        'rests the pointer beside somebody': [5, async () => { const id = oneOf(here()); if (!id) return false; beside(id); await page.play(between(3, 9) * SECOND); }],
        'takes the ball that is held out, and throws it': [5, async () => {
          const [ball] = page.gifts(), id = oneOf(here());
          if (ball?.at !== 'page' || !ball.ready || !id) return false;
          mouse.to({ x: ball.x, y: ball.y - 40 }); await page.play(250); mouse.press({ x: ball.x, y: ball.y });
          if (desk.ball()?.state !== 'inHand') { mouse.up(); return false; }
          await page.play(300);
          if (random() < 0.7) await throws(id, { r: oneOf([null, 5]) }); else mouse.up();
          await page.play(2 * SECOND);
        }],
        'rubs one together and throws it': [4, async () => { const id = oneOf(here()); if (!id || desk.ball() || !hooks.weather?.depthAt) return false; return tries(async () => { await desk.aBall(); await desk.grab(); if (desk.ball()?.state === 'inHand') await throws(id, { r: 5 }); if (desk.ball()?.state === 'inHand') mouse.up(); }); }],
        'works': [2, async () => { for (let n = 0; n < 5; n++) { desk.hears({ type: 'key' }); await page.play(between(0.2, 1.5) * SECOND); } }],
        'wants more snow': [3, async () => { const before = page.t > changed + 12 && hooks.weather?.depthAt ? columns() : null; if (!runtime.commands.moreSnow()) return false; if (before) pressed = { t: page.t, columns: before, trodden: new Set([...before].filter(([, { x }]) => near(x)).map(([key]) => key)) }; await page.play(2.2 * SECOND); }],
        'closes or opens a window': [2, () => { const i = some(1, 2); moves(i, windows[i].length ? [] : [some(150, 700), some(850, 1400), some(250, 500), some(520, 620)]); }],
        'moves a window': [2, () => { const i = some(0, 2), [l, r, t, b] = windows[i], dx = some(-120, 120), dy = some(-60, 60); if (l === undefined) return false; moves(i, [l + dx, r + dx, t + dy, b && b + dy]); }],
        'puts a window over another one': [1, () => { moves(2, [some(200, 500), some(700, 1300), some(330, 520), some(560, 800)]); }],
        'picks somebody up': [2, async () => { const id = oneOf(here().filter(id => page.me(id).idle || hooks.weather?.midst?.(page.me(id)))); let drop; if (!id) return false; try { drop = page.pickUp(id); } catch { return false; } hands.set(id, drop); await page.play(between(0.3, 3) * SECOND); drop(); hands.delete(id); await page.play(2 * SECOND); again(id); }],
        'sends somebody off, or brings somebody': [1, async () => { const id = oneOf(ids); if (on.has(id) && on.size > 1) on.delete(id); else on.add(id); sent(); await page.play(1.5 * SECOND); if (on.has(id)) again(id); }],
        'switches the snowballs': [1, async () => { desk.choose({ balls: false }); await page.play(between(0.5, 6) * SECOND); desk.choose({ balls: true }); }],
        'switches the bottom': [1, () => { desk.choose({ bottom: random() < 0.5 }); changed = page.t; }],
        'switches the snow off and on': [0.6, async () => { desk.choose({ kind: 'off' }); changed = page.t; await page.play(between(0.5, 6) * SECOND); desk.snows({ started: Date.now() - some(0, 150) * SECOND }); await page.play(SECOND); }],
        'changes how fast it piles up': [0.5, () => desk.choose({ piles: oneOf(['slowly', 'fast']) })],
        'changes a size': [1, () => { runtime.setCompanion(oneOf(here()) ?? ids[0], { size: oneOf([-2, -1, 0, 1, 2]) }); }],
        'changes the size of all': [0.5, () => { runtime.setOptions({ size: oneOf([3, 4, 5]) }); changed = page.t; }],
        'asks for a fight or a snowman': [1, () => { const [a, b] = here(); if (!b) return false; chosen.push(page.shows(a, 'weather', { what: oneOf(['fight', 'snowman']), with: b })); }],
      };
      const all = Object.entries(things), weight = all.reduce((n, [, [w]]) => n + w, 0);
      while (page.t * SECOND < LONG) {
        let at = random() * weight;
        const [what, [, does]] = all.find(([, [w]]) => (at -= w) < 0);
        did.push(`${what} at ${page.t.toFixed(1)}`);
        if (await does() === false) did.pop(); else total(sum, { [what]: 1 });
        await page.play(between(0.1, 3) * SECOND);
      }

      // ---------- and afterwards ----------
      if (desk.ball()?.state === 'inHand') mouse.up();
      desk.hears({ type: 'key' }); mouse.to({ x: 5, y: 5 });
      desk.choose({ balls: false }); on.clear(); for (const id of ids) on.add(id); sent();
      desk.let([[150, 1450, 640], [250, 800, 420, 560], [900, 1350, 300, 460]]);
      const before = [...props];
      await page.play(12 * SECOND);
      // (A fight that was chosen goes on to its end, also without snowballs of their own.)
      assert.ok(await page.until(() => chosen.every(show => show.over !== null), 90 * SECOND), says('what was chosen never ends'));
      await page.play(2 * SECOND);
// (And with a game of their own one may toss up a new one: that comes down again.)
      const balls = () => [...[...props].filter(p => /snowball/i.test(p.kind)), ...page.gifts()].map(({ kind, gift, owner, who, at }) => ({ kind, gift, who: who ?? page.name(owner), at }));
      assert.deepEqual([[...props].filter(p => /snowball/i.test(p.kind) && before.includes(p)).length, page.gifts()], [0, []], says('a ball from before stays'));
      assert.ok(await page.until(() => !balls().length, 30 * SECOND), says(`a ball stays: ${JSON.stringify(balls())}`));
      let left = [];
      page.rests(...ids);
      for (const id of ids) assert.ok(await page.until(() => !(left = leftOn(page.me(id))).length, 40 * SECOND), says(`${left.join(', ')} stays on ${id}`));
      // Everybody makes a ball for the person again.
      page.each = null; did.push('and then all is quiet');
      runtime.setOptions({ size: 4 }); desk.choose({ kind: 'off' }); await page.play(3 * SECOND); desk.snows(); desk.choose({ balls: true });
      await page.until(() => hooks.weather?.depthAt);
      for (const id of ids) {
        // (One after the other stands at the left with room about it, fresh snow and the pointer beside it. Whatever is held out is taken and thrown away, also another one's: then the next one comes soon.)
        for (const [i, other] of [id, ...ids.filter(one => one !== id)].entries()) page.stand(other, 0, i ? 660 + i * 170 : 320);
        await desk.lie(3); page.rests(...ids);
        let made = false;
        for (const end = page.t + 60; !made && page.t < end;) {
          const { x, y, s } = page.me(id);
          mouse.to({ x: x - 24 * s, y: y - 12 * s });
          if (!await page.until(() => ready(page), 10 * SECOND)) continue;
          const [ball] = page.gifts();
          made = ball.who === id;
          mouse.to({ x: ball.x, y: ball.y - 40 }); await page.play(250); mouse.press({ x: ball.x, y: ball.y }); await mouse.moves([{ x: ball.x, y: 200, ms: 160 }, { x: 40, y: 150, ms: 100 }]); mouse.up();
          await page.until(() => !desk.ball(), 20 * SECOND);
        }
        assert.ok(made, says(`${id} makes no ball any more`));
        total(sum, { afterwards: 1 });
      }
      total(sum, { hits: page.strikes.length });
    } finally { await page.close(); }
  });
  if (process.env.OUTSIDE_PEEK) console.log(JSON.stringify(sum));
  some(sum, 'page', 'hand', 'air', 'thrown back', 'hits', 'columns', 'afterwards', 'wants more snow', 'takes the ball that is held out, and throws it', 'picks somebody up');
});
