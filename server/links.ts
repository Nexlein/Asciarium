// The links a visitor sends, as the server takes them ([ADR 0033](../docs/adr/0033-links-on-a-fish.md)): each kind's
// own rules (shared/links.ts), then what the page cannot be trusted with, the word list and the link shorteners.
import type { LinkKind, LinkRule, Links } from '../shared/links.ts';
import { LINK_KINDS, LINKS, checkLinks } from '../shared/links.ts';
import { OWNER_GITHUB, OWNER_SITE } from '../shared/site.ts';
import { fail } from './http.ts';
import { holdsSiteName, isRefusedLinkText } from './words.ts';

/** Hosts that only send a visitor on elsewhere: a link whose host the visitor picks (`host` in LINKS: a site) must say
 * where it leads. */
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

/** The code LinkedIn ends a default address with, after the name (marie-dupont-30612fa68): 8 or 9 digits and letters
 * from a to f, a digit at least. Leetspeak reads words in some (fa6). */
const LINKEDIN_CODE = /-(?=[a-f]*\d)[\da-f]{8,9}$/;

/** A path as the browser's address bar shows it: its percent codes read, when they make text. */
function decoded(text: string): string {
    try {
        return decodeURIComponent(text);
    } catch {
        return text;
    }
}

const OWNER_HOST = new URL(OWNER_SITE).hostname;

/** Whether a link is the owner's own: his site and its subdomains, or his GitHub account. A LinkedIn profile with that
 * name is someone else's. */
function isOwnersOwn(kind: LinkKind, value: string): boolean {
    if (kind === 'github') return value.toLowerCase() === OWNER_GITHUB.toLowerCase();
    if (kind !== 'site') return false;
    const host = new URL(value).hostname;
    return host === OWNER_HOST || host.endsWith(`.${OWNER_HOST}`);
}

/** The kind of the first of these links that is the owner's own, if any: only his fish (shared/owner.ts) may hold one,
 * or anyone's would pass for him, and be found before his by a search. */
export const ownersLink = (links: Links): LinkKind | undefined =>
    LINK_KINDS.find((kind) => links[kind] !== undefined && isOwnersOwn(kind, links[kind]));

/** Whether a link holds the site's or its owner's name, dressed up or not, without being his: a site's host
 * (nexle1n-dev.com), or an account's name (GitHub asciarium-staff). */
function passesForTheSite(kind: LinkKind, value: string): boolean {
    return !isOwnersOwn(kind, value) && holdsSiteName(kind === 'site' ? new URL(value).hostname : value);
}

/** Whether a link the kind keeps is still refused: a shortener's address, a link that passes for the site, or a
 * listed word in what the card shows. A site's path keeps letters percent-encoded: its words are checked as the
 * address bar shows them ("f%75ck"), and with each code a gap, so an encoded space joins no words ("a%20b"). A number
 * of 7 digits or more is a gap too: an id, not a word, so a hate code of digits inside one refuses no link
 * (x.com/someone/status/1814886012345678901). A shorter one may be a code padded (14888), so it counts. The code that
 * ends a default LinkedIn address is left out the same way. */
export function isRefusedLink(kind: LinkKind, value: string): boolean {
    const rule: LinkRule = LINKS[kind];
    const host = rule.host?.(value);
    if (host && SHORTENERS.some((shortener) => host === shortener || host.endsWith(`.${shortener}`))) return true;
    if (passesForTheSite(kind, value)) return true;
    const shown = kind === 'linkedin' ? rule.shown(value).replace(LINKEDIN_CODE, '') : rule.shown(value);
    return [decoded(shown), shown.replaceAll(/%[\da-f]{2}/gi, ' ')]
        .map((text) => text.replaceAll(/\d{7,}/g, ' '))
        .some((text) => isRefusedLinkText(text));
}

/** The links of a request's body, `{ kind: text }` with an empty text for none: the links to keep, or the answer that
 * refuses them (400 `bad-request` for a body that is not one, `bad-link` with the kind and why). */
export function sentLinks(value: unknown): Links | Response {
    const checked = checkLinks(value);
    if (!checked) return fail({ error: 'bad-request' });
    if (!checked.ok) return fail({ error: 'bad-link', kind: checked.kind, reason: checked.error });
    for (const kind of LINK_KINDS) {
        const link = checked.links[kind];
        if (link !== undefined && isRefusedLink(kind, link))
            return fail({ error: 'bad-link', kind, reason: 'refused' });
    }
    return checked.links;
}
