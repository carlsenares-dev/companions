// In the place of maker/stage-check.js while tools/check-stage.mjs runs: every design may pass, so one that
// throws gets as far as it can, but for those that say they are to be refused. It's the first module that
// runs in the frame, so it can tell what was still there of the app's functions.
const kind = name => { try { return typeof window[name]; } catch (e) { return String(e); } };
window.first = { app: kind('__TAURI__'), headers: kind('Headers'), call: null };
window.first.call = (async () => window.__TAURI_INTERNALS__?.invoke('anything'))().then(() => 'answered', () => 'refused');
window.say = message => { parent.postMessage(message, location.origin); };   // as the frame itself (braces: see tell in maker/stage.js)
import('/engine/companion.js').then(({ cast }) => { window.cast = cast; });
import('/engine/stage.js').then(({ props }) => { window.things = props; });

export async function checkDesign(design, scenes) {
  if (scenes) return (await import('/maker/stage-check.shipped.js')).checkDesign(design, scenes);
  if (design?.refuse) throw Object.assign(new Error('not this one'), { code: 'test' });
  return { design, notes: [], scenes };
}
