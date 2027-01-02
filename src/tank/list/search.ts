// Finding a fish by its maker's LinkedIn or GitHub link (docs/adr/0043-search-by-link.md), at the top of the list of
// fish (list.ts): a field, the line that says what came of a search, and the fish found, a button each, as the list's
// rows show them. The fish chosen comes into the tank (attention.ts). Built with textContent.
import type { Fish } from '../../../shared/fish.ts';
import { LINK_INPUT_MAX } from '../../../shared/links.ts';
import { readSearch } from '../../../shared/search.ts';
import type { Search } from '../../../shared/search.ts';
import type { Lang } from '../../core/lang.ts';
import { WORDS } from '../../i18n/dictionaries.ts';
import { stranger } from '../world/school/cast.ts';
import type { Member } from '../world/school/cast.ts';
import type { Found } from '../client/client.ts';
import { rowPieces } from '../card/facts.ts';
import { partsIn } from '../../ui/parts.ts';
import { searchFoundText, spokenText } from '../words.ts';

/** The search's parts in the list's pane (index.html), or undefined when one is missing: the pane, its form, its
 * field, its line, the place for the fish found. */
export function searchParts(pane: HTMLElement) {
    const found = partsIn(pane, {
        form: ['.fish-search', HTMLFormElement],
        field: ['.fish-search-field', HTMLInputElement],
        said: ['.fish-search-said', HTMLElement],
        rows: ['.fish-search-rows', HTMLElement]
    });
    return found && { pane, ...found };
}

type SearchParts = NonNullable<ReturnType<typeof searchParts>>;

/** What the search asks of the list. */
export interface SearchHandlers {
    /** The swimming fish with this link (client.ts: searchLink). */
    find(search: Search): Promise<Found>;
    /** The fish swimming now: a fish found among them shows its marks. */
    cast(): readonly Member[];
    /** Whether the visitor reported this fish on this visit: a fish found that swims no more shows that mark. */
    reported(id: string): boolean;
    /** Brings this fish into the tank, for the visitor to see. */
    bring(fish: Fish): void;
}

export interface SearchField {
    /** As it was before any search: the list closed. An answer on its way is moot. */
    reset(): void;
}

export function createSearch(parts: SearchParts, lang: Lang, to: SearchHandlers): SearchField {
    const { pane, form, field, said, rows } = parts;
    const words = WORDS[lang].tank;
    // Each search's turn: an answer to an older one, or to one the list closed on, is moot
    let turn = 0;
    field.maxLength = LINK_INPUT_MAX;

    // A fish found: as its row in the list, the marks of a swimming one with it. Not swimming, it is nobody's here,
    // reported if the visitor reported it before a swap took it out
    const row = (fish: Fish, now: number) => {
        const member = to.cast().find((swimming) => swimming.fish.id === fish.id) ?? {
            ...stranger(fish, Math.random),
            reported: to.reported(fish.id)
        };
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'fish-row fish-found';
        button.setAttribute('aria-label', spokenText(member, now, lang));
        button.append(...rowPieces(member, now, lang));
        button.addEventListener('click', () => to.bring(member.fish));
        item.append(button);
        return item;
    };
    // The pane is marked while fish found show (data-found): they take the list's room (src/styles/tank/panes.css),
    // with no :has()
    const show = (found: readonly Fish[]) => {
        const now = Date.now();
        rows.replaceChildren(...found.map((fish) => row(fish, now)));
        rows.hidden = found.length === 0;
        pane.toggleAttribute('data-found', !rows.hidden);
    };
    const say = (text: string) => {
        said.textContent = text;
    };

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        turn += 1;
        const mine = turn;
        show([]);
        const search = readSearch(field.value);
        field.setAttribute('aria-invalid', String(!search));
        if (!search) return say(words.searchNotLink);
        say(words.searching);
        void to.find(search).then((found) => {
            if (mine !== turn) return;
            if (found === 'too-many') return say(words.searchTooMany);
            if (found === 'failed') return say(words.searchFailed);
            say(searchFoundText(found.length, lang));
            show(found);
        });
    });
    // A text typed again is not refused yet; the field emptied, the list comes back in place of the fish found
    field.addEventListener('input', () => {
        field.removeAttribute('aria-invalid');
        if (field.value !== '') return;
        turn += 1;
        say('');
        show([]);
    });

    return {
        reset() {
            turn += 1;
            form.reset();
            field.removeAttribute('aria-invalid');
            say('');
            show([]);
        }
    };
}
