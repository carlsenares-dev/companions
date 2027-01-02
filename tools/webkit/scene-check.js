// In the place of maker/scene-check.js while tools/check-scene.mjs runs: every design may pass, so one that throws gets as far
// as it can, but for those that say they are to be refused. It's the first module that runs in the frame, so it can tell what
// was still there of the app's functions. For the page around it shows who is in the frame, and with `quick` set there the
// frame's clock runs as fast as it can.
const inFrame = parent !== window;
if (inFrame) {
  const kind = name => { try { return typeof window[name]; } catch (e) { return String(e); } };
  window.first = { app: kind('__TAURI__'), headers: kind('Headers'), call: null };
  window.first.call = (async () => window.__TAURI_INTERNALS__?.invoke('anything'))().then(() => 'answered', () => 'refused');
  import('/engine/companion.js').then(({ cast }) => { window.cast = cast; });
  import('/engine/stage.js').then(({ props }) => { window.things = props; });
  import('/runtime/showme.js').then(() => import('/engine/abilities.js')).then(({ ability }) => { window.ability = ability; });
  if (parent.quick) {
    window.quick = quickClock();
    // (It stands still while a friend is loaded for a move: nobody would come in time.)
    window.bring = async ids => { const goesOn = quick.stops(); try { return await (await import('/engine/designs.js')).loadDesigns(ids); } finally { goesOn(); } };
    import('/tools/webkit/move-seen.js').then(its => Object.assign(window, its));
  }
}
function quickClock() {
  let time = 1000, id = 0, stopped = 0;
  const waiting = new Map(), turn = new MessageChannel();
  turn.port1.onmessage = () => { if (stopped) { setTimeout(() => turn.port2.postMessage(0), 5); return; } time += 33; const all = [...waiting.values()]; waiting.clear(); for (const does of all) does(time); };
  return { now: () => time, requestFrame(does) { waiting.set(++id, does); turn.port2.postMessage(0); return id; }, cancelFrame: one => waiting.delete(one),
    stops() { stopped++; return () => { stopped--; }; } };
}

export async function checkInScene(design) {
  if (design?.refuse) throw Object.assign(new Error('not this one'), { code: 'test' });
  return design;
}
