// A fish's personality: the ways of its own it keeps all its life, read from its id, so it is the same on every
// screen and after every visit. For now, how it turns round (turns.ts); each turn still draws its own chances.
import { TURN_STYLES } from './turns.ts';
import type { TurnStyle } from './turns.ts';

export interface Personality {
    turn: TurnStyle;
}

/** A whole number from a text, spread evenly (32-bit FNV-1a). */
function hashOf(text: string): number {
    let hash = 0x81_1c_9d_c5;
    for (let at = 0; at < text.length; at++) hash = Math.imul(hash ^ text.charCodeAt(at), 0x01_00_01_93);
    return hash >>> 0;
}

export function personalityOf(id: string): Personality {
    return { turn: TURN_STYLES[hashOf(id) % TURN_STYLES.length]! };
}
