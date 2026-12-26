// The card beside the grid with its tabs. Which there are is the editor's: a companion's has two, what somebody says about its
// body, and its animations. The tabs are one stop for the keyboard; the arrow keys, Home and End go from one to the other and
// open it.
//   const tabs = createTabs(parent, { t, tabs, on })  tabs: { name: its icon }, in their order, called t(`tab.${name}`)
//                                                    on(name): somebody opens a tab
//   tabs.places[name]                                where what is in it goes
//   tabs.show(name, hidden)                          the open one; hidden: something else has the card's place
import { h, icon } from './kit.js';

export function createTabs(parent, { t, tabs, on }) {
  const names = Object.keys(tabs), id = (what, name) => `companion-editor-${what}-${name}`;
  const buttons = Object.fromEntries(names.map(name => [name, h('button', { type: 'button', role: 'tab', class: 'ed-tab', id: id('tab', name), 'aria-controls': id('place', name), 'data-focus': `tab:${name}`, onclick: () => on(name) }, icon(tabs[name]), h('span', {}, t(`tab.${name}`)))]));
  const places = Object.fromEntries(names.map(name => [name, h('div', { class: 'ed-about', role: 'tabpanel', id: id('place', name), 'aria-labelledby': id('tab', name) })]));
  const line = h('div', { class: 'ed-tabs', role: 'tablist', 'aria-label': t('about'), onkeydown(e) {
    const at = names.findIndex(name => buttons[name] === e.target), back = getComputedStyle(line).direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    const to = { [back]: at - 1, [back === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft']: at + 1, Home: 0, End: names.length - 1 }[e.key];
    if (at < 0 || to === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const name = names[(to + names.length) % names.length];
    on(name); buttons[name].focus();
  } }, Object.values(buttons));
  const el = h('section', { class: 'card ed-tabbed', 'aria-label': t('about') }, line, Object.values(places));
  parent.append(el);
  return {
    places,
    show(open, hidden) {
      el.hidden = hidden;
      for (const name of names) {
        buttons[name].setAttribute('aria-selected', String(name === open));
        buttons[name].tabIndex = name === open ? 0 : -1;
        places[name].hidden = name !== open;
      }
    },
  };
}
