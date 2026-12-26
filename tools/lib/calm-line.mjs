// What a calm line is, for the tests of how lying snow is drawn (engine/weather/heaps.js). `line`: how high it is at each place, one after the other.

// Whatever stands up from it, or is missing in it, over fewer than `wide` places, by more than `high`: [where, by how much]. What is broad and round is none of that, however high.
export function bumps(line, wide, high) {
  // (At either end it goes on as it ends: a slope out there is no dent.)
  const ends = [line[0], line[line.length - 1]].map(v => new Array(wide).fill(v)), all = [...ends[0], ...line, ...ends[1]], n = all.length;
  const pick = (row, best, way) => row.map((_, k) => { let is = row[k]; for (let d = 1; d < wide && k + d * way >= 0 && k + d * way < n; d++) is = best(is, row[k + d * way]); return is; });
  const without = pick(pick(all, Math.min, 1), Math.max, -1), filled = pick(pick(all, Math.max, 1), Math.min, -1);
  return Array.from(line).flatMap((is, i) => { const k = i + wide; return is - without[k] > high ? [[i, is - without[k]]] : filled[k] - is > high ? [[i, is - filled[k]]] : []; });
}
// The largest step from one place to the next.
export const largestStep = line => { let most = 0; for (let k = 1; k < line.length; k++) most = Math.max(most, Math.abs(line[k] - line[k - 1])); return most; };
// How far two of them are apart where that is most.
// (Where one of them is shorter, because there is no picture any more, there is nothing.)
export const furthest = (a, b) => { let most = 0; for (let k = 0; k < Math.max(a.length, b.length); k++) most = Math.max(most, Math.abs((a[k] ?? 0) - (b[k] ?? 0))); return most; };
