// Pictures for the test pages, made here: <img data-picture="7"> gets a gradient with a few shapes, the same every time.
// "noise" is a picture without a clear shape anywhere. They are SVG pictures as large as they are shown; data-times="2" makes
// one that is twice as large and shown smaller, data-as="png" the same picture as pixels, like a photo.
for (const img of document.querySelectorAll('img[data-picture]')) {
  const n = img.dataset.picture, times = +img.dataset.times || 1, w = (img.width || 200) * times, h = (img.height || 200) * times, k = +n || 1;
  const hue = (k * 67) % 360, circle = i => ({ x: (k * 31 + i * 47) % 100, y: (k * 53 + i * 29) % 100, r: 8 + (k * 7 + i * 11) % 22, fill: `hsl(${(hue + 40 * i) % 360} 60% ${35 + 9 * i}%)` });
  const shape = i => { const { x, y, r, fill } = circle(i); return `<circle cx="${x}%" cy="${y}%" r="${r}%" fill="${fill}"/>`; };
  if (img.dataset.as === 'png') {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = canvas.getContext('2d'), g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, `hsl(${hue} 55% 42%)`); g.addColorStop(1, `hsl(${hue + 50} 60% 28%)`);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const { x, y, r, fill } of [0, 1, 2, 3].map(circle)) { c.fillStyle = fill; c.beginPath(); c.arc(x * w / 100, y * h / 100, r * Math.hypot(w, h) / Math.SQRT2 / 100, 0, 7); c.fill(); }
    img.src = canvas.toDataURL('image/png');
    continue;
  }
  const noise = '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".7" seed="4"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 0 1"/></filter><rect width="100%" height="100%" filter="url(#n)"/>';
  const drawn = n === 'noise' ? noise : `<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="hsl(${hue} 55% 42%)"/><stop offset="1" stop-color="hsl(${hue + 50} 60% 28%)"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>${[0, 1, 2, 3].map(shape).join('')}`;
  img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${drawn}</svg>`);
}
