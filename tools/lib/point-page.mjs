// For a test whose canvases all know what is on top at a point (point-canvas.mjs). Import it before anything that makes one.
import { PointCanvas } from './point-canvas.mjs';
globalThis.document = { createElement: () => new PointCanvas() };
globalThis.window ??= { devicePixelRatio: 1 };
