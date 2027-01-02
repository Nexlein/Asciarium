// The tank's words in the page's language (docs/design/who-swims.md, "Fish on the page"; docs/design/card-and-list.md,
// "The card" and "The list"): how many fish swim, the sentence a screen reader reads for the whole tank, one described
// image (docs/adr/0010-accessibility-and-motion.md), a fish's date and marks on its card, a fish read aloud from the
// list, a report asked for and what became of it, where the visitor's own fish stands, the words of making one, the day
// on a fish's picture, the line for the fish a link names (docs/adr/0039-a-link-to-a-fish.md), and what became of
// copying its link.
import type { LinkRefusal, Me, NameRefusal } from '../../shared/api.ts';
import type { ColouredPart, Fish, FishParts, ShapedPart } from '../../shared/fish.ts';
import { SHAPED } from '../../shared/fish.ts';
import type { LinkKind } from '../../shared/links.ts';
import { NAME_MAX } from '../../shared/name.ts';
import { isOwners, ownersTag } from '../../shared/owner.ts';
import { DAY_MS } from '../../shared/time.ts';
import type { Lang } from '../core/lang.ts';
import { LOCALES } from '../core/lang.ts';
import { WORDS } from '../i18n/dictionaries.ts';
import type { Member } from './world/school/cast.ts';
import type { Doing } from './world/sim.ts';
import { colourOf } from './colours/colours.ts';
import type { LinksOutcome, MakeOutcome, ReportResult } from './client/client.ts';

/** How many names the described image gives: past this, "including" the first ones. */
const NAMED = 3;

/** Whether a count takes the language's singular: 1 in English, 0 and 1 in French (every caller says 0 apart); a
 * French million ('many') takes the plural. */
function isOne(count: number, lang: Lang): boolean {
    return new Intl.PluralRules(LOCALES[lang]).select(count) === 'one';
}

/** The sentence for a count: one of its own for none, one for a single one, and for the rest one with their number in
 * place of `{count}`. */
function counted(count: number, lang: Lang, [none, one, other]: readonly [string, string, string]): string {
    if (count === 0) return none;
    return isOne(count, lang) ? one : other.replace('{count}', String(count));
}

/** "24 fish", "1 fish", or the empty tank's line. */
export function countText(count: number, lang: Lang): string {
    const words = WORDS[lang].tank;
    return counted(count, lang, [words.empty, words.countOne, words.countOther]);
}

/** Said once a pinch of food has fallen in: "3 fish come to eat.", "1 fish comes to eat.", or that none is hungry. */
export function fedText(count: number, lang: Lang): string {
    const words = WORDS[lang].tank;
    return counted(count, lang, [words.fedNone, words.fedOne, words.fedOther]);
}

/** Said when a pinch drops nothing: the water holds all the crumbs it can. */
export function fullText(lang: Lang): string {
    return WORDS[lang].tank.fedFull;
}

/** The line shown, and read, when the list cannot be had. */
export function loadErrorText(lang: Lang): string {
    return WORDS[lang].tank.error;
}

/** The described image: every name up to three, else "including" the first three. `names` in the cast's order: the
 * visitor's fish, the newest, then the others. */
export function describedText(names: readonly string[], lang: Lang): string {
    const words = WORDS[lang].tank;
    if (names.length === 0) return words.empty;
    const list = new Intl.ListFormat(LOCALES[lang], { type: 'conjunction' });
    const template = isOne(names.length, lang)
        ? words.describedOne
        : names.length <= NAMED
          ? words.describedFew
          : words.describedMany;
    return template.replace('{count}', String(names.length)).replace('{names}', list.format(names.slice(0, NAMED)));
}

/** The visitor's calendar day at this time, as midnight UTC of that date: two such days are a whole number of days
 * apart, even across a clock change. */
function calendarDay(time: number): number {
    const day = new Date(time);
    return Date.UTC(day.getFullYear(), day.getMonth(), day.getDate());
}

/** The day a fish was made, in the visitor's time zone, as digits: "2026-12-03". */
export function dateText(createdAt: string): string {
    return new Date(calendarDay(Date.parse(createdAt))).toISOString().slice(0, 10);
}

