// A probe, not part of the app: a page inside the settings window with a runtime of its own. It tells
// the window around it what works here: modules, a companion that is drawn and moves, messages both
// ways, and reading a PNG's pixels.
import { createRuntime } from '../runtime/index.js';
import { loadDesigns } from '../engine/designs.js';

const tell = result => parent.postMessage({ probe: 'frame', ...result }, location.origin);
const wait = ms => new Promise(done => setTimeout(done, ms));
addEventListener('securitypolicyviolation', e => tell({ step: 'policy', directive: e.effectiveDirective, blocked: e.blockedURI }));
addEventListener('error', e => tell({ step: 'error', message: String(e.message) }));
addEventListener('unhandledrejection', e => tell({ step: 'error', message: String(e.reason?.stack || e.reason) }));
addEventListener('message', e => {
  if (e.origin === location.origin && e.source === parent && e.data?.probe === 'ping') tell({ step: 'answer', to: e.data.text });
});

const canvas = document.getElementById('stage'), ctx = canvas.getContext('2d', { willReadFrequently: true });
const drawn = () => {
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let sum = 0, filled = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) { filled++; sum = (sum * 31 + i + data[i - 1]) % 1000003; }
  return { filled, sum };
};

const where = () => ({ hidden: document.hidden, focus: document.hasFocus(), t: Math.round(performance.now()) });
tell({ step: 'loaded', origin: location.origin, tauri: typeof window.__TAURI__, agent: navigator.userAgent, ...where() });
document.addEventListener('visibilitychange', () => tell({ step: 'seen', ...where() }));

// How often a short timer and a frame come here, for every two seconds: a page nobody sees gets few or none.
let timers = 0, frames = 0;
const tock = () => { timers++; setTimeout(tock, 50); };
const frame = () => { frames++; requestAnimationFrame(frame); };
tock(); requestAnimationFrame(frame);
setInterval(() => { tell({ step: 'beat', timers, frames, ...where() }); timers = frames = 0; }, 2000);

// One red and one half see-through green pixel, 2 x 1.
async function png() {
  const made = document.createElement('canvas');
  made.width = 2; made.height = 1;
  const pen = made.getContext('2d');
  pen.fillStyle = '#ff0000'; pen.fillRect(0, 0, 1, 1);
  pen.fillStyle = 'rgba(0,255,0,0.5)'; pen.fillRect(1, 0, 1, 1);
  const file = await new Promise(done => made.toBlob(done, 'image/png'));
  const picture = await createImageBitmap(file);
  pen.clearRect(0, 0, 2, 1); pen.drawImage(picture, 0, 0);
  tell({ step: 'png', pixels: [...pen.getImageData(0, 0, 2, 1).data], ...where() });
}
png().catch(e => tell({ step: 'error', message: `png: ${e?.stack || e}` }));

const designs = await loadDesigns(['bit']);
tell({ step: 'designs', count: designs.length, ...where() });
const runtime = await createRuntime({
  canvas,
  world: { snapshot: () => ({ viewport: { width: 320, height: 200, dpr: 1 }, surfaces: [], occluders: [] }) },
  designs,
  options: { companions: ['bit'], size: 5 },
});
tell({ step: 'created', ...where() });
runtime.start();
tell({ step: 'started', ...where() });
await wait(1500);
const first = drawn(), pictures = new Set([first.sum]);
for (let i = 0; i < 20; i++) { await wait(250); pictures.add(drawn().sum); }
tell({ step: 'runtime', filled: first.filled, pictures: pictures.size, ...where() });
