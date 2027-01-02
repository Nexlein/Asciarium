# API

The routes under `/api`, what each takes and answers, and every error. The shapes are types in `shared/api.ts` and `shared/fish.ts`, which the page and the server both import; the guards and their order are in [ADR 0007](adr/0007-no-captcha.md), the order of the limits' counters in [ADR 0015](adr/0015-one-fish-per-browser-limits-only-against-scripts.md), the count per network and the edge cache's guard in [ADR 0020](adr/0020-command-budget-per-network.md).

## Routes

| Route                           | Takes                                                                                             | Answers                                                                                                                                                        | Cache                                                                                                                              | Redis  |
| ------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `GET /api/fish`                 | nothing ([cache guard](#routes))                                                                  | 200 `FishList`: the latest fish, the highest number first, and the owner's at the end once newer ones fill the list ([ADR 0068](adr/0068-the-owner-s-fish.md)) | edge ([ADR 0002](adr/0002-upstash-redis-over-rest.md), [ADR 0024](adr/0024-keep-the-list-when-the-store-fails.md))                 | reads  |
| `GET /api/fish/{number}`        | nothing ([cache guard](#routes)); the number in digits, as `/fish/42` gives it                    | 200 `FoundFish`: the swimming fish with that number; 404 `not-found` for one hidden, removed or never made, alike                                              | edge, as the list; the 404 as `MISSING_CACHE` (`server/rules.ts`), never past a failure ([ADR 0039](adr/0039-a-link-to-a-fish.md)) | reads  |
| `GET /api/search/{kind}/{name}` | nothing ([cache guard](#routes)); the search as the page writes it ([Searching](#searching))      | 200 `FishList`: the swimming fish with that link, the latest first; an empty list for none                                                                     | edge, as `MISSING_CACHE`, found or not, never past a failure ([ADR 0043](adr/0043-search-by-link.md))                              | reads  |
| `POST /api/fish`                | the parts, `name`, `token`, `website` (the honeypot, always empty) and `links` (optional) as JSON | 201 `Created`, and sets the cookie                                                                                                                             | none                                                                                                                               | writes |
| `GET /api/me`                   | the cookie                                                                                        | 200 `Me`, and renews the cookie while the store holds its fish                                                                                                 | `private, no-store`                                                                                                                | reads  |
| `PATCH /api/me`                 | `LinksChange` as JSON, and the cookie                                                             | 200 `Me`: the fish with its new links                                                                                                                          | `private, no-store`                                                                                                                | writes |
| `POST /api/report`              | `Report` as JSON, and the cookie                                                                  | 204, also when this visitor had already reported that fish                                                                                                     | none                                                                                                                               | writes |
| `GET /api/form-token`           | nothing                                                                                           | 200 `FormToken`                                                                                                                                                | `private, no-store`                                                                                                                | none   |
| `GET /api/health`               | nothing ([cache guard](#routes))                                                                  | 200, 500 or 503 `Health`                                                                                                                                       | edge, the 200 only ([ADR 0002](adr/0002-upstash-redis-over-rest.md))                                                               | reads  |

- Every route first counts the client's network in its function instance, health too: past the day's count, 429 `too-many` until the day ends ([ADR 0020](adr/0020-command-budget-per-network.md)).
- Cache guard: the list, a fish by its number, a search and health refuse a query string, an `Authorization` header, and an `Accept` other than none, `*/*` or `application/json` (400 `bad-request`): Vercel's edge would keep each apart, and the store would answer it. A browser that opens them as a page sends its own `Accept`, and gets 400 unless the edge already holds the answer ([ADR 0020](adr/0020-command-budget-per-network.md)).
- The writes, the two POST routes and `PATCH /api/me`, check the Origin; a GET from the page carries none, and reads only. No route sends CORS headers ([ADR 0007](adr/0007-no-captcha.md)).
- How many fish the list holds, the body size cap and the caches, with their reasons: [ADR 0002](adr/0002-upstash-redis-over-rest.md) and [ADR 0007](adr/0007-no-captcha.md).
- One function, `api/index.ts` (rewrites in `vercel.json`), answers every address through `server/router.ts`: 405 with `Allow` and an empty body for a method a route does not take, 404 `not-found` for an address no route has (`/api/fish/` too). Any address past `/api/fish/` goes to the fish by its number, which answers 404 with no store call unless it ends in a number written as an address writes it: digits, no leading zero, ten at most (`readFishNumber` in `shared/fish-number.ts`).
- The same function answers a fish's page, `/fish/42` and `/fr/fish/42`, and its picture, `/fish/42.png` and `/fr/fish/42.png` (`server/fish-page.ts`), from the answer of `GET /api/fish/{number}`, asked without the page's `Accept` and query ([Architecture](architecture.md#a-fishs-page)).

## Shapes

| Type          | File             | Fields                                                                                                                                                                                   |
| ------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FishParts`   | `shared/fish.ts` | `tail`, `body`, `eye`, `size`: ids from the lists of the [A fish](design/fish.md) page; `colours`: `tail`, `body`, `eye`, each a hue from 0 to `HUE_MAX` or `"ink"`                      |
| `Fish`        | `shared/fish.ts` | the parts, `id` (a UUID), `number`, `name`, `createdAt` (ISO 8601, UTC), and `links` when its maker left some: one value per kind, as kept ([Changing your links](#changing-your-links)) |
| `Created`     | `shared/api.ts`  | `fish`                                                                                                                                                                                   |
| `FishList`    | `shared/api.ts`  | `fish`: a list                                                                                                                                                                           |
| `FoundFish`   | `shared/api.ts`  | `fish`                                                                                                                                                                                   |
| `Me`          | `shared/api.ts`  | `status`, and `fish` when the status is `swimming` or `hidden`                                                                                                                           |
| `NewFish`     | `shared/api.ts`  | the parts, `name`, `token`, `website`, and `links` if any: `SentLinks`                                                                                                                   |
| `SentLinks`   | `shared/api.ts`  | one text per kind of link (`LINKS` in `shared/links.ts`), as typed; an empty one for none                                                                                                |
| `LinksChange` | `shared/api.ts`  | `links`: `SentLinks`                                                                                                                                                                     |
| `Report`      | `shared/api.ts`  | `id`                                                                                                                                                                                     |
| `FormToken`   | `shared/api.ts`  | `token`                                                                                                                                                                                  |
| `Health`      | `shared/api.ts`  | `status`                                                                                                                                                                                 |
| `ApiError`    | `shared/api.ts`  | `error`, and `reason` for `bad-name`, `kind` and `reason` for `bad-link`, `fish` and `status` for `has-fish` ([Errors](#errors))                                                         |

## Making a fish

The page makes a fish from the maker under the words ([Making a fish](design/visitor.md#making-a-fish)); the browser tests also call the routes as it does (`e2e/api.spec.ts`).

```mermaid
sequenceDiagram
    accTitle: Making a fish
    accDescr: When the maker opens, the page fetches a form token. On send, it posts the name, the parts, the links if any, the token and the empty honeypot. The functions run every check that needs no Redis, the links' included, read the fish a signed cookie names, then spend the token, count the limits and take a number in Redis, and answer 201 with the fish and the cookie. When Redis does not answer in time, they answer 503 with the cookie all the same.
    participant page as Page
    participant api as Functions, api/
    participant redis as Redis
    page->>api: GET /api/form-token
    api-->>page: 200, the token
    page->>api: POST /api/fish, name, parts, links, token, honeypot
    Note over api: size, Origin, type, honeypot, token,<br/>name, parts, links, cookie signature: no Redis yet
    api->>redis: the cookie's fish, if it names one
    api->>redis: the token once, the limits per network, the tank of the day
    api->>redis: number, fish and list in one script
    alt Redis answers
        api-->>page: 201, the fish, and the cookie
    else no answer in time
        api-->>page: 503, and the cookie all the same
    end
```

A refused fish uses no number ([ADR 0012](adr/0012-fish-numbers.md)). A browser that already made one gets 409 `has-fish` with that fish and its `status`, `swimming` or `hidden`, as `/api/me` would give them ([ADR 0003](adr/0003-one-fish-per-browser-signed-cookie.md)).

The token is spent before the limits count, on purpose: a replayed token never counts on a limit.

| Refused by                                              | The token                                                                                                   |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| a check without Redis, `has-fish`, `fish-removed`       | not spent                                                                                                   |
| a limit, after the token check: `too-many`, `tank-full` | spent: each attempt needs a fresh token, sent once it is old enough (`TOKEN_MIN_AGE_MS` in `shared/api.ts`) |

The page (`createFishSender` in `src/tank/client/client.ts`) asks for a token as the maker opens and keeps it `TOKEN_KEEP_MS`, under the server's `TOKEN_MAX_AGE_MS`; it sends no sooner than `TOKEN_MIN_AGE_MS` after, on its own clock, and asks for a fresh one after any answer but `bad-name`. How it reads each answer, for a fish and for a report (`sendReport`):

| Answer                                                                                                    | A new fish              | A report             |
| --------------------------------------------------------------------------------------------------------- | ----------------------- | -------------------- |
| 201, 204                                                                                                  | swims at once           | taken                |
| 409 `has-fish`                                                                                            | takes the fish it names |                      |
| 403 `no-fish`                                                                                             |                         | asks `/api/me` again |
| 409 `fish-removed`, 429 `too-many` (the token's too), `tank-full`                                         | said                    |                      |
| 403 `bad-token`                                                                                           | tried once more, unseen |                      |
| 403 without an error of the API's: the firewall's pause ([Operations](operations.md#a-wave-of-spam-fish)) | said as `tank-full`     | not sent             |
| 404, 429                                                                                                  |                         | gone, too many       |
| anything else, or none within `MAKE_WAIT` / `REPORT_WAIT`                                                 | not added               | not sent             |

`MAKE_WAIT` and `REPORT_WAIT` outlast the server's slowest answer, `MAKE_STORE_CALLS` or `REPORT_STORE_CALLS` store calls in a row of up to `STORE_WAIT_MS` each (`shared/api.ts`): the page never gives up on a request the server may still carry out.

A lost answer: Redis may make the fish and its answer come back past `STORE_WAIT_MS`. The API picks the fish's id before it asks, so its 503 `unavailable` sets the cookie for that id all the same. The next try sends it back: 409 `has-fish` with that fish when Redis made it, a new fish when it did not. A retry then never makes a second fish.

A visitor who leaves the page meanwhile, as by the language link, keeps the fish: the request goes on (`keepalive`), and the browser takes its cookie.

One case is left: the network cut between the API and the visitor, once the fish is made. The cookie was in the lost answer, so a retry makes a second fish, and nobody holds the first: only the owner can remove it (`npm run moderate -- delete`).

## Coming back

```mermaid
sequenceDiagram
    accTitle: Coming back
    accDescr: On each visit the page asks for its own fish. The functions check the cookie's signature before any Redis call, read the fish, and answer with one of four states; they renew the cookie while the store holds its fish, swimming, hidden or removed.
    participant page as Page
    participant api as Functions, api/
    participant redis as Redis
    page->>api: GET /api/me, with the cookie
    Note over api: the signature first: no Redis for a forged cookie
    api->>redis: the fish
    api-->>page: 200, the state, and the cookie renewed while the store holds its fish
```

| `Me` status | When                                                                                 | The page                                          |
| ----------- | ------------------------------------------------------------------------------------ | ------------------------------------------------- |
| `none`      | no cookie, one this server did not sign, or one whose fish the store no longer holds | offers to make a fish                             |
| `swimming`  | the fish is in the tank                                                              | shows it, with its name; the list may report      |
| `hidden`    | reports hid it until the owner looks ([ADR 0004](adr/0004-moderation.md))            | shows it to its maker only, and says so           |
| `removed`   | the owner deleted it: the store keeps a removal record, so this is not `none`        | says so; making a fish answers 409 `fish-removed` |

## Changing your links

A fish's maker may leave a LinkedIn profile, a GitHub account and a site, one of each at most, when making it (`links` in `NewFish`, checked after the parts and before any Redis call) and change them later, while it swims ([ADR 0033](adr/0033-links-on-a-fish.md)). Each kind reads its text in `shared/links.ts`: the value kept, the address it leads to (always https, built by the server but for a site) and what the page shows.

| Step | Checks                                                                                                                                                                                                                                                                        | Refused                                              |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 1    | the count per instance, as on every route ([ADR 0020](adr/0020-command-budget-per-network.md))                                                                                                                                                                                | 429 `too-many`                                       |
| 2    | the body's size, the Origin, the content type, a JSON object: as for making a fish                                                                                                                                                                                            | 400 `bad-request`, 403 `bad-origin`                  |
| 3    | `links` is an object of known kinds and texts                                                                                                                                                                                                                                 | 400 `bad-request`                                    |
| 4    | each text its kind reads; then the word list in what the page would show, no link shortener, nothing that passes for the site's, and none of the owner's own ([ADR 0071](adr/0071-the-owner-s-links-are-his-fish-s-alone.md); on his fish they are taken, which step 6 finds) | 400 `bad-link`, with the kind                        |
| 5    | the cookie's signature                                                                                                                                                                                                                                                        | 403 `no-fish`                                        |
| 6    | Redis: the visitor's fish swims, and the owner did not take its links off                                                                                                                                                                                                     | 403 `no-fish`; 403 `links-locked`                    |
| 7    | the changes of the day of the fish, of the address and of its block (`LIMITS` in `server/rules.ts`)                                                                                                                                                                           | 429 `too-many`                                       |
| 8    | the store, in one step: it still swims, with the number and the name it was read with, and its links not taken off meanwhile                                                                                                                                                  | 403 `no-fish`; 503 `unavailable`; 403 `links-locked` |

- The links sent take the place of the fish's own: an empty text takes its link off, and nothing else of the fish changes, its name included. Nothing else of the body is read.
- No form token: the cookie names one fish, which made the guards of a new fish already; the limits per fish, address and block guard the commands.
- Other visitors see the change as the list's cache renews (`LIST_CACHE`); the answer gives it to the page at once. The owner may take a fish's links off with `npm run moderate`.

## Reporting

```mermaid
sequenceDiagram
    accTitle: Reporting a fish
    accDescr: A visitor with a fish of their own reports another fish by its id. Before any Redis call, the functions check the body's size, the Origin, the content type, a JSON object, the id and the cookie's signature; a report carries no honeypot and no form token. A report of one's own fish gets 204 and counts nothing, whatever that fish's state. In Redis, the reporter's fish must swim. The reports of the day from the address and from its block are counted. A reporter's fish less than a day old counts toward no hide: the fish reported waits for the owner. Otherwise the store judges the report: enough reports from enough networks hide the fish until the owner looks. An id that names no swimming fish gets 404.
    participant page as Page
    participant api as Functions, api/
    participant redis as Redis
    page->>api: POST /api/report, the fish id, with the cookie
    Note over api: size, Origin, type, JSON object, id, cookie signature:<br/>no honeypot, no form token
    Note over api: your own fish, whatever its state: 204, nothing counted
    api->>redis: your fish: it swims
    api->>redis: the reports of the day from the address and its block
    alt your fish is less than a day old
        api->>redis: the fish waits for the owner, nothing counted
    else
        api->>redis: the fish, one report per visitor and fish
        Note over redis: enough reports from enough networks: hidden
    end
    alt no fish swims with that id
        api-->>page: 404
    else
        api-->>page: 204
    end
```

| Step | Checks                                                                                                                     | Refused, or taken without counting                                                                                                                                                                                                                                |
| ---- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | the count per instance, as on every route ([ADR 0020](adr/0020-command-budget-per-network.md))                             | 429 `too-many`                                                                                                                                                                                                                                                    |
| 2    | the body's size, the Origin, the content type, a JSON object: as for making a fish                                         | 400 `bad-request`, 403 `bad-origin`                                                                                                                                                                                                                               |
| 3    | `id` is a fish id                                                                                                          | 400 `bad-request`                                                                                                                                                                                                                                                 |
| 4    | the cookie's signature                                                                                                     | 403 `no-fish`                                                                                                                                                                                                                                                     |
| 5    | the reported fish is the reporter's own                                                                                    | 204, nothing counted, no Redis call, whatever that fish's state                                                                                                                                                                                                   |
| 6    | Redis: the reporter's fish swims                                                                                           | 403 `no-fish`                                                                                                                                                                                                                                                     |
| 7    | the reports of the day from the address and from its block                                                                 | 429 `too-many`                                                                                                                                                                                                                                                    |
| 8    | the reporter's fish is a day old (`REPORTER_MIN_AGE_MS` in `server/rules.ts`), or older; an age that cannot be read is not | the store: 404 `not-found` when the fish does not swim; 204, nothing counted, and the fish waits for the owner unless he restored it and its links have not changed since ([ADR 0054](adr/0054-a-young-fish-s-report-reaches-the-owner.md)); his own always waits |
| 9    | the store: the fish swims, and this visitor has not reported it yet                                                        | 404 `not-found`; 204 when already reported                                                                                                                                                                                                                        |

- No honeypot and no form token: a report carries only an id; a swimming fish of its own, a day old for the report to count, and the limits per address and per block guard it instead.
- Every report that passes step 7 counts on the address's and the block's limits, also one that the store then finds gone or already reported: the limit guards the Redis commands against scripts, and each of those spends commands.
- Enough reports from enough networks hide the fish until the owner looks. How many, and the daily caps: [ADR 0004](adr/0004-moderation.md), [ADR 0007](adr/0007-no-captcha.md) and [ADR 0021](adr/0021-reports-per-block.md).
- The owner's fish is never hidden: a report on it is recorded and it waits for the owner from the first one, who judges it himself (`REPORTS.spared` in `server/rules.ts`, [ADR 0068](adr/0068-the-owner-s-fish.md)).
- The page reports from the list ([The list](design/card-and-list.md#the-list)) and reads the answer as [a new fish's](#making-a-fish).

## Searching

The list's search field ([The list](design/card-and-list.md#the-list)) looks for a fish by its maker's LinkedIn or GitHub link ([ADR 0043](adr/0043-search-by-link.md)). The page reads what the visitor types to one search (`readSearch` in `shared/search.ts`), and asks for it at its one address:

| Typed                                                                                              | Kind       | Finds                                                 |
| -------------------------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------- |
| a LinkedIn address, or a name after `in/`                                                          | `linkedin` | the fish whose LinkedIn link has that name            |
| a GitHub address, or a name after `@`                                                              | `github`   | the fish whose GitHub link has that name, in any case |
| a bare name that both take                                                                         | `name`     | either                                                |
| a bare name only one takes (GitHub's 1 or 2 letters, LinkedIn's hyphens in a row, past 39 letters) | that one's | as above                                              |
| anything else, a site among them                                                                   | none       | the page asks nobody                                  |

- The name in the address is always in lower case. An address that is not a search's own (another case, a site, a name the kind does not take) answers 404 `not-found`, no store call and no edge copy, so each search has one address the edge keeps.
- One store call, a script over the swimming fish: it matches each link as the fish's JSON writes it (`"github":"<name>"`), as text, decoding no fish, and answers `SEARCH_MOST` fish at most (`server/rules.ts`). A hidden or removed fish is not found.
- On top of the count per network of every route, one for searches alone (`SEARCH_LIMITS` in `server/rules.ts`): past it, 429 `too-many` until the day ends. An address that is no search's costs none.

## Health

`GET /api/health` answers `{ "status": "<status>" }`, never the error shape but for the [cache guard](#routes) (400 `bad-request`) and the count per network (429 `too-many`). Only the 200 answers are kept at the edge. The uptime check has two jobs ([Operations](operations.md#incidents-and-keys)): one fails when production is down or its store refuses writes, the other also when something waits for moderation.

| Status          | HTTP | When                                                                                                                                  | Uptime check                                     |
| --------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `ok`            | 200  | the functions and the store answer                                                                                                    | passes                                           |
| `moderation`    | 200  | a hidden fish or a report waits for the owner; it says nothing more in public                                                         | its moderation job fails: GitHub mails the owner |
| `full`          | 503  | this instance saw the store refuse a write for its data size within a day ([ADR 0053](adr/0053-signs-the-store-outgrows-its-plan.md)) | fails                                            |
| `unavailable`   | 503  | the store does not answer                                                                                                             | fails                                            |
| `misconfigured` | 500  | a required setting is missing or malformed in production, `VERCEL_ENV` included ([ADR 0011](adr/0011-environments-and-local-api.md))  | fails                                            |

The edge keeps an `ok` or `moderation` answer for a few minutes (`HEALTH_CACHE` in `server/rules.ts`, [ADR 0002](adr/0002-upstash-redis-over-rest.md)): a fish hidden just now shows as `moderation` only once that copy expires, and the next uptime run after that mails the owner. After the owner's changes, `moderation` lingers the same way.

## What a request costs

Upstash bills a script as one command plus one for each command it runs, and each command of a pipeline on its own ([Upstash](https://upstash.com/docs/redis/overall/billing)); the Free plan allows 500K a month ([ADR 0002](adr/0002-upstash-redis-over-rest.md)). The scripts are in `server/store/redis.ts`.

| Request                                                                                                       | Answer                                                                                                                                                                                     | Commands                       |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| Any route                                                                                                     | refused by the count per instance, or by a check before the store: the request's shape, a forged or expired token, a refused name                                                          | 0                              |
| The list, `GET /api/fish`; health, `GET /api/health`                                                          | each time the edge does not answer it; one more for the list, at most once per `OWNERS_KEPT_MS` in each instance (`OWNERS_RETRY_MS` after a failure), once newer fish fill it: the owner's | 1, or 2                        |
| A fish by its number, `GET /api/fish/{number}`; its page, `/fish/{number}`; its picture, `/fish/{number}.png` | each time the edge does not answer it: a number asked again and again, once per edge lifetime (the `s-maxage` of `LIST_CACHE`, or of `MISSING_CACHE` for none)                             | 1                              |
| A search, `GET /api/search/{kind}/{name}`                                                                     | each time the edge does not answer it: a search made again and again, once per edge lifetime (the `s-maxage` of `MISSING_CACHE`); none past the searches of the day                        | 2                              |
| Your fish, `GET /api/me`                                                                                      | without a signed cookie / with one                                                                                                                                                         | 0 / 1                          |
| A form token, `GET /api/form-token`                                                                           |                                                                                                                                                                                            | 0                              |
| A new fish, `POST /api/fish`                                                                                  | `has-fish`, `fish-removed`                                                                                                                                                                 | 1                              |
| A new fish, `POST /api/fish`                                                                                  | a token already spent                                                                                                                                                                      | 1                              |
| A new fish, `POST /api/fish`                                                                                  | refused by a limit the instance holds full / the first time                                                                                                                                | 1 / 3                          |
| A new fish, `POST /api/fish`                                                                                  | made                                                                                                                                                                                       | 13 to 18                       |
| Your links, `PATCH /api/me`                                                                                   | without a fish's cookie, refused links                                                                                                                                                     | 0                              |
| Your links, `PATCH /api/me`                                                                                   | the fish not swimming, its links taken off by the owner, or the owner's own links asked for another fish                                                                                   | 1                              |
| Your links, `PATCH /api/me`                                                                                   | refused by a limit the instance holds full / the first time                                                                                                                                | 1 / 3                          |
| Your links, `PATCH /api/me`                                                                                   | changed / renumbered or renamed by the owner meanwhile                                                                                                                                     | 15 to 18 / 10 to 13            |
| A report, `POST /api/report`                                                                                  | without a fish's cookie, on the reporter's own fish, a bad id                                                                                                                              | 0                              |
| A report, `POST /api/report`                                                                                  | the reporter's fish not swimming                                                                                                                                                           | 1                              |
| A report, `POST /api/report`                                                                                  | from a fish under a day old, past the limits: the fish gone, or kept by the owner / now waiting for him                                                                                    | 7 to 9 / 8 to 10               |
| A report, `POST /api/report`                                                                                  | refused by a limit the instance holds full / the first time                                                                                                                                | 1 / 3                          |
| A report, `POST /api/report`                                                                                  | past the limits: the fish gone / reported already by this visitor                                                                                                                          | 7 to 9 / 9 to 11               |
| A report, `POST /api/report`                                                                                  | counted, or on the owner's fish / enough blocks but the day's hiding spent, so it waits for the owner / hidden                                                                             | 13 to 18 / 15 to 21 / 18 to 24 |

A cookie whose fish the store no longer holds adds one command to a new fish. Requests already on their way when a counter fills each pay the first time's cost.

The worst cases, at today's values in `server/rules.ts`:

| Who                                   | Commands a day | How                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| one address, in one function instance | about 1,650    | `LIMITS.fishPerAddress.day` fish at 19, `LIMITS.reportsPerAddress` reports at 24, `LIMITS.linksPerAddress` changes of links at 18, the rest of `INSTANCE_LIMITS.perAddressDay` at 2; 1,080 without the fish                                                                                                                                                                         |
| one block, in one function instance   | about 6,320    | the same with `fishPerBlock.day`, `reportsPerBlock`, `linksPerBlock` and `perBlockDay`; 4,420 without the fish                                                                                                                                                                                                                                                                      |
| the tank at its cap                   | 9,500          | `LIMITS.tankPerDay` fish at 19                                                                                                                                                                                                                                                                                                                                                      |
| the Free plan                         | about 16,700   | 500K a month over 30 days                                                                                                                                                                                                                                                                                                                                                           |
| everything but new fish               | about 7,200    | what the cap leaves: some 3,600 visits with a fish (the list and `/api/me`), twice that without; someone who watches asks for the list again now and then (`NEWS_WAIT` in `src/tank/client/news.ts`, [ADR 0074](adr/0074-new-fish-come-in-as-they-are-made.md)), alone in their region one command each; each region's edge answers most lists (`LIST_CACHE`), but see the next row |
| the list, in each edge region         | up to 5,760    | one command per `s-maxage` of `LIST_CACHE` in each region whose edge serves it: Vercel keeps a copy per region ([CDN cache](https://vercel.com/docs/caching/cdn-cache)), maybe one per `Accept-Encoding` too ([ADR 0020](adr/0020-command-budget-per-network.md)). Two busy regions and the tank at its cap pass the Free plan's day                                                |

## Errors

Every error answers JSON `{ "error": "<code>" }`. `bad-name` adds `reason`: one of the page's own checks (`empty`, `too-long`, `bad-character`, `no-letter`, from `shared/name.ts`) or `refused` (a reserved name or the word list: the server does not say which). `has-fish` adds `fish` and `status`, `swimming` or `hidden`, as in `Me`.

| Code           | Status | When                                                                                                                                                                                                                      |
| -------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bad-request`  | 400    | a body too large, the wrong content type, not JSON, a missing or malformed field, the honeypot filled, the [cache guard](#routes) on the routes it covers                                                                 |
| `bad-name`     | 400    | the name is refused                                                                                                                                                                                                       |
| `bad-link`     | 400    | a link is refused: `kind` says which, `reason` why (`too-long`, `not-a-link`, `not-https`, or `refused`: a listed word, a link shortener, a link that passes for the site's, or the owner's own on another fish than his) |
| `bad-origin`   | 403    | on a write: no Origin, or not one of this environment's                                                                                                                                                                   |
| `bad-token`    | 403    | the form token is missing, forged, too fresh, too old or already used                                                                                                                                                     |
| `no-fish`      | 403    | reporting, or changing links, without a fish of your own that swims (a hidden or removed fish can do neither)                                                                                                             |
| `links-locked` | 403    | the owner took this fish's links off (`npm run moderate -- unlink`): they no longer change                                                                                                                                |
| `not-found`    | 404    | no fish swims with that id: unknown, hidden or removed; or no route has that address under `/api`                                                                                                                         |
| `has-fish`     | 409    | this browser already made a fish, which swims or is hidden                                                                                                                                                                |
| `fish-removed` | 409    | this browser's fish was removed by the owner: no new fish                                                                                                                                                                 |
| `too-many`     | 429    | too many fish, reports, changes of links or requests from this network, or changes of this fish's links today; `Retry-After` says when to try again                                                                       |
| `tank-full`    | 429    | the tank took all its new fish of the day; `Retry-After` says when                                                                                                                                                        |
| `server-error` | 500    | a required setting is missing in production, or something broke                                                                                                                                                           |
| `unavailable`  | 503    | the store does not answer                                                                                                                                                                                                 |

`tests/docs.test.ts` checks this table against `ERRORS` in `shared/api.ts`.
