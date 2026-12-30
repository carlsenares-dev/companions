// page-hosts: 3 checks, on the menu alone
// Open both windows and the sheet.
const { check, openFresh, part, results, until } = await import('/tools/webkit/menu-window.js');
const { visitPages, visitMaking, visitYours, pageControl, firstWays, companionChoices } = await import('/tools/webkit/menu-visit.js');
const { newMadeId } = await import('/engine/made-file.js');
const { source } = await (await fetch('/tools/maker/saved-free-1.json')).json();

async function visit(root, { drafts, apps = false } = {}) {
  const on = key => root.querySelector(`[data-focus="${key}"]`);
  async function go(key, there, prefix) {
    if (!on(key)) throw new Error(`no ${key}`);
    on(key).click();
    await until(() => root.querySelector(pageControl(there, prefix)), `${there} after ${key}`, 5000);
  }
  await visitPages(go);
  if (!drafts) {
    if (on('makeentry')) throw new Error('Make your own in the sheet');
    return [];
  }
  await go('clicks', 'clicks:bit');
  await visitMaking(go);
  const ways = companionChoices(root);
  await go('make:copy', 'who:bit');
  if (apps) {
    await go('makeentry', 'make:companion');
    await go('make:companion', 'made:app');
    await go('made:app', 'apps:find');
  }
  const id = newMadeId();
  await drafts.ready;
  await drafts.keep(id, source, 'Pebble');
  await visitYours(go, id, () => drafts.discard(id));
  for (const kind of ['skin', 'animation']) {
    await go('makeentry', `make:${kind}`);
    await go(`make:${kind}`, 'who:bit');
  }
  return ways;
}

await part('the app', async () => {
  const frame = document.createElement('iframe');
  Object.assign(frame.style, { position: 'fixed', inset: 0, width: '1040px', height: '752px' });
  frame.src = '/app/settings.html';
  document.body.append(frame);
  try {
    await until(() => frame.contentWindow.ready, 'the settings window', 60000);
    const choices = await visit(frame.contentDocument, { drafts: frame.contentWindow.__companions.drafts, apps: true });
    check('the app', choices, choices.join() === [...firstWays, 'made:app', 'make:copy', 'make:file'].join());
  } finally { frame.remove(); }
});

await part('the preview', async () => {
  const me = await openFresh();
  try {
    const choices = await visit(me.d, { drafts: me.drafts });
    check('the preview', choices, choices.join() === [...firstWays, 'make:copy', 'make:file'].join());
  } finally { me.close(); }
});

await part('the web', async () => {
  const { createSheet } = await import('/web/sheet.js');
  window.panel.destroy();
  const body = document.querySelector('#panel'), root = body.attachShadow({ mode: 'open' });
  const sheet = createSheet({ root, runtime, motion: () => 'moving' });
  sheet.open();
  await visit(root);
  const settings = !!root.querySelector('.sheet .page [data-focus="language"]');
  sheet.destroy();
  check('the sheet', settings, settings);
});
return JSON.stringify(results);
