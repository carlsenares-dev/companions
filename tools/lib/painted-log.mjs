// Everything painted on the stage's canvas (env.ctx), in its order, for tests that compare what two plays show: each a text
// of its color, how strong it is and where it lies. What comes from another canvas counts when that one is placed, with all
// that is on it by then, whenever it was painted: the picture of a limb is kept and placed again and again.
//   log.list = [];   ... play ...   log.list   // null: nothing is written down
import { env } from '../../engine/core.js';
import { BoundsContext } from './bounds-canvas.mjs';

export const log = { list: null };
const on = new WeakMap();                                     // another canvas's context -> what was painted on it since it was emptied
const { reset, clearRect, paint, drawImage } = BoundsContext.prototype;
const itsOwn = ctx => on.get(ctx) ?? on.set(ctx, []).get(ctx);
const note = (ctx, text) => { if (ctx !== env.ctx) itsOwn(ctx).push(text); else log.list?.push(text); };
BoundsContext.prototype.reset = function () { on.set(this, []); return reset.call(this); };
// (Cleared as a whole it is empty, as with a new size. A part of it: what was painted there still counts.)
BoundsContext.prototype.clearRect = function (...box) { clearRect.apply(this, box); if (this.bounds[0] > this.bounds[2]) on.set(this, []); };
BoundsContext.prototype.paint = function (box, style = this.fillStyle) {
  if (style !== null) note(this, `${style} ${this.globalAlpha} ${box}`);
  return paint.call(this, box, style);
};
BoundsContext.prototype.drawImage = function (canvas, ...where) {
  for (const text of itsOwn(canvas.getContext('2d'))) note(this, `${text} on ${this.globalAlpha} ${this.matrix} ${where}`);
  return drawImage.call(this, canvas, ...where);
};
