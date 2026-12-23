// A search for a fish by its link (docs/adr/0043-search-by-link.md), for the page and the server alike: what a visitor
// types read to one search, its one address, and which links it finds. A LinkedIn or GitHub link, or a bare name,
// which looks for both; never a site, whose address is anyone's to type. The Redis store runs the same match in Lua
// (server/store/redis.ts), and the store contract keeps the two alike.
import { SEARCH_PATH } from './api.ts';
import { readLink } from './links.ts';
import type { Links } from './links.ts';

/** What a search looks for: a profile's name on LinkedIn, an account's on GitHub, or a name on either. */
const KINDS = ['linkedin', 'github', 'name'] as const;
type SearchKind = (typeof KINDS)[number];

/** One search: its kind, and the name in lower case, as both sites match names whatever their case. */
export interface Search {
    kind: SearchKind;
    name: string;
}

/** The search a visitor's text asks for, or undefined when it is neither a LinkedIn nor a GitHub link, nor a name one
 * of them takes. A link, or a name written as one ("in/…", "@…"), looks on its site only; a bare name, on both where
 * it may be a name: a text both sites take can only be one. */
export function readSearch(input: string): Search | undefined {
    const linkedin = readLink('linkedin', input);
    const github = readLink('github', input);
    if (linkedin.ok && github.ok) return { kind: 'name', name: linkedin.value };
    if (linkedin.ok) return { kind: 'linkedin', name: linkedin.value };
    if (github.ok) return { kind: 'github', name: github.value.toLowerCase() };
    return undefined;
}

/** The one address of a search: the edge keeps each search once. */
export function searchPath({ kind, name }: Search): string {
    return `${SEARCH_PATH}${kind}/${name}`;
}

/** The search an address names, or undefined unless it is that search's one address (searchPath): no other address
 * reaches the store. */
export function readSearchPath(path: string): Search | undefined {
    const [kind, name, ...more] = path.slice(SEARCH_PATH.length).split('/');
    if (!path.startsWith(SEARCH_PATH) || more.length > 0 || !KINDS.some((known) => known === kind)) return undefined;
    // As typed for its kind alone: a name that is only a GitHub one written as a LinkedIn one reads as no search
    const typed = kind === 'linkedin' ? `in/${name}` : kind === 'github' ? `@${name}` : (name ?? '');
    const search = readSearch(typed);
    return search && searchPath(search) === path ? search : undefined;
}

/** Whether a fish's links hold what the search looks for. Each site named, so a new kind finds nothing by default. */
export function finds({ kind, name }: Search, links: Links | undefined): boolean {
    const linkedin = (kind === 'linkedin' || kind === 'name') && links?.linkedin === name;
    const github = (kind === 'github' || kind === 'name') && links?.github?.toLowerCase() === name;
    return linkedin || github;
}
