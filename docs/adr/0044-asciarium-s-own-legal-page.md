# ADR 0044: Asciarium's own legal page

- Status: Superseded by [ADR 0061](0061-the-right-to-object-set-apart.md), partly: the right to object on its own row; and by [ADR 0065](0065-a-picked-language-is-kept.md), partly: who is sent to the French page; and by [ADR 0081](0081-a-shorter-arrival-the-same-day.md), partly: one key more kept in the browser
- Date: 2026-12-14
- Links: [ADR 0003](0003-one-fish-per-browser-signed-cookie.md), [ADR 0004](0004-moderation.md), [ADR 0006](0006-ip-hash-24-hours.md), [ADR 0017](0017-backup-the-fish-only.md), [ADR 0033](0033-links-on-a-fish.md), [ADR 0040](0040-a-hint-for-a-first-visit.md), [ADR 0043](0043-search-by-link.md)

## Context

The footer linked to an Asciarium section on the portfolio's legal page ([ADR 0006](0006-ip-hash-24-hours.md)). Each feature since (links, the hint, the search) meant a change in the other repo, released on its own schedule, so the tank could ship ahead of its own notice ([ADR 0040](0040-a-hint-for-a-first-visit.md) left the hint's key waiting for it). A visitor also had to leave the site, and its look, to read it. The owner asked for a page of Asciarium's own before the release (2026-12-14), readable like the docs: short, visual, little prose.

## Decision

| Point    | Choice                                                                                                                                                                                                                                                           |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where    | `legal.html`, a listed page (`PAGES` in `vite-plugins/pages.ts`): `/legal.html` and `/fr/legal.html`, in the sitemap, with its canonical, alternates and share preview. `link.legal`, in the footer of every page but this one, leads to it in the same language |
| Alone    | it names the publisher, the host and everything about privacy itself; it does not send the visitor to the portfolio's page                                                                                                                                       |
| Look     | the 404's shell and frame, and one bold piece: the list of what the tank keeps, on the tank's glass (`.glass`, moved to `src/styles/base.css`), styles in `src/styles/legal.css`                                                                                 |
| The list | one native `<details>` a row: an ASCII glyph, the item, who sees it and how long, `[+]` or `[-]`; whole without JavaScript, nothing animated                                                                                                                     |
| Rows     | your fish; its links; the `__Host-fish` cookie; network codes; your reports; your searches; your choices in the browser (`theme`, `lang`, `motion-paused`, `tank-hint`); nothing else                                                                            |
| Then     | who (publisher, host), your rights (a fish or link removed, your data, the CNIL), and the fine print, closed: controller, purposes, legal basis, processors, Vercel's logs, the backup, content                                                                  |
| True     | its numbers (400 days, 24 hours, 3 network ranges, 5 fish a day, a day old) come from `server/rules.ts`, the cookie's name from `server/settings.ts`, the keys from the code's constants: `src/i18n/legal.test.ts` fails when they part                          |
| Language | English and French written each in its own language, not word for word; both signed off by the owner on 2026-12-14                                                                                                                                               |
| Redirect | as the home: no `data-static`, so a French browser's first visit to `/legal.html` goes to `/fr/legal.html`                                                                                                                                                       |

## Consequences

- ADR 0006 is superseded in part: the legal page lives in Asciarium. The portfolio's Asciarium section can give way to a link here (Portfolio repo, owner's call).
- A feature that keeps something new, or changes a number of `server/rules.ts` the page gives, changes `src/i18n/en.ts` and `fr.ts` in the same commit; the test says where.
- The page script is the bar alone (`src/pages/legal.ts`), as the 404's.
- Tests: `src/i18n/legal.test.ts`, `vite-plugins/pages.test.ts` (rendered, listed, sitemap), `e2e/legal.spec.ts` (footer, keyboard, French browser, no JavaScript), `e2e/a11y.spec.ts` (every listed page), `e2e/visual.spec.ts` (the `legal` shots), `e2e/smoke.spec.ts` (sitemap).

## Errata

- 2026-12-14, Decision, Where: "`link.legal`, in every footer" → "`link.legal`, in the footer of every page but this one": the legal page's own footer does not link to itself
- 2026-12-14, Decision, True: "3 networks" → "3 network ranges": reports count per block (IPv4 /24, IPv6 /48)
- 2026-12-14, Decision, Language: "both await the owner's sign-off" → "both signed off by the owner on 2026-12-14"
