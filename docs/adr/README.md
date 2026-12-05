# Architecture decision records

Why things are the way they are. One file per decision; a new decision supersedes an old one rather than editing it ([ADR 0000](0000-record-decisions.md)). New ADR: copy [template.md](template.md) to the next number and add it below. To supersede one: set its status to "Superseded by NNNN" and link it from the new one.

| ADR                                                      | Decision                                                                          | Date       | Status   |
| -------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------- | -------- |
| [0000](0000-record-decisions.md)                         | Record decisions as ADRs                                                          | 2026-12-05 | Accepted |
| [0001](0001-vanilla-typescript-vite-vercel-functions.md) | Vanilla TypeScript, Vite and Vercel Functions                                     | 2026-12-05 | Accepted |
| [0002](0002-upstash-redis-over-rest.md)                  | Upstash Redis in the EU, called over REST with fetch                              | 2026-12-05 | Accepted |
| [0003](0003-one-fish-per-browser-signed-cookie.md)       | One fish per browser, held by a signed cookie                                     | 2026-12-05 | Accepted |
| [0004](0004-moderation.md)                               | Moderation: closed fish parts, filtered names, reports after publishing           | 2026-12-05 | Accepted |
| [0005](0005-strict-csp-no-third-party.md)                | Strict CSP, no third-party request from the browser                               | 2026-12-05 | Accepted |
| [0006](0006-ip-hash-24-hours.md)                         | Visitors' IPs only as keyed hashes, 24 hours at most; no analytics                | 2026-12-05 | Accepted |
| [0007](0007-no-captcha.md)                               | No CAPTCHA: request checks, a signed form token, limits per network               | 2026-12-05 | Accepted |
| [0008](0008-portfolio-tooling.md)                        | The portfolio's tooling and checks                                                | 2026-12-05 | Accepted |
| [0009](0009-no-open-source-license.md)                   | No open-source license                                                            | 2026-12-05 | Accepted |
| [0010](0010-accessibility-and-motion.md)                 | Accessibility, motion and the page without JavaScript                             | 2026-12-05 | Accepted |
| [0011](0011-environments-and-local-api.md)               | Production holds the only secrets; everywhere else runs the API on a memory store | 2026-12-05 | Accepted |
| [0012](0012-fish-numbers.md)                             | Each fish shows its number, in the order fish were made                           | 2026-12-05 | Accepted |
| [0013](0013-name-asciarium.md)                           | The project is called Asciarium                                                   | 2026-12-05 | Accepted |
| [0014](0014-a-free-hue-per-part.md)                      | A free hue for each part of a fish                                                | 2026-12-05 | Accepted |
