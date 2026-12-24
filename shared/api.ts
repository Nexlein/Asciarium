// The API's shapes, for the page and the server alike: what each route takes and answers, and every error code with
// its HTTP status. docs/api.md draws the same contract; the guards themselves are docs/adr/0007-no-captcha.md.
import type { Fish, FishParts } from './fish.ts';
import { readFish } from './fish.ts';
import { fieldsOf } from './json.ts';
import type { LinkError, LinkKind } from './links.ts';
import type { NameError } from './name.ts';
import { MINUTE_MS } from './time.ts';

/** How many fish the list holds, the owner's aside: the latest, or every fish that swims while they are fewer
 * ([ADR 0002](../docs/adr/0002-upstash-redis-over-rest.md)). */
export const LIST_SIZE = 60;

/** `GET /api/fish`: the latest fish, the highest number first. */
export interface FishList {
    fish: Fish[];
}

/** The fish of a `FishList` answer, each one whole (readFish), or undefined when the answer is not a list. */
export function readFishList(value: unknown): Fish[] | undefined {
    const fish = fieldsOf(value)?.fish;
    return Array.isArray(fish) ? fish.map((item) => readFish(item)).filter((item) => item !== undefined) : undefined;
}

/** Where `GET /api/fish/{number}` answers: this, and the number. */
export const FOUND_PATH = '/api/fish/';

/** Where `GET /api/search/{kind}/{name}` answers: this, then the search (shared/search.ts). It answers a `FishList`:
 * the swimming fish with that link. */
export const SEARCH_PATH = '/api/search/';

/** `GET /api/fish/{number}`: the swimming fish with that public number. */
export interface FoundFish {
    fish: Fish;
}

/** The fish of a `FoundFish` answer, whole (readFish), or undefined when the answer is not one. */
export function readFoundFish(value: unknown): Fish | undefined {
    return readFish(fieldsOf(value)?.fish);
}

/** A `Me` answer, or undefined when it is not one. */
export function readMe(value: unknown): Me | undefined {
    const fields = fieldsOf(value);
    if (fields?.status === 'none' || fields?.status === 'removed') return { status: fields.status };
    if (fields?.status !== 'swimming' && fields?.status !== 'hidden') return undefined;
    const fish = readFish(fields.fish);
    return fish && { status: fields.status, fish };
}

/** `POST /api/fish`: the body. `website` is the honeypot, a field people never see: only a script fills it. The token
 * comes from `GET /api/form-token`. */
export interface NewFish extends FishParts {
    name: string;
    token: string;
    website: string;
    /** Its links as the visitor typed them, an empty text for none; the whole field may be left out. */
    links?: SentLinks;
}

/** Links as a visitor types them: one text per kind, an empty one for none ([ADR
 * 0033](../docs/adr/0033-links-on-a-fish.md)). */
export type SentLinks = Partial<Record<LinkKind, string>>;

/** `PATCH /api/me`: the visitor's own fish takes these links in place of its own, while it swims. 200 with the fish
 * as `Me` has it. */
export interface LinksChange {
    links: SentLinks;
}

/** `POST /api/fish`, 201: the new fish. The answer also sets the "my fish" cookie. */
export interface Created {
    fish: Fish;
}

/** `GET /api/me`: the visitor's own fish, found by the cookie. A 409 `has-fish` carries a swimming or hidden one the
 * same way. */
export type Me =
    /** No cookie, one this server did not sign, or one whose fish the store no longer holds. */
    | { status: 'none' }
    | { status: 'swimming'; fish: Fish }
    /** Hidden by reports until the owner looks: only its maker still sees it. */
    | { status: 'hidden'; fish: Fish }
    /** Deleted by the owner, who leaves a removal record: the cookie stays, and no new fish can be made. */
    | { status: 'removed' };

/** The visitor's own fish as the API sends it: swimming, or hidden by reports. */
export type OwnFish = Extract<Me, { fish: Fish }>;

/** The visitor's own fish while the API sends one (swimming, or hidden by reports); undefined for none, or removed. */
export function fishOf(me: Me | undefined): Fish | undefined {
    return me && 'fish' in me ? me.fish : undefined;
}