/** How many days a fish has been in the tank, by the calendar so it agrees with its date. 0 on the day it was made,
 * and when the visitor's clock runs behind the server's. */
function daysIn(createdAt: string, now: number): number {
    return Math.max(0, Math.round((calendarDay(now) - calendarDay(Date.parse(createdAt))) / DAY_MS));
}

/** A fish's days in the tank, short: "10 d", "10 j"; "today" on the day it was made. */
export function daysText(createdAt: string, now: number, lang: Lang): string {
    const words = WORDS[lang].tank;
    const days = daysIn(createdAt, now);
    return days === 0 ? words.daysToday : words.days.replace('{count}', String(days));
}

/** A fish's number, as its language writes it: "#12", "n° 12". */
export function numberText(number: number, lang: Lang): string {
    return WORDS[lang].tank.number.replace('{number}', String(number));
}

/** A fish's marks: "Your fish" for the visitor's own, "Newest" for the newest. */
export function marksText({ own, newest }: Pick<Member, 'own' | 'newest'>, lang: Lang): string[] {
    const words = WORDS[lang].tank;
    return [...(own ? [words.yours] : []), ...(newest ? [words.newest] : [])];
}

/** What a fish's states are, quieter than its marks: "Hidden" for the visitor's own while reports hide it, "Reported"
 * once the visitor reported it on this visit. */
export function statesText({ hidden, reported }: Pick<Member, 'hidden' | 'reported'>, lang: Lang): string[] {
    const words = WORDS[lang].tank;
    return [...(hidden ? [words.hidden] : []), ...(reported ? [words.reported] : [])];
}

/** A fish's name put in a line: as it is, never read as a replacement pattern ("$&"). */
function named(template: string, name: string): string {
    return template.replace('{name}', () => name);
}

/** The question before a report: "Report Nemo? Enough reports hide a fish until it is checked." */
export function askText(fish: Pick<Fish, 'name' | 'number'>, lang: Lang): string {
    const words = WORDS[lang].tank;
    return named(isOwners(fish) ? words.reportAskOwners : words.reportAsk, fish.name);
}

/** What became of a report, said once it is done. The visitor's own fish swimming no more is said by ownText. */
export function reportText(outcome: Exclude<ReportResult, 'no-fish'>, name: string, lang: Lang): string {
    const words = WORDS[lang].tank;
    const said = {
        reported: named(words.reportDone, name),
        'too-many': words.reportTooMany,
        gone: words.reportGone,
        failed: words.reportFailed
    };
    return said[outcome];
}

/** Where the visitor's own fish stands, when it is not swimming as any other: hidden by reports, or removed. Empty
 * otherwise. */
export function ownText(status: Me['status'], lang: Lang): string {
    const words = WORDS[lang].tank;
    if (status === 'hidden') return words.ownHidden;
    return status === 'removed' ? words.ownRemoved : '';
}

/** The day a fish was made, in words, in the visitor's time zone as the digits, or in one given: "3 December 2026",
 * "3 décembre 2026"; the first of the month as the language writes it, "1er" in French. */
export function longDateText(createdAt: string, lang: Lang, timeZone?: string): string {
    const format = new Intl.DateTimeFormat(LOCALES[lang], { dateStyle: 'long', timeZone });
    const parts = format.formatToParts(Date.parse(createdAt));
    const first = WORDS[lang].tank.firstOfMonth;
    return parts.map(({ type, value }) => (type === 'day' && value === '1' ? first : value)).join('');
}

/** A fish's days in the tank, in words: "3 days in the tank", "3 jours dans l'aquarium"; "day" for one; "arrived
 * today" on the day it was made. */
export function longDaysText(createdAt: string, now: number, lang: Lang): string {
    const words = WORDS[lang].tank;
    const days = daysIn(createdAt, now);
    if (days === 0) return words.longDaysToday;
    const template = isOne(days, lang) ? words.longDaysOne : words.longDaysOther;
    return template.replace('{count}', String(days));
}

