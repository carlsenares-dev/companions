// Only a browser that couldn't keep the text for Undo offers this second choice.
import { t } from './strings.js';

export async function askForGood(request, name, changes = false) {
  const answer = await request;
  if (!answer.forGood) return answer;
  const what = changes ? `${name} (${t('made.unfinishedChanges')})` : name;
  return globalThis.confirm(t('made.skin.forGood.ask', { name: what })) ? answer.forGood() : { cancelled: true };
}
