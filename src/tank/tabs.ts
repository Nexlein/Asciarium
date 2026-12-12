// Tabs over a pane's fields (the maker's: maker-fields.ts), as the ARIA pattern has them: a tab list that takes one Tab
// stop, the arrows, Home and End moving between tabs and showing each at once; a panel per tab, the others hidden. A
// tab reads as every button, its words between brackets, `> <` while chosen (src/styles/tank.css). Built with
// textContent.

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
    /** The tab list, to put above the panels. */
    list: HTMLElement;
    /** The tab shown now. */
    shown(): Id;
    /** Shows this tab's panel and hides the others; the focus stays where it is. */
    show(id: Id): void;
    /** Writes this tab's words anew. */
    name(id: Id, words: string): void;
}

/** A tab: its id, its words, and the panel it shows. */
interface TabPanel<Id extends string> {
    id: Id;
    words: string;
    panel: HTMLElement;
}

/** Tabs named `label`, one per panel, in order, the first shown; `prefix` makes their ids. `changed` runs each time
 * another tab shows. */
export function createTabs<Id extends string>(
    prefix: string,
    label: string,
    panels: readonly [TabPanel<Id>, ...TabPanel<Id>[]],
    changed?: (id: Id) => void
): Tabs<Id> {
    const list = document.createElement('div');
    list.className = 'tabs';
    list.setAttribute('role', 'tablist');
    list.setAttribute('aria-label', label);
    const tabs = panels.map(({ id, words, panel }) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.id = `${prefix}-tab-${id}`;
        tab.className = 'pill tab';
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', panel.id);
        const open = document.createElement('span');
        const close = document.createElement('span');
        open.className = close.className = 'bracket';
        open.setAttribute('aria-hidden', 'true');
        close.setAttribute('aria-hidden', 'true');
        const text = document.createElement('span');
        text.textContent = words;
        tab.append(open, text, close);
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        list.append(tab);
        return { id, tab, text, panel };
    });
    let shown = panels[0].id;
    const show = (id: Id) => {
        const moved = id !== shown;
        for (const each of tabs) {
            const on = each.id === id;
            each.tab.setAttribute('aria-selected', String(on));
            // One Tab stop: the tab shown; the arrows reach the others
            each.tab.tabIndex = on ? 0 : -1;
            each.panel.hidden = !on;
        }
        shown = id;
        if (moved) changed?.(id);
    };
    for (const [at, { id, tab }] of tabs.entries()) {
        tab.addEventListener('click', () => show(id));
        tab.addEventListener('keydown', (event) => {
            const to = tabAfter(event, at, tabs.length);
            const next = to === undefined ? undefined : tabs[to];
            if (!next) return;
            event.preventDefault();
            show(next.id);
            next.tab.focus();
        });
    }
    show(shown);

    return {
        list,
        shown: () => shown,
        show,
        name(id, words) {
            const each = tabs.find((tab) => tab.id === id);
            if (each && each.text.textContent !== words) each.text.textContent = words;
        }
    };
}
