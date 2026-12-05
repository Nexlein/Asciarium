// The "my fish" cookie: `v1.<fish id>.<HMAC>` ([ADR 0003](../docs/adr/0003-one-fish-per-browser-signed-cookie.md)).
// It is checked in constant time before any Redis call; while the key rotates, the previous key passes too, and the
// cookie is signed again with the new one.
import { isFishId } from '../shared/fish.ts';
import { COOKIE_MAX_AGE_S } from './rules.ts';
import { sameSignature, sign } from './sign.ts';

export interface CookieSettings {
    /** `__Host-fish` on every deployment; `fish` on the local API only (ADR 0011). */
    name: string;
    secure: boolean;
    key: Uint8Array;
    previousKey?: Uint8Array;
}

/** A cookie that passed: the fish it names, and whether it must be signed again with the current key. */
export interface MyCookie {
    id: string;
    resign: boolean;
}

function value(id: string, key: Uint8Array): string {
    return `v1.${id}.${sign(key, `v1.${id}`)}`;
}

/** The fish named by a valid cookie in a `Cookie` request header, or undefined. */
export function readCookie(header: string | null, settings: CookieSettings): MyCookie | undefined {
    const raw = header
        ?.split(';')
        .map((pair) => pair.trim())
        .find((pair) => pair.startsWith(`${settings.name}=`))
        ?.slice(settings.name.length + 1);
    const [version, id, signature, ...rest] = raw?.split('.') ?? [];
    if (version !== 'v1' || !isFishId(id) || signature === undefined || rest.length > 0) return undefined;
    if (sameSignature(raw ?? '', value(id, settings.key))) return { id, resign: false };
    if (settings.previousKey && sameSignature(raw ?? '', value(id, settings.previousKey))) return { id, resign: true };
    return undefined;
}

/** The `Set-Cookie` header that gives (or renews) a fish to this browser. */
export function setCookie(id: string, settings: CookieSettings): string {
    const attributes = [`Max-Age=${COOKIE_MAX_AGE_S}`, 'Path=/', 'HttpOnly', 'SameSite=Strict'];
    if (settings.secure) attributes.push('Secure');
    return [`${settings.name}=${value(id, settings.key)}`, ...attributes].join('; ');
}
