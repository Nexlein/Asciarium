# ADR 0046: Two languages and a binary switch

- Status: Superseded by [ADR 0065](0065-a-picked-language-is-kept.md), partly: whom the head script sends to `/fr/`
- Date: 2026-12-15
- Links: [ADR 0004](0004-moderation.md), [ADR 0005](0005-strict-csp-no-third-party.md), [ADR 0019](0019-list-in-words.md)

## Context

The final audit of 2026-12-14 found that `LANGS` (`src/core/lang.ts`) reads as an open list, while much of the code knew English and French only: plurals chosen by `count === 1`, Intl locales picked by `lang === 'en' ? 'en-GB' : 'fr'`, the French "1er" in code, the page's language and the `/fr` folder matched by hand. A third language added to `Lang` would have type-checked and then read as French or English in those places, without a failing check.

## Decision

- **The site keeps exactly two languages**, English at `/` and French at `/fr/`, and the bar keeps one link to the other language. No language menu.
- **Language-generic where it is cheap**, so a new language fails tsc or a test instead of borrowing another's words:

| Where                                    | How                                                                                                                         |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Intl locales                             | `LOCALES: Record<Lang, string>` in `src/core/lang.ts`, for every `Intl` call and `toLocaleLowerCase`: tsc asks for each one |
| Singular or plural                       | `Intl.PluralRules` (`isOne` in `src/tank/words.ts`); 0 is said apart by every caller, so French's singular 0 never shows    |
| The first of the month                   | `tank.firstOfMonth` in the dictionaries ("1", "1er"), checked in each language by `src/i18n/dictionaries.test.ts`           |
| The page's language, the language folder | `langOf` and `localizedPath` in `src/core/lang.ts`, built from `LANGS`                                                      |
| The dictionaries                         | same keys and placeholders as English, for each language in `LANGS` (`src/i18n/dictionaries.test.ts`)                       |
| Two languages                            | `src/core/lang.test.ts` asks for English and French: a third language fails it and points here                              |

## Consequences

A third language is more than a dictionary. Beyond `Lang`, `LANGS`, `LOCALES` and its dictionary, it needs:

- **The head script** (`vite-plugins/head.ts`): it sends only a French browser to `/fr/`, and only the 404 under `/fr/` to `/fr/404.html`. Its edit means a new CSP hash in `vercel.json` (`tests/headers.test.ts` prints it, [ADR 0005](0005-strict-csp-no-third-party.md)); it was left alone here for that reason.
- **The redirect** of the bare folder (`/fr` to `/fr/`) in `vercel.json`.
- **The bar's switch**: `renderPage` in `vite-plugins/pages.ts` fills one "other" link, and `src/i18n/dictionaries.test.ts` checks it names English and French. More languages mean a menu in `src/ui/bar.html`.
- **Plural forms**: `isOne` keeps "one" and "other" only; a language with more forms (few, many) needs more texts per count.
- **The "one" texts** write 1 itself ("1 fish", "Un poisson" in `src/i18n/en.ts` and `fr.ts`): a language whose "one" covers other numbers (Icelandic's 21) needs `{count}` in them.
- **Right to left**: the CSS uses physical sides (`left`, `margin-left`) in places, not logical ones.
- **The name filter** (`server/words.ts`) checks the English and French lists only ([ADR 0004](0004-moderation.md)); a new language needs its own list, or its words pass.
- **Numbers read aloud** as its screen readers read them ([ADR 0019](0019-list-in-words.md)).
- **The portfolio link**: `link.portfolio` (`renderPage`) points to nexlein.dev in the same language, so the portfolio needs that language too.
- **Lighthouse** checks `/` and `/fr/` only (`config/lighthouserc.json`).
- **The tests and notes**: e2e specs name `/fr/` and French words, and `CLAUDE.md` says "EN + FR".
- **Names** take Latin script only ([ADR 0004](0004-moderation.md)): a language in another script cannot name its fish in it.
- **Fonts**: the head script preloads the Latin font subsets only (`vite-plugins/head.ts`); others load later, by `unicode-range`.
- **Typography checks**: `src/i18n/dictionaries.test.ts` writes its punctuation and number-spacing rules for English and French by name, so a third language's typography goes unchecked.
- **The legal page**: `src/i18n/legal.test.ts` imports the English and French dictionaries by name, so a third one's legal numbers go unchecked; `legal.html` starts a sentence with `__Host-fish` before the translated words, and puts the list of keys and its punctuation after a translated lead-in, which a language with another word order cannot follow.
- **The share image**: `public/og-image-<lang>.png`, drawn by `npm run media:brand` (`vite-plugins/pages.test.ts` fails without it).

## Errata

- 2026-12-19, Consequences: the list lacked the typography checks, the legal page and the share image → added (the final audit, axes E and H).
