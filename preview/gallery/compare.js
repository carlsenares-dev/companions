// Chrome on Mac and Windows rounds rotated edges and composited fills differently. Measured
// over all 510 sheets: at most 26 per channel, 47,726 pixels per sheet, 1.911% of a sheet;
// pixels flat in either 3x3 neighbourhood differ by at most 3. Keep those limits separate.
const EDGE_STEP = 26, FILL_STEP = 3, MAX_PIXELS = 48000, MAX_FRACTION = 0.02;
const REACH = 4; // The farthest measured gap from a two-color pixel to its noise cluster.

function neighbourhood(data, width, height, p) {
  const x = p % width, y = Math.floor(p / width), colors = new Set();
  const lo = [255, 255, 255], hi = [0, 0, 0];
  for (let yy = Math.max(0, y - 1); yy <= Math.min(height - 1, y + 1); yy++) {
    for (let xx = Math.max(0, x - 1); xx <= Math.min(width - 1, x + 1); xx++) {
      const i = (yy * width + xx) * 4;
      colors.add(data[i] * 65536 + data[i + 1] * 256 + data[i + 2]);
      for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], data[i + c]); hi[c] = Math.max(hi[c], data[i + c]); }
    }
  }
  return { colors: colors.size, range: Math.max(...hi.map((v, c) => v - lo[c])) };
}

// ImageData-shaped inputs; no browser APIs, so the same rule can be tested with tiny images.
// 'noise' is also 'same' to the caller: it must keep the saved PNG's original bytes.
export function comparePixels(saved, drawn) {
  const { width, height, data: a } = saved, b = drawn.data;
  if (width !== drawn.width || height !== drawn.height || a.length !== b.length) return 'changed';
  const differences = [], limit = Math.min(MAX_PIXELS, width * height * MAX_FRACTION);
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] !== b[i + 3]) return 'changed';
    const step = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    if (!step) continue;
    if (step > EDGE_STEP || differences.length + 1 > limit) return 'changed';
    differences.push([i / 4, step]);
  }
  if (!differences.length) return 'same';

  // A soft edge has several nearby colors in both pictures. A sharp, two-color edge alone
  // cannot authorize a change. The small flat/two-color leftovers must join a soft-edge cluster;
  // this covers rounding inside translucent fills without accepting an isolated flat-color edit.
  const pending = new Set(), edge = [];
  for (const [p, step] of differences) {
    const aa = neighbourhood(a, width, height, p), bb = neighbourhood(b, width, height, p);
    if (step > FILL_STEP && (aa.range < step || bb.range < step)) return 'changed';
    if (aa.colors >= 3 && bb.colors >= 3 && aa.range >= step && bb.range >= step) edge.push(p);
    else pending.add(p);
  }
  if (pending.size) {
    for (let next = 0; next < edge.length && pending.size; next++) {
      const p = edge[next], x = p % width, y = Math.floor(p / width);
      for (let yy = Math.max(0, y - REACH); yy <= Math.min(height - 1, y + REACH); yy++) {
        for (let xx = Math.max(0, x - REACH); xx <= Math.min(width - 1, x + REACH); xx++) {
          const q = yy * width + xx;
          if (pending.delete(q)) edge.push(q);
        }
      }
    }
    if (pending.size) return 'changed';
  }
  return 'noise';
}
