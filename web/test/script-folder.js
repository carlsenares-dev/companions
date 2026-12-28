// Used both as the page's loader and as the other site's similarly named script.
{
  const tag = document.currentScript;
  const side = new URL(tag.src).searchParams.get('side');
  if (side) {
    (window.otherScripts ??= []).push(side);
  } else {
    addEventListener('load', () => {
      const script = document.createElement('script');
      script.src = tag.dataset.bundle;
      script.dataset.companions = 'clawd';
      document.body.append(script);
    }, { once: true });
  }
}
