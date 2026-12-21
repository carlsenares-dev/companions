// A single-page app: after three seconds the whole content is replaced, as a router would.
const app = document.getElementById('app');
setTimeout(() => {
  const grid = document.createElement('section');
  grid.className = 'grid';
  grid.id = 'dashboard';
  for (const [i, name] of ['Inbox', 'Calendar', 'Files', 'Photos', 'Music', 'Settings'].entries()) {
    const card = document.createElement('div');
    card.className = 'card'; card.id = `tile-${i + 1}`;
    const h = document.createElement('h3'); h.textContent = name;
    const p = document.createElement('p'); p.textContent = `${name} at a glance.`;
    card.append(h, p);
    grid.append(card);
  }
  app.replaceChildren(grid);
  document.documentElement.dataset.swapped = 'yes';
}, 3000);
