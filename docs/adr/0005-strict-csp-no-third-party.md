# ADR 0005: Strict CSP, no third-party request from the browser

- Status: Accepted
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/aquarium/pull/1)

## Context

Visitors type names that every other visitor sees: the page must not run anything it did not ship. The portfolio already holds this line.

## Decision

- Every fetch, script, style, font and image from our own origin only (`vercel.json`).
- No inline script, style or event handler. Styles set from JavaScript go through the CSSOM.
- Fonts self-hosted (Fontsource). No CDN, analytics, CAPTCHA or embed.
- Names reach the page through `textContent`, never `innerHTML`.

## Consequences

- `tests/headers.test.ts` fails on any loosened directive or inline code in HTML; the browser tests fail on a CSP violation.
- An inline head script (theme before first paint) would need its hash in the policy.
