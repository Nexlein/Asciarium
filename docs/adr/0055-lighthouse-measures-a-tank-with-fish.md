# ADR 0055: Lighthouse measures a tank with fish

- Status: Accepted
- Date: 2026-12-19
- Links: supersedes [ADR 0011](0011-environments-and-local-api.md), partly; [#133](https://github.com/Nexlein/Asciarium/pull/133)

## Context

- Lighthouse audits `dist/` served by `vite preview` (`config/lighthouserc.json`), whose local API starts on an empty memory store ([ADR 0011](0011-environments-and-local-api.md)): `GET /api/fish` answers `{ fish: [] }`.
- So the one automatic performance gate scored a tank with no fish lines, no swim and no fish bubbles: a change that makes each fish twice as costly to draw could not lower it.
- The browser tests answer the API in the browser (`e2e/answers.ts`), which Lighthouse cannot do.

## Decision

- `PREVIEW_FISH=<count>` (1 to 1000) fills the store of `vite preview` with that many of the tests' fish (`latest` in `tests/fixtures.ts`), all swimming: `previewFish` in `vite-plugins/api.ts`. Unset, the store starts empty, as before.
- The Lighthouse step in `.github/workflows/ci.yml` sets `PREVIEW_FISH=60` in its environment, as many fish as the browser tests' fullest tank; the preview lhci starts inherits it.
- Only `vite preview` reads it, never the dev server, and no file deployed to Vercel. The browser tests' preview never sets it: they answer the API themselves.

## Consequences

- The performance score now includes drawing and swimming the phone's cast (Lighthouse's mobile preset). The 0.85 gate was set on an empty tank: if the fish bring the score under it, that is a real finding, not a reason to lower it unseen.
- `vite-plugins/api.test.ts` proves it never reaches production: no file that `api/` imports reads `PREVIEW_FISH` or imports `vite-plugins/` or `tests/`, and the function with the variable set lists no fish.
- All fish share one look (`NEMO`): the gate measures how many fish draw, not which parts.
