// The maker's form (maker.ts; docs/design.md, "Making a fish"): its parts in the page, and the fields built into the
// pane, which start from a fish drawn at random. The name is checked with the server's rules (shared/name.ts) once the
// field is left or the fish sent; the parts are native radio groups, a shape read by its name in words; a hue per part
// is a slider read as a colour's name, or the theme's ink. Built with textContent, styled through the CSSOM.
import { BODIES, COLOURED, EYES, HUE_MAX, SHAPED, SHAPES, SIZES, TAILS } from '../../shared/fish.ts';
import type { ColouredPart, FishParts, ShapedPart } from '../../shared/fish.ts';
import { NAME_INPUT_MAX, NAME_MAX, checkName, nameLength, normalName } from '../../shared/name.ts';
import type { Lang } from '../core/lang.ts';
import { DICTIONARIES } from '../i18n/dictionaries.ts';
import { paint } from './render.ts';
import { drawOne, drawUpTo } from './sim.ts';
import { drawnText, hueText, nameCountText, nameErrorText } from './words.ts';

/** The way the preview's fish faces: the way it swims off once let go (maker.ts). */
export const PREVIEW_FACING = 'right';
/** How many runs the hue slider's track is painted in: a stop every 30 degrees today. */
const TRACK_RUNS = 12;

/** The hue slider's track (tank.css, `--track`): every hue from 0 to `HUE_MAX` and round to 0 again, at the theme's
 * lightness and chroma, in explicit stops (a gradient interpolates hues in oklch only from Firefox 127). */
export const HUE_TRACK = `linear-gradient(to right, ${Array.from(
    { length: TRACK_RUNS + 1 },
    (_, run) => `oklch(var(--fish-l) var(--fish-c) ${(run * (HUE_MAX + 1)) / TRACK_RUNS}deg)`
).join(', ')})`;

/** A fish's parts with a hue for each part that takes a colour: never the theme's ink. */
type DrawnParts = Omit<FishParts, 'colours'> & { colours: Record<ColouredPart, number> };

/** A fish to start from: every shape, then every hue, drawn at random in the order of the lists (shared/fish.ts). */
export function randomParts(random: () => number): DrawnParts {
    const shapes = Object.fromEntries(SHAPED.map((part) => [part, drawOne<unknown>(random, SHAPES[part])]));
    const colours = Object.fromEntries(COLOURED.map((part) => [part, drawUpTo(random, HUE_MAX)]));
    return { ...shapes, colours } as DrawnParts;
}

/** The maker's parts in the page (index.html): the button beside the count, and in the pane the preview, the button
 * that draws again and the line, heard only, that says the fish it drew, the fields built here, the honeypot, the line
 * that says what stopped a fish, and its two buttons. */
