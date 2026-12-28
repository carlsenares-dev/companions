// The card "Weather" in App settings: whether it snows now and then, how often, how fast the snow piles up, a shower or a lot of snow right now, whether the snow comes to
// lie at the bottom of the screen, too, whether it also falls in front of full-screen windows, and whether there are snowballs to throw. A host puts it among its parts of App settings (panel.js: appSections) when its runtime has weather:
//
//   ...(runtime.hasWeather ? [weatherSection({ runtime })] : []),
//
// The runtime keeps the choices (`weather` in its options, runtime/README.md) and tells the menu when they change, so
// nothing is remembered here.
import { t } from './strings.js';
import { h, hint, labeledSwitch, seg } from './dom.js';

const OFTEN = ['rarely', 'sometimes', 'often'], PILES = ['slowly', 'fast'];

export const weatherSection = ({ runtime }) => ({ key: 'weather', icon: 'weather', title: () => t('weather.title'), short: () => t('weather.title'), build: () => weather(runtime) });

function weather(runtime) {
  const { weather: { kind, often, piles, balls, bottom, overFull }, companions, alive } = runtime.getOptions(), on = kind === 'snow';
  const set = change => runtime.setOptions({ weather: change });
  const row = (label, ...body) => h('div', { class: 'look-row' }, h('div', { class: 'look-label' }, h('span', {}, label)), h('div', { class: 'look-body' }, ...body));
  // (It snows around companions: with nobody there to see, a press would do nothing.)
  const somebody = alive !== false && companions.length > 0;
  const choice = (label, options, value, focus, onPick) => row(t(label), seg({ options: options.map(one => [one, t(`weather.${one}`)]), value, label: t(label), focus, onPick }), options.includes(value) ? hint(t(`weather.${value}Is`)) : null);
  const button = (focus, text, onclick, title) => h('button', { type: 'button', class: 'btn', disabled: !somebody, 'data-focus': focus, onclick, title }, t(text));
  const turned = (on, text, title, focus, onToggle) => h('div', { class: 'place' }, labeledSwitch({ on, text: t(text), title: t(title), focus, onToggle }));
  return [
    turned(on, 'weather.snow', on ? 'weather.on' : 'weather.off', 'weather', wanted => set({ kind: wanted ? 'snow' : 'off' })),
    hint(t('weather.about'), 'weather-about'),
    ...(on ? [
      choice('weather.howOften', OFTEN, often, 'weather.often', one => set({ often: one })),
      choice('weather.piles', PILES, piles, 'weather.piles', one => set({ piles: one })),
      row(t('weather.now'),
        h('div', { class: 'look-does' }, button('weather.now', 'weather.start', () => runtime.commands.startShower()), button('weather.more', 'weather.more', () => runtime.commands.moreSnow()), button('weather.stop', 'weather.stop', () => runtime.commands.stopSnow(), t('weather.stopAbout'))),
        ...(somebody ? [hint(t('weather.moreAbout')), balls && hint(t('weather.rub')), hint(t('weather.power'))] : [hint(t('weather.nobody'))])),
      h('div', { class: 'weather-more' }, turned(bottom, 'weather.bottom', bottom ? 'weather.bottomOn' : 'weather.bottomOff', 'weather.bottom', wanted => set({ bottom: wanted })), hint(t('weather.bottomAbout'))),
      h('div', { class: 'weather-more' }, turned(overFull, 'weather.overFull', 'weather.overFullAbout', 'weather.overFull', wanted => set({ overFull: wanted })), hint(t('weather.overFullAbout'))),
      h('div', { class: 'weather-more' }, turned(balls, 'weather.balls', balls ? 'weather.ballsOn' : 'weather.ballsOff', 'weather.balls', wanted => set({ balls: wanted })), hint(t('weather.ballsAbout'))),
    ] : []),
  ];
}
