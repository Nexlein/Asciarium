// Making the visitor's fish (docs/design.md, "Making a fish"; docs/adr/0022-make-a-fish-in-the-page.md): a pane of
// glass under the words, in the list's place (pane.ts), opened by the button beside the count while this browser has
// no fish. It starts from a fish drawn at random. The name is checked with the server's rules (shared/name.ts) once
// the field is left or the fish sent; the parts are native radio groups, a shape read by its name in words; a hue per
// part is a slider read as a colour's name, or the theme's ink. The fish goes with a form token the page times
// (data.ts), and joins the tank (tank.ts). Built with textContent, styled through the CSSOM.
import { BODIES, EYES, SIZES, TAILS } from '../../shared/fish.ts';
import type { Fish, FishParts } from '../../shared/fish.ts';
import { NAME_INPUT_MAX, NAME_MAX, checkName, nameLength, normalName } from '../../shared/name.ts';
import type { Lang } from '../core/lang.ts';
import { DICTIONARIES } from '../i18n/dictionaries.ts';
import type { Box } from './card.ts';
import { createFishSender } from './data.ts';
import type { MakeOutcome } from './data.ts';
import { fitPane } from './pane.ts';
import { paint } from './render.ts';
import { hueText, makeFailedText, nameCountText, nameErrorText } from './words.ts';

/** One entry of a list, drawn at random. */
function drawOne<T>(list: readonly [T, ...T[]], random: () => number): T {
    return list[Math.floor(random() * list.length)] ?? list[0];
}

/** A fish to start from: every shape and hue drawn at random, no part in the theme's ink. */
export function randomParts(random: () => number): FishParts {
    const hue = () => Math.floor(random() * 360);
    return {
        tail: drawOne(TAILS, random),
        body: drawOne(BODIES, random),
        eye: drawOne(EYES, random),
        size: drawOne(SIZES, random),
        colours: { tail: hue(), body: hue(), eye: hue() }
    };
}

/** The parts that take a colour, in the order the pane shows them. */
const COLOURED = ['tail', 'body', 'eye'] as const;
type Coloured = (typeof COLOURED)[number];

/** The maker's parts in the page (index.html): the button beside the count, and in the pane the preview, the button
 * that draws again, the fields built here, the honeypot, the line that says what stopped a fish, and its two
 * buttons. */
export interface MakerParts {
    button: HTMLButtonElement;
    pane: HTMLFormElement;
    preview: HTMLElement;
    previewName: HTMLElement;
    surprise: HTMLButtonElement;
    fields: HTMLElement;
    trap: HTMLInputElement;
    said: HTMLElement;
    send: HTMLButtonElement;
    cancel: HTMLButtonElement;
}

/** The maker's parts under the words, or undefined when one is missing. */
export function makerParts(words: HTMLElement): MakerParts | undefined {
    const button = words.querySelector<HTMLButtonElement>('.intro-make');
    const pane = words.querySelector<HTMLFormElement>('.fish-maker');
    const preview = pane?.querySelector<HTMLElement>('.maker-fish');
    const previewName = pane?.querySelector<HTMLElement>('.maker-name');
    const surprise = pane?.querySelector<HTMLButtonElement>('.maker-surprise');
    const fields = pane?.querySelector<HTMLElement>('.maker-fields');
    const trap = pane?.querySelector<HTMLInputElement>('.maker-trap input');
    const said = pane?.querySelector<HTMLElement>('.maker-said');
    const send = pane?.querySelector<HTMLButtonElement>('.maker-send');
    const cancel = pane?.querySelector<HTMLButtonElement>('.maker-cancel');
    if (!button || !pane || !preview || !previewName || !surprise || !fields || !trap || !said || !send || !cancel)
        return undefined;
    return { button, pane, preview, previewName, surprise, fields, trap, said, send, cancel };
}

/** What the maker asks of the page. */
interface MakerHandlers {
    /** The maker opens: any other pane under the words closes (pane.ts). */
    opens(): void;
    /** The new fish swims: the tank takes it, ends the maker, says so, and takes the focus. */
    made(fish: Fish): void;
    /** This browser has a fish already, made in another tab: the tank asks where it stands, takes it and ends the
     * maker. False when it cannot tell. */
    found(): Promise<boolean>;
    /** This browser's fish was removed by the owner: no new one; the tank ends the maker and says so. */
    removed(): void;
}

export interface FishMaker {
    /** While it is open, the box in the tank of the words and the pane under them, as last measured: a fish's card
     * keeps clear of it. */
    area(): Box | undefined;
    /** Measures that box again: when the tank is laid out. */
    measure(): void;
    /** The fish are in, and this browser has none: the button shows. */
    enable(): void;
    /** This browser has a fish now: the button goes for good, and the pane with it, the focus left to the tank. */
    end(): void;
    /** Closes it, the focus left where it is: another pane opens. */
    close(): void;
}

/** A fieldset with its legend. */
function fieldset(legend: string, ...children: HTMLElement[]): HTMLFieldSetElement {
    const set = document.createElement('fieldset');
    set.className = 'maker-part';
    const title = document.createElement('legend');
    title.textContent = legend;
    set.append(title, ...children);
    return set;
}