export interface MakerParts {
    button: HTMLButtonElement;
    pane: HTMLFormElement;
    preview: HTMLElement;
    previewName: HTMLElement;
    surprise: HTMLButtonElement;
    surpriseSaid: HTMLElement;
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
    const surpriseSaid = pane?.querySelector<HTMLElement>('.maker-surprise-said');
    const fields = pane?.querySelector<HTMLElement>('.maker-fields');
    const trap = pane?.querySelector<HTMLInputElement>('.maker-trap input');
    const said = pane?.querySelector<HTMLElement>('.maker-said');
    const send = pane?.querySelector<HTMLButtonElement>('.maker-send');
    const cancel = pane?.querySelector<HTMLButtonElement>('.maker-cancel');
    if (
        !button ||
        !pane ||
        !preview ||
        !previewName ||
        !surprise ||
        !surpriseSaid ||
        !fields ||
        !trap ||
        !said ||
        !send ||
        !cancel
    )
        return undefined;
    return { button, pane, preview, previewName, surprise, surpriseSaid, fields, trap, said, send, cancel };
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
 * characters, read by its name in words instead; a size's word, read as it shows. `pick` takes the value chosen. */
function choices<T extends string | number>(
    group: string,
    options: readonly { value: T; face: string; spoken?: string }[],
    pick: (value: T) => void
): { row: HTMLElement; inputs: HTMLInputElement[] } {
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

/** The name's row in the pane: the field, its count and its error, and the pane's checks of the name. */
type NameField = Pick<MakerFields, 'check' | 'refuse'> & { row: HTMLElement; input: HTMLInputElement };

/** The name, shown in the preview as the server will keep it, and counted. Its error shows once the field is left with
 * words in it or the fish sent, then follows the typing. The error is a polite live region, written only when it
 * changes: Enter in the field leaves the focus there, so its description is not read again. */
function nameField(previewName: HTMLElement, lang: Lang): NameField {
    const words = DICTIONARIES[lang].maker;
    const input = document.createElement('input');
    const count = document.createElement('span');
    const error = document.createElement('p');
    let checking = false;
    const showError = (message: string) => {
        if (error.textContent !== message) error.textContent = message;
        if (message) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
    };
    const check = (result = checkName(input.value)) => {
        checking = true;
        showError(result.ok ? '' : nameErrorText(result.error, lang));
        return result.ok ? result.name : undefined;
    };
    const showName = () => {
        const name = normalName(input.value);
        const length = nameLength(name);
        count.textContent = nameCountText(length, lang);
        count.classList.toggle('maker-count-over', length > NAME_MAX);
        previewName.textContent = name;
    };

    const row = document.createElement('div');
    row.className = 'maker-name-row';
    const label = document.createElement('label');
    input.type = 'text';
    input.id = 'maker-name';
    input.name = 'fish-name';
    input.className = 'maker-name-field';
    input.maxLength = NAME_INPUT_MAX;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-describedby', 'maker-count maker-error');
    label.htmlFor = input.id;
    label.textContent = words.name;
    count.id = 'maker-count';
    count.className = 'maker-count';
    error.id = 'maker-error';
    error.className = 'maker-error';
    error.setAttribute('aria-live', 'polite');
    row.append(label, count, input, error);
    input.addEventListener('input', () => {
        showName();
        if (checking) check();
    });
    input.addEventListener('blur', () => {
        if (input.value.trim()) check();
    });
    showName();

    // A screen reader hears an error once: written after the field takes the focus, it comes from the live region
    // only, not again in the field's description
    return {
        row,
        input,
        check: () => {
            const result = checkName(input.value);
            if (!result.ok) input.focus();
            return check(result);
        },
        refuse: (why) => {
            checking = true;
            showError(why);
        }
    };
}

/** The pane's fields and the fish they make. */
export interface MakerFields {
    /** The fish as chosen, and the name as typed: the server reads it again. */
    chosen(): FishParts & { name: string };
    /** The name the server will keep, or undefined when the rules refuse it: the field takes the focus, then the error
     * is said under it. */
    check(): string | undefined;
    /** The server refused the name: why, said under the field. */
    refuse(why: string): void;
    /** Another fish drawn at random, its name kept, and said to screen readers. */
    surprise(): void;
    /** The focus in the name. */
    focus(): void;
}

/** Builds the fields into the pane (name, a group per part, the size) and keeps the preview to what they choose. */
export function makerFields(parts: MakerParts, lang: Lang): MakerFields {
    const { preview, previewName, fields } = parts;
    const words = DICTIONARIES[lang].maker;
    // The fish as chosen: its shapes, each part's hue, and the parts in the theme's ink instead
    let drawn = randomParts(Math.random);
    const inks: Record<ColouredPart, boolean> = { tail: false, body: false, eye: false };
    const colourOf = (part: ColouredPart) => (inks[part] ? 'ink' : drawn.colours[part]);
    const current = (): FishParts => ({
        ...drawn,
        colours: { tail: colourOf('tail'), body: colourOf('body'), eye: colourOf('eye') }
    });

    // Each control, to set it to the fish chosen
    const radios: { part: ShapedPart; inputs: HTMLInputElement[] }[] = [];
    const sliders: { part: ColouredPart; range: HTMLInputElement; ink: HTMLInputElement }[] = [];
    const draw = () => paint(preview, current(), PREVIEW_FACING);
    const showHue = (part: ColouredPart, range: HTMLInputElement) => {
        range.setAttribute('aria-valuetext', hueText(drawn.colours[part], part, lang));
        range.style.setProperty('--hue', String(drawn.colours[part]));
    };
    const sync = () => {
        for (const { part, inputs } of radios)
            for (const input of inputs) input.checked = input.value === String(drawn[part]);
        for (const { part, range, ink } of sliders) {
            range.value = String(drawn.colours[part]);
            range.disabled = inks[part];
            ink.checked = inks[part];
            showHue(part, range);
        }
        draw();
    };

    // A part's shapes, its colour and its ink, in one group; `choose` takes the shape picked
    const partGroup = <T extends string>(
        part: ColouredPart,
        legend: string,
        list: readonly T[],
        names: Record<T, string>,
        choose: (shape: T) => void
    ) => {
        const { row, inputs } = choices(
            `maker-${part}`,
            list.map((shape) => ({ value: shape, face: shape, spoken: names[shape] })),
            (shape) => {
                choose(shape);
                draw();
            }
        );
        radios.push({ part, inputs });
        const colour = document.createElement('div');
        colour.className = 'maker-colour';
        const label = document.createElement('label');
        const range = document.createElement('input');
        range.type = 'range';
        range.id = `maker-${part}-hue`;
        range.className = 'maker-hue';
        range.min = '0';
        range.max = `${HUE_MAX}`;
        range.step = '1';
        range.style.setProperty('--track', HUE_TRACK);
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
            drawn = { ...drawn, colours: { ...drawn.colours, [part]: Number(range.value) } };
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

    const name = nameField(previewName, lang);
    const sizes = choices(
        'maker-size',
        SIZES.map((size) => ({ value: size, face: words.sizes[size] })),
        (size) => {
            drawn = { ...drawn, size };
            draw();
        }
    );
    radios.push({ part: 'size', inputs: sizes.inputs });
    // A group per part, each with its own words: a part missing here fails the typecheck
    const groups: Record<ShapedPart, HTMLFieldSetElement> = {
        tail: partGroup('tail', words.tail, TAILS, words.tails, (tail) => (drawn = { ...drawn, tail })),
        body: partGroup('body', words.body, BODIES, words.bodies, (body) => (drawn = { ...drawn, body })),
        eye: partGroup('eye', words.eye, EYES, words.eyes, (eye) => (drawn = { ...drawn, eye })),
        size: fieldset(words.size, sizes.row)
    };
    fields.replaceChildren(name.row, ...SHAPED.map((part) => groups[part]));
    // Enter sends only from the name: on a shape, a hue or a box, the browser would send the fish half chosen
    fields.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target !== name.input)
            event.preventDefault();
    });
    sync();

    return {
        chosen: () => ({ ...current(), name: name.input.value }),
        check: () => name.check(),
        refuse: (why) => name.refuse(why),
        surprise() {
            drawn = randomParts(Math.random);
            for (const part of COLOURED) inks[part] = false;
            sync();
            parts.surpriseSaid.textContent = drawnText(current(), lang);
        },
        focus: () => name.input.focus()
    };
}
