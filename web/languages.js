// Where the menu's languages come from (the runtime's `languages.load`, runtime/language.js): a
// language's table, i18n/<code>.json, fetched when it's wanted. Unbundled (from a static server)
// that is the repository's file; the release build replaces this module with one that loads the
// language's own file from next to the script (build.mjs), so a page loads only the language in use.
export async function loadLanguage(code) {
  const res = await fetch(new URL(`../i18n/${encodeURIComponent(code)}.json`, import.meta.url));
  return res.ok ? res.json() : null;
}
