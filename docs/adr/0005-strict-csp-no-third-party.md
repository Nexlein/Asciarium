# ADR 0005: Strict CSP, no third-party request from the browser

- Status: Accepted
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/Asciarium/pull/1)

## Context

Visitors type names that every other visitor sees: the page must not run anything it did not ship. The portfolio already holds this line.

## Decision

- Every fetch, script, style, font and image from our own origin only (`vercel.json`).
- No inline style or event handler. One inline script only, the head script (`vite-plugins/head.ts`: theme, pause, a link to a part of the page, how high the arrival starts and language before the first paint), allowed by its sha256 hash. Styles set from JavaScript go through the CSSOM.
- Trusted Types with no policy: string-to-HTML sinks such as `innerHTML` throw, so names reach the page through `textContent` only.
- Fonts self-hosted (Fontsource). No CDN, analytics, CAPTCHA or embed.

## Consequences

- `tests/headers.test.ts` fails on any loosened directive or inline code in HTML; the browser tests fail on a CSP violation (`securitypolicyviolation`) and check that a string written to `innerHTML` throws.
- Trusted Types are Baseline since February 2026: current Chromium, Firefox and Safari enforce them ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/require-trusted-types-for)), and the browser tests run in all three. Older browsers rely on the `textContent` rule and its tests.
- An inline head script (theme and language before the first paint) needs its hash in the policy, and a test that prints it.
