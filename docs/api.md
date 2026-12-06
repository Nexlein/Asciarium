# API

The routes under `/api`, what each takes and answers, and every error. The shapes are types in `shared/api.ts` and `shared/fish.ts`, which the page and the server both import; the guards and their order are in [ADR 0007](adr/0007-no-captcha.md).

## Routes

| Route                 | Takes                                                           | Answers                                                    | Cache                                          | Redis  |
| --------------------- | --------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------- | ------ |
| `GET /api/fish`       | nothing: a query string or an `Authorization` header is refused | 200 `FishList`: the latest fish, the highest number first  | edge, `s-maxage=15, stale-while-revalidate=45` | reads  |
| `POST /api/fish`      | `NewFish` as JSON                                               | 201 `Created`, and sets the cookie                         | none                                           | writes |
| `GET /api/me`         | the cookie                                                      | 200 `Me`, and renews the cookie                            | `private, no-store`                            | reads  |
| `POST /api/report`    | `Report` as JSON, and the cookie                                | 204, also when this visitor had already reported that fish | none                                           | writes |
| `GET /api/form-token` | nothing                                                         | 200 `FormToken`                                            | `private, no-store`                            | none   |
| `GET /api/health`     | nothing: a query string or an `Authorization` header is refused | 200, 500 or 503 `Health`                                   | edge, `s-maxage=300`                           | reads  |

- The two POST routes check the Origin; a GET from the page carries none, and reads only. No route sends CORS headers ([ADR 0007](adr/0007-no-captcha.md)).
- How many fish the list holds, the body size cap and the caches, with their reasons: [ADR 0002](adr/0002-upstash-redis-over-rest.md) and [ADR 0007](adr/0007-no-captcha.md).
- Every address under `/api` reaches one function, `api/index.ts` (a rewrite in `vercel.json`), whose one `fetch` export takes every method and answers through the table in `server/router.ts`: a method a route does not take gets 405 with an empty body and `Allow`, an address no route has 404 `not-found` (`/api/fish/` and `/api/a/b` too).

## Shapes

| Type        | File             | Fields                                                                                                                                                   |
| ----------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FishParts` | `shared/fish.ts` | `tail`, `body`, `eye`, `size`: ids from the lists of the [Design](design.md) page; `colours`: `tail`, `body`, `eye`, each a hue from 0 to 359 or `"ink"` |
| `Fish`      | `shared/fish.ts` | the parts, `id` (a UUID), `number`, `name`, `createdAt` (ISO 8601, UTC)                                                                                  |
| `NewFish`   | `shared/api.ts`  | the parts, `name`, `token`, and `website`: the honeypot, always empty                                                                                    |
| `Created`   | `shared/api.ts`  | `fish`                                                                                                                                                   |
| `FishList`  | `shared/api.ts`  | `fish`: a list                                                                                                                                           |
| `Me`        | `shared/api.ts`  | `status`, and `fish` when the status is `swimming` or `hidden`                                                                                           |
| `Report`    | `shared/api.ts`  | `id`                                                                                                                                                     |
| `FormToken` | `shared/api.ts`  | `token`                                                                                                                                                  |
| `Health`    | `shared/api.ts`  | `status`                                                                                                                                                 |
| `ApiError`  | `shared/api.ts`  | `error`, and `reason` or `fish` for two codes ([Errors](#errors))                                                                                        |

## Making a fish

```mermaid
sequenceDiagram
    accTitle: Making a fish
    accDescr: When the form opens, the page fetches a form token. On send, it posts the name, the parts, the token and the empty honeypot. The functions run every check that needs no Redis, read the fish a signed cookie names, then spend the token, count the limits and take a number in Redis, and answer 201 with the fish and the cookie.
    participant page as Page
    participant api as Functions, api/
    participant redis as Redis
    page->>api: GET /api/form-token
    api-->>page: 200, the token
    page->>api: POST /api/fish, name, parts, token, honeypot
    Note over api: size, Origin, type, honeypot, token,<br/>name, parts, cookie signature: no Redis yet
    api->>redis: the cookie's fish, if it names one
    api->>redis: the token once, the limits per network, the tank of the day
    api->>redis: number, fish and list in one script
    api-->>page: 201, the fish, and the cookie
