// The canvas command stream is the picture. Keep a fingerprint of it, including
// pictures painted into an offscreen canvas and then placed into the main one.
const words = new Map(), float = new Float64Array(1), bits = new Uint32Array(float.buffer);
function word(text) {
  if (words.has(text)) return words.get(text);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  words.set(text, hash);
  return hash;
}
export const coordinate = n => Number.isFinite(n) ? Math.round(n * 1e9) / 1e9 : n;
const styles = {
  fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, imageSmoothingEnabled: true,
  globalCompositeOperation: 'source-over', lineWidth: 1, lineCap: 'butt',
  lineJoin: 'miter', filter: 'none', font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
};
class Gradient {
  constructor(kind, args) { this.parts = [kind, ...args]; }
  addColorStop(at, color) { this.parts.push(at, color); }
}
const identity = () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
class Context {
  constructor(canvas) { this.canvas = canvas; this.reset(); }
  reset() {
    this.state = { ...styles }; this.stack = []; this.matrix = identity();
    this.scope = null; this.a = this.b = 0;
    this.fillToken = word(styles.fillStyle); this.alpha = 1;
  }
  get picture() { return [this.a >>> 0, this.b >>> 0]; }
  mix(n) {
    this.a = Math.imul(this.a ^ n, 16777619);
    this.b = (Math.imul(this.b, 65599) + n) | 0;
    if (this.scope) {
      this.scope[0] = Math.imul(this.scope[0] ^ n, 16777619);
      this.scope[1] = (Math.imul(this.scope[1], 65599) + n) | 0;
    }
  }
  value(v) {
    if (typeof v === 'number') {
      if ((v | 0) === v) this.mix(v);
      else {
        float[0] = coordinate(v);
        this.mix(bits[0]); this.mix(bits[1]);
      }
    } else if (v instanceof Gradient) {
      this.mix(v.parts.length);
      for (const part of v.parts) this.value(part);
    } else this.mix(word(String(v)));
  }
  command(op, args) {
    this.mix(word(op)); this.mix(args.length);
    for (const arg of args) this.value(arg);
  }
  clearRect(x, y, w, h) {
    if (x === 0 && y === 0 && w >= this.canvas.width && h >= this.canvas.height) {
      this.a = this.b = 0;
      const { a, b, c, d, e, f } = this.matrix;
      this.command('surface', [this.canvas.width, this.canvas.height, a, b, c, d, e, f]);
    }
    this.command('clearRect', [x, y, w, h]);
  }
  fillRect(x, y, w, h) {
    if (this.alpha === 0) return;
    this.mix(1);
    if (typeof this.fillToken === 'number') this.mix(this.fillToken);
    else this.value(this.fillToken);
    this.value(this.alpha);
    this.value(x); this.value(y); this.value(w); this.value(h);
  }
  drawImage(from, ...args) {
    if (this.alpha === 0) return;
    const source = from.getContext('2d');
    this.command('drawImage', [from.width, from.height, ...source.picture, this.alpha, ...args]);
  }
  save() {
    this.stack.push([this.state, this.matrix]);
    this.state = { ...this.state };
    this.command('save', []);
  }
  restore() {
    if (this.stack.length) [this.state, this.matrix] = this.stack.pop();
    const color = this.state.fillStyle;
    this.fillToken = typeof color === 'string' ? word(color) : color;
    this.alpha = this.state.globalAlpha;
    this.command('restore', []);
  }
  getTransform() { return this.matrix; }
  setTransform(a, b, c, d, e, f) {
    this.matrix = { a, b, c, d, e, f };
    this.command('setTransform', [a, b, c, d, e, f]);
  }
  resetTransform() {
    this.matrix = identity();
    this.command('resetTransform', []);
  }
  transform(a, b, c, d, e, f) {
    const m = this.matrix;
    this.matrix = { a: m.a * a + m.c * b, b: m.b * a + m.d * b, c: m.a * c + m.c * d, d: m.b * c + m.d * d,
      e: m.a * e + m.c * f + m.e, f: m.b * e + m.d * f + m.f };
    this.command('transform', [a, b, c, d, e, f]);
  }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
  rotate(angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    this.transform(c, s, -s, c, 0, 0);
  }
  createLinearGradient(...args) { return new Gradient('linear', args); }
  createRadialGradient(...args) { return new Gradient('radial', args); }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  getImageData(x, y, w, h) { return this.createImageData(w, h); }
  putImageData({ width, height, data }, ...at) {
    this.command('putImageData', [width, height, ...at]);
    for (const byte of data) this.mix(byte);
  }
  measureText(text) { return { width: String(text).length * 6 }; }
}
for (const name of Object.keys(styles)) {
  Object.defineProperty(Context.prototype, name, {
    get() { return this.state[name]; },
    set(value) {
      if (this.state[name] === value) return;
      this.state[name] = value;
      if (name === 'fillStyle') this.fillToken = typeof value === 'string' ? word(value) : value;
      else if (name === 'globalAlpha') this.alpha = value;
      else this.command(name, [value]);
    },
  });
}
for (const name of ['beginPath', 'closePath', 'moveTo', 'lineTo', 'rect', 'arc', 'ellipse',
  'quadraticCurveTo', 'bezierCurveTo', 'clip', 'setLineDash']) {
  Context.prototype[name] = function (...args) { this.command(name, args); };
}
for (const name of ['fill', 'stroke', 'strokeRect', 'fillText', 'strokeText']) {
  Context.prototype[name] = function (...args) {
    if (this.alpha !== 0) this.command(name, [this.alpha, this.state.fillStyle, this.state.strokeStyle, ...args]);
  };
}
export class Canvas {
  #width = 300; #height = 150;
  context = new Context(this);
  style = {};
  get width() { return this.#width; }
  set width(value) { this.#width = value; this.context.reset(); }
  get height() { return this.#height; }
  set height(value) { this.#height = value; this.context.reset(); }
  getContext() { return this.context; }
}
