// What companions begin in the snow while something else goes on there, held against what was promised for it and never against the code: nobody spoils a snowman that is being built, or what the person chose with Show me.
// The page and who looks at it: tools/lib/snow-outside.mjs. One seed again: OUTSIDE_SEED=7 node --test tools/snow-from-outside-begins.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eachSeed, env, hooks, mixed, NEVER, OFTEN, open, props, SECOND, some, total } from './lib/snow-outside.mjs';
import { only } from './lib/snow-sizes.mjs';

const THREE = [[200, 1400, 620], [300, 760, 330, 480], [900, 1300, 330, 480]];

// Two stand at either side of a snowman that is being built, and one of them would like a fight. How often a ball of theirs was seen over its place while it was being built, and how many fights there were at all.
async function eitherSide(seed, who, begins) {
  const page = await open(['bit', who, 'cat'], { seed, windows: [[100, 1500, 620]], numbers: mixed(NEVER, { building: OFTEN.building }) });
  try {
    page.stand(who, 0, 200); page.stand('cat', 0, 300);
    await page.play(75 * SECOND, 100);                            // (their fights begin when it has snowed for a while)
    page.stand('bit', 0, 760);
    await page.builds('bit');
    await page.play(1500 * (seed % 3));
    const { x } = page.sites()[0], side = seed % 2 ? 1 : -1, seen = { fights: 0, over: [] }, was = new Map(), told = new Set();
    page.stand(who, 0, x - side * 40 * env.S); page.stand('cat', 0, x + side * 40 * env.S);
    page.each = () => {
      for (const p of props) if (/snowball$/i.test(p.kind) && [who, 'cat'].includes(page.name(p.owner))) {
        const before = was.get(p), [site] = page.sites();
        was.set(p, p.x);
        if (site && !told.has(p) && before !== undefined && (before - site.x) * (p.x - site.x) <= 0 && Math.abs(p.x - p.owner.x) > 10 * env.S && told.add(p)) seen.over.push(`${page.name(p.owner)}'s ${p.kind} at ${Math.round(p.x)}, ${Math.round(p.y)} over the one at ${Math.round(site.x)}, ${page.t.toFixed(1)} s`);
      }
    };
    const ends = page.t + 25;
    begins(page);
    await page.until(() => { if (hooks.weather.thrower()) seen.fights = 1; return page.t > ends || !page.sites().length; });
    return seen;
  } finally { await page.close(); }
}
const across = async (who, begins) => {
  let fights = 0;
  await eachSeed(8, async seed => { const seen = await eitherSide(seed, who, begins); fights += seen.fights; assert.deepEqual(seen.over, [], `seed ${seed}`); });
  return fights;
};

test('no fight that is asked for goes on across a snowman that is being built', async () => {
  const fights = await across('fox', page => { page.shows('fox', 'weather', { what: 'fight', with: 'cat' }); });
  assert.ok(fights >= 4, `${fights} fights`);
});
test('no fight that two begin by themselves goes on across a snowman that is being built', async () => {
  await across('fox', page => { const all = hooks.weather.things(page.me('fox')); page.runtime.commands.run(page.me('fox'), all.at(-1)[2]); });
});
test('no fight of the Snowman\'s goes on across a snowman that is being built', async () => {
  await across('snowman', page => { page.shows('snowman', 'snowballfight'); });
});

