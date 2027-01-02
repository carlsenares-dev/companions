// page-scenes: 8 checks, on the preview
const { check, openFresh, part, results, until } = await import('/tools/webkit/menu-window.js');
const { sceneId } = await import('/engine/play-pictures.js');
const { writeScene } = await import('/engine/scene-file.js');
const { readPixels } = await import('/tools/webkit/read-canvas.js');
const { scene } = await (await fetch('/tools/scenes/ball-plain.scene.json')).json();

const rgb = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
const colorsIn = canvas => {
  const { width, height } = canvas, { data } = readPixels(canvas), colors = new Set();
  for (let at = 0; at < data.length; at += 4) if (data[at + 3] === 255) colors.add(`${data[at]},${data[at + 1]},${data[at + 2]}`);
  return colors;
};

for (const [i, size] of [[1040, 720], [760, 560]].entries()) await part(`scene tile and playback at ${size.join(' × ')}`, async () => {
  const me = await openFresh(size), file = `my-00000000000${i + 1}`, id = sceneId(file);
  const { openScenes } = await me.w.eval("import('/engine/scene-gate.js')");
  try {
    openScenes(true);
    const saved = await me.made.takeIn(writeScene({ for: 'bit', scene: { ...scene, id: file, off: true } }));
    openScenes(false);
    check('the scene is kept and switched off', saved, saved.id === file);
    me.runtime.setOptions({ companions: ['bit'], alive: false });
    me.panel.choose('bit');
    await until(() => me.on('tab:moves'), 'the Moves tab');
    await me.click('tab:moves');
    const button = () => me.on(`own:${id}`), canvas = () => button()?.querySelector('canvas'), [ball, post] = scene.rows.slice(1).map(row => rgb(row.colors.a).join());
    await until(() => canvas(), 'the scene tile');
    button().scrollIntoView({ block: 'center' });
    await until(() => colorsIn(canvas()).has(ball), 'the ball on the tile');
    check('the tile shows the first ball and post at the usual size', [canvas().width, canvas().height], canvas().width === 236 && canvas().height === 116 && colorsIn(canvas()).has(post));
    check('the tile has its own switch and keeps the off state', me.on(`does:${id}`)?.getAttribute('aria-checked'), me.on(`does:${id}`)?.getAttribute('aria-checked') === 'false');

    const frame = () => me.one('.little-place iframe, .little iframe')?.contentDocument;
    await until(() => frame()?.querySelector('canvas'), 'the big picture');
    const page = frame();
    page.head.append(Object.assign(page.createElement('script'), { type: 'module', src: '/tools/webkit/see-cast.js' }));
    await until(() => page.defaultView.cast?.length, 'the companion in the picture');
    button().focus();
    button().dispatchEvent(new me.w.MouseEvent('click', { bubbles: true, detail: 0 }));
    const playing = () => page.defaultView.cast.find(one => one.design.id === 'bit')?.around?.play?.id;
    await until(() => playing() === id, 'the scene playing in the picture');
    check('Show me plays the switched-off scene in the big picture', playing(), playing() === id);
  } finally {
    await me.animations.remove('bit', id);
    me.close();
  }
});

return JSON.stringify(results);
