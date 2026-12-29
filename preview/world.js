// The fake desktop supplies geometry; the engine handles visibility, walls and routes.
import { env, clamp } from '../engine/core.js';
import { rgbToHex } from '../engine/color.js';

// A computed CSS color, 'rgb(r, g, b)' or 'rgba(r, g, b, a)', as [r, g, b, a]; null for any other.
function rgbOf(text) {
  const m = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(text);
  return m ? [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]] : null;
}

// The color of a computed linear gradient ('linear-gradient(165deg, rgb(...) 0%, ...)') at (x, y) of
// a w x h box, as CSS lays it out; null for any other kind.
function gradientAt(css, x, y, w, h) {
  const m = /^linear-gradient\((-?[\d.]+)deg, (.*)\)$/.exec(css);
  const stops = m ? [...m[2].matchAll(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, [\d.]+)?\) ([\d.]+)%/g)].map(s => [+s[4] / 100, [+s[1], +s[2], +s[3]]]) : [];
  if (stops.length < 2) return null;
  const a = (+m[1] * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);   // 0deg points up, 90deg right
  const t = clamp(((x - w / 2) * dx + (y - h / 2) * dy) / (Math.abs(w * dx) + Math.abs(h * dy)) + 0.5, 0, 1);
  const next = stops.findIndex(([at]) => at >= t), i = next < 0 ? stops.length - 1 : Math.max(1, next);   // the stops either side of t
  const [p0, c0] = stops[i - 1], [p1, c1] = stops[i], k = p1 > p0 ? clamp((t - p0) / (p1 - p0), 0, 1) : 1;
  return rgbToHex(c0.map((v, j) => v + (c1[j] - v) * k));
}

