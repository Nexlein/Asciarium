// A typed field's error, as the maker's name (maker-fields.ts) and the links' fields (link-fields.ts) say it: under the
// field, once it is left with words in it or its form is sent, then following the typing. The error is a polite live
// region, written only when it changes, so a field that keeps the focus (Enter) is not read again; the field is
// marked invalid while it shows. Built with textContent.

export interface FieldError {
    /** The error's line, for the field's row: its id is the field's description. */
    line: HTMLElement;
    /** Whether the rules refuse the field's words now: nothing is said. */
    fails(): boolean;
    /** Checks the field now, and as it is typed from now on. True when the rules take it. */
    check(): boolean;
    /** Says this, and follows the typing from now on: the server refused what the rules took. */
    refuse(why: string): void;
    /** Says nothing, and waits again for the field to be left. */
    clear(): void;
}

/** The typed fields, each with whether it would say an error, left now. */
const wouldSay = new WeakMap<Element, () => boolean>();

/** A press on a button or a link of `foot`, under the fields, leaves the focus in a field whose words are refused:
 * left, it would say so at once, which moves the foot down from under the press, and the click would fall beside the
 * button. What the button does checks the fields itself, or closes them. */
export function keepPress(foot: HTMLElement): void {
    foot.addEventListener('mousedown', (event) => {
        const pressed = event.target instanceof Element && event.target.closest('button, a');
        if (pressed && document.activeElement && wouldSay.get(document.activeElement)?.()) event.preventDefault();
    });
}

/** The error of `input`, with this id: `why` says what is wrong with its words, or "" when nothing is. */
export function fieldError(input: HTMLInputElement, id: string, why: () => string): FieldError {
    const line = document.createElement('p');
    line.id = id;
    line.setAttribute('aria-live', 'polite');
    let checking = false;
    const show = (message: string) => {
        if (line.textContent !== message) line.textContent = message;
        if (message) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
    };
    const check = () => {
        checking = true;
        const message = why();
        show(message);
        return message === '';
    };
    input.addEventListener('input', () => {
        if (checking) check();
    });
    input.addEventListener('blur', () => {
        if (input.value.trim()) check();
    });
    wouldSay.set(input, () => input.value.trim() !== '' && why() !== '');
    return {
        line,
        fails: () => why() !== '',
        check,
        refuse(message) {
            checking = true;
            show(message);
        },
        clear() {
            checking = false;
            show('');
        }
    };
}
