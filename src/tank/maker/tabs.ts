// Tabs over a pane's fields (the maker's: maker-fields.ts), as the ARIA pattern has them: tabs that take one Tab stop,
// the arrows, Home and End moving between them and showing each at once; a panel per tab, the others hidden. The tabs
// are the caller's own buttons, drawn as it likes (the maker's are the fish's parts, and an icon), in a tab list of its
// own.

/** The keys pressed: one, and whether a modifier was held. */
type Press = Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey'>;

/** The tab the keyboard moves to from the one at `at` among `count`: the arrows go round, Home and End to either end;
 * undefined for any other key, or with a modifier held (Alt with an arrow goes through the browser's history). */
export function tabAfter({ key, altKey, ctrlKey, metaKey }: Press, at: number, count: number): number | undefined {
    if (altKey || ctrlKey || metaKey) return undefined;
    if (key === 'ArrowRight') return (at + 1) % count;
    if (key === 'ArrowLeft') return (at - 1 + count) % count;
    if (key === 'Home') return 0;
    if (key === 'End') return count - 1;
    return undefined;
}

export interface Tabs<Id extends string> {
    /** The tab shown now. */
    shown(): Id;
    /** Shows this tab's panel and hides the others; the focus stays where it is. */
    show(id: Id): void;
}

/** A tab: its id, its button, and the panel it shows. */
interface TabPanel<Id extends string> {
    id: Id;
    tab: HTMLButtonElement;
    panel: HTMLElement;
}

/** These buttons as tabs, in order, each showing its panel, the first shown; `prefix` makes their ids. The tab list
 * that holds them, or owns them (aria-owns), is the caller's. `changed` runs each time another tab shows. */
export function createTabs<Id extends string>(
    prefix: string,
    panels: readonly [TabPanel<Id>, ...TabPanel<Id>[]],
    changed?: (id: Id) => void
): Tabs<Id> {
    for (const { id, tab, panel } of panels) {
        tab.id = `${prefix}-tab-${id}`;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', panel.id);
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
    }
    let shown = panels[0].id;
    const show = (id: Id) => {
        const moved = id !== shown;
        for (const each of panels) {
            const on = each.id === id;
            each.tab.setAttribute('aria-selected', String(on));
            // One Tab stop: the tab shown; the arrows reach the others
            each.tab.tabIndex = on ? 0 : -1;
            each.panel.hidden = !on;
        }
        shown = id;
        if (moved) changed?.(id);
    };
    for (const [at, { id, tab }] of panels.entries()) {
        tab.addEventListener('click', () => show(id));
        tab.addEventListener('keydown', (event) => {
            const to = tabAfter(event, at, panels.length);
            const next = to === undefined ? undefined : panels[to];
            if (!next) return;
            event.preventDefault();
            show(next.id);
            next.tab.focus();
        });
    }
    show(shown);

    return { shown: () => shown, show };
}
