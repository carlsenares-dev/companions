// page-back: 16 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): Back goes one screen back, out of every place somebody can get into, and what
// they made meanwhile is still there. Each row says how they got there and what each press shows, one after the other. Returns a JSON list of
// { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
document.querySelector('#settings').scrollIntoView();
const ours = Object.keys(localStorage).filter(key => /my-/.test(key));
const cleared = () => { for (const key of Object.keys(localStorage)) if (/my-|companion\./.test(key) && !ours.includes(key)) localStorage.removeItem(key); };
const NEW = STRINGS['make.new'], MAKE = STRINGS['made.entry'];

// Which screen is seen: in an editor what stands there, else the page's title (and the tab, on a companion's page).
function screen(me) {
  if (me.editor()) return me.one('.ed-way-picture') ? 'the picture' : me.one('.ed-play-start') ? 'the templates' : me.one('.ed-start, .ed-first') ? 'the question' : me.one('.ed-play') ? 'the pictures' : 'the grid';
  if (me.one('.companions-menu, .tree') && me.seen(me.one('.list')) && !me.seen(me.one('.page h1'))) return 'the side bar';
  return `${me.title()}${me.on('tab:moves')?.getAttribute('aria-selected') === 'true' ? ', Moves' : ''}`;
}
const back = {
  Back: async me => { await me.click('back'); await pause(80); },
  Escape: async me => { me.key('Escape', {}, me.d.activeElement === me.d.body ? me.d.body : me.d.activeElement); await pause(120); },
};
// go(me): the way there. to: the screens, one for each press.
async function leads(what, me, go, to, how = 'Back') {
  await go(me);
  const saw = [];
  for (let i = 0; i < to.length; i++) { await back[how](me); saw.push(screen(me)); }
  check(what, saw, saw.join() === to.join());
}
const paper = me => until(() => me.one('.ed-paper') && !me.one('.ed-start'), 'the grid');
async function template(me, group = 'attacks') {
  me.panel.choose('ghost'); await me.click('tab:moves'); await me.click(`moves:new:${group}`);
  if (me.one('.pop')) await me.click(me.all('.pop button')[0]);
  await until(() => me.one('.ed-begin'), 'the templates');
}
const picked = async me => { await me.click(me.one('.ed-begin:not([data-focus^="begin:still"])')); await paper(me); };
const animations = me => { const { animations: kept, drafts } = me.animations.list('ghost'); return kept.length + drafts.length; };

let me = await openFresh();
me.runtime.setOptions({ companions: ['bit', 'ghost'], alive: false });
await part('an animation', async () => {
  for (const how of ['Back', 'Escape']) await leads(`${how}: from a template that was only looked at to the templates, and from there to the companion's moves`, me, async () => { await template(me); await picked(me); }, ['the templates', 'Mallow, Moves'], how);
  await me.animations.flush();
  check('a quiet visit leaves no animation', animations(me), animations(me) === 0);
  await template(me); await picked(me); await me.click('row:add'); await me.kept();
  await me.click('back');
  const there = screen(me), goOn = !!me.on('begin:stay');
  await me.click('begin:stay');
  const count = me.all('.ed-pic, .ed-picture').length;
  check('one that was changed is still there behind the templates', { there, goOn, count, now: screen(me) }, there === 'the templates' && goOn && screen(me) === 'the pictures');
  await leads('and Back twice leaves it, kept', me, async () => {}, ['the templates', 'Mallow, Moves']);
  await me.animations.flush();
  const { drafts: [draft] } = me.animations.list('ghost');
  check('it stands among its moves, unfinished', animations(me), !!draft);
  await leads('opened from there Back leads there at once: nobody saw the templates', me, async () => { await me.click(`own:open:${draft.id}`); await paper(me); }, ['Mallow, Moves']);
});

await part('a new companion', async () => {
  const toNew = async () => { await me.click('makeentry'); await me.click('make:companion'); };
  const blank = async () => { await toNew(); await me.click('made:color'); await until(() => me.one('.ed-start'), 'the question'); await me.click('start:empty'); await paper(me); };
  await leads('from the empty grid to the question, to the ways to begin, to Make your own', me, blank, ['the question', NEW, MAKE]);
  await blank(); await me.stroke([5, 5], [9, 5]); await me.stroke([5, 6], [9, 6]); await me.kept();
  await me.click('back');
  const asked = screen(me);
  await me.click('start:goOn');
  check('what was colored is still there behind the question', { asked, now: screen(me) }, asked === 'the question' && screen(me) === 'the grid' && !!me.all('.ed-color[data-color]').length);
  await me.click('back'); await me.click('start:empty'); await paper(me);
  const isEmpty = !me.on('use') || me.on('use').hasAttribute('aria-disabled');
  await me.click('undo'); await pause(300);
  await leads('and Undo brings it back when something else was chosen there', me, async () => {}, ['the question', NEW]);
  check('it’s kept, and not empty', me.drafts.all().length, isEmpty && me.drafts.all().length === 1 && /[^.]/.test(me.drafts.all()[0].source.front.art.join('')));
  await leads('a picture’s page that was opened from the ways to begin leads back to them', me, async () => { await toNew(); await me.click('made:picture'); await until(() => me.one('.ed-way-picture'), 'its page'); }, [NEW, MAKE]);
});

await part('a new hat', async () => {
  const cap = async () => { await me.click('makeentry'); await me.click('make:hat'); await me.click('who:bit'); await until(() => me.one('.ed-first'), 'the hats to begin with'); await me.click('start:cap'); await until(() => !me.one('.ed-first'), 'the grid'); };
  await leads('Back: from a ready hat nobody has touched to the hats to begin with, to who it is for, to Make your own', me, cap, ['the question', STRINGS['make.hatFor'], MAKE]);
  // (Escape is the editor's: on a page of the menu it leads nowhere.)
  await leads('Escape: from a ready hat nobody has touched to the hats to begin with, and out of the editor to who it is for', me, cap, ['the question', STRINGS['make.hatFor']], 'Escape');
  await cap(); await me.stroke([7, 4], [9, 4]); await me.kept();
  await me.click('back');
  const asked = screen(me);
  await me.click('start:goOn');
  check('one that was colored is still there behind them', { asked, now: screen(me) }, asked === 'the question' && screen(me) === 'the grid');
});
me.close(); cleared();

await part('a narrow window', async () => {
  const small = await openFresh([420, 720]);
  small.runtime.setOptions({ companions: ['bit', 'ghost'], alive: false });
  await leads('a new skin: from its editor to who it is for, and on to the side bar', small, async () => { await small.click('makeentry'); await small.click('make:skin'); await small.click('who:bit'); await paper(small); }, [STRINGS['make.skinFor'], MAKE, 'the side bar']);
  small.close(); cleared();
});
return JSON.stringify(results);
