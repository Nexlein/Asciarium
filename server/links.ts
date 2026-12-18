// The links a visitor sends, as the server takes them ([ADR 0033](../docs/adr/0033-links-on-a-fish.md)): each kind's
// own rules (shared/links.ts), then what the page cannot be trusted with, the word list and the link shorteners.
import type { LinkKind, Links } from '../shared/links.ts';
import { LINKS, checkLinks } from '../shared/links.ts';
import { fail } from './http.ts';
import { holdsSiteName, isRefusedLinkText } from './words.ts';

/** Hosts that only send a visitor on elsewhere: a site link must say where it leads. */
const SHORTENERS = [
    'bit.ly',
    'buff.ly',
    'cutt.ly',
    'goo.gl',
    'is.gd',
    'lnkd.in',
    'ow.ly',
    'rb.gy',
    'rebrand.ly',
    's.id',
    'shorturl.at',
    't.co',
    't.ly',
    'tiny.cc',
    'tinyurl.com',
    'v.gd'
];

/** A path as the browser's address bar shows it: its percent codes read, when they make text. */
function decoded(text: string): string {
    try {
        return decodeURIComponent(text);
    } catch {
        return text;
    }
}

/** The owner's own site, and his GitHub account: it and its subdomains, the tank's included, and that account are the
 * only links that may hold the site's or his name. */
const OWN_SITE = 'nexlein.dev';
const OWN_GITHUB = 'nexlein';

/** Whether a link holds the site's or its owner's name, dressed up or not, without being his: a site's host
 * (nexle1n-dev.com), or an account's name (GitHub asciarium-staff). */
function passesForTheSite(kind: LinkKind, value: string): boolean {
    if (kind !== 'site') return value.toLowerCase() !== OWN_GITHUB && holdsSiteName(value);
    const host = new URL(value).hostname;
    return host !== OWN_SITE && !host.endsWith(`.${OWN_SITE}`) && holdsSiteName(host);
}

/** Whether a link the kind keeps is still refused: a shortener's address, a link that passes for the site, or a
 * listed word in what the card shows. A site's path keeps letters percent-encoded: its words are checked as the
 * address bar shows them ("f%75ck"), and with each code a gap, so an encoded space joins no words ("a%20b"). A number
 * of 5 digits or more is a gap too: an id, not a word, so a hate code of digits inside one refuses no link
 * (x.com/someone/status/1814886012345678901). */
export function isRefusedLink(kind: LinkKind, value: string): boolean {
    if (kind === 'site') {
        const host = new URL(value).hostname;
        if (SHORTENERS.some((shortener) => host === shortener || host.endsWith(`.${shortener}`))) return true;
    }
    if (passesForTheSite(kind, value)) return true;
    const shown = LINKS[kind].shown(value);
    return [decoded(shown), shown.replaceAll(/%[\da-f]{2}/gi, ' ')]
        .map((text) => text.replaceAll(/\d{5,}/g, ' '))
        .some((text) => isRefusedLinkText(text));
}

/** The links of a request's body, `{ kind: text }` with an empty text for none: the links to keep, or the answer that
 * refuses them (400 `bad-request` for a body that is not one, `bad-link` with the kind and why). */
export function sentLinks(value: unknown): Links | Response {
    const checked = checkLinks(value);
    if (!checked) return fail({ error: 'bad-request' });
    if (!checked.ok) return fail({ error: 'bad-link', kind: checked.kind, reason: checked.error });
    for (const [kind, link] of Object.entries(checked.links) as [LinkKind, string][]) {
        if (isRefusedLink(kind, link)) return fail({ error: 'bad-link', kind, reason: 'refused' });
    }
    return checked.links;
}
