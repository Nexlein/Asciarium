// The name's field in the maker's form (maker-fields.ts), under the fish, checked with the server's rules
// (shared/name.ts). Built with textContent.
import { NAME_INPUT_MAX, NAME_MAX, checkName, nameLength, normalName } from '../../../shared/name.ts';
import type { Lang } from '../../core/lang.ts';
import { WORDS } from '../../i18n/dictionaries.ts';
import { fieldError } from '../panes/field-error.ts';
import { showIcon } from '../panes/pill.ts';
import { PENCIL } from '../pixel-art/icons.ts';
import { nameCountText, nameErrorText } from '../words.ts';

/** The name's place under the fish: the field, its count and its error, and the pane's checks of the name. */
interface NameField {
    input: HTMLInputElement;
    /** Whether the name is refused, by the rules or by the server before: nothing is said. */
    fails(): boolean;
    /** Whether the name may go: refused, its field takes the focus, then the error is said under it. */
    check(): boolean;
    /** The server refused the name: why, said under the field. */
    refuse(why: string): void;
}

/** The name, typed under the fish as it shows under the swimming one, a pencil beside it, and counted. Its error
 * shows once the field is left with words in it or the fish sent, then follows the typing. The error is a polite live
 * region, written only when it changes: Enter in the field leaves the focus there, so its description is not read
 * again. */
export function nameField(naming: HTMLElement, lang: Lang): NameField {
    const words = WORDS[lang].maker;
    const input = document.createElement('input');
    const count = document.createElement('span');
    const error = fieldError(input, 'maker-error', () => {
        const result = checkName(input.value);
        return result.ok ? '' : nameErrorText(result.error, lang);
    });
    const countName = () => {
        const length = nameLength(normalName(input.value));
        count.textContent = nameCountText(length, lang);
        count.classList.toggle('maker-count-over', length > NAME_MAX);
    };

    // The field and its pencil in one label: either takes the focus to the field
    const line = document.createElement('label');
    line.className = 'maker-name-line';
    input.type = 'text';
    input.id = 'maker-name';
    input.name = 'fish-name';
    input.className = 'maker-name-field';
    input.placeholder = words.prompt;
    input.maxLength = NAME_INPUT_MAX;
    input.autocomplete = 'off';
    input.spellcheck = false;
    // Its name, for screen readers: the label's words would give it the count too, read again in the description
    input.setAttribute('aria-label', words.name);
    input.setAttribute('aria-describedby', 'maker-count maker-error');
    const pencil = document.createElement('span');
    pencil.className = 'maker-pencil';
    showIcon(pencil, PENCIL);
    count.id = 'maker-count';
    count.className = 'maker-count';
    line.append(input, pencil, count);
    error.line.className = 'maker-error';
    naming.replaceChildren(line, error.line);
    input.addEventListener('input', countName);
    countName();

    // A screen reader hears an error once: written after the field takes the focus, it comes from the live region
    // only, not again in the field's description
    return {
        input,
        fails: () => error.fails(),
        check: () => {
            if (error.fails()) input.focus();
            return error.check();
        },
        refuse: (why) => error.refuse(why)
    };
}