/** The day a fish came, on its picture (postcard.ts), or on its link's, in UTC (server/picture/draw.ts): "In the tank
 * since 3 December 2026". */
export function sinceText(createdAt: string, lang: Lang, timeZone?: string): string {
    return WORDS[lang].tank.since.replace('{date}', () => longDateText(createdAt, lang, timeZone));
}

/** What a fish is up to: "Hungry", "Following Nemo". `nameOf` gives the name of the fish it is about; one no longer
 * there, it swims about. */
export function doingText(doing: Doing, nameOf: (id: string) => string | undefined, lang: Lang): string {
    const words = WORDS[lang].tank.doing;
    if (doing.kind === 'leads') return words.leads.replace('{count}', String(doing.count));
    const template = doing.kind === 'looks' ? words.looks[doing.at] : words[doing.kind];
    // A creature or the mouse has its word; a fish, its name
    if (!('id' in doing) || (doing.kind === 'looks' && doing.at !== 'fish')) return template;
    const name = nameOf(doing.id);
    return name === undefined ? words.swims : named(template, name);
}

/** A fish's row in the list, read aloud as one line, in the words the row shows (label in name, WCAG 2.5.3): "Nemo,
 * #12, 3 December 2026, 3 days in the tank, Your fish", then its states; and for the one chosen, what it is up to, as
 * its card says (`doing`). */
export function spokenText(member: Member, now: number, lang: Lang, doing = ''): string {
    const { name, number, createdAt } = member.fish;
    return [
        name,
        numberText(number, lang),
        longDateText(createdAt, lang),
        longDaysText(createdAt, now, lang),
        ...ownersTag(member.fish),
        ...marksText(member, lang),
        ...statesText(member, lang),
        ...(Object.keys(member.fish.links ?? {}).length > 0 ? [WORDS[lang].links.has] : []),
        ...(doing ? [doing] : [])
    ].join(', ');
}

/** A hue's colour name for this part: "red"; French agrees the tail's with "queue". */
export function colourText(hue: number, part: ColouredPart, lang: Lang): string {
    const words = WORDS[lang].maker;
    return (part === 'tail' ? words.tailColours : words.colours)[colourOf(hue)];
}

/** A fish drawn at random, part by part, as the maker says it to screen readers: "Tail: curly, blue. Body: scaly, no
 * colour. Eye: big, red. Size: large." The names are the fields' own, in lower case; the tail's colour agrees with
 * it. */
export function drawnText(fish: FishParts, lang: Lang): string {
    const words = WORDS[lang].maker;
    const lower = (text: string) => text.toLocaleLowerCase(LOCALES[lang]);
    const colour = (part: ColouredPart) => {
        const hue = fish.colours[part];
        return hue === 'ink' ? lower(words.ink) : colourText(hue, part, lang);
    };
    // Each part in its own words: a part missing here fails the typecheck
    const said: Record<ShapedPart, string> = {
        tail: `${lower(words.tails[fish.tail])}, ${colour('tail')}`,
        body: `${lower(words.bodies[fish.body])}, ${colour('body')}`,
        eye: `${lower(words.eyes[fish.eye])}, ${colour('eye')}`,
        size: lower(words.sizes[fish.size])
    };
    return SHAPED.map((part) => words.drawn.replace('{part}', words[part]).replace('{value}', said[part])).join(' ');
}

/** The name's length against its longest: "5/16". */
export function nameCountText(count: number, lang: Lang): string {
    return WORDS[lang].maker.count.replace('{count}', String(count)).replace('{max}', String(NAME_MAX));
}

/** Why a name is refused: by the rules the page checks as it is typed, or by the server's word list ("refused"). */
export function nameErrorText(reason: NameRefusal, lang: Lang): string {
    const words = WORDS[lang].maker;
    const said = {
        empty: words.empty,
        'too-long': words.tooLong.replace('{max}', String(NAME_MAX)),
        'bad-character': words.badCharacter,
        'no-letter': words.noLetter,
        refused: words.refused
    };
    return said[reason];
}

