// A group of choices in the maker's form (maker-fields.ts), as native radios: a part's shapes, its colours, the body's
// sizes. Built with textContent.

/** A fieldset with its legend, heard only: its choices show what they are, or a line of its own says it. */
export function fieldset(legend: string, ...children: HTMLElement[]): HTMLFieldSetElement {
    const set = document.createElement('fieldset');
    set.className = 'maker-group';
    const title = document.createElement('legend');
    title.textContent = legend;
    title.className = 'visually-hidden';
    set.append(title, ...children);
    return set;
}

/** A choice: its value, the face it shows, and its words for screen readers when the face is a picture. */
interface Choice<T> {
    value: T;
    face: string;
    spoken?: string;
}

/** What a row of choices does: `pick` takes the value chosen; `peek` the one a mouse is over, to show it on the fish
 * for a while, undefined when it leaves; `dress` dresses each face. */
interface ChoiceHandlers<T> {
    pick: (value: T) => void;
    peek: (value: T | undefined) => void;
    dress?: (face: HTMLElement, value: T) => void;
}

/** A row of radios, each a native input kept for the keyboard and screen readers, and its face beside it; and a
 * function that checks the one of this value. */
export function choices<T extends string | number>(
    group: string,
    options: readonly Choice<T>[],
    { pick, peek, dress }: ChoiceHandlers<T>
): { row: HTMLElement; check(value: T): void } {
    const row = document.createElement('div');
    row.className = 'maker-choices';
    const inputs = options.map(({ value, face, spoken }) => {
        const label = document.createElement('label');
        label.className = 'maker-choice';
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = group;
        input.value = String(value);
        input.className = 'visually-hidden';
        input.addEventListener('change', () => pick(value));
        const shown = document.createElement('span');
        shown.className = 'maker-face';
        shown.textContent = face;
        dress?.(shown, value);
        label.append(input, shown);
        if (spoken !== undefined) {
            shown.setAttribute('aria-hidden', 'true');
            const words = document.createElement('span');
            words.className = 'visually-hidden';
            words.textContent = spoken;
            label.append(words);
        }
        // A mouse over a face shows it on the fish; a touch picks at once
        label.addEventListener('pointerenter', (event) => {
            if (event.pointerType === 'mouse') peek(value);
        });
        label.addEventListener('pointerleave', (event) => {
            if (event.pointerType === 'mouse') peek(undefined);
        });
        row.append(label);
        return input;
    });
    return {
        row,
        check(value) {
            for (const input of inputs) input.checked = input.value === String(value);
        }
    };
}
