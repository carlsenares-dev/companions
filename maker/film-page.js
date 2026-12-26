// The two things of a page the engine asks for, in a worker, which has none: something that makes a canvas, and how many
// pixels the screen has. The first import of film-worker.js, so they are there before the engine is.
//
// Every canvas stays in the computer's memory, like the one that is read: one on the graphics card would have to be fetched
// back each time it's drawn onto that.
globalThis.document = {
  createElement(tag) {
    if (tag !== 'canvas') throw new Error(`There is no <${tag}> here`);
    const canvas = new OffscreenCanvas(1, 1), pen = canvas.getContext.bind(canvas);
    canvas.getContext = (kind, options) => pen(kind, { ...options, willReadFrequently: true });
    return canvas;
  },
};
globalThis.window = { devicePixelRatio: 1 };
