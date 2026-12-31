// Time the scene player in WebKit and Chrome. Each row gives the median of paired frame costs in ms, with and without the scene.
//   node tools/scene-cost.mjs [straight growing small] [--engine WebKit|Chrome]
import { checkInEngines } from './lib/in-engines.mjs';

await checkInEngines({
  name: 'scene-cost', page: '/tools/webkit/scene-cost.html', script: '/tools/webkit/scene-cost.js',
  parts: ['straight', 'growing', 'small'],
});
