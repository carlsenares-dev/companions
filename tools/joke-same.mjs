// Is the joke drawn as before? Everything it paints on the screen, frame by frame, with the body of its giant as it was and as it is.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const which = process.argv[2];
if (!which) {
  const [a, b] = ['old', 'new'].map(w => { const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), w], { encoding: 'utf8', maxBuffer: 1e8 }); if (r.status) { console.log(r.stdout, r.stderr); process.exit(1); } return r.stdout.trim().split('\n'); });
  let off = 0;
  a.forEach((line, i) => { const same = line === b[i]; if (!same) off++; console.log(same ? 'SAME' : 'OTHER', line, same ? '' : b[i]); });
  console.log(`JOKE ${a.length} runs, ${off} drawn otherwise`);
  process.exit(off || a.length !== b.length ? 1 : 0);
}
const { makeStage, props, env } = await import('./lib/pretend-stage.mjs');
const { testDesign } = await import('./skin/test-design.mjs'), { TEST_SKINS } = await import('./skin/test-skins.mjs');
const { default: joke } = await import(`../engine/abilities/${which === 'old' ? 'playergiantold' : 'playergiant'}.js`);
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const friends = [read('clawd'), read('duck')], keys = Object.keys(TEST_SKINS);
const flat = a => (typeof a === 'number' ? a.toFixed(4) : a?.getContext ? `canvas ${a.width} ${a.height} ${a.getContext('2d').bounds}` : String(a));
for (const [i, [s, w, h, x, many]] of [[4, 480, 270, 240, 0], [4, 480, 270, 100, 2], [2, 400, 300, 300, 2], [6, 320, 180, 160, 1], [3, 640, 360, 60, 2], [1, 760, 480, 400, 1], [4, 300, 170, 150, 0], [5, 380, 216, 330, 2]].entries()) {
  const stage = makeStage({ seed: i + 1, s, w, h, fps: 30 }), me = stage.add(testDesign(keys[i % keys.length]), 'floor', x), hash = createHash('sha256'), real = env.ctx;
  friends.slice(0, many).forEach((d, k) => stage.add(d, 'floor', 30 + k * (w - 70)));
  let calls = 0, seen = 0, over = false;
  env.ctx = new Proxy(real, { get: (o, k) => { const v = o[k]; return typeof v === 'function' ? (...a) => { calls++; hash.update(`${String(k)} ${a.map(flat).join(' ')};`); return v.apply(o, a); } : v; }, set: (o, k, v) => { hash.update(`${String(k)}=${flat(v)};`); o[k] = v; return true; } });
  try {
    await stage.play(100);
    stage.run(me, g => joke.idle(g)).then(() => { over = true; });
    await stage.play(45000, () => { if ([...props].some(p => p.kind === 'giant')) seen++; return over && ![...props].length; });
    console.log(`${keys[i % keys.length]} size ${s} on ${w} by ${h} with ${many}: ${seen} frames with a giant, ${calls} calls, ${hash.digest('hex').slice(0, 16)}${stage.errors.length ? ` ERRORS ${stage.errors}` : ''}`);
  } finally { env.ctx = real; stage.done(); }
}
process.exit(0);
