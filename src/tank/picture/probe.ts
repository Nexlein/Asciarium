// The page's colours and font as the browser works them out, for a canvas to take: read on an element out of sight.

/** What reads the page. */
export interface Probe {
    /** The element a colour is read on, in the classes and the properties it takes. */
    probe: HTMLElement;
    /** The mono font's family, as the page names it. */
    mono: string;
    /** A colour of the page, as CSS writes it: a token, a mix. */
    read: (css: string) => string;
    /** As much of a colour as this share, in percent, mixed with another. */
    mixed: (colour: string, share?: number, other?: string) => string;
}

/** Hands `use` what reads the page, and takes its element out after. Forced colours would turn every colour into the
 * system's: the element keeps the theme's. */
export function withProbe<T>(use: (probe: Probe) => T): T {
    const probe = document.createElement('span');
    probe.hidden = true;
    probe.style.setProperty('forced-color-adjust', 'none');
    probe.style.fontFamily = 'var(--font-mono)';
    document.body.append(probe);
    const read = (css: string) => {
        probe.style.color = css;
        return getComputedStyle(probe).color;
    };
    try {
        return use({
            probe,
            mono: getComputedStyle(probe).fontFamily,
            read,
            mixed: (colour, share = 100, other = 'transparent') =>
                read(`color-mix(in oklab, ${colour} ${share}%, ${other})`)
        });
    } finally {
        probe.remove();
    }
}
