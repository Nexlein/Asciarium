# ADR 0010: Accessibility, motion and the page without JavaScript

- Status: Superseded by [ADR 0069](0069-the-owner-s-fish-in-several-styles.md), partly: the owner's tag after his name may be under 14 px
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/Asciarium/pull/1)

## Context

A tank of moving text is hard for screen readers, tiring for some visitors, and empty without JavaScript, since the fish arrive by `fetch`. The owner asked for the portfolio's standards: reduced motion respected, a pause, a description for screen readers, readable on phones.

## Decision

| Need               | Answer                                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Screen readers     | the tank is one described image ("24 fish swim, among them ..."); a list view gives every name, focusable, with Report |
| Reduced motion     | `prefers-reduced-motion`: fish drawn once, still                                                                       |
| Pause              | a button, remembered in the browser, as in the portfolio                                                               |
| Phones             | fewer fish, text at 14 px at least, a tap shows a name                                                                 |
| Keyboard           | every control reachable; focus visible                                                                                 |
| Without JavaScript | the still tank decor and a line saying the fish need JavaScript                                                        |
| Colour             | text contrast at WCAG AA in both themes; a fish is never told apart by colour alone                                    |

## Consequences

- Browser tests cover the pause and the page without JavaScript (`e2e/pages.spec.ts`), reduced motion and the list view (`e2e/tank-still.spec.ts`, `e2e/tank-list.spec.ts`).
- Lighthouse accessibility stays at 95 or more.

## Errata

- 2026-12-06, Consequences, browser tests: "cover the pause, reduced motion, the list view and the page without JavaScript" → "cover the pause and the page without JavaScript; reduced motion and the list view get theirs with the tank (step 2, planned)"
- 2026-12-06, Consequences, browser tests: "cover the pause and the page without JavaScript (`e2e/pages.spec.ts`); reduced motion and the list view get theirs with the tank (step 2, planned)" → "cover the pause and the page without JavaScript, reduced motion and the list view (`e2e/tank.spec.ts`)"
- 2026-12-08, Consequences, browser tests: "reduced motion and the list view (`e2e/tank.spec.ts`)" → "reduced motion and the list view (`e2e/tank-still.spec.ts`, `e2e/tank-list.spec.ts`)"
