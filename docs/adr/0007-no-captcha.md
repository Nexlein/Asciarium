# ADR 0007: No CAPTCHA: honeypot, signed form token, rate limits; BotID as plan B

- Status: Accepted
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/aquarium/pull/1)

## Context

A public form attracts bots. A third-party CAPTCHA would break the CSP ([ADR 0005](0005-strict-csp-no-third-party.md)), add friction and track visitors.

## Decision

| Guard          | Rule                                                                |
| -------------- | ------------------------------------------------------------------- |
| Honeypot       | a hidden field a person never fills                                 |
| Form token     | signed (HMAC) when the form opens; refused if sent within 3 seconds |
| Origin         | the `Origin` header must be the site                                |
| Body           | JSON only: a plain cross-site form cannot post it                   |
| Per IP         | 10 fish per hour, 30 per day (room for a shared network)            |
| Whole tank     | 300 new fish per day                                                |
| Reports per IP | 10 per day                                                          |

## Consequences

- Each guard has its own test.
- Plan B if spam gets through: Vercel BotID, Basic mode (free, invisible); its CSP needs to be checked first ([BotID](https://vercel.com/docs/botid)).
