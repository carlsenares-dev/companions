// make(params): the eyes of maker/guess.js with numbers and rules to try.
const SOLID = ch => ch !== undefined && ch !== '.';
export function make({ SMALL = 0.08, FLOOR = 0, CAP = 1, GROWS = 'same', LIKE = 0, OWN = 0, FILL = 0, SPOT = 0, SPOTS = 0, PAINTED = 0, FUL = 0, STOP = 0, AROUND = 1, BOTH = 1, EDGE = 0, NEWEDGE = 0, NEWSPOT = 0, MW = 4, MH = 5, DW = 4, DH = 3 } = {}) {
  const SHADES = 8;
  function readEyes(art) {
    const count = new Map(), squares = [...art.join('')];
    for (const ch of squares) if (ch !== '.') count.set(ch, (count.get(ch) || 0) + 1);
    const all = squares.filter(ch => ch !== '.').length, most = Math.max(SMALL * all, Math.min(FLOOR + 1, CAP * all));
    const small = new Map([...count].filter(([, n]) => n < most)), grows = GROWS === 'same' ? small : new Map([...count].filter(([, n]) => n < SMALL * all));
    let W = art[0].length, H = art.length;
    if (PAINTED) { const rows = art.map((r, i) => (/[^.]/.test(r) ? i : -1)).filter(i => i >= 0), cols = [...art[0]].map((_, c) => c).filter(c => art.some(r => r[c] !== '.')); return { W, H, w: cols.at(-1) - cols[0] + 1, h: rows.at(-1) - rows[0] + 1, squares, small, grows, count, all }; }
    return { W, H, w: W, h: H, squares, small, grows, count, all };
  }
  // the spot of one color a square is in, as how many (up to a limit)
  const spotSize = ({ W, squares }, at, limit) => { const ch = squares[at], seen = new Set([at]), q = [at]; for (let i = 0; i < q.length && q.length <= limit; i++) { const x = q[i] % W; for (const n of [x > 0 ? q[i] - 1 : -1, x < W - 1 ? q[i] + 1 : -1, q[i] - W, q[i] + W]) if (squares[n] === ch && !seen.has(n)) { seen.add(n); q.push(n); } } return q.length; };
  // Squares of one color around one: how many, and whether nothing is beside one of them.
  const spotAt = ({ W, squares }, at) => { const ch = squares[at], seen = new Set([at]); let open = false; for (const q of seen) { const x = q % W; for (const n of [x > 0 ? q - 1 : -1, x < W - 1 ? q + 1 : -1, q - W, q + W]) { if (!SOLID(squares[n])) open = true; else if (squares[n] === ch) seen.add(n); } } return { size: seen.size, open }; };
  const isNew = (d, at) => { if (!NEWEDGE && !NEWSPOT) return true; if (d.count.get(d.squares[at]) < SMALL * d.all) return true; const { size, open } = spotAt(d, at); return !(NEWEDGE && open) && !(NEWSPOT && size > NEWSPOT); };
  const may = (d, at) => (d.small.has(d.squares[at]) && isNew(d, at)) || (SPOT > 0 && d.count.get(d.squares[at]) < SPOTS * d.all && spotSize(d, at, SPOT) <= SPOT);
  const eyeAt = (art, [c, r]) => (SOLID(art[r]?.[c]) ? eyeIn(readEyes(art), c, r) : null);
  const couldBeEye = (art, [c, r]) => SOLID(art[r]?.[c]) && may(readEyes(art), r * art[0].length + c);
  function eyeIn(d, c, r) {
    const { W, H, w, h, squares, small, grows, count } = d;
    const start = r * W + c, alone = { box: [c, r, c, r], twin: null, sure: false };
    if (!may(d, start)) return alone;
    const fits = ([c0, r0, c1, r1]) => c1 - c0 < Math.max(MW, w / DW) && r1 - r0 < Math.max(MH, h / DH);
    const grown = (colors, from, right, marks) => {
      const found = [from], beside = new Set(), box = [W, H, 0, 0]; let good = true, open = false; marks[from] = 1;
      for (let i = 0; good && i < found.length; i++) {
        const at = found[i], x = at % W, y = (at - x) / W;
        box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
        good = right(box);
        for (const next of [x > 0 ? at - 1 : -1, x < W - 1 ? at + 1 : -1, at - W, at + W]) {
          const ch = squares[next]; if (!SOLID(ch)) { open = true; continue; }
          if (!colors.has(ch)) { if (grows.has(ch)) beside.add(ch); } else if (marks[next] === 2) good = false; else if (!marks[next]) { marks[next] = 1; found.push(next); }
        }
      }
      if (!good) for (const at of found) marks[at] = 2;
      return good ? { box, size: found.length, beside, found, open } : null;
    };
    const colors = new Set([squares[start]]); let single = null, pair = null, last = null, steps = [], pf = 0, sf = 0;
    while (colors.size <= SHADES) {
      const marks = new Uint8Array(W * H), one = grown(colors, start, fits, marks); if (!one) break;
      const { box: [c0, r0, c1, r1], size } = one, within = b => b[1] >= r0 && b[3] <= r1 && b[2] - b[0] <= c1 - c0, twins = [];
      for (let at = r0 * W; at < (r1 + 1) * W; at++) {
        if (marks[at] || !colors.has(squares[at])) continue;
        const other = grown(colors, at, within, marks), b = other?.box;
        if (other && other.size === size && b[1] === r0 && b[3] === r1 && b[2] - b[0] === c1 - c0) twins.push({ b, found: other.found });
      }
      let ok = twins.length === 1;
      if (ok && LIKE) {
        const key = (all, from, sign) => all.map(at => `${sign * ((at % W) - from)},${Math.floor(at / W)}${LIKE === 1 ? squares[at] : ''}`).sort().join();
        const mine = key(one.found, c0, 1), b = twins[0].b; ok = mine === key(twins[0].found, b[0], 1) || mine === key(twins[0].found, b[2], -1);
      }
      let grew = true;
      if (last && OWN) { let n = 0; for (const at of one.found) if (squares[at] === last) n++; if (ok) for (const at of twins[0].found) if (squares[at] === last) n++; if (n < OWN * count.get(last)) grew = false; }
      const area = (c1 - c0 + 1) * (r1 - r0 + 1); if (FILL && pair && size < FILL * area) grew = false;
      steps.push({ colors: [...colors].join(''), box: one.box, size, twins: twins.length, ok, grew });
      if (FUL) {
        const f = size / area, around = b => c0 < b[0] && r0 < b[1] && c1 > b[2] && r1 > b[3], fine = (b, was) => !b || f >= Math.min(1, was) * FUL || (AROUND && around(b));
        let took = false;
        if (!BOTH || fine(single, sf)) { single = one.box; sf = f; took = true; }
        if (ok && fine(pair?.box, pf)) { pair = { box: one.box, twin: twins[0].b, open: one.open }; pf = f; took = true; }
        if (STOP && !took) break;
      } else if (grew || !pair) { if (!pair || grew) single = one.box; if (ok) pair = { box: one.box, twin: twins[0].b, open: one.open }; }
      if (OWN && !grew) { colors.delete(last); one.beside.delete(last); }
      const more = [...one.beside].filter(ch => !colors.has(ch) && !(OWN && !grew && ch === last)).sort((a, b) => grows.get(a) - grows.get(b) || (a < b ? -1 : 1))[0];
      if (OWN && !grew) break;
      if (!more) break;
      colors.add(more); last = more;
    }
    return { ...(pair ? { box: pair.box, twin: pair.twin, sure: !(EDGE && pair.open) } : { ...alone, box: single ?? alone.box }), steps };
  }
  return { eyeAt, couldBeEye };
}
