// The app's languages for the runtime (runtime/language.js), the same on every page: the overlays
// and the settings window. 'auto' follows the system's languages, as the webview reports them
// (navigator.languages: WebView2 takes Windows' display language, WKWebView the system's preferred
// languages); a language's table is i18n/<code>.json, which ships with the app (scripts/stage.mjs).
// The choice is a setting like any other (`language` in the app's store), so a change in the
// settings window reaches every overlay at once (store.js).
export const languages = {
  preferred: () => navigator.languages || [navigator.language].filter(Boolean),
  async load(code) {
    const res = await fetch(new URL(`../i18n/${encodeURIComponent(code)}.json`, import.meta.url));
    return res.ok ? res.json() : null;
  },
};
