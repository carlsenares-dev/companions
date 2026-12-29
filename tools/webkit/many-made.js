// tools/many-made.mjs --engine Chrome or WebKit. From the host's list to the first
// visible frame, then each page and one press on it, with all designs in the menu.
const { loadDesigns } = await import('/engine/designs.js'), { createRuntime } = await import('/runtime/index.js');
const { bindMade } = await import('/runtime/made.js'), { createKept } = await import('/preview/kept.js');
const { startCast } = await import('/desktop/app/made-host.js');
const { firstFiles } = await import('/runtime/first-files.js');
const { createMade } = await import('/maker/companions.js'), { createDrafts } = await import('/maker/drafts.js');
const { createBlocks } = await import('/maker/own-blocks.js'), { createBlocksMenu } = await import('/ui/blocks-menu.js');
const { createColors } = await import('/maker/own-colors.js'), { createColorsMenu } = await import('/ui/colors-menu.js'), { chooseColor } = await import('/maker/editor/chooser.js');
const { createSkins } = await import('/maker/own-skins.js'), { createAnimations } = await import('/maker/own-animations.js'), { createHats } = await import('/maker/own-hats.js');
const { createDrawingMenu } = await import('/ui/drawing.js'), { createSkinsMenu } = await import('/ui/skins-menu.js'), { createHatsMenu } = await import('/ui/hats-menu.js');
const { createOwnMoves } = await import('/ui/menu/own-moves.js'), { mountSettings } = await import('/ui/menu.js');
const { randomFrom } = await import('/preview/gallery/random.js');
const designs = await loadDesigns(), full = await (await fetch('/many.json')).json(), results = [];
const canvas = document.querySelector('#cast'), root = document.querySelector('#panel');
const frame = () => new Promise(done => requestAnimationFrame(() => done(performance.now())));
const find = selector => root.querySelector(selector), button = focus => find(`[data-focus="${focus}"]`);
const painted = () => {
  const box = find('.page .body')?.getBoundingClientRect();
  const seen = [...root.querySelectorAll('.page .tile canvas.pic')].filter(node => {
    const rect = node.getBoundingClientRect();
    return rect.bottom > box.top && rect.top < box.bottom;
  });
  return seen.length && seen.every(node => node.width !== 300);
};

async function watch(what, act, done, settled = () => true) {
  const start = await frame();
  let last = start, longest = 0, ms;
  act();
  for (let i = 0; i < 600; i++) {
    const time = await frame();
    longest = Math.max(longest, time - last);
    last = time;
    if (ms === undefined && done()) ms = time - start;
    if (ms !== undefined && settled() && time - start >= ms + 60) break;
  }
  if (ms === undefined) throw new Error(what + ' did not finish ' + JSON.stringify({ results, tiles: root.querySelectorAll('.page .tile').length, page: find('.page')?.innerText.slice(0, 150) }));
  results.push({ what, ok: true, ms: Math.round(ms), longest: Math.round(longest) });
}

const personal = full.findLast(({ text }) => JSON.parse(text).format === 'companion').id;
for (const [what, files, id] of [['empty', [], 'bit'], ['full', full, 'bit'], ['personal', full, personal]]) {
  Math.random = randomFrom(765);
  const runtime = await createRuntime({ canvas, designs: structuredClone(designs), options: { companions: [], alive: false },
    world: { snapshot: () => ({ viewport: { width: 400, height: 300 }, surfaces: [], occluders: [] }) } });
  const host = { ...createKept({ setOnScreen: (id, on) => runtime.setOnScreen(id, on) }), list: () => ({ files, rev: files.length }) };
  let binding, fit = 0, ready = false;
  const setOwn = runtime.setOwn;
  runtime.setOwn = (...args) => {
    const from = performance.now();
    setOwn(...args);
    fit += performance.now() - from;
  };
  await watch(what, () => {
    const companions = [id];
    binding = bindMade(runtime, host, { first: firstFiles(companions, files, { get: runtime.getPreference }) });
    binding.ready.then(() => { ready = true; });
    const update = () => { if (runtime.inspect.cast.length) runtime.start(); };
    startCast(runtime, companions, binding, update);
    update();
  }, () => runtime.inspect.cast.some(me => me.design.id === id && me.alpha > 0 && me.bbox), () => ready);
  await binding.ready;
  results.at(-1).fit = Math.round(fit);
  if (binding.problems().length) throw new Error(JSON.stringify(binding.problems()[0]));
  if (what === 'full') {
    const made = createMade({ runtime, host }), drafts = createDrafts({ host, made }), own = { runtime, host, made, drafts };
    const skins = createSkins(own), animations = createAnimations(own), hats = createHats(own), blocks = createBlocks(own), colors = createColors(own);
    await drafts.ready;
    let panel;
    await watch('menu', () => {
      panel = mountSettings({ root, runtime, made, drawing: { menu: createDrawingMenu, drafts,
        skins: { menu: createSkinsMenu, skins }, animations: { menu: createOwnMoves, animations }, blocks: { menu: createBlocksMenu, blocks }, colors: { menu: createColorsMenu, colors, open: chooseColor }, hats: { menu: createHatsMenu, hats } } });
    }, () => button('add'));
    await watch('Add', () => button('add').click(), () => button('put:bit') && painted());
    const toggle = [...root.querySelectorAll('[data-focus^="put:"]')].find(node => node.dataset.focus !== 'put:bit');
    const added = toggle.dataset.focus.slice(4);
    await watch('Add switch', () => toggle.click(), () => runtime.getOptions().companions.includes(added));
    await watch('Make', () => button('makeentry').click(), () => button('make:yours'));
    await watch('Yours', () => button('make:yours').click(), () => root.querySelectorAll('.page .tile').length === files.length && painted());
    await watch('Yours more', () => find('.page .tile .dots').click(), () => find('.pop'));
    panel.destroy();
    drafts.stop();
  }
  await runtime.destroy();
}
// Report the budgets alongside the observations. Timing never decides a test.
const delay = Math.max(results[1].ms, results.at(-1).ms) - results[0].ms, blocked = Math.max(...results.map(row => row.longest));
const press = Math.max(...results.slice(3, -1).map(row => row.ms));
results.push({ what: 'over budget', ok: true, ms: { start: Math.max(0, delay - 300), press: Math.max(0, press - 100), frame: Math.max(0, blocked - 200) } });
return JSON.stringify(results);
