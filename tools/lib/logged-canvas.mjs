// A canvas without a browser that writes down everything that is drawn on it, for tests that compare two films of a move
// (tools/film.test.mjs): the same list means the same pixels. It draws nothing. As strict as a browser: a place that isn't a
// number throws, and so does drawing an empty canvas. log: what was drawn since it was emptied, on the canvases that count (a
// film's own). What is on another one counts when it's placed, whenever it was drawn: a limb's picture is kept and placed again.
import { createHash } from 'node:crypto';

export const log = { calls: 0, hash: createHash('sha1') };
export function emptyLog() { log.calls = 0; log.hash = createHash('sha1'); }
export const drawnSoFar = () => `${log.calls} ${log.hash.copy().digest('hex')}`;

const GIVES = {   // (note: how the canvas it's asked of writes something down)
  getImageData: (note, x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  createImageData: (note, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  measureText: (note, text) => ({ width: 6 * String(text).length }),
  createLinearGradient: note => ({ addColorStop: (at, color) => note(`stop ${at} ${color}`) }),
  createRadialGradient: note => ({ addColorStop: (at, color) => note(`stop ${at} ${color}`) }),
};
const shown = value => (value instanceof LoggedCanvas ? `${value.size} ${value.own.copy().digest('hex')}` : value?.data ? `${value.width} ${value.height} ${createHash('sha1').update(value.data).digest('hex')}` : typeof value === 'object' && value ? 'it' : String(value));
const TURNS = new Set(['translate', 'scale', 'rotate', 'transform', 'resetTransform', 'restore']);
export class LoggedCanvas {
  constructor(width = 300, height = 150, { counts = false } = {}) {
    this.size = [width, height]; this.straight = true;
    this.own = createHash('sha1');                            // what was drawn on it since its size was set, or it was cleared as a whole
    const kept = { canvas: this }, note = text => { this.own.update(text).update('\n'); if (counts) { log.calls++; log.hash.update(text).update('\n'); } };
    this.note = note;
    this.pen = new Proxy(kept, {
      get: (_, key) => (key in kept || typeof key === 'symbol' ? kept[key] : (...args) => {
        for (const arg of args) if (typeof arg === 'number' && !Number.isFinite(arg)) throw new Error(`${key}(${args.join()})`);
        if (key === 'drawImage' && !(args[0].width && args[0].height)) throw new Error('Drew an empty canvas');
        if (key !== 'getImageData') note(`${key} ${args.map(shown)}`);
        // (As a whole for certain: nothing turned or moved it since it was put straight or got its size, and it was never clipped.)
        if (key === 'clearRect' && this.straight && !this.clipped && args[0] <= 0 && args[1] <= 0 && args[0] + args[2] >= this.width && args[1] + args[3] >= this.height) this.own = createHash('sha1');
        if (key === 'clip') this.clipped = true;
        if (key === 'setTransform') this.straight = args.join() === '1,0,0,1,0,0';
        else if (TURNS.has(key)) this.straight = false;
        return GIVES[key]?.(note, ...args);
      }),
      set: (_, key, value) => { kept[key] = value; note(`${String(key)} ${shown(value)}`); return true; },
    });
  }
  get width() { return this.size[0]; }
  set width(v) { this.size[0] = v; this.own = createHash('sha1'); this.clipped = false; this.straight = true; this.note(`width ${v}`); }
  get height() { return this.size[1]; }
  set height(v) { this.size[1] = v; this.own = createHash('sha1'); this.clipped = false; this.straight = true; this.note(`height ${v}`); }
  getContext() { return this.pen; }
}