/** `POST /api/report`: the body. 204 when taken, and again when this visitor had already reported that fish. */
export interface Report {
    id: string;
}

/** The most store calls a change of links takes one after another (`changeLinks` in server/routes/me.ts): the fish,
 * the day's count of changes, then the change itself. */
export const LINKS_STORE_CALLS = 3;

/** `GET /api/form-token`. */
export interface FormToken {
    token: string;
}

/** A form token is valid from 3 seconds to 30 minutes after it was issued ([ADR 0007](../docs/adr/0007-no-captcha.md)).
 * The server spends it before it counts the limits, so a create refused by a limit has spent it: each attempt needs a
 * fresh token, sent once it is old enough. */
export const TOKEN_MIN_AGE_MS = 3000;
export const TOKEN_MAX_AGE_MS = 30 * MINUTE_MS;

/** The longest the server waits for each call to its store before it answers 503 `unavailable`. */
export const STORE_WAIT_MS = 5000;

/** The most store calls a new fish takes one after another (`createFish` in server/routes/fish.ts): the fish its
 * cookie names, the token, the limits, then the fish itself. The page waits for them all: a make it gave up on could
 * have made the fish, and its answer carries the cookie. */
export const MAKE_STORE_CALLS = 4;

/** The most store calls a report takes one after another (`report` in server/routes/report.ts): the reporter's fish,
 * the limits, then the report itself. The page waits for them all, as for a new fish. */
export const REPORT_STORE_CALLS = 3;

/** `GET /api/health`: 200 with "ok", or with "moderation" while a hidden fish or a report waits for the owner; 503
 * with "full" while this instance saw the store refuse a write for its data size, or "unavailable" when the store does
 * not answer; 500 with "misconfigured" when a required setting is missing in production. Never the error shape.
 * Anything but "ok" fails the uptime check. */
export interface Health {
    status: 'ok' | 'moderation' | 'full' | 'unavailable' | 'misconfigured';
}

/** Every error code and its HTTP status. */
export const ERRORS = {
    /** A body too large, the wrong content type, not JSON, a missing or malformed field, the honeypot filled, or a
     * request the cache guard refuses (`refuseUncached`, server/http.ts). */
    'bad-request': 400,
    /** The name is refused: `reason` says why. */
    'bad-name': 400,
    /** A link is refused: `kind` says which, `reason` why. */
    'bad-link': 400,
    /** On a write: no Origin, or not one of this environment's. */
    'bad-origin': 403,
    /** The form token is missing, forged, too fresh, too old or already used. */
    'bad-token': 403,
    /** Reporting, and changing links, take a fish of your own that swims: not a hidden or a removed one. */
    'no-fish': 403,
    /** The owner took this fish's links off: they no longer change. */
    'links-locked': 403,
    'not-found': 404,
    /** This browser already made a fish: `fish` is that one, and `status` says whether it swims or is hidden. */
    'has-fish': 409,
    /** This browser's fish was removed by the owner: no new fish. */
    'fish-removed': 409,
    /** Too many fish or reports from this network, or too many changes of a fish's links today: wait for Retry-After.
     */
    'too-many': 429,
    /** The tank took all its new fish of the day: wait for Retry-After. */
    'tank-full': 429,
    /** A required setting is missing in production, or something broke. */
    'server-error': 500,
    /** The store does not answer. */
    unavailable: 503
} as const;

type ApiErrorCode = keyof typeof ERRORS;

/** Why the server refuses a name: one of the page's own checks, or "refused", a word it keeps to itself. */
export type NameRefusal = NameError | 'refused';

/** Why the server refuses a link: one of the page's own checks, or "refused", a word or an address it keeps to itself.
 */
export type LinkRefusal = LinkError | 'refused';

/** An error answer. Only "bad-name", "bad-link" and "has-fish" carry more than the code: "has-fish", the fish as `Me`
 * has it. */
export type ApiError =
    | { error: Exclude<ApiErrorCode, 'bad-name' | 'bad-link' | 'has-fish'> }
    | { error: 'bad-name'; reason: NameRefusal }
    | { error: 'bad-link'; kind: LinkKind; reason: LinkRefusal }
    | ({ error: 'has-fish' } & OwnFish);
