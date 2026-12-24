// The mouse pointer, drawn: where a companion plays with one and there is none of the person's own, in the small pictures of its
// moves (film.js) and in the live preview (stage.js).
const ART = ['#', '##', '#-#', '#--#', '#---#', '#----#', '#-----#', '#---####', '#-#--#', '##.#--#', '....###'];
const COLORS = { '#': '#1B1D22', '-': '#FFFFFF' };
export const ARROW = { width: 8, height: ART.length };         // in its own pixels

// Onto `pen`, its tip at x, y and each of its pixels `size` wide.
export function drawArrow(pen, x, y, size = 1) {
  for (const [r, row] of ART.entries()) for (const [c, ch] of [...row].entries()) {
    if (ch === '.') continue;
    pen.fillStyle = COLORS[ch];
    pen.fillRect(x + c * size, y + r * size, size, size);
  }
}
