// A typed field's error, as the maker's name (maker-fields.ts) and the links' fields (link-fields.ts) say it: under
// the field, once it is left with words in it (sayAfterPress) or its form is sent, then following the typing. The
// error is a polite live region, written only when it changes, so a field that keeps the focus (Enter) is not read
// again; the field is marked invalid while it shows. Built with textContent.

export interface FieldError {
    /** The error's line, for the field's row: its id is the field's description. */
    line: HTMLElement;
    /** Whether the field's words are refused now, by the rules or by the server before: nothing is said. */
    fails(): boolean;
    /** Checks the field as its form is sent, and as it is typed from now on. True when its words may go. */
    check(): boolean;
    /** Says this, and follows the typing from now on: the server refused the words last sent, which the rules took.
     * They are refused here too, until others are, whatever the field holds meanwhile. */
    refuse(why: string): void;
    /** Says nothing, and waits again for the field to be left. */
    clear(): void;
}

/** Over once the press under way in a form is, its click done; at once when there is none. */
let press = Promise.resolve();

/** A field left by a press in `pane` waits for the click to say its error: said as the press lands, it would move what
 * is under it, and the click would miss. */
export function sayAfterPress(pane: HTMLElement): void {
    let over: (() => void) | undefined;
    pane.addEventListener('mousedown', () => {
        if (!over) press = new Promise((done) => (over = done));
    });
    // The click comes in the same task as the button let up; a menu opened or a link dragged away may send neither
    const end = () => {
        if (over) setTimeout(over);
        over = undefined;
    };
    for (const type of ['mouseup', 'contextmenu', 'dragend']) window.addEventListener(type, end);
}

/** The error of `input`, with this id: `why` says what is wrong with its words, or "" when nothing is. */
export function fieldError(input: HTMLInputElement, id: string, why: () => string): FieldError {
    const line = document.createElement('p');
    line.id = id;
    line.setAttribute('aria-live', 'polite');
    let checking = false;
    let sent = '';
    let refused: { words: string; why: string } | undefined;
    const reason = () => (input.value === refused?.words ? refused.why : why());
    const show = (message: string) => {
        if (line.textContent !== message) line.textContent = message;
        if (message) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
    };
    const check = () => {
        checking = true;
        const message = reason();
        show(message);
        return message === '';
    };
    input.addEventListener('input', () => {
        if (checking) check();
    });
    input.addEventListener('blur', () => {
        void press.then(() => {
            if (checking || input.value.trim()) check();
        });
    });
    return {
        line,
        fails: () => reason() !== '',
        check() {
            sent = input.value;
            return check();
        },
        refuse(message) {
            refused = { words: sent, why: message };
            checking = true;
            show(message);
        },
        clear() {
            refused = undefined;
            checking = false;
            show('');
        }
    };
}
