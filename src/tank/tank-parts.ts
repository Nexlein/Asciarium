// The tank's parts in the page (index.html), found once for what wires them (tank.ts).
import { partsIn } from '../ui/parts.ts';
import { listParts } from './list/list.ts';
import { makerParts } from './maker/maker-fields.ts';
import { feedParts } from './panes/feed-button.ts';
import { hintParts } from './panes/hint.ts';
import { myLinksParts } from './panes/my-links.ts';
import { shareParts } from './share/share-button.ts';

export type TankParts = NonNullable<ReturnType<typeof tankParts>>;

/** The tank's parts, or undefined when one is missing: the tank, its light's canvas, its far, mid, floor and near
 * planes, the weather at its surface, the words with the count, the line that names the fish and the line about the
 * visitor's own, the list's and the maker's parts under the words, the share button's, the hint's, and the bar that
 * floats on the water, if any. */
export function tankParts() {
    const tank = document.querySelector('.tank');
    if (!(tank instanceof HTMLElement)) return undefined;
    const found = partsIn(tank, {
        canvas: ['.tank-light', HTMLCanvasElement],
        far: ['.plane-far', HTMLElement],
        mid: ['.plane-mid', HTMLElement],
        floor: ['.plane-floor', HTMLElement],
        near: ['.plane-near', HTMLElement],
        weather: ['.tank-weather', HTMLElement],
        words: ['.intro', HTMLElement],
        buttons: ['.intro-fish', HTMLElement],
        count: ['.intro-count', HTMLElement],
        described: ['.intro-described', HTMLElement],
        ownLine: ['.intro-own', HTMLElement],
        linkedLine: ['.intro-linked', HTMLElement]
    });
    if (!found) return undefined;
    const { words } = found;
    const listUi = listParts(words);
    const makerUi = makerParts(words);
    const myLinksUi = myLinksParts(words);
    const feedUi = feedParts(tank, words);
    const shareUi = shareParts(words);
    const hintUi = hintParts(words);
    if (!listUi || !makerUi || !myLinksUi || !feedUi || !shareUi || !hintUi) return undefined;
    const bar = document.querySelector('.bar');
    return {
        ...found,
        tank,
        listUi,
        makerUi,
        myLinksUi,
        feedUi,
        shareUi,
        hintUi,
        bar: bar instanceof HTMLElement ? bar : null
    };
}
