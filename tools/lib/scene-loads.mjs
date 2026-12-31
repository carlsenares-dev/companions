// Scenes for timing. The two large ones come close to 8,000 squares, counting the companion.
import { sceneParts } from '../../engine/scene-file.js';

export function loadScene(kind) {
  const [count, w, h] = { straight: [4, 43, 44], growing: [2, 29, 29], small: [23, 8, 8] }[kind];
  const rows = Array.from({ length: count }, (_, i) => {
    const art = Array.from({ length: h }, (_, r) => 'ab'.repeat(w).slice(r % 2, r % 2 + w));
    const at = kind === 'small' ? [i % 6 * 10 - 25, 10 * Math.floor(i / 6) + 18] :
      kind === 'growing' ? [i ? 31 : -31, 16] : [i % 2 ? 23 : -23, i < 2 ? 0 : 44];
    const step = { ms: 2000, pic: 0, at };
    const steps = kind === 'growing' ? [{ ...step, glide: 'even' }, { ...step, size: 1.5, turn: 6.28, glide: 'even' }] : [step, step];
    return { is: 'thing', name: 'Checks', colors: { a: '#39659a', b: '#ffc354' }, pictures: [{ art }], steps };
  });
  rows.push({ is: 'self', steps: [{ ms: 4000 }] });
  return sceneParts({ for: 'bit', scene: { id: 'my-000000000001', name: kind, as: 'idle', times: 5, rows } }).scene;
}
