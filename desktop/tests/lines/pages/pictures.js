// Pictures for the test pages, made here: <img data-picture="7"> gets a gradient with a few shapes, the same every time.
// "noise" is a picture without a clear shape anywhere.
for (const img of document.querySelectorAll('img[data-picture]')) {
  const n = img.dataset.picture, w = img.width || 200, h = img.height || 200, k = +n || 1;
  const hue = (k * 67) % 360, shape = i => { const x = (k * 31 + i * 47) % 100, y = (k * 53 + i * 29) % 100, r = 8 + (k * 7 + i * 11) % 22;
    return `<circle cx="${x}%" cy="${y}%" r="${r}%" fill="hsl(${(hue + 40 * i) % 360} 60% ${35 + 9 * i}%)"/>`; };
  const noise = '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".7" seed="4"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 0 1"/></filter><rect width="100%" height="100%" filter="url(#n)"/>';
  const drawn = n === 'noise' ? noise : `<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="hsl(${hue} 55% 42%)"/><stop offset="1" stop-color="hsl(${hue + 50} 60% 28%)"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>${[0, 1, 2, 3].map(shape).join('')}`;
  img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${drawn}</svg>`);
}
