// The numbers of the ADRs, once: the guards, the limits, the reports and the caches read them from here, and the stores
// take them as arguments, so the memory store and the Redis scripts can never disagree.

/** Largest request body, in bytes ([ADR 0007](../docs/adr/0007-no-captcha.md)). */
export const BODY_MAX = 2048;

/** A form token is valid from 3 seconds to 30 minutes after it was issued ([ADR 0007](../docs/adr/0007-no-captcha.md)). */
export const TOKEN_MIN_AGE_MS = 3000;
export const TOKEN_MAX_AGE_MS = 30 * 60 * 1000;

/** The "my fish" cookie lives 400 days, renewed on each visit ([ADR 0003](../docs/adr/0003-one-fish-per-browser-signed-cookie.md)). */
export const COOKIE_MAX_AGE_S = 400 * 24 * 60 * 60;