export function createPreviewWorld(scene, { viewport = () => {
  const r = scene.getBoundingClientRect();
  return { width: r.width, height: r.height };
} } = {}) {
  const rel = r => { const b = scene.getBoundingClientRect(); return { l: r.left - b.left, t: r.top - b.top, r: r.right - b.left, b: r.bottom - b.top }; };
  const relEl = el => rel(el.getBoundingClientRect());
  const ledge = (id, win, kind, weight, geom, extra = {}) => ({ id, ownerId: win.id, kind, weight, geom, ...extra });
  function lineRects(el) {
    const range = document.createRange();
    range.selectNodeContents(el);
    const lines = [];
    for (const r of range.getClientRects()) {
      if (r.width < 2 || r.height < 2) continue;
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.top - r.top) < 3) { last.left = Math.min(last.left, r.left); last.right = Math.max(last.right, r.right); last.bottom = Math.max(last.bottom, r.bottom); }
      else lines.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    return lines;
  }

  // The crab sits at the end of a line of text, in the white space after the last word, sized
  // to the text. It sits beyond the next line's end too, so its legs dangle over empty space.
  function textScale(el) {
    const fs = parseFloat(getComputedStyle(el).fontSize) || 14;
    return clamp(Math.round(fs / 4.6), 2, env.S);
  }


  function discoverLedges() {
    const L = [];
    for (const win of scene.querySelectorAll('.window')) {
      if (win.hidden) continue;
      L.push(ledge(`${win.id}:top`, win, 'edge', 2, () => { const r = relEl(win); return { x1: r.l + 4, x2: r.r - 4, y: r.t }; }, { sitWeight: 0.6 }));
      win.querySelectorAll('[role=searchbox]').forEach((el, i) => {
        L.push(ledge(`${win.id}:box${i}`, win, 'edge', 4, () => { const r = relEl(el); return { x1: r.l + 6, x2: r.r - 6, y: r.t }; }));
        // Inside the bar: lean against its rounded ends. The crab shrinks to fit inside.
        for (const side of ['L', 'R']) {
          L.push(ledge(`${win.id}:box${i}:in${side}`, win, 'pill', side === 'R' ? 1.3 : 0.5, () => {
            const r = relEl(el), h = r.b - r.t, s = Math.min(env.S, Math.floor((h - 6) / 8));
            if (s < 2) return null;
            return { x1: r.l + 4, x2: r.r - 4, y: r.b - 3, s, pill: r, wallSide: side };
          }));
        }
      });
      win.querySelectorAll('[role=toolbar]').forEach((el, i) => {
        L.push(ledge(`${win.id}:tb${i}`, win, 'edge', 1.4, () => { const r = relEl(el); return { x1: r.l + 4, x2: r.r - 4, y: r.t }; }));
      });
      win.querySelectorAll('[role=document]').forEach(doc => {
        [...doc.children].filter(el => /^(P|H2)$/.test(el.tagName) && el.textContent.trim() && !el.dataset.live).forEach((el, i) => {
          const count = lineRects(el).length;
          for (let k = 0; k < count; k++) {
            L.push(ledge(`${win.id}:t${i}.${k}`, win, 'text', 1.1, () => {
              const lines = lineRects(el), line = lines[k];
              if (!line) return null;
              const box = relEl(el), r = rel(line), next = lines[k + 1] ? rel(lines[k + 1]) : null;
              const s = textScale(el);
              const base = r.b - (r.b - r.t) * 0.24;
              return { x1: Math.max(r.r, next ? next.r : -Infinity) + 3, x2: box.r - 2, y: base, s };
            }));
          }
        });
      });
    }
    return L;
  }

  // Where a window is that is being dragged (main.js), and when: quickly enough, it shakes off whoever is on it.
  const lookAt = ({ l, t, r, b }) => ({ at: performance.now(), x: l, y: t, w: r - l, h: b - t });

  // Where a companion can hang by its feet (a bat roosting): under each window and its title bar,
  // and under the end of a line of text where the line below it is shorter, with the free room
  // below each (under a window, down to the floor).
  function discoverUndersides(floorY) {
    const U = [];
    for (const win of scene.querySelectorAll('.window')) {
      if (win.hidden) continue;
      const w = relEl(win), bar = win.querySelector('.titlebar');
      U.push({ id: `${win.id}:under`, ownerId: win.id, x1: w.l + 4, x2: w.r - 4, y: w.b, room: floorY - w.b });
      if (bar) { const r = relEl(bar); U.push({ id: `${win.id}:bar`, ownerId: win.id, x1: r.l + 4, x2: r.r - 4, y: r.b, room: w.b - r.b }); }
      win.querySelectorAll('[role=document]').forEach(doc => {
        const text = el => /^(P|H2)$/.test(el.tagName) && el.textContent.trim();
        const below = [...doc.children].flatMap(el => (text(el) ? lineRects(el).map(rel) : [relEl(el)])).filter(q => q.b - q.t > 1);
        [...doc.children].filter(el => text(el) && !el.dataset.live).forEach((el, i) => {
          const lines = lineRects(el).map(rel), s = textScale(el);
          lines.forEach((line, k) => {
            const next = lines[k + 1], y = line.b - (line.b - line.t) * 0.2;
            const x1 = next ? next.r + 3 : line.l, x2 = line.r - 1;
            if (x2 - x1 < 6 * s) return;
            // Down to whatever is below it there (a later line, a picture), or the window's bottom.
            const room = Math.min(w.b, ...below.filter(q => q.t > line.b - 1 && q.l < x2 && q.r > x1).map(q => q.t)) - y;
            U.push({ id: `${win.id}:t${i}.${k}:under`, ownerId: win.id, x1, x2, y, room, s });
          });
        });
      });
    }
    return U;
  }


  // The color behind a point of the scene (runtime/README.md, colorAt): the background of what's
  // there (a window's paper, its bars, a search box), else of what holds it, down to the desktop,
  // whose gradient it works out at that point. An image's gradient (or a color it can't read): null.
  function colorAt(x, y) {
    const box = scene.getBoundingClientRect();
    const top = document.elementsFromPoint(box.left + x, box.top + y).find(el => scene.contains(el) && el.localName !== 'canvas');
    for (let el = top || scene; el; el = el === scene ? null : el.parentElement) {
      const cs = getComputedStyle(el);
      if (cs.backgroundImage !== 'none') return el === scene ? gradientAt(cs.backgroundImage, x, y, box.width, box.height) : null;
      const c = rgbOf(cs.backgroundColor);
      if (c && c[3] >= 0.5) return rgbToHex(c.slice(0, 3));
    }
    return null;
  }

  return {
    relEl,
    colorAt,
    // (Its windows lie over each other, and over whoever is on one behind: engine/cover.js.)
    snapshot() {
      const size = Math.min(env.S, 6), view = viewport(), left = view.width - 24 * size - 24;
      return {
        viewport: view, layered: true,
        home: { x: left, y: view.height - 6, scale: size, doorX: left + 12 * size },
        surfaces: discoverLedges().flatMap(({ geom, ...l }) => {
          const g = geom();
          return g ? [{ ...l, ...g }] : [];
        }),
        occluders: [...scene.querySelectorAll('.window')].filter(w => !w.hidden)
          .map(el => { const at = relEl(el); return { id: el.id, z: +el.style.zIndex || 0, ...at, ...('dragged' in el.dataset && { look: lookAt(at) }) }; }),
        undersides: discoverUndersides(view.height - 6),   // (the floor: the engine's, 6 above the bottom)
      };
    },
    subscribe(change) {
      const observer = new MutationObserver(change);
      observer.observe(scene, { subtree: true, attributes: true, childList: true, characterData: true });
      const resize = new ResizeObserver(change);
      resize.observe(scene);
      return () => { observer.disconnect(); resize.disconnect(); };
    },
  };
}