```

A refused fish uses no number ([ADR 0012](adr/0012-fish-numbers.md)). A browser that already made one gets 409 `has-fish` with that fish ([ADR 0003](adr/0003-one-fish-per-browser-signed-cookie.md)).

The token is spent before the limits count, on purpose: a replayed token never counts on a limit.

| Refused by                                              | The token                                                                                                                          |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| a check without Redis, `has-fish`, `fish-removed`       | not spent                                                                                                                          |
| a limit, after the token check: `too-many`, `tank-full` | spent: the page fetches a fresh token for each attempt, and sends it once it is old enough (`TOKEN_MIN_AGE_MS` in `shared/api.ts`) |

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

| `Me` status | When                                                                                 | The page                                          |
| ----------- | ------------------------------------------------------------------------------------ | ------------------------------------------------- |
| `none`      | no cookie, one this server did not sign, or one whose fish the store no longer holds | offers to make a fish                             |
| `swimming`  | the fish is in the tank                                                              | shows it, with its number                         |
| `hidden`    | reports hid it until the owner looks ([ADR 0004](adr/0004-moderation.md))            | shows it to its maker only                        |
| `removed`   | the owner deleted it: the store keeps a removal record, so this is not `none`        | says so; making a fish answers 409 `fish-removed` |

## Reporting

```mermaid
sequenceDiagram
    accTitle: Reporting a fish
    accDescr: A visitor with a fish of their own reports another fish by its id. The functions run the same guards as for making a fish, up to the cookie, then count the report in Redis. A report of one's own fish, or from a fish less than a day old, gets 204 and counts nothing. Enough reports from enough networks hide the fish until the owner looks. An id that names no swimming fish gets 404.
    participant page as Page
    participant api as Functions, api/
    participant redis as Redis
    page->>api: POST /api/report, the fish id, with the cookie
    Note over api: the guards of making a fish, up to the cookie:<br/>a malformed id 400, no fish of your own 403
    Note over api: your own fish, or yours is less than a day old:<br/>204, nothing counted
    api->>redis: the fish, one report per visitor and fish, the network's reports of the day
    Note over redis: enough reports from enough networks: hidden
    alt no fish swims with that id
        api-->>page: 404
    else
        api-->>page: 204
    end
```

A maker who reports their own fish, or whose fish is less than a day old (or of an age that cannot be read), gets 204, and nothing is counted. How many reports, from how many networks, and the daily caps: [ADR 0004](adr/0004-moderation.md) and [ADR 0007](adr/0007-no-captcha.md).

## Health

`GET /api/health` answers `{ "status": "<status>" }`, never the error shape but for a query string or an `Authorization` header (400 `bad-request`: either would get past the edge cache). Only the 200 answers are kept at the edge. The uptime check has two jobs ([Operations](operations.md#incidents-and-keys)): one fails when production is down, the other also when something waits for moderation.

| Status          | HTTP | When                                                                                             | Uptime check                                     |
| --------------- | ---- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| `ok`            | 200  | the functions and the store answer                                                               | passes                                           |
| `moderation`    | 200  | a hidden fish or a report waits for the owner; it says nothing more in public                    | its moderation job fails: GitHub mails the owner |
| `unavailable`   | 503  | the store does not answer                                                                        | fails                                            |
| `misconfigured` | 500  | a required setting is missing in production ([ADR 0011](adr/0011-environments-and-local-api.md)) | fails                                            |

## Errors

Every error answers JSON `{ "error": "<code>" }`. `bad-name` adds `reason`: one of the page's own checks (`empty`, `too-long`, `bad-character`, `no-letter`, from `shared/name.ts`) or `refused` (a reserved name or the word list: the server does not say which). `has-fish` adds `fish`.

| Code           | Status | When                                                                                                                                                                     |
| -------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `bad-request`  | 400    | a body too large, the wrong content type, not JSON, a missing or malformed field, the honeypot filled, a query string or an `Authorization` header on the list or health |
| `bad-name`     | 400    | the name is refused                                                                                                                                                      |
| `bad-origin`   | 403    | on a POST: no Origin, or not one of this environment's                                                                                                                   |
| `bad-token`    | 403    | the form token is missing, forged, too fresh, too old or already used                                                                                                    |
| `no-fish`      | 403    | reporting without a fish of your own that swims (a hidden or removed fish cannot report)                                                                                 |
| `not-found`    | 404    | no fish swims with that id: unknown, hidden or removed; or no route has that address under `/api`                                                                        |
| `has-fish`     | 409    | this browser already made a fish                                                                                                                                         |
| `fish-removed` | 409    | this browser's fish was removed by the owner: no new fish                                                                                                                |
| `too-many`     | 429    | too many fish, reports or requests from this network; `Retry-After` says when to try again                                                                               |
| `tank-full`    | 429    | the tank took all its new fish of the day; `Retry-After` says when                                                                                                       |
| `server-error` | 500    | a required setting is missing in production, or something broke                                                                                                          |
| `unavailable`  | 503    | the store does not answer                                                                                                                                                |

`tests/docs.test.ts` checks this table against `ERRORS` in `shared/api.ts`.
