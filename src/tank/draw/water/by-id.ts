// What comes and goes in the tank, drawn into the page by id: bubbles and crumbs (bubbles-and-crumbs.ts), the weather
// at the surface (surface-view.ts).

/** Draws things that come and go into `layer`, by id: an element for each new one (`make`), brought up to date and
 * moved to its place each frame (`update`), gone with its thing. */
export function keyedDrawer<Thing extends { id: number }, Shown extends { element: HTMLElement }>(
    layer: HTMLElement,
    make: (thing: Thing) => Shown,
    update: (drawn: Shown, thing: Thing) => void
): (things: readonly Thing[]) => void {
    const shown = new Map<number, Shown>();
    return (things) => {
        const live = new Set<number>();
        for (const thing of things) {
            live.add(thing.id);
            let drawn = shown.get(thing.id);
            if (!drawn) {
                drawn = make(thing);
                layer.append(drawn.element);
                shown.set(thing.id, drawn);
            }
            update(drawn, thing);
        }
        for (const [id, { element }] of shown) {
            if (live.has(id)) continue;
            element.remove();
            shown.delete(id);
        }
    };
}
