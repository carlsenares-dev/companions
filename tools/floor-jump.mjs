// node floor-jump.mjs : does a move that begins right after the scene changed go on? On the real runtime with a pretend clock, no browser.
// The floor of the scene with the windows begins at the tall one (165), the storm's at 0; and the other way round, for the move after the storm.
import { live } from './lib/live.mjs';
for (const [what, from, to, waits] of [['the floor stays', 0, 0, false], ['windows to storm', 165, 0, false], ['storm to windows', 0, 165, false], ['windows to storm, one frame waited', 165, 0, true], ['storm to windows, one frame waited', 0, 165, true]]) {
  const world = await live(['ares'], { surfaces: [], floor: { x1: from }, width: 824, height: 300, size: 5, alive: true, options: { activity: 'background' } }), { runtime } = world;
  runtime.setCompanion('ares', { activity: 'still' });
  await world.play(1500);
  world.screen.floor = { x1: to }; runtime.setOptions({ size: 3 }); world.place('ares', 'floor', 400);
  if (waits) { let seen = false; const off = runtime.on('frame', () => { seen = true; }); while (!seen) await world.play(33); off?.(); }
  const began = world.now; let answer = null, steps = 0, through = false;
  runtime.showMe.play('ares', 'near', { step: async g => { steps++; const end = runtime.inspect && world.now + 3000; while (world.now < end) { const { tick } = await import('../engine/core.js'); await tick(g); } through = true; return true; } }).then(a => { answer = a; });
  await world.until(() => answer, 9000);
  console.log(`${what}: ${through ? 'went on to its end' : 'ENDED EARLY'} after ${Math.round(world.now - began)} ms, ${JSON.stringify(answer)}`);
  await world.close();
}
process.exit(0);
