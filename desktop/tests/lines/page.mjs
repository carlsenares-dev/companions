// One page in the hidden test browser (web/test/harness.mjs), as the bench keeps it: its elements as macOS gets them
// (tree.mjs), a picture of it, and what lies at its points.
import { openTarget, sleep } from '../../../web/test/harness.mjs';
import { decodePng } from '../../../web/test/png.mjs';
import { elements } from './tree.mjs';

export const VIEW = [0, 0, 1400, 900];
// Of every row of pixels every so many columns are asked for.
const STEP = 8;

// In the page: for every row the elements at its points, as [which, how often in a row]; the elements themselves stay there.
const ASK = `((width, height, step) => {
  const list = [], known = new Map();
  const at = (doc, x, y) => {
    let e = doc.elementFromPoint(x, y);
    for (let inner; e?.shadowRoot && (inner = e.shadowRoot.elementFromPoint(x, y)) && inner !== e;) e = inner;
    if (e?.tagName === 'IFRAME') { try { const r = e.getBoundingClientRect(); return (e.contentDocument && at(e.contentDocument, x - r.left - e.clientLeft, y - r.top - e.clientTop)) || e; } catch { return e; } }
    return e;
  };
  const rows = Array.from({ length: height }, (_, y) => {
    const row = [];
    for (let x = step / 2; x < width; x += step) {
      const e = at(document, x, y);
      if (!known.has(e)) { known.set(e, list.length); list.push(e); }
      const n = known.get(e), last = row.at(-1);
      if (last?.[0] === n) last[1]++; else row.push([n, 1]);
    }
    return row;
  });
  globalThis.atPoints = list;
  return rows;
})`;

async function pointsOf(send, of, [, , width, height]) {
  const { result } = await send('Runtime.evaluate', { expression: `${ASK}(${width}, ${height}, ${STEP})`, returnByValue: true });
  const { result: list } = await send('Runtime.evaluate', { expression: 'atPoints' });
  const { result: each } = await send('Runtime.getProperties', { objectId: list.objectId, ownProperties: true });
  const dom = [];
  await Promise.all(each.filter(p => /^\d+$/.test(p.name)).map(async p => {
    dom[p.name] = p.value.objectId ? (await send('DOM.describeNode', { objectId: p.value.objectId })).node.backendNodeId : null;
  }));
  const els = dom.map(d => (d === null || d === undefined ? 0 : of(d)));
  return { step: STEP, rows: result.value.map(row => row.map(([n, times]) => [els[n], times])) };
}

// Opens `url`, waits until it is quiet, runs `then` in it (a dialog closed, scrolled) and records it.
export async function record(cdp, url, { name = url, then = null, settle = 300, view = VIEW, system, most } = {}) {
  const page = await openTarget(cdp), { send } = page;
  try {
    await send('Emulation.setDeviceMetricsOverride', { width: view[2], height: view[3], deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const loaded = new Promise(resolve => page.on(method => { if (method === 'Page.loadEventFired') resolve(); }));
    await send('Page.navigate', { url });
    await Promise.race([loaded, sleep(20000)]);
    await sleep(settle);
    if (then) { await send('Runtime.evaluate', { expression: then, awaitPromise: true }); await sleep(settle); }
    return await look(send, name, { view, system, most });
  } finally { await page.close(); }
}

// The page as it is now.
export async function look(send, name, { view = VIEW, system, most } = {}) {
  const { els, of } = await elements(send, view, { system, most });
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  return { name, view, els, png: data, points: await pointsOf(send, of, view) };
}

export const pictureOf = page => decodePng(Buffer.from(page.png, 'base64'));
