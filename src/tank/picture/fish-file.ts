// A fish in a file (docs/design/card-and-list.md, "Downloading a fish"; docs/adr/0087-share-and-take-a-fish-away.md): its picture
// (picture.ts) or its sticker (sticker.ts), a PNG made in the browser. A script of its own, which download.ts fetches:
// most visitors take no fish away.
import type { Fish } from '../../../shared/fish.ts';
import type { Lang } from '../../core/lang.ts';
import { paintPicture } from './picture.ts';
import { fileName } from './postcard.ts';
import type { Format } from './postcard.ts';
import { paintSticker } from './sticker.ts';

/** This fish in a PNG named after it, its picture in the theme and the language of the page. None from a browser that
 * gives no canvas, or no picture out of it: none the site supports. */
export async function paintFile(fish: Fish, format: Format, lang: Lang): Promise<File | undefined> {
    // Once the page shows what the press did: painting holds it a moment
    await new Promise((shown) => {
        requestAnimationFrame(() => setTimeout(shown));
    });
    const canvas = await (format === 'sticker' ? paintSticker(fish) : paintPicture(fish, lang));
    const blob = canvas && (await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png')));
    return blob ? new File([blob], fileName(fish.name, fish.number, format), { type: blob.type }) : undefined;
}
