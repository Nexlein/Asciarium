// Taking a fish away in a file (docs/design/card-and-list.md, "Downloading a fish";
// docs/adr/0037-download-a-fish-as-a-picture.md): saved through a link to it, or handed to the device's share menu
// (src/tank/share/share-button.ts). Nothing is sent.
import type { Fish } from '../../../shared/fish.ts';
import type { Lang } from '../../core/lang.ts';
import type { Format } from '../picture/postcard.ts';

/** How long a file's address is kept: Safari fetches it only once the visitor allows the download, and a second file
 * asked meanwhile has its own. */
const ADDRESS_KEPT_MS = 60_000;

const painter = () => import('../picture/fish-file.ts');

/** Fetches what paints a file, before one is asked for: a press then waits for the painting alone. */
export const fetchPainter = (): void => void painter().catch(() => undefined);

/** This fish in a file; none if it could not be painted. Never rejects. */
export async function fishFile(fish: Fish, format: Format, lang: Lang): Promise<File | undefined> {
    try {
        return await (await painter()).paintFile(fish, format, lang);
    } catch {
        // Its script did not come (offline), or a painting failed
        return undefined;
    }
}

/** Saves this fish in a file: whether there is one. Never rejects. */
export async function downloadFish(fish: Fish, format: Format, lang: Lang): Promise<boolean> {
    const file = await fishFile(fish, format, lang);
    if (!file) return false;
    const address = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = address;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(address), ADDRESS_KEPT_MS);
    return true;
}
