// Every language's words, and the lookup of a dotted key ('page.intro'). Relative imports only: the page plugin
// (vite-plugins/pages.ts) reads them in Node.
import { fieldsOf } from '../../shared/json.ts';
import type { Lang } from '../core/lang.ts';
import type { Dictionary } from './en.ts';
import { en } from './en.ts';
import { fr } from './fr.ts';

export const DICTIONARIES: Readonly<Record<Lang, Dictionary>> = { en, fr };

/** The text at a dotted key, or undefined when no text is there. */
export function lookup(lang: Lang, key: string): string | undefined {
    let node: unknown = DICTIONARIES[lang];
    for (const part of key.split('.')) {
        const fields = fieldsOf(node);
        if (!fields || !Object.hasOwn(fields, part)) return undefined;
        node = fields[part];
    }
    return typeof node === 'string' ? node : undefined;
}
