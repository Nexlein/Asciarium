# API

The routes under `/api`, what each takes and answers, and every error. The shapes are the types of `shared/api.ts`, which the page and the server both import; the guards and their order are in [ADR 0007](adr/0007-no-captcha.md). Built in step 1b: today only `/api/health` answers, without Redis.

## Routes

| Route                 | Takes                              | Answers                                                      | Cache                                          | Redis  |
| --------------------- | ---------------------------------- | ------------------------------------------------------------ | ---------------------------------------------- | ------ |
| `GET /api/fish`       | nothing: a query string is refused | 200 `FishList`: the latest 60 fish, the highest number first | edge, `s-maxage=15, stale-while-revalidate=45` | reads  |
| `POST /api/fish`      | `NewFish` as JSON, at most 2 KB    | 201 `Created`, and sets the cookie                           | none                                           | writes |
| `GET /api/me`         | the cookie                         | 200 `Me`, and renews the cookie                              | `private, no-store`                            | reads  |
| `POST /api/report`    | `Report` as JSON, and the cookie   | 204, also when this visitor had already reported that fish   | none                                           | writes |
| `GET /api/form-token` | nothing                            | 200 `FormToken`                                              | `private, no-store`                            | none   |
| `GET /api/health`     | nothing: a query string is refused | 200 or 503 `Health`                                          | edge, `s-maxage=300`                           | reads  |

No route sends CORS headers: only the page's own origin may write ([ADR 0007](adr/0007-no-captcha.md)). The list and health caches and their reasons: [ADR 0002](adr/0002-upstash-redis-over-rest.md).

## Making a fish

```mermaid
sequenceDiagram
    accTitle: Making a fish
    accDescr: When the form opens, the page fetches a form token. On send, it posts the name, the parts, the token and the empty honeypot. The functions run every check that needs no Redis, then spend the token, count the limits and take a number in Redis, and answer 201 with the fish and the cookie.
    participant page as Page
    participant api as Functions, api/
    participant redis as Redis
    page->>api: GET /api/form-token
    api-->>page: 200, the token
    page->>api: POST /api/fish, name, parts, token, honeypot
    Note over api: size, Origin, type, honeypot, token,<br/>name, parts, cookie: no Redis yet
    api->>redis: the token once, the limits per network, the tank of the day
    api->>redis: number, fish and list in one script
    api-->>page: 201, the fish, and the cookie
```

A refused fish uses no number ([ADR 0012](adr/0012-fish-numbers.md)). A browser that already made one gets 409 `has-fish` with that fish ([ADR 0003](adr/0003-one-fish-per-browser-signed-cookie.md)).

## Coming back

```mermaid
sequenceDiagram
    accTitle: Coming back
    accDescr: On each visit the page asks for its own fish. The functions check the cookie's signature before any Redis call, read the fish, renew the cookie and answer with one of four states.
    participant page as Page
    participant api as Functions, api/
    participant redis as Redis
    page->>api: GET /api/me, with the cookie
    Note over api: the signature first: no Redis for a forged cookie
    api->>redis: the fish
    api-->>page: 200, the state, and the cookie renewed
```

| `Me` status | When                                       | The page                         |
| ----------- | ------------------------------------------ | -------------------------------- |
| `none`      | no cookie, or one this server did not sign | offers to make a fish            |
| `swimming`  | the fish is in the tank                    | shows it, with its number        |
| `hidden`    | 3 reports hid it until the owner looks     | shows it to its maker only       |
| `removed`   | the owner deleted it                       | says so; no new fish can be made |

## Reporting

```mermaid
sequenceDiagram
    accTitle: Reporting a fish
    accDescr: A visitor with a fish of their own reports another fish. The functions check the Origin and the cookie, then count the report in Redis. Three reports within 24 hours from three networks hide the fish until the owner looks.
    participant page as Page
    participant api as Functions, api/
    participant redis as Redis
    page->>api: POST /api/report, the fish id, with the cookie
    Note over api: Origin, then the cookie: no fish of your own, 403
    api->>redis: one report per visitor and fish, 10 per network a day
    Note over redis: 3 reports, 24 hours, 3 networks: hidden
    api-->>page: 204
```

The rules and the daily cap: [ADR 0004](adr/0004-moderation.md).

## Errors

Every error answers JSON `{ "error": "<code>" }`. `bad-name` adds `reason`: one of the page's own checks (`empty`, `too-long`, `bad-character`, `no-letter`, from `shared/name.ts`) or `refused` (a reserved name or the word list: the server does not say which). `has-fish` adds `fish`.

| Code           | Status | When                                                                                                          |
| -------------- | ------ | ------------------------------------------------------------------------------------------------------------- |
| `bad-request`  | 400    | body over 2 KB, wrong content type, not JSON, a missing or unknown field, the honeypot filled, a query string |
| `bad-name`     | 400    | the name is refused                                                                                           |
| `bad-origin`   | 403    | no Origin, or not one of this environment's                                                                   |
| `bad-token`    | 403    | the form token is missing, forged, too fresh, too old or already used                                         |
| `no-fish`      | 403    | reporting without a fish of your own                                                                          |
| `not-found`    | 404    | no fish with that id                                                                                          |
| `has-fish`     | 409    | this browser already made a fish                                                                              |
| `too-many`     | 429    | too many fish or reports from this network; `Retry-After` says when to try again                              |
| `tank-full`    | 429    | the tank took its 300 new fish of the day; `Retry-After` says when                                            |
| `server-error` | 500    | a required setting is missing in production, or something broke                                               |
| `unavailable`  | 503    | the store does not answer                                                                                     |

`tests/docs.test.ts` checks this table against `ERRORS` in `shared/api.ts`.
