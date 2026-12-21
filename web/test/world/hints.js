// Two web components: one with an open shadow root (its insides count) and one with a closed
// shadow root (only its outer box can). Styled with constructable stylesheets, which a strict CSP allows.
const sheet = new CSSStyleSheet();
// (Room above the heading inside for a small companion on a phone, its feet clear of the letters.)
sheet.replaceSync(`:host { display: block; margin: 70px 0 20px; padding: 28px 16px 16px; background: #eef4ff; border-radius: 10px; }
  h3 { margin: 0 0 6px; } p { margin: 0; }`);
for (const [name, mode] of [['open-card', 'open'], ['closed-card', 'closed']]) {
  customElements.define(name, class extends HTMLElement {
    constructor() {
      super();
      const root = this.attachShadow({ mode });
      root.adoptedStyleSheets = [sheet];
      const h = document.createElement('h3'); h.id = 'inner-title'; h.textContent = `A card with a ${mode} shadow root`;
      const p = document.createElement('p'); p.textContent = 'Short line.';
      root.append(h, p);
    }
  });
}
