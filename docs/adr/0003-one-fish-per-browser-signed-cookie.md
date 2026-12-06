# ADR 0003: One fish per browser, held by a signed cookie

- Status: Superseded by [ADR 0015](0015-one-fish-per-browser-limits-only-against-scripts.md), partly: the owner's rule and the options weighed
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/Asciarium/pull/1)

## Context

The owner's rule: each visitor adds one fish, never a second. Coming back, they see theirs again. Without accounts, nothing proves "one person": a private window or another browser is a new visitor.

| Option                          | Verdict                                                                      |
| ------------------------------- | ---------------------------------------------------------------------------- |
| Signed cookie set by the server | chosen                                                                       |
| One fish per IP, forever        | no: a campus, an office or a mobile network shares one IP; IPs kept for ever |
| Device fingerprinting           | no: tracking, needs consent, against the spirit of the site                  |
| GitHub sign-in                  | not in v1: real uniqueness, but friction, and many visitors have no account  |
| `localStorage`                  | no: Safari wipes it after 7 days without a visit                             |

## Decision

| Point   | Rule                                                                                                                                                                                                                                   |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cookie  | `__Host-fish`: `Secure`, `HttpOnly`, `SameSite=Strict`, `Path=/`, `Max-Age` 400 days; host-only by name; a plain `fish` without `Secure` only on the local API plugin ([ADR 0011](0011-environments-and-local-api.md))                 |
| Value   | `v1.<fish id>.<HMAC-SHA256>` with `ASCIARIUM_COOKIE_KEY`; while it rotates, `ASCIARIUM_COOKIE_KEY_PREVIOUS` passes too, and the cookie is signed again with the new key ([rotation](../operations.md#incidents-and-keys))              |
| Check   | constant-time compare, before any Redis call                                                                                                                                                                                           |
| Create  | with a valid cookie whose fish the store holds, creating answers 409 `has-fish` with that fish, swimming or hidden; a removed one 409 `fish-removed` (below); a cookie whose fish the store no longer holds lets a new fish replace it |
| Return  | `GET /api/me` (never cached: `private, no-store`) shows the fish, and renews the cookie while the store holds it                                                                                                                       |
| Removed | a fish removed by moderation keeps its cookie: the page says so, and no new fish can be made (409 `fish-removed`)                                                                                                                      |

## Consequences

- Chrome caps a cookie at 400 days; renewing it on each visit keeps it alive ([Chrome](https://developer.chrome.com/blog/cookie-max-age-expires)). Safari's 7-day cap applies to storage written by scripts ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)).
- `SameSite` does not stop requests from other `*.nexlein.dev` sites: the exact `Origin` check does ([ADR 0007](0007-no-captcha.md)).
- WebKit keeps no `Secure` cookie on `http://localhost`, and a `__Host-` cookie must be `Secure`: local runs use the plain name ([ADR 0011](0011-environments-and-local-api.md)).
- Clearing cookies or switching browsers gets around the rule: the limits per network keep that small.
- The cookie serves only the feature the visitor asked for: exempt from consent in our reading of the CNIL rules ([CNIL](https://www.cnil.fr/fr/cookies-traceurs-que-dit-la-loi)), and listed on the legal page.
- Out of v1: getting one's fish back on another device.

## Errata

- 2026-12-06, Decision, Create: "with a valid cookie, creating answers 409 with the existing fish" → its three cases: a fish the store holds (409 `has-fish`, swimming or hidden), a removed one (409 `fish-removed`), a fish the store no longer holds (a new fish replaces it)
- 2026-12-06, Decision, Return: "shows the fish and renews the cookie" → "shows the fish, and renews the cookie while the store holds it"
