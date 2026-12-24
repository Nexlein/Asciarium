// The page's font, waited for, though not for ever (docs/adr/0072-the-page-waits-for-nothing-for-ever.md): on a weak
// network one file may hang until the browser gives up, a minute or more.

/** How long after the page starts the tank swims without its font, and a picture is drawn without it, in milliseconds.
 * The fallback's characters show until then too, and the tank is laid out again once the font comes (loop.ts). */
export const FONT_WAIT = 5_000;

/** Done after this many milliseconds. */
export const wait = (milliseconds: number): Promise<void> =>
    new Promise((done) => {
        setTimeout(done, milliseconds);
    });

/** This font's faces for these characters, once in, or once `overdue` is done. Never rejects: a face that cannot come
 * leaves its fallback. */
export const fontIn = (font: string, characters: string, overdue: Promise<void> = wait(FONT_WAIT)): Promise<unknown> =>
    Promise.race([document.fonts.load(font, characters).catch(() => []), overdue]);

/** Once the page is styled: loaded, or, from `overdue` on, as soon as its stylesheets are in, a file of it still on its
 * way. */
export const styledBy = (overdue: Promise<void>): Promise<void> =>
    new Promise((done) => {
        if (document.readyState === 'complete') done();
        else window.addEventListener('load', () => done(), { once: true });
        void overdue.then(() => {
            const sheets = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
            const check = () => {
                if (sheets.every(({ sheet }) => sheet)) done();
            };
            for (const link of sheets) link.addEventListener('load', check);
            check();
        });
    });
