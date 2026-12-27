import { expect, it } from 'vitest';
import { escapeHtml } from './html.ts';

it('a text escaped holds no markup, and reads the same', () => {
    expect(escapeHtml(`<b title="x">it's & more</b>`)).toBe(
        '&#60;b title=&#34;x&#34;&#62;it&#39;s &#38; more&#60;/b&#62;'
    );
    expect(escapeHtml('Zoé_7 n°\u00a042')).toBe('Zoé_7 n°\u00a042');
});
