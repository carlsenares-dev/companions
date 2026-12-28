// Checks the page for trying out how somebody makes a hat (preview/hat.html) in WebKit and Chrome (tools/lib/in-engines.mjs has how).
// The parts are in tools/webkit/hat.js:
//   way     from the first look to everybody walking about, with the mouse
//   kept    left in the middle and opened again; changed, copied and put on others; all of it forgotten
//   node tools/check-hat.mjs [part ...] [--engine WebKit|Chrome]
import { checkInEngines } from './lib/in-engines.mjs';

await checkInEngines({ name: 'check-hat', page: '/tools/webkit/hat.html', script: '/tools/webkit/hat.js', parts: ['way', 'kept'], limit: 120000 });
