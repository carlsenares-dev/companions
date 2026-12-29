// Our own chooser for a color, the same in every browser: how strong and how light on a field, the hue on a bar under
// it, its code, and the colors at hand: one click takes one, which can then be made lighter or darker. It takes the panel's
// place, so it never covers the drawing or the preview.
//   groups: [{ name, colors: ['#rrggbb'] }], what is at hand
//   const chooser = openChooser(parent, { t, title, sub, color, groups, on: { input(color, picked), done(), cancel() } })
//     picked: false when nobody has picked one (the system broke the first drag off): it's the color it began with
//   chooser.close()
import { addStyles } from '../../ui/styles.js';
import { CHOOSER_CSS } from './styles.js';
import { oneStop } from '../../ui/dom.js';
import { fromHsv, readHex, toHsv } from './colors.js';
import { colorName, h, icon, textsWith } from './kit.js';

const clamp = v => Math.min(1, Math.max(0, v));

// The same field and hue bar, in Looks.
export function chooseColor(parent, color, on) {
  const t = textsWith(), remove = addStyles(parent, CHOOSER_CSS);
  const chooser = openChooser(parent, { t, title: t('newColor'), color, groups: [], on });
  return { close() { chooser.close(); remove(); } };
}

export function openChooser(parent, { t, title, sub, color, groups, on }) {
  let hsv = toHsv(color), told = color, picked = false;        // told: the color as it was last given
  let entered = false;                                         // whether the click that comes now is the one that went into the code
  const tell = (hex, was = true) => { told = hex; picked = was; on.input(hex, was); };
  const dot = h('i', { class: 'ed-dot' }), knob = h('i', { class: 'ed-dot' });
  const field = h('div', { class: 'ed-shades', role: 'slider', tabindex: '0', 'aria-label': t('shade'), 'data-focus': 'shades' }, dot);
  const bar = h('div', { class: 'ed-hues', role: 'slider', tabindex: '0', 'aria-label': t('hue'), 'aria-valuemin': '0', 'aria-valuemax': '359', 'data-focus': 'hues' }, knob);
  const code = h('input', { type: 'text', class: 'name-field ed-code', 'aria-label': t('hex'), maxlength: '7', autocomplete: 'off', spellcheck: 'false', dir: 'ltr', 'data-focus': 'code',
    oninput: () => { const got = readHex(code.value); if (got) set(toHsv(got), false); }, onblur: () => { code.value = fromHsv(hsv); },
    // The first click takes all of it, so that another code can be typed: it's full, and nothing goes in beside the caret.
    onfocus: () => { entered = true; }, onclick: () => { if (entered && code.selectionStart === code.selectionEnd) code.select(); entered = false; } });
  const now = h('i', { class: 'ed-now' });
  const swatch = one => h('button', { type: 'button', class: 'ed-color', 'data-color': one, 'aria-label': colorName(t, one), title: colorName(t, one), onclick: () => set(toHsv(one)) }, h('i', { style: { backgroundColor: one } }));
  const hand = groups.length ? oneStop(h('div', { class: 'ed-hand', role: 'group', 'aria-label': t('atHand'), 'data-focus': 'hand' },
    groups.map(({ name, colors }) => h('div', { class: 'ed-hand-of', role: 'group', 'aria-label': name }, h('b', { dir: 'auto', title: name }, name), h('div', {}, colors.map(swatch)))))) : null;
  const el = h('section', { class: 'card ed-chooser', 'aria-label': title },
    h('header', { class: 'ed-chooser-head' }, now, h('div', {}, h('h2', {}, title), sub ? h('p', { class: 'hint' }, sub) : null),
      h('button', { type: 'button', class: 'ed-small', 'data-focus': 'chooser:cancel', 'aria-label': t('cancel'), title: t('cancel'), onclick: () => on.cancel() }, icon('close')), h('button', { type: 'button', class: 'btn', 'data-focus': 'chooser:done', onclick: () => on.done() }, t('done'))),
    field, h('div', { class: 'ed-chooser-row' }, bar, code), hand);

  function paint(typed = false) {
    const hex = fromHsv(hsv), [hue, strong, light] = hsv;
    field.style.setProperty('--hue', fromHsv([hue, 1, 1]));
    dot.style.left = `${strong * 100}%`; dot.style.top = `${(1 - light) * 100}%`; dot.style.backgroundColor = hex;
    knob.style.left = `${hue / 360 * 100}%`; knob.style.backgroundColor = fromHsv([hue, 1, 1]);
    now.style.backgroundColor = hex;
    field.setAttribute('aria-valuenow', String(Math.round(light * 100)));
    field.setAttribute('aria-valuetext', `${colorName(t, hex)} ${hex}`);
    bar.setAttribute('aria-valuenow', String(Math.round(hue))); bar.setAttribute('aria-valuetext', colorName(t, fromHsv([hue, 1, 1])));
    if (!typed) code.value = hex;
  }
  function set(next, write = true) { hsv = [next[1] && next[2] ? next[0] : hsv[0], next[1], next[2]]; paint(!write); tell(fromHsv(hsv)); }   // (a gray has no hue: the bar stays where it is)
  function setHue(hue) { hsv = [Math.min(359.9, Math.max(0, hue)), hsv[1], hsv[2]]; paint(); tell(fromHsv(hsv)); }

  // Dragging: does is told where in the element, from 0 to 1 each way. When the system breaks it off, everything is again
  // as it was before.
  function dragged(target, does) {
    let held = null, before = null;
    const at = e => { const box = target.getBoundingClientRect(); does(clamp((e.clientX - box.left) / box.width), clamp((e.clientY - box.top) / box.height)); };
    target.addEventListener('pointerdown', e => {
      if (held !== null || e.button > 0) return;
      held = e.pointerId; target.focus({ preventScroll: true }); e.preventDefault();
      try { target.setPointerCapture(held); } catch { /* not a real pointer */ }
      before = { hsv, told, picked };
      at(e);
    });
    target.addEventListener('pointermove', e => { if (e.pointerId === held) at(e); });
    target.addEventListener('pointercancel', e => { if (e.pointerId === held) { held = null; hsv = before.hsv; paint(); tell(before.told, before.picked); } });
    for (const type of ['pointerup', 'lostpointercapture']) target.addEventListener(type, e => { if (e.pointerId === held) held = null; });
  }
  dragged(field, (x, y) => set([hsv[0], x, 1 - y]));
  dragged(bar, x => setHue(x * 360));
  const step = (e, does) => { const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (way) { e.preventDefault(); e.stopPropagation(); does(way, e.shiftKey ? 4 : 1); } };
  field.addEventListener('keydown', e => step(e, ([x, y], n) => set([hsv[0], clamp(hsv[1] + x * n * 0.04), clamp(hsv[2] + y * n * 0.04)])));
  bar.addEventListener('keydown', e => step(e, ([x, y], n) => setHue(hsv[0] + (x + y) * n * 6)));
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); on.done(); } });

  paint();
  parent.append(el);
  el.scrollIntoView({ block: 'nearest' });                     // (where everything is under one another, it's below the edge)
  field.focus({ preventScroll: true });
  return { element: el, close: () => el.remove() };
}
