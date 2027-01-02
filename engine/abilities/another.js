// Another form each time: some moves are several things under one name (a log, some ducks, an old boat). Which one is left to
// chance, but it's never the one this companion showed last, as long as there is another it can show. Not an ability itself.

import { weighted } from '../core.js';

// move: the name they're remembered under. forms: a list, each of them as likely, or { form: odds }; one with odds of 0 comes only
// when none of the others can, in their order. can(form): whether it can be shown now, asked only about the one that is about to be
// taken (may() in there takes the turn for it). The form, or null when there's none it can show.
export function another(me, move, forms, can = () => true) {
  const shown = (me.lastForms ??= {});
  for (let left = Array.isArray(forms) ? forms.map(form => [form, 1]) : Object.entries(forms); left.length;) {
    const fresh = left.filter(([form]) => form !== shown[move]), these = fresh.length ? fresh : left, likely = these.filter(([, odds]) => odds > 0);
    const one = likely.length > 1 ? weighted(likely, ([, odds]) => odds) : likely[0] ?? these[0];
    if (can(one[0])) return (shown[move] = one[0]);
    left = left.filter(other => other !== one);
  }
  return null;
}
