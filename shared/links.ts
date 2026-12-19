// A fish's links (docs/adr/0033-links-on-a-fish.md): the one list of the kinds a visitor may leave, for the page and
// the server alike. Each kind reads what a visitor types to the value kept, or says why not; builds the address the
// value leads to; and says what the card and the list show. The card, the maker's fields and the API go through
// `LINKS`; a new kind takes more than its entry here, its words included: docs/recipes.md#add-a-kind-of-link. A dropped
// one is skipped as a stored fish is read (`readLinks`). The server's word check and its list of link shorteners come
// on top (server/links.ts).
import { fieldsOf } from './json.ts';

/** Longest raw input, in UTF-16 code units: refused before anything else runs on it. */
export const LINK_INPUT_MAX = 200;
/** Longest site address kept, scheme included. */
const SITE_MAX = 100;

/** Why a link is refused: the API answers with it, and the page says it in words. */
export const LINK_ERRORS = ['too-long', 'not-a-link', 'not-https'] as const;
export type LinkError = (typeof LINK_ERRORS)[number];
export type LinkResult = { ok: true; value: string } | { ok: false; error: LinkError };

export interface LinkRule {
    /** The value kept from what a visitor types, or why not. A value kept reads back to itself. */
    read(input: string): LinkResult;
    /** The address the value leads to: always https, built here, never taken as typed but for a site. */
    href(value: string): string;
    /** What the card and the list show, beside the kind's name: no more than tells it from another of its kind. */
    shown(value: string): string;
    /** The host the value leads to, for a kind whose host the visitor picks (a site): the server refuses a link
     * shortener there. None for a kind on its own site. */
    host?(value: string): string;
}

const NOT_A_LINK = { ok: false, error: 'not-a-link' } as const;
const kept = (value: string): LinkResult => ({ ok: true, value });

/** The path of an address on one of `hosts`, in its parts, or undefined when it is not one. Typed without a scheme,
 * it reads as https; its query and fragment are dropped. */
function pathOn(input: string, hosts: RegExp): string[] | undefined {
    try {
        const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
        if (!hosts.test(url.hostname) || url.username || url.password || url.port) return undefined;
        return url.pathname.split('/').filter((part) => part !== '');
    } catch {
        return undefined;
    }
}

/** Whether a visitor typed an address rather than a bare name. */
const isAddress = (input: string) => /[./]/.test(input);

// LinkedIn's own words: a public profile's address takes 3 to 100 letters or digits; hyphens join its default ones
const LINKEDIN_NAME = /^[a-z\d-]{3,100}$/;
const LINKEDIN_HOSTS = /^(?:www\.|[a-z]{2}\.)?linkedin\.com$/;

// GitHub's rule for an account's name: letters, digits and single hyphens between them, 39 at most
const GITHUB_NAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const GITHUB_HOSTS = /^(?:www\.)?github\.com$/;

// A host name: labels of letters, digits and inner hyphens, then a top-level domain of letters. No IP address, no
// single name such as localhost; `xn--` (look-alike letters, as names refuse them) is checked apart
const HOST = /^(?=.{4,253}$)(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,24}$/;
// A scheme before its colon; none with a dot, so a host with its port ("example.com:443") reads as an address
const SCHEME = /^([a-z][a-z\d+-]*):/i;

function readSite(input: string): LinkResult {
    const scheme = SCHEME.exec(input)?.[1]?.toLowerCase();
    // A scheme with "//" names another protocol; one without it (javascript:, data:, mailto:) is no address at all
    if (scheme !== undefined && scheme !== 'https')
        return input.slice(scheme.length + 1).startsWith('//') ? { ok: false, error: 'not-https' } : NOT_A_LINK;
    let url: URL;
    try {
        url = new URL(scheme ? input : `https://${input}`);
    } catch {
        return NOT_A_LINK;
    }
    const { hostname, pathname, username, password, port } = url;
    if (username || password || port || !HOST.test(hostname) || hostname.includes('xn--')) return NOT_A_LINK;
    const value = `https://${hostname}${pathname === '/' ? '' : pathname}`;
    return value.length > SITE_MAX ? { ok: false, error: 'too-long' } : kept(value);
}

/** Every kind of link, in the order a fish keeps them and the page shows them. */
export const LINKS = {
    linkedin: {
        read(input) {
            // Its address, or its name, "in/" before it or not
            const short = input.replace(/^in\//i, '');
            const path = isAddress(short) ? pathOn(short, LINKEDIN_HOSTS) : ['in', short];
            const name = path?.length === 2 && path[0] === 'in' ? path[1]?.toLowerCase() : undefined;
            return name !== undefined && LINKEDIN_NAME.test(name) ? kept(name) : NOT_A_LINK;
        },
        href: (name) => `https://www.linkedin.com/in/${name}`,
        shown: (name) => name
    },
    github: {
        read(input) {
            // Its address, or its name, "@" before it or not
            const short = input.replace(/^@/, '');
            const path = isAddress(short) ? pathOn(short, GITHUB_HOSTS) : [short];
            const name = path?.length === 1 ? path[0] : undefined;
            return name !== undefined && GITHUB_NAME.test(name) ? kept(name) : NOT_A_LINK;
        },
        href: (name) => `https://github.com/${name}`,
        shown: (name) => name
    },
    site: {
        read: readSite,
        href: (address) => address,
        shown: (address) => address.slice('https://'.length),
        host: (address) => new URL(address).hostname
    }
} as const satisfies Record<string, LinkRule>;

export type LinkKind = keyof typeof LINKS;
/** The kinds, in their order. */
export const LINK_KINDS = Object.keys(LINKS) as LinkKind[];
/** A fish's links: one of each kind at most, each a value its kind keeps. */
export type Links = Partial<Record<LinkKind, string>>;

/** The value a kind keeps from what a visitor types, trimmed, or why not. */
export function readLink(kind: LinkKind, input: string): LinkResult {
    if (input.length > LINK_INPUT_MAX) return { ok: false, error: 'too-long' };
    return LINKS[kind].read(input.trim());
}

/** The links a visitor sends (`{ kind: text }`, an empty text for none): read, or the first refused and why.
 * Undefined when the value is not an object of known kinds and strings. */
export function checkLinks(
    value: unknown
): { ok: true; links: Links } | { ok: false; kind: LinkKind; error: LinkError } | undefined {
    const fields = fieldsOf(value);
    if (!fields) return undefined;
    const known = Object.entries(fields).every(
        ([kind, text]) => Object.hasOwn(LINKS, kind) && typeof text === 'string'
    );
    if (!known) return undefined;
    const links: Links = {};
    for (const kind of LINK_KINDS) {
        const text = fields[kind];
        if (typeof text !== 'string' || text.trim() === '') continue;
        const read = readLink(kind, text);
        if (!read.ok) return { ok: false, kind, error: read.error };
        links[kind] = read.value;
    }
    return { ok: true, links };
}

/** The links of a stored fish or an API answer: every known kind whose value reads back to itself, in the kinds'
 * order. Anything else is dropped, a kind no longer listed included, so no fish breaks on it. */
export function readLinks(value: unknown): Links {
    const fields = fieldsOf(value);
    const links: Links = {};
    for (const kind of LINK_KINDS) {
        const stored = fields?.[kind];
        if (typeof stored !== 'string') continue;
        const read = readLink(kind, stored);
        if (read.ok && read.value === stored) links[kind] = stored;
    }
    return links;
}
