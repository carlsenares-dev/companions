// Each page must draw something of its own. The frame catches a page that throws.
// go presses a button and waits for the next page's control.
export const pageControl = (key, prefix = false) => `.page [data-focus${prefix ? '^' : ''}="${key}"]`;
export async function visitPages(go) {
  await go('everyone', 'size');
  await go('add', 'add:bit');
  await go('roster:bit', 'skin:original');
  await go('tab:moves', 'moves:basics');
  await go('appentry', 'language');
}

export const firstWays = ['made:color', 'made:choose', 'made:picture'];
export const companionChoices = root => [...root.querySelectorAll('.page .tiles [data-focus]')].map(node => node.dataset.focus);
export async function visitMaking(go) {
  await go('makeentry', 'make:companion');
  await go('make:companion', 'made:picture');
}

export async function visitYours(go, id, discard) {
  await go('makeentry', 'make:yours');
  await go('make:yours', `more:companion ${id}`);
  await discard();
  await go('makeentry', 'made:bin');
  await go('made:bin', `back:${id}:drawing`, true);             // a number may follow
}
