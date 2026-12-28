// While the browser has lost what is on the canvas (a graphics driver that starts anew), every drawing call still goes well and
// paints nothing: the runtime tells its host that there is no picture, and that nobody can be clicked at.
//   node --test tools/runtime-lost-canvas.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design } from './live-runtime.mjs';

test('with a lost canvas the frames go on without a picture and without anybody to click at, until it is back', async () => {
  const live = await startLive({ designs: { bit: design('bit') }, options: { companions: ['bit'], alive: false, gatherings: 'never' } });
  try {
    let pictures = 0, frames = 0, clicked = 0;
    live.runtime.on('drawn', () => { pictures++; });
    live.runtime.on('frame', () => { frames++; });
    live.runtime.on('hitRegions', list => { clicked += list.length; });
    const during = async n => { pictures = frames = clicked = 0; await live.step(n); return [pictures, frames, clicked > 0]; };
    await live.step(60);
    assert.deepEqual(await during(5), [5, 5, true], 'before');
    live.canvas.ctx.isContextLost = () => true;
    assert.deepEqual(await during(5), [0, 5, false], 'lost');
    live.canvas.ctx.isContextLost = () => false;
    assert.deepEqual(await during(5), [5, 5, true], 'back again');
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
});