/** A row of radios, each a native input kept for the keyboard and screen readers, and its face beside it: a shape's
 * characters, read by its name in words instead; a size's word, read as it shows. */
function choices(
    group: string,
    options: readonly { value: string; face: string; spoken?: string }[]
): { row: HTMLElement; inputs: HTMLInputElement[] } {
    const row = document.createElement('div');
    row.className = 'maker-choices';
    const inputs = options.map(({ value, face, spoken }) => {
        const label = document.createElement('label');
        label.className = 'maker-choice';
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = group;
        input.value = value;
        input.className = 'visually-hidden';
        const shown = document.createElement('span');
        shown.className = spoken === undefined ? 'maker-face' : 'maker-face maker-glyph';
        shown.textContent = face;
        label.append(input, shown);
        if (spoken !== undefined) {
            shown.setAttribute('aria-hidden', 'true');
            const words = document.createElement('span');
            words.className = 'visually-hidden';
            words.textContent = spoken;
            label.append(words);
        }
        row.append(label);
        return input;
    });
    return { row, inputs };
}

export function createMaker(parts: MakerParts, lang: Lang, to: MakerHandlers): FishMaker {
    const { button, pane, preview, previewName, surprise, fields, trap, said, send, cancel } = parts;
    const words = DICTIONARIES[lang].maker;
    const sender = createFishSender();
    // The fish as chosen: its shapes, each part's hue, and the parts in the theme's ink instead
    let shapes = randomParts(Math.random);
    const hues: Record<Coloured, number> = { tail: 0, body: 0, eye: 0 };
    const inks: Record<Coloured, boolean> = { tail: false, body: false, eye: false };
    const takeHues = (drawn: FishParts) => {
        for (const part of COLOURED) {
            const colour = drawn.colours[part];
            hues[part] = colour === 'ink' ? 0 : colour;
            inks[part] = false;
        }
    };
    takeHues(shapes);
    const colourOf = (part: Coloured) => (inks[part] ? 'ink' : hues[part]);
    const current = (): FishParts => ({
        ...shapes,
        colours: { tail: colourOf('tail'), body: colourOf('body'), eye: colourOf('eye') }
    });

    // The name: its count, and its error, shown once the field is left with words in it or the fish sent, then
    // following the typing
    const nameField = document.createElement('input');
    const count = document.createElement('span');
    const error = document.createElement('p');
    let checking = false;
    const showError = (message: string) => {
        error.textContent = message;
        if (message) nameField.setAttribute('aria-invalid', 'true');
        else nameField.removeAttribute('aria-invalid');
    };
    // The name the server will keep, or undefined, said, when the rules refuse it
    const check = () => {
        checking = true;
        const result = checkName(nameField.value);
        showError(result.ok ? '' : nameErrorText(result.error, lang));
        return result.ok ? result.name : undefined;
    };
    const showName = () => {
        const name = normalName(nameField.value);
        const length = nameLength(name);
        count.textContent = nameCountText(length, lang);
        count.classList.toggle('maker-count-over', length > NAME_MAX);
        previewName.textContent = name;
    };

    // Each control, to set it to the fish chosen
    const radios: { part: 'tail' | 'body' | 'eye' | 'size'; inputs: HTMLInputElement[] }[] = [];
    const sliders: { part: Coloured; range: HTMLInputElement; ink: HTMLInputElement }[] = [];
    const draw = () => paint(preview, current(), 'right');
    const showHue = (part: Coloured, range: HTMLInputElement) => {
        range.setAttribute('aria-valuetext', hueText(hues[part], lang));
        range.style.setProperty('--hue', String(hues[part]));
    };
    const sync = () => {
        for (const { part, inputs } of radios)
            for (const input of inputs) input.checked = input.value === String(shapes[part]);
        for (const { part, range, ink } of sliders) {
            range.value = String(hues[part]);
            range.disabled = inks[part];
            ink.checked = inks[part];
            showHue(part, range);
        }
        draw();
    };

    // A part's shapes, its colour and its ink, in one group; `choose` takes the shape picked
    const partGroup = <T extends string>(
        part: Coloured,
        legend: string,
        list: readonly T[],
        names: Record<T, string>,
        choose: (shape: T) => void
    ) => {
        const { row, inputs } = choices(
            `maker-${part}`,
            list.map((shape) => ({ value: shape, face: shape, spoken: names[shape] }))
        );
        radios.push({ part, inputs });
        inputs.forEach((input, at) =>
            input.addEventListener('change', () => {
                const shape = list[at];
                if (shape !== undefined) choose(shape);
                draw();
            })
        );
        const colour = document.createElement('div');
        colour.className = 'maker-colour';
        const label = document.createElement('label');
        const range = document.createElement('input');
        range.type = 'range';
        range.id = `maker-${part}-hue`;
        range.className = 'maker-hue';
        range.min = '0';
        range.max = '359';
        range.step = '1';
        label.htmlFor = range.id;
        label.textContent = words.colour;
        const inkLabel = document.createElement('label');
        inkLabel.className = 'maker-ink';
        const ink = document.createElement('input');
        ink.type = 'checkbox';
        inkLabel.append(ink, words.ink);
        colour.append(label, range, inkLabel);
        sliders.push({ part, range, ink });
        range.addEventListener('input', () => {
            hues[part] = Number(range.value);
            showHue(part, range);
            draw();
        });
        ink.addEventListener('change', () => {
            inks[part] = ink.checked;
            range.disabled = ink.checked;
            draw();
        });
        return fieldset(legend, row, colour);
    };

    const build = () => {
        const nameRow = document.createElement('div');
        nameRow.className = 'maker-name-row';
        const nameLabel = document.createElement('label');
        nameField.type = 'text';
        nameField.id = 'maker-name';
        nameField.name = 'fish-name';
        nameField.className = 'maker-name-field';
        nameField.maxLength = NAME_INPUT_MAX;
        nameField.autocomplete = 'off';
        nameField.spellcheck = false;
        nameField.setAttribute('aria-describedby', 'maker-count maker-error');
        nameLabel.htmlFor = nameField.id;
        nameLabel.textContent = words.name;
        count.id = 'maker-count';
        count.className = 'maker-count';
        error.id = 'maker-error';
        error.className = 'maker-error';
        nameRow.append(nameLabel, count, nameField, error);
        const sizes = choices(
            'maker-size',
            SIZES.map((size) => ({ value: String(size), face: words.sizes[size] }))
        );
        radios.push({ part: 'size', inputs: sizes.inputs });
        sizes.inputs.forEach((input, at) =>
            input.addEventListener('change', () => {
                const size = SIZES[at];
                if (size !== undefined) shapes = { ...shapes, size };
                draw();
            })
        );
        fields.replaceChildren(
            nameRow,
            partGroup('tail', words.tail, TAILS, words.tails, (tail) => (shapes = { ...shapes, tail })),
            partGroup('body', words.body, BODIES, words.bodies, (body) => (shapes = { ...shapes, body })),
            partGroup('eye', words.eye, EYES, words.eyes, (eye) => (shapes = { ...shapes, eye })),
            fieldset(words.size, sizes.row)
        );
        nameField.addEventListener('input', () => {
            showName();
            if (checking) check();
        });
        nameField.addEventListener('blur', () => {
            if (nameField.value.trim()) check();
        });
        showName();
        sync();
    };

    let area: Box | undefined;
    const measure = () => {
        area = fitPane(pane);
    };
    const open = () => {
        to.opens();
        if (!fields.firstChild) build();
        pane.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        sender.prepare();
        measure();
        nameField.focus();
    };
    const close = () => {
        pane.hidden = true;
        button.setAttribute('aria-expanded', 'false');
        area = undefined;
    };
    // Closed from inside: the focus goes back to the button that opened it
    const leave = () => {
        close();
        button.focus();
    };
    // What became of the fish sent: the tank takes it and ends the maker, or the maker says what stopped it, open
    // again if it was closed while the fish went. A refusal other than the name's spent the token: a new one comes
    // ahead, so the next try waits for nothing
    const afterSend = async (made: MakeOutcome) => {
        if (made.outcome === 'made') to.made(made.fish);
        else if (made.outcome === 'fish-removed') to.removed();
        else if (made.outcome !== 'has-fish' || !(await to.found())) {
            if (pane.hidden) open();
            if (made.outcome === 'bad-name') {
                checking = true;
                showError(nameErrorText(made.reason, lang));
                nameField.focus();
            } else {
                said.textContent = makeFailedText(made.outcome === 'has-fish' ? 'failed' : made.outcome, lang);
                sender.prepare();
            }
        }
    };
    // One at a time: the button keeps the focus while the fish goes (aria-disabled), and a second press does nothing
    let sending = false;
    pane.addEventListener('submit', (event) => {
        event.preventDefault();
        if (sending) return;
        const name = check();
        if (name === undefined) {
            nameField.focus();
            return;
        }
        sending = true;
        send.setAttribute('aria-disabled', 'true');
        said.textContent = '';
        void sender
            .send({ ...current(), name: nameField.value, website: trap.value })
            .then(afterSend)
            .finally(() => {
                sending = false;
                send.removeAttribute('aria-disabled');
            });
    });
    button.addEventListener('click', () => (pane.hidden ? open() : close()));
    cancel.addEventListener('click', leave);
    surprise.addEventListener('click', () => {
        shapes = randomParts(Math.random);
        takeHues(shapes);
        sync();
    });
    // Escape closes it, wherever the focus is; from inside, the focus goes back to its button. A card the mouse
    // brought takes it first (tank.ts), and a key that ends a composition (an accent, a kana) is the field's
    window.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || pane.hidden) return;
        event.preventDefault();
        if (pane.contains(document.activeElement)) leave();
        else close();
    });

    return {
        area: () => area,
        measure,
        enable() {
            button.hidden = false;
        },
        end() {
            close();
            button.hidden = true;
        },
        close() {
            if (!pane.hidden) close();
        }
    };
}
