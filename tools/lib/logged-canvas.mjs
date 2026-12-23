// A canvas without a browser that writes down everything that is drawn on it, for tests that compare two films of a move
// (tools/film.test.mjs): the same list means the same pixels. It draws nothing. As strict as a browser: a place that isn't a
// number throws, and so does drawing an empty canvas. log: what was drawn since it was emptied, on every canvas.
import { createHash } from 'node:crypto';

export const log = { calls: 0, hash: createHash('sha1') };
export function emptyLog() { log.calls = 0; log.hash = createHash('sha1'); }
export const drawnSoFar = () => `${log.calls} ${log.hash.copy().digest('hex')}`;
const note = text => { log.calls++; log.hash.update(text).update('\n'); };

const GIVES = {
  getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  measureText: text => ({ width: 6 * String(text).length }),
  createLinearGradient: () => ({ addColorStop: (at, color) => note(`stop ${at} ${color}`) }),
  createRadialGradient: () => ({ addColorStop: (at, color) => note(`stop ${at} ${color}`) }),
};
const shown = value => (typeof value === 'object' && value ? 'it' : String(value));
export class LoggedCanvas {
  constructor(width = 300, height = 150) {
    this.size = [width, height];
    const kept = { canvas: this };
    this.pen = new Proxy(kept, {
      get: (_, key) => (key in kept || typeof key === 'symbol' ? kept[key] : (...args) => {
        for (const arg of args) if (typeof arg === 'number' && !Number.isFinite(arg)) throw new Error(`${key}(${args.join()})`);
        if (key === 'drawImage' && !(args[0].width && args[0].height)) throw new Error('Drew an empty canvas');
        if (key !== 'getImageData') note(`${key} ${args.map(shown)}`);
        return GIVES[key]?.(...args);
      }),
      set: (_, key, value) => { kept[key] = value; note(`${String(key)} ${shown(value)}`); return true; },
    });
  }
  get width() { return this.size[0]; }
  set width(v) { this.size[0] = v; note(`width ${v}`); }
  get height() { return this.size[1]; }
  set height(v) { this.size[1] = v; note(`height ${v}`); }
  getContext() { return this.pen; }
}
