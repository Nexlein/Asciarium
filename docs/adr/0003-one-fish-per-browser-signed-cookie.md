# ADR 0003: One fish per browser, held by a signed cookie

- Status: Accepted
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/aquarium/pull/1)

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

- Creating a fish sets a cookie: the fish id and an HMAC signature, `HttpOnly`, `Secure`, `SameSite=Strict`.
- With that cookie, creating another fish answers 409 with the existing fish.
- Every visit asks the server for "my fish", which highlights it and renews the cookie.
- A fish removed by moderation keeps its cookie: the page says so, and no new fish can be made.

## Consequences

- Chrome caps a cookie at 400 days; renewing it on each visit keeps it alive ([Chrome](https://developer.chrome.com/blog/cookie-max-age-expires)). Safari's 7-day cap applies to storage written by scripts ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)).
- Clearing cookies or switching browsers gets around it: rate limits per IP and a global daily cap keep that small ([ADR 0007](0007-no-captcha.md)).
- The cookie serves only the feature the visitor asked for: exempt from consent in our reading of the CNIL rules ([CNIL](https://www.cnil.fr/fr/cookies-traceurs-que-dit-la-loi)), and listed on the legal page.
- Out of v1: getting one's fish back on another device.