test('whoever builds, throws, holds a ball out or is being hit is not sent away to make room for others, but whoever only stands there is', async () => {
  const sum = {}, ids = ['bit', 'fox', 'cat', 'duo'];
  // The same three quarters of a minute, and others ask for room exactly where somebody is who has something to do in the snow: it goes on as if nobody had.
  const lives = async (seed, asked) => {
    const page = await open(ids, { seed, windows: [[200, 1400, 620], [300, 900, 330, 480]], numbers: OFTEN });
    try {
      for (const [i, id] of ids.entries()) page.stand(id, i === 3 ? 1 : 0, [800, 480, 1120, 600][i]);
      page.rests(...ids);
      page.each = () => {
        if (page.frames % 300 === 0) { const me = page.me(ids[page.frames / 300 % 4]); page.mouse.to({ x: me.x + 130, y: me.y - 60 }); }
        const busy = new Map();
        for (const { who } of page.sites()) for (const id of who) busy.set(id, 'builds');
        for (const { who, at } of page.gifts()) if (at !== 'air') busy.set(who, 'holds');
        if (hooks.weather?.thrower?.()) busy.set(page.name(hooks.weather.thrower()), 'throws');
        for (const hit of page.strikes) if (hit.over === null && page.t - hit.t > 0.1) busy.set(hit.me, 'is hit');
        if (!asked || page.frames % 5) return;
        for (const [id, what] of busy) { const { x, y } = page.me(id); hooks.makeRoom([{ x, y }], 4 * env.S); total(sum, { [what]: 1 }); }
      };
      await page.play(45 * SECOND);
      return { balls: page.balls.map(page.say), hits: page.strikes.map(({ me, t, over }) => `${me} ${t} to ${over}`), gifts: hooks.weather.gifts(), men: hooks.weather.snowmen().men.length };
    } finally { await page.close(); }
  };
  // (All snowmen are of one size, for which one it is depends on the last one of the page before.)
  only('small');
  try { await eachSeed(4, async seed => { assert.deepEqual(await lives(seed, true), await lives(seed, false), `seed ${seed}`); }); } finally { only(); }
  some(sum, 'builds', 'throws', 'holds', 'is hit');
  const page = await open(['bit'], { numbers: NEVER });
  try {
    page.stand('bit', 0, 800); page.rests('bit'); await page.play(SECOND);
    const { x, y } = page.me('bit');
    hooks.makeRoom([{ x, y }], 4 * env.S);
    assert.ok(await page.until(() => Math.abs(page.me('bit').x - x) > 8 * env.S, 5 * SECOND), `one that only stands there steps aside: ${x}, ${page.me('bit').x}`);
  } finally { await page.close(); }
});

// What the others begin by themselves while something is going on that the person chose with Show me: whoever throws, and whoever begins a snowman.
async function chosen(what, { seeds = 6, asks = true, snow = {} } = {}) {
  const sum = { seconds: 0, plays: 0 }, began = [];
  await eachSeed(seeds, async seed => {
    const ids = ['bit', 'clawd', 'fox', 'cat', 'duo'], page = await open(ids, { seed, windows: THREE, numbers: OFTEN, ...snow }), mine = ['bit', 'clawd'];
    try {
      for (const [i, id] of ids.entries()) page.stand(id, [0, 0, 1, 2, 0][i], [760, 860, 600, 1000, 1200][i]);
      page.rests('fox', 'cat', 'duo');
      page.mouse.to({ x: 200 + (seed * 137) % 1200, y: 250 });
      await page.play(1000 + seed * 3700);
      const show = asks ? page.shows('bit', 'weather', { what, with: 'clawd' }) : { over: null };
      let threw = page.name(hooks.weather?.thrower?.());
      const men = new Set(hooks.weather?.snowmen?.().men ?? []), from = page.t;
      page.each = () => {
        const throws = page.name(hooks.weather?.thrower?.());
        // (What was asked for has begun half a second later: moves are loaded first.)
        if (show.over === null && page.t > from + 0.5) {
          if (throws && throws !== threw && !mine.includes(throws)) began.push(`seed ${seed}: ${throws} throws ${(page.t - from).toFixed(1)} s after it was asked for`);
          for (const { man, who } of page.sites()) if (!men.has(man) && !who.some(id => mine.includes(id))) began.push(`seed ${seed}: ${who} begins a snowman ${(page.t - from).toFixed(1)} s after it was asked for`);
        }
        for (const { man } of page.sites()) men.add(man);
        threw = throws;
      };
      await page.until(() => show.over !== null, 28 * SECOND);
      total(sum, { seconds: page.t - from, plays: show.played ? 1 : 0 });
    } finally { await page.close(); }
  });
  return { ...sum, began, throws: began.filter(what => / throws /.test(what)), men: began.filter(what => / begins /.test(what)) };
}

test('while a fight that was chosen waits for its snow or goes on, nobody else begins to throw or builds a snowman by themselves', async () => {
  const without = await chosen(null, { asks: false, seeds: 10 }), lies = await chosen('fight'), waits = await chosen('fight', { seeds: 3, snow: { lies: null } });
  assert.ok(without.throws.length > 3 && without.men.length > 0, `they do if nothing was chosen: ${without.began.length} in ${without.seconds} s`);
  assert.ok(lies.plays >= 4, `${lies.plays} fights`);
  assert.deepEqual([lies.began, waits.began], [[], []]);
});
let built = null;
const whileBuilt = () => built ??= chosen('snowman');
test('while a snowman that was chosen is being built, nobody begins another one by themselves', async () => {
  const { men, plays } = await whileBuilt();
  assert.ok(plays >= 4, `${plays} were built`);
  assert.deepEqual(men, []);
});
test('while a snowman that was chosen is being built, nobody begins to throw by themselves', async () => {
  const { throws } = await whileBuilt();
  assert.deepEqual(throws, []);
});
