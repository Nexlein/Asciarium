// A fish's links on the page (docs/adr/0033-links-on-a-fish.md): the rows its card and the list show, each row a link
// to the address, and the fields a visitor types them in, in the maker (maker-fields.ts) and in the pane for their own
// fish's links (my-links.ts). The kinds and their rules come from shared/links.ts: a kind added there shows here with
// its words (src/i18n). A field is read with the server's rules, its error said as the name's (field-error.ts); the
// server's word check comes on top. Built with textContent.
import type { SentLinks } from '../../shared/api.ts';
import { LINK_INPUT_MAX, LINK_KINDS, LINKS, readLink } from '../../shared/links.ts';
import type { LinkKind, Links } from '../../shared/links.ts';
import type { Lang } from '../core/lang.ts';
import { DICTIONARIES } from '../i18n/dictionaries.ts';
import { piece } from './facts.ts';
import { fieldError } from './field-error.ts';
import type { FieldError } from './field-error.ts';
import { linkErrorText } from './words.ts';

/** What a link to a visitor's address carries: no ranking passed on to it, no opener, no referrer. */
const REL = 'nofollow ugc noopener noreferrer';

/** A fish's links as a list, in the kinds' order: each row a link, its kind beside its address as shown, that opens in
 * a new tab, and says so to screen readers. Undefined when it has none. `focusable` false keeps them out of the Tab
 * order, as on a card, which the keyboard reaches through the list. */
export function linkList(links: Links | undefined, lang: Lang, focusable: boolean): HTMLUListElement | undefined {
    const words = DICTIONARIES[lang].links;
    const rows = LINK_KINDS.flatMap((kind) => {
        const value = links?.[kind];
        if (value === undefined) return [];
        const rule = LINKS[kind];
        const anchor = document.createElement('a');
        anchor.className = 'fish-link';
        anchor.href = rule.href(value);
        anchor.target = '_blank';
        anchor.rel = REL;
        // Out of the Tab order, and a click leaves the focus where it was: not inside a card hidden from screen readers
        if (!focusable) {
            anchor.tabIndex = -1;
            anchor.addEventListener('mousedown', (event) => event.preventDefault());
        }
        // The address within its brackets, cut short on one line when it is too long: read whole all the same
        const shown = piece('fish-link-shown');
        shown.append(piece('fish-link-text', rule.shown(value)));
        // Spaces between the pieces, for the name it is read with; a grid drops them
        anchor.append(
            piece('fish-link-kind', words.kinds[kind]),
            ' ',
            shown,
            ' ',
            piece('visually-hidden', words.newTab)
        );
        const row = document.createElement('li');
        row.append(anchor);
        return [row];
    });
    if (rows.length === 0) return undefined;
    const list = document.createElement('ul');
    list.className = 'fish-links';
    list.append(...rows);
    return list;
}

/** The links' fields in a form. */
export interface LinkFields {
    /** The group: its legend, the line that says who sees the links, and a field per kind. */
    group: HTMLFieldSetElement;
    /** Each link as typed, the empty ones left out: the server reads them again. */
    sent(): SentLinks;
    /** Whether the rules refuse a link typed: nothing is said. */
    fails(): boolean;
    /** The first kind whose error shows, if any. */
    refused(): LinkKind | undefined;
    /** Whether every link typed reads with the rules: if not, the first refused takes the focus (unless `focus` is
     * false: the name took it), then each says why under its field, so the focused one is heard once. */
    check(focus?: boolean): boolean;
    /** The server refused this link: why, said under its field. */
    refuse(kind: LinkKind, why: string): void;
    /** Each field holds this link as shown, or nothing; no error is said. */
    fill(links: Links | undefined): void;
    /** The focus in this kind's field, the first by default. */
    focus(kind?: LinkKind): void;
}

/** A kind's field: its row, its input, and its error (field-error.ts). */
interface LinkField {
    row: HTMLElement;
    input: HTMLInputElement;
    error: FieldError;
}

/** A field for one kind of link, its id after `prefix`: empty, or a link the rules take (`readLink`). */
function linkField(kind: LinkKind, prefix: string, lang: Lang): LinkField {
    const words = DICTIONARIES[lang].links;
    const input = document.createElement('input');
    input.id = `${prefix}-${kind}`;
    const error = fieldError(input, `${input.id}-error`, () => {
        const read = input.value.trim() === '' ? undefined : readLink(kind, input.value);
        return read && !read.ok ? linkErrorText(kind, read.error, lang) : '';
    });
    const row = document.createElement('div');
    row.className = 'link-row';
    const label = document.createElement('label');
    input.type = 'text';
    input.name = `link-${kind}`;
    input.className = 'link-field';
    input.maxLength = LINK_INPUT_MAX;
    input.placeholder = words.placeholders[kind];
    // A site may be one the browser knows; an account's name is no address it keeps ("url" is not in TypeScript's list)
    input.setAttribute('autocomplete', kind === 'site' ? 'url' : 'off');
    input.inputMode = 'url';
    input.autocapitalize = 'none';
    input.spellcheck = false;
    input.setAttribute('aria-describedby', error.line.id);
    error.line.className = 'link-error';
    label.htmlFor = input.id;
    label.textContent = words.kinds[kind];
    row.append(label, input, error.line);
    return { row, input, error };
}

/** The links' fields, a field per kind, their ids after `prefix`: none is needed. */
export function linkFields(prefix: string, lang: Lang): LinkFields {
    const words = DICTIONARIES[lang].links;
    const fields = Object.fromEntries(LINK_KINDS.map((kind) => [kind, linkField(kind, prefix, lang)])) as Record<
        LinkKind,
        LinkField
    >;
    const group = document.createElement('fieldset');
    group.className = 'link-group';
    const legend = document.createElement('legend');
    legend.textContent = words.legend;
    const hint = document.createElement('p');
    hint.id = `${prefix}-hint`;
    hint.className = 'link-hint';
    hint.textContent = words.hint;
    group.setAttribute('aria-describedby', hint.id);
    const rows = document.createElement('div');
    rows.className = 'link-rows';
    rows.append(...LINK_KINDS.map((kind) => fields[kind].row));
    group.append(legend, hint, rows);

    return {
        group,
        sent() {
            const sent: SentLinks = {};
            for (const kind of LINK_KINDS) {
                const typed = fields[kind].input.value;
                if (typed.trim() !== '') sent[kind] = typed;
            }
            return sent;
        },
        fails: () => LINK_KINDS.some((kind) => fields[kind].error.fails()),
        refused: () => LINK_KINDS.find((kind) => fields[kind].input.hasAttribute('aria-invalid')),
        check(focus = true) {
            const first = LINK_KINDS.find((kind) => fields[kind].error.fails());
            if (first && focus) fields[first].input.focus();
            for (const kind of LINK_KINDS) fields[kind].error.check();
            return first === undefined;
        },
        refuse: (kind, why) => fields[kind].error.refuse(why),
        fill(links) {
            for (const kind of LINK_KINDS) {
                const value = links?.[kind];
                fields[kind].input.value = value === undefined ? '' : LINKS[kind].shown(value);
                fields[kind].error.clear();
            }
        },
        focus(kind = LINK_KINDS[0]) {
            if (kind) fields[kind].input.focus();
        }
    };
}
