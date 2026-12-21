// Counts clicks on the page's own button and link, so the check can tell what reached the page.
const count = { under: 0, link: 0 };
window.pageClicks = count;
document.getElementById('under').addEventListener('click', () => { count.under++; });
document.getElementById('link').addEventListener('click', e => { e.preventDefault(); count.link++; });
