// Who is asking, as keyed hashes of their network only ([ADR 0006](../docs/adr/0006-ip-hash-24-hours.md)): the IP comes
// from `x-vercel-forwarded-for`, which Vercel sets (a client's `x-forwarded-for` is never read), is cut to its network
// and hashed with the IP key and the UTC date, so hashes from two days cannot be linked. Nothing keeps the IP itself.
import { isIPv4, isIPv6 } from 'node:net';
import { sign } from './sign.ts';

/** The two sizes the limits count by ([ADR 0007](../docs/adr/0007-no-captcha.md)): one address (IPv4, or an IPv6 /64,
 * which one connection holds whole) and its block (IPv4 /24, IPv6 /48). */
export interface Network {
    address: string;
    block: string;
}

/** Requests whose address is missing or unreadable share one network: the limits still hold for them. */
const UNKNOWN: Network = { address: 'unknown', block: 'unknown' };

/** The hex groups of one side of `::`, as numbers. */
function hexGroups(part: string): number[] {
    return part === '' ? [] : part.split(':').map((group) => Number.parseInt(group, 16));
}

/** The eight groups of an IPv6 address (already checked by `isIPv6`), as numbers, or undefined. */
function ipv6Groups(ip: string): number[] | undefined {
    // A dotted IPv4 tail (::1.2.3.4, 64:ff9b::1.2.3.4) is two groups
    const hex = ip.replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) =>
        [(Number(a) << 8) | Number(b), (Number(c) << 8) | Number(d)].map((group) => group.toString(16)).join(':')
    );
    const [head = '', tail, ...more] = hex.split('::');
    if (more.length > 0) return undefined;
    const front = hexGroups(head);
    const back = tail === undefined ? [] : hexGroups(tail);
    const groups =
        tail === undefined
            ? front
            : [...front, ...Array.from({ length: 8 - front.length - back.length }, () => 0), ...back];
    return groups.length === 8 && groups.every((group) => Number.isInteger(group) && group >= 0 && group <= 0xffff)
        ? groups
        : undefined;
}

function ipv4Network(ip: string): Network {
    return { address: ip, block: `${ip.split('.').slice(0, 3).join('.')}.0/24` };
}

/** The networks of a client IP. An IPv4 address mapped into IPv6 counts as IPv4. */
export function networksOf(ip: string | null | undefined): Network {
    const address = ip?.trim().toLowerCase() ?? '';
    if (isIPv4(address)) return ipv4Network(address);
    if (!isIPv6(address) || address.includes('%')) return UNKNOWN;
    const groups = ipv6Groups(address);
    if (!groups) return UNKNOWN;
    // ::ffff:a.b.c.d in any spelling (0:0:0:0:0:ffff:a.b.c.d, ::ffff:cb00:7107) is an IPv4 address
    if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) {
        const [high = 0, low = 0] = groups.slice(6);
        return ipv4Network([high >> 8, high & 0xff, low >> 8, low & 0xff].join('.'));
    }
    const prefix = (count: number) =>
        groups
            .slice(0, count)
            .map((group) => group.toString(16))
            .join(':');
    return { address: `${prefix(4)}::/64`, block: `${prefix(3)}::/48` };
}

/** The networks of the client that sent a request, from the header Vercel sets (the first address of the list). */
export function clientNetworks(request: Request): Network {
    return networksOf(request.headers.get('x-vercel-forwarded-for')?.split(',')[0]);
}

/** An hour and a day, in seconds: the windows of the limits. */
export const HOUR_S = 60 * 60;
export const DAY_S = 24 * HOUR_S;

/** When the window of `windowS` seconds that holds `now` ends, in milliseconds: UTC hours and days start at multiples
 * of their length. */
export function windowEnd(now: number, windowS: number): number {
    const windowMs = windowS * 1000;
    return (Math.floor(now / windowMs) + 1) * windowMs;
}

/** The UTC day of a moment: `YYYY-MM-DD`. */
export function utcDay(now: number): string {
    return new Date(now).toISOString().slice(0, 10);
}

/** The UTC hour of a moment: `YYYY-MM-DDTHH`. */
export function utcHour(now: number): string {
    return new Date(now).toISOString().slice(0, 13);
}

/** A network as Redis may keep it: keyed with the IP key and the UTC day of `now`. */
export function hashNetwork(key: Uint8Array, network: string, now: number): string {
    return sign(key, `${utcDay(now)}|${network}`).slice(0, 22);
}
