// The apps installed on this computer, for the settings window's page that makes a companion of an app's icon
// (src-tauri/src/installed.rs). The page names an app by the id it has in the list; only the app knows where it is.
//
//   list()               every app once, by name: [{ id, name, category, files }]. category: what it says it is
//                        ("public.app-category.music"; null where it says nothing, and always on Windows). files: the names
//                        of the files that stand for it.
//   picture(id, size)    its icon, 16 to 256 pixels square: { width, height, data } as in an ImageData. Rejects when there
//                        is none.
//   named(fileName)      the app of the list that a dropped file stands for (Safari.app, Slack.lnk, slack.exe), or null: a
//                        page hears only what the file is called.
//
// The list is made anew each time it's asked for: an app may have been installed since.
const SMALLEST = 16, LARGEST = 256;
const LIST_TIMEOUT = 14000; // expires before the picker offers another try
const APP_FILE = /\.(app|lnk|exe|url)$/i;
// (A Mac gives a file's accents as letters of their own.)
const plain = name => name.normalize('NFC').toLowerCase();

export function createInstalled({ invoke, listTimeout = LIST_TIMEOUT }) {
  let last = [], asking = null;            // the list that came last; the one on its way

  async function list() {
    if (!asking) {
      let timer;
      const late = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('the app list took too long')), listTimeout);
      });
      asking = Promise.race([Promise.resolve().then(() => invoke('installed_apps')), late])
        .then(apps => { last = apps; return apps; })
        .finally(() => { clearTimeout(timer); asking = null; });
    }
    return [...await asking];
  }

  async function picture(id, size = LARGEST) {
    const side = Math.min(LARGEST, Math.max(SMALLEST, Math.round(size)));
    const data = new Uint8ClampedArray(await invoke('installed_app_icon', { id, size: side }));
    if (data.length !== side * side * 4) throw new Error('the icon has another size');
    return { width: side, height: side, data };
  }

  async function named(fileName) {
    if (!APP_FILE.test(fileName)) return null;
    return standsFor(last, fileName) ?? standsFor(await list(), fileName);
  }

  return { list, picture, named };
}

// The app whose file has this name; if that is none or several (two versions with one program), the one that is called so.
// Null when it can't be told.
function standsFor(apps, fileName) {
  const file = plain(fileName), name = file.replace(APP_FILE, '');
  const having = apps.filter(app => app.files.some(one => plain(one) === file));
  if (having.length === 1) return having[0];
  const called = (having.length ? having : apps).filter(app => plain(app.name) === name);
  return called.length === 1 ? called[0] : null;
}
