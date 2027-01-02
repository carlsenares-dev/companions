// What shows.mjs puts before the first script of a page. WAY says which of the page's own 2d contexts are made in memory
// (willReadFrequently). Ten squares of one color, each made in another way, say what of that comes onto the screen: they are
// made with the browser's own getContext, so they are the same whatever WAY is.
(() => {
  const WAY = '%WAY%', TOP = Number('%TOP%'), SIDE = 40, STEP = 48, LEFT = 24, COLOR = [255, 128, 0];
  const native = HTMLCanvasElement.prototype.getContext;
  const inMemory = { none: () => false, all: () => true, stage: canvas => canvas.id === 'stage', others: canvas => canvas.id !== 'stage' }[WAY];
  let stage = null;
  HTMLCanvasElement.prototype.getContext = function (kind, how) {
    const context = native.call(this, kind, kind === '2d' && inMemory(this) ? { ...how, willReadFrequently: true } : how);
    if (this.id === 'stage') stage = context;
    return context;
  };

  const make = memory => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIDE;
    return { canvas, pen: native.call(canvas, '2d', { willReadFrequently: memory }) };
  };
  const paint = one => { one.pen.fillStyle = `rgb(${COLOR})`; one.pen.fillRect(0, 0, SIDE, SIDE); return one; };
  const fill = one => {
    const image = one.pen.createImageData(SIDE, SIDE);
    for (let i = 0; i < image.data.length; i += 4) image.data.set([...COLOR, 255], i);
    one.pen.putImageData(image, 0, 0);
    return one;
  };
  const copy = (from, memory) => { const one = make(memory); one.pen.drawImage(from.canvas, 0, 0); return one; };
  const again = one => { const next = () => { one.pen.clearRect(0, 0, SIDE, SIDE); paint(one); requestAnimationFrame(next); }; next(); return one; };
  const square = () => { const el = document.createElement('div'); Object.assign(el.style, { width: `${SIDE}px`, height: `${SIDE}px`, background: `rgb(${COLOR})` }); return el; };
  // (In this order shows.mjs names them.)
  const squares = () => [
    square(),
    paint(make(false)).canvas,
    again(make(false)).canvas,
    fill(make(false)).canvas,
    copy(paint(make(false)), false).canvas,
    copy(paint(make(true)), false).canvas,
    paint(make(true)).canvas,
    fill(make(true)).canvas,
    copy(paint(make(false)), true).canvas,
    copy(fill(make(false)), true).canvas,
  ];

  const words = (text, left, top) => {
    const el = document.createElement('div');
    el.textContent = text;
    Object.assign(el.style, { position: 'fixed', left: `${left}px`, top: `${top}px`, zIndex: 10, font: '11px sans-serif', color: '#fff', background: '#000', whiteSpace: 'pre' });
    document.body.append(el);
    return el;
  };
  addEventListener('DOMContentLoaded', () => {
    squares().forEach((el, i) => {
      Object.assign(el.style, { position: 'fixed', left: `${LEFT + i * STEP}px`, top: `${TOP}px`, zIndex: 10 });
      document.body.append(el);
      words(String(i + 1), LEFT + i * STEP + 14, TOP + SIDE + 3);
    });
    const line = words('', LEFT, TOP + SIDE + 20);
    setInterval(() => { line.textContent = `${WAY}; the canvas of the page: ${stage ? `willReadFrequently ${stage.getContextAttributes().willReadFrequently}, ${stage.canvas.width} x ${stage.canvas.height}` : 'none'}`; }, 500);
  });
})();
