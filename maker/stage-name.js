// What the live preview (stage-show.js) calls the companion in it, whatever its design says, and so what the Show me key of an
// animation somebody drew for now and then, or of a dance, is in there. The editor asks for that by it (editor/moves.js).
import { playName } from '../engine/play-pictures.js';

export const STAGE = 'stage';
export const nameOnStage = id => playName({ id: STAGE }, { id });