/** The line under the count when a name or a link was refused once the maker was closed: the fish was not added. */
export function notAddedText(refused: 'name' | 'link', lang: Lang): string {
    return refused === 'name' ? WORDS[lang].maker.notAdded : WORDS[lang].links.notAdded;
}

/** What stopped a new fish, said in the maker: too many from this network, the tank full for the day, or no answer. */
export function makeFailedText(
    outcome: Extract<MakeOutcome['outcome'], 'too-many' | 'tank-full' | 'failed'>,
    lang: Lang
): string {
    const words = WORDS[lang].maker;
    const said = { 'too-many': words.tooMany, 'tank-full': words.tankFull, failed: words.failed };
    return said[outcome];
}

/** The line under the count for the fish the page's link names, once it swims in sight, its card open: "Here is Nemo,
 * #42." */
export function linkedHereText({ name, number }: Pick<Fish, 'name' | 'number'>, lang: Lang): string {
    return named(WORDS[lang].tank.linkedHere.replace('{number}', numberText(number, lang)), name);
}

/** What came of a search by link, said under its field: how many fish have the link (docs/adr/0043-search-by-link.md),
 * none being said apart. */
export function searchFoundText(count: number, lang: Lang): string {
    const words = WORDS[lang].tank;
    return counted(count, lang, [words.searchNone, words.searchFoundOne, words.searchFoundOther]);
}

/** The line under the count when no fish swims with the number the page's link names: "Fish #42 is no longer in the
 * tank." */
export function linkedGoneText(number: number, lang: Lang): string {
    return WORDS[lang].tank.linkedGone.replace('{number}', numberText(number, lang));
}

/** A Download button, or its menu, named after its fish to a screen reader: "Download (Bulle)". */
export function downloadName(name: string, lang: Lang): string {
    return `${WORDS[lang].tank.download} (${name})`;
}

/** The line under the count once the visitor's new fish swims: "Your fish Bulle swims in the tank." */
export function madeText(name: string, lang: Lang): string {
    return named(WORDS[lang].maker.made, name);
}

/** What the share menu takes with the link of the visitor's new fish: "My fish Bulle swims in Asciarium." */
export function shareText(name: string, lang: Lang): string {
    return named(WORDS[lang].maker.shareSays, name);
}

/** The button that shows the visitor's new fish to someone, by the share menu or by a copy of its link. */
export function shareButtonText(menu: boolean, lang: Lang): string {
    return menu ? WORDS[lang].maker.share : WORDS[lang].tank.copyLink;
}

/** The same button to a screen reader, named after its fish, "Copy link (Bulle)": the list's foot has a "Copy link" of
 * its own, for the fish chosen there. */
export function shareButtonName(menu: boolean, name: string, lang: Lang): string {
    return `${shareButtonText(menu, lang)} (${name})`;
}

/** Why a link was refused, said under its field: too long, no address of its kind, not https, or a word or an address
 * the server keeps to itself. */
export function linkErrorText(kind: LinkKind, reason: LinkRefusal, lang: Lang): string {
    const words = WORDS[lang].links;
    const said = {
        'too-long': words.tooLong,
        'not-a-link': words.notA[kind],
        'not-https': words.notHttps,
        refused: words.refused
    };
    return said[reason];
}

/** What became of the links sent, said in their pane's foot; a refused one is said under its field (linkErrorText),
 * and this only under the count, once the pane was closed. */
export function linksText(outcome: LinksOutcome['outcome'], lang: Lang): string {
    const words = WORDS[lang].links;
    const said = {
        saved: words.saved,
        'bad-link': words.notSaved,
        'no-fish': words.noFish,
        'too-many': words.tooMany,
        'links-locked': words.locked,
        failed: words.failed
    };
    return said[outcome];
}

/** The maker's tab for the links, with how many are typed: "Links", "Links (2)". */
export function linksTabText(count: number, lang: Lang): string {
    const words = WORDS[lang].links;
    return count === 0 ? words.tab : words.tabCount.replace('{count}', String(count));
}

/** How a fish's links are named for screen readers, in the list: "Nemo's links". */
export function linksOfText(name: string, lang: Lang): string {
    return named(WORDS[lang].links.of, name);
}
