// What this host has. The menu is the same everywhere, but not every host can do everything: the website's sheet keeps no companions of
// one's own, Try it has none of our companions to copy. A page asks here, and nowhere else, before it shows something that would lead
// nowhere. (README.md says which host has what.)
export const hasOf = ({ runtime, made, drawing, apps, appIcons, everyone, opens, settings, scene, snow, together }) => ({
  make: !!made,                              // companions of one's own: the page that makes them, the files that come in and go out
  editor: !!(made && drawing),               // they can be colored here
  copy: !!(made && drawing?.copy),           // one of ours can be copied
  skins: !!(made && drawing?.skins),         // skins of one's own, for any companion
  animations: !!(made && drawing?.animations),
  hats: !!(made && drawing?.hats),            // hats of one's own, for everybody
  apps: !!(made && apps && appIcons),        // one can be made of an app's icon
  hide: !!everyone,                          // everyone can be hidden for a while
  opens: !!opens,                            // a click on a companion can open this menu
  computer: !!settings?.computer,            // rows about the computer: starting with it, the apps they may walk in
  picture: !!scene,                          // the big picture lives, so moves can be shown in it
  snow: snow?.() ?? runtime.hasWeather,      // it can snow
  together: together !== false,              // how often they get together is for whoever has the menu to set, not for the host alone
});
