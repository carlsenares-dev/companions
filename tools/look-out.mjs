// Uses the menu in the preview with the mouse and the keyboard and writes what is seen to the output, pictures as text.
//   node tools/look-out.mjs <a file of jobs beside this one> [names of jobs]
const TREE = process.cwd();
const { launchBrowser, openTarget, serve } = await import(`${TREE}/web/test/harness.mjs`);
export const pause = ms => new Promise(done => setTimeout(done, ms));
const [scenario, names] = process.argv.slice(2);
const { jobs } = await import(`${TREE}/tools/${scenario}.mjs`);
const only = names?.split(','), chosen = jobs.filter(one => !only || only.includes(one.name));
const servers = [], browser = await launchBrowser({ more: ['--mute-audio', '--disable-audio-output'] });
const over = setTimeout(async () => { console.log('ended: too long'); await Promise.race([browser.close(), pause(2000)]); process.exit(124); }, Number(process.env.MOST ?? 520000)); over.unref();
const ROOT = `const host = document.querySelector('#settings'), root = host.shadowRoot ?? host;`;
async function one({ name, size = [1040, 752], theme, query = '', full = true, dpr = 1, before = '', emulate, steps }) {
  const page = await openTarget(browser.cdp), server = await serve({ csp: "default-src 'self' 'unsafe-inline' data: blob:", root: TREE });
  servers.push(server);
  const run = async code => { const { result, exceptionDetails: e } = await page.send('Runtime.evaluate', { expression: `(async () => { const rt = window.__companion?.runtime, panel = window.__companion?.panel; ${code} })()`, awaitPromise: true, returnByValue: true }); if (e) throw new Error(e.exception?.description || e.text); return result.value; };
  const mouse = (type, x, y, more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, ...more });
  let n = 0;
  const lines = [], say = (...words) => { const line = words.map(one => typeof one === 'string' ? one : JSON.stringify(one)).join(' '); lines.push(line); };
  const shot = async as => { n++; const { data } = await page.send('Page.captureScreenshot', { format: 'webp', quality: 88 }); const file = as[0] === '=' ? `${as.slice(1)}.webp` : `${name}-${String(n).padStart(2, '0')}-${as}.webp`; console.log(`PICTURE ${file}\n${data.match(/.{1,2000}/g).map(line => `P:${line}`).join('\n')}\nEND ${file}`); say(`[${file}]`); };
  // A thing by what it's called (its data-focus after a #) or by the words a person reads on it.
  const find = what => run(`${ROOT} const want = ${JSON.stringify(what)}, seen = n => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden';
    const all = want[0] === '#' ? [...root.querySelectorAll('[data-focus]')].filter(n => n.dataset.focus === want.slice(1)) : [...root.querySelectorAll('button, a, [role=switch], [role=tab], [role=option], [role=menuitem], [role=radio], input, summary, label')].filter(n => ((n.innerText || '').trim().split('\\n')[0] === want) || n.getAttribute('aria-label') === want);
    const n = all.find(seen); if (!n) return null; const was = n.getBoundingClientRect(), high = innerHeight, moved = was.top < 0 || was.bottom > high; n.scrollIntoView({ block: 'nearest' }); await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
    const b = n.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, top = (root.elementFromPoint ?? document.elementFromPoint).call(root.elementFromPoint ? root : document, x, y);
    return { x, y, moved, count: all.filter(seen).length, covered: !(top && (n.contains(top) || top.contains(n))) };`);
  const at = async what => { if (Array.isArray(what)) return { x: what[0], y: what[1] }; const spot = await find(what); if (!spot) { say('NOT FOUND', what); return null; } if (spot.covered) say('COVERED', what); if (spot.count > 1) say(`(${spot.count} of`, what + ')'); return spot; };
  const tools = {
    page, run, mouse, say, shot, pause, at,
    text: async (from = '.page') => { const t = await run(`${ROOT} return [...root.querySelectorAll(${JSON.stringify(from)})].filter(n => n.getClientRects().length).map(n => n.innerText.replace(/\\n+/g, ' | ')).join(' || ')`); say(from + ':', t.slice(0, 3000)); return t; },
    keys: async () => { const t = await run(`${ROOT} return [...root.querySelectorAll('[data-focus]')].filter(n => n.getClientRects().length).map(n => n.dataset.focus).join('  ')`); say('keys:', t.slice(0, 4000)); return t; },
    where: async () => say('focus:', await run(`${ROOT} const n = root.activeElement ?? document.activeElement; return n ? n.tagName + ' ' + (n.dataset?.focus ?? '') + ' "' + (n.getAttribute('aria-label') ?? n.innerText ?? '').slice(0, 60) + '"' : null`)),
    point: async (what, wait = 500) => { const s = await at(what); if (s) { await mouse('mouseMoved', s.x, s.y); await pause(wait); } return s; },
    click: async (what, wait = 500) => { const s = await at(what); if (!s) return null; await mouse('mouseMoved', s.x, s.y); await pause(60); await mouse('mousePressed', s.x, s.y, { button: 'left', clickCount: 1 }); await mouse('mouseReleased', s.x, s.y, { button: 'left', clickCount: 1 }); await pause(wait); return s; },
    drag: async (what, by, wait = 500) => { const s = await at(what); if (!s) return null; await mouse('mouseMoved', s.x, s.y); await mouse('mousePressed', s.x, s.y, { button: 'left', clickCount: 1 }); for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', s.x + by * i / 8, s.y, { buttons: 1 }); await pause(30); } return { up: async () => { await mouse('mouseReleased', s.x + by, s.y, { button: 'left', clickCount: 1 }); await pause(wait); } }; },
    wheel: async (x, y, dy, wait = 400) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy }); await pause(wait); },
    key: async (key, { shift, meta, ctrl, alt, wait = 150 } = {}) => { const codes = { Tab: 9, Enter: 13, Escape: 27, ' ': 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Home: 36, End: 35, Backspace: 8, Delete: 46, PageDown: 34, PageUp: 33 }, modifiers = (alt ? 1 : 0) | (ctrl ? 2 : 0) | (meta ? 4 : 0) | (shift ? 8 : 0);
      const text = key === 'Enter' ? '\r' : key.length === 1 && !meta && !ctrl ? key : undefined, code = key === ' ' ? 'Space' : key.length === 1 ? 'Key' + key.toUpperCase() : key, vk = codes[key] ?? key.toUpperCase().charCodeAt(0);
      await page.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, modifiers, windowsVirtualKeyCode: vk, ...(text && { text }) }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, modifiers, windowsVirtualKeyCode: vk }); await pause(wait); },
    write: async words => { for (const c of words) { await tools.key(c, { wait: 60 }); } await pause(400); },
    tree: async () => { const { nodes } = await page.send('Accessibility.getFullAXTree'); return nodes; },
    size: async (w, h, d = dpr) => { await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: d, mobile: false }); await pause(400); },
  };
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: dpr, mobile: false });
    if (emulate) await page.send('Emulation.setEmulatedMedia', { features: emulate });
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: before || '0' });
    await page.send('Page.navigate', { url: `${server.base}/preview/index.html?menu=new&lang=en${query}` });
    for (let i = 0; i < 300 && !await run('return !!window.__companion && !!document.querySelector(".companions-menu")').catch(() => false); i++) await pause(100);
    if (full) await run(`const s = document.createElement('style'); s.textContent = '#settings { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; max-height: none !important; z-index: 9999; margin: 0 !important; border: 0 !important; border-radius: 0 !important; }'; document.head.append(s);${theme ? ` (await import('/ui/theme.js')).saveLook(rt, 'theme', '${theme}');` : ''}`);
    await pause(1500);
    await steps(tools);
  } catch (error) { say('BROKE', error.message.slice(0, 600)); await shot('broke').catch(() => {}); }
  const wrong = (page.logs ?? []).filter(one => /error|warn/i.test(JSON.stringify(one))).slice(0, 5);
  if (wrong.length) say('console:', JSON.stringify(wrong).slice(0, 1200));
  console.log(`\n######## ${name}\n${lines.join('\n')}`);
}
const waiting = [...chosen];
try { await Promise.all(Array.from({ length: Number(process.env.SIDE ?? 5) }, async () => { while (waiting.length) await one(waiting.shift()); })); } finally { servers.forEach(s => s.close()); await Promise.race([browser.close(), pause(3000)]); }
process.exit(0);
