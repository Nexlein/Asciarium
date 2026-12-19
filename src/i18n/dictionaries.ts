// Every language's words, and the lookup of a dotted key ('page.intro'). Relative imports only: the page plugin
// (vite-plugins/pages.ts) reads them in Node.
import { fieldsOf } from '../../shared/json.ts';
import type { Lang } from '../core/lang.ts';
import type { Dictionary, TankWords } from './en.ts';
import { en, enTank } from './en.ts';
import { fr, frTank } from './fr.ts';

/** Every word, for the pages as they are built and for the tests. The tank's script reads WORDS instead. */
export const DICTIONARIES: Readonly<Record<Lang, Dictionary>> = { en, fr };

/** The words the tank's script reads in the browser: no page, missing page or legal page words, which the build puts
 * in the pages (vite-plugins/pages.ts). Nothing in the script reads DICTIONARIES or lookup, so the bundler leaves them
 * and those words out of it: tests/imports.test.ts keeps them out of the script's code, and e2e/pages.spec.ts checks
 * that the built script holds none of the missing page's or the legal page's texts. */
export const WORDS: Readonly<Record<Lang, TankWords>> = { en: enTank, fr: frTank };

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
