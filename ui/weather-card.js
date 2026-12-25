// The card "Weather" in App settings: whether it snows now and then, how often, a shower right now, whether the snow comes to
// lie at the bottom of the screen, too, and whether there are snowballs to throw. A host puts it among its parts of App settings (panel.js: appSections) when its runtime has weather:
//
//   ...(runtime.hasWeather ? [weatherSection({ runtime })] : []),
//
// The runtime keeps the choices (`weather` in its options, runtime/README.md) and tells the menu when they change, so
// nothing is remembered here.
import { t } from './strings.js';
import { h, hint, labeledSwitch, seg } from './dom.js';

const OFTEN = ['rarely', 'sometimes', 'often'];

export const weatherSection = ({ runtime }) => ({ key: 'weather', icon: 'weather', title: () => t('weather.title'), short: () => t('weather.title'), build: () => weather(runtime) });

function weather(runtime) {
  const { weather: { kind, often, balls, bottom }, companions, alive } = runtime.getOptions(), on = kind === 'snow';
  const set = change => runtime.setOptions({ weather: change });
  const row = (label, ...body) => h('div', { class: 'look-row' }, h('div', { class: 'look-label' }, h('span', {}, label)), h('div', { class: 'look-body' }, ...body));
  // (It snows around companions: with nobody there to see, a press would do nothing.)
  const somebody = alive !== false && companions.length > 0;
  const turned = (on, text, title, focus, onToggle) => h('div', { class: 'place' }, labeledSwitch({ on, text: t(text), title: t(title), focus, onToggle }));
  return [
    turned(on, 'weather.snow', on ? 'weather.on' : 'weather.off', 'weather', wanted => set({ kind: wanted ? 'snow' : 'off' })),
    hint(t('weather.about'), 'weather-about'),
    ...(on ? [
      row(t('weather.howOften'), seg({ options: OFTEN.map(one => [one, t(`weather.${one}`)]), value: often, label: t('weather.howOften'), focus: 'weather.often', onPick: one => set({ often: one }) }),
        OFTEN.includes(often) ? hint(t(`weather.${often}Is`)) : null),
      row(t('weather.now'), h('button', { type: 'button', class: 'btn', disabled: !somebody, 'data-focus': 'weather.now', onclick: () => runtime.commands.startShower() }, t('weather.start')),
        hint(t(somebody ? 'weather.power' : 'weather.nobody'))),
      h('div', { class: 'weather-more' }, turned(bottom, 'weather.bottom', bottom ? 'weather.bottomOn' : 'weather.bottomOff', 'weather.bottom', wanted => set({ bottom: wanted })), hint(t('weather.bottomAbout'))),
      h('div', { class: 'weather-more' }, turned(balls, 'weather.balls', balls ? 'weather.ballsOn' : 'weather.ballsOff', 'weather.balls', wanted => set({ balls: wanted })), hint(t('weather.ballsAbout'))),
    ] : []),
  ];
}
