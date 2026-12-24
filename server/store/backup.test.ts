import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newFish } from '../../tests/fixtures.ts';
import { BACKUP_NAME_MAX, oddNames, readBackup, summary } from './backup.ts';
import type { Backup } from './store.ts';

const fish = (id: string, number: number, name = 'Nemo') => ({ ...newFish(name), id, number });
/** The day of the export: no fish is made later. */
const NOW = Date.UTC(2026, 11, 6);
const A = '6f1d2c3b-4a59-4e6f-8a7b-9c0d1e2f3a4b';
const B = '0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d';
const C = 'f0e1d2c3-b4a5-4968-b7a6-958473625140';

const backup: Backup = {
    version: 1,
    made: 4,
    fish: [
        { status: 'swimming', fish: fish(A, 0) },
        { status: 'hidden', fish: fish(B, 1, 'Dory') },
        { status: 'removed', id: C, number: 3 }
    ],
    waiting: [B]
};
const text = (value: unknown) => JSON.stringify(value);
/** A backup of these fish only, none waiting: each case below breaks one rule and no other. */
const only = (...states: unknown[]) => text({ ...backup, fish: states, waiting: [] });

describe('a backup file', () => {
    it('reads back what export wrote', () => {
        expect(readBackup(text(backup), NOW)).toEqual(backup);
        expect(readBackup(only(backup.fish[0]), NOW)).toEqual({ ...backup, fish: [backup.fish[0]], waiting: [] });
    });

    it('reads a backup of version 1, frozen: a backup outlives the code that made it', () => {
        // Never edit backup-v1.json. A fish that gains a field reads it with a default; any other change bumps the
        // version and maps this one (ADR 0017)
        const v1 = readFileSync(new URL('backup-v1.json', import.meta.url), 'utf8');
        const read = readBackup(v1, NOW);
        expect(read?.fish.map((state) => state.status)).toEqual(['swimming', 'hidden', 'removed']);
        expect(read?.fish.map((state) => (state.status === 'removed' ? state.id : state.fish.name))).toEqual([
            'Nemo',
            'Dory',
            C
        ]);
        expect(read?.waiting).toEqual([B]);
    });

    it("reads a fish made a little after the owner's clock, which may run behind", () => {
        const later = { status: 'swimming', fish: { ...fish(A, 0), createdAt: '2026-12-06T01:00:00.000Z' } };
        expect(readBackup(only(later), NOW)?.fish).toEqual([later]);
    });

    it('reads a fish made exactly a day after the import, and counts from 0 to a trillion less one', () => {
        const edge = { status: 'swimming', fish: { ...fish(A, 0), createdAt: '2026-12-07T00:00:00.000Z' } };
        expect(readBackup(only(edge), NOW)?.fish).toEqual([edge]);
        expect(readBackup(text({ ...backup, fish: [], waiting: [], made: 0 }), NOW)?.made).toBe(0);
        expect(readBackup(text({ ...backup, fish: [], waiting: [], made: 999_999_999_999 }), NOW)?.made).toBe(
            999_999_999_999
        );
    });

    it("loads a name today's rules would refuse or change, and lists it: a backup outlives the name rules", () => {
        const long = { status: 'swimming', fish: fish(A, 0, 'Bartholomew Finnegan') };
        const spaced = { status: 'hidden', fish: fish(B, 1, ' Dory') };
        const read = readBackup(text({ ...backup, fish: [long, spaced, backup.fish[2]] }), NOW);
        expect(read?.fish).toEqual([long, spaced, backup.fish[2]]);
        expect(read && oddNames(read)).toEqual([long.fish, spaced.fish]);
        expect(oddNames(backup)).toEqual([]);
    });

    it('keeps a fish whose links the owner took off locked; one without the mark, as older backups, is not', () => {
        const locked = { status: 'hidden', fish: fish(B, 1, 'Dory'), unlinked: true };
        expect(readBackup(text({ ...backup, fish: [backup.fish[0], locked] }), NOW)?.fish).toEqual([
            backup.fish[0],
            locked
        ]);
        expect(readBackup(only(backup.fish[0]), NOW)?.fish[0]).not.toHaveProperty('unlinked');
        // A deleted fish keeps its id and number only
        const deleted = { ...backup.fish[2], unlinked: true };
        expect(readBackup(only(deleted), NOW)?.fish).toEqual([backup.fish[2]]);
    });

    it('keeps only the fields a fish has', () => {
        const more = { status: 'swimming', extra: 1, fish: { ...fish(A, 0), admin: true } };
        expect(readBackup(only(more), NOW)).toEqual({ ...backup, fish: [backup.fish[0]], waiting: [] });
    });

    it.each([
        ['not JSON', '{'],
        ['not an object', text([])],
        ['another version', text({ ...backup, version: 2 })],
        ['a negative count', text({ ...backup, made: -1 })],
        ['a count past what the store writes exactly', text({ ...backup, made: 1e15 })],
        ['a count of a trillion', text({ ...backup, fish: [], waiting: [], made: 1e12 })],
        ['a waiting list that is not a list', text({ ...backup, waiting: 'xyz' })],
        ['a count as text', text({ ...backup, made: '4' })],
        ['a fish with a part out of its list', only({ status: 'swimming', fish: { ...fish(A, 0), eye: '!' } })],
        [
            'a fish with a name longer than any input the site took',
            only({ status: 'swimming', fish: fish(A, 0, 'x'.repeat(BACKUP_NAME_MAX + 1)) })
        ],
        ['a fish with an empty name', only({ status: 'swimming', fish: fish(A, 0, '') })],
        ['a fish with a blank name', only({ status: 'swimming', fish: fish(A, 0, '   ') })],
        ['a fish with a line break in its name', only({ status: 'swimming', fish: fish(A, 0, 'Ne\nmo') })],
        ['a fish with an escape in its name', only({ status: 'swimming', fish: fish(A, 0, '\u001b[2JNemo') })],
        [
            'a fish with a right-to-left override in its name',
            only({ status: 'swimming', fish: fish(A, 0, 'Nemo\u202E') })
        ],
        ['a fish with a zero-width space in its name', only({ status: 'swimming', fish: fish(A, 0, 'Ne\u200Bmo') })],
        ['a fish with a line separator in its name', only({ status: 'swimming', fish: fish(A, 0, 'Ne\u2028mo') })],
        [
            'a fish with a date that is not ISO',
            only({ status: 'swimming', fish: { ...fish(A, 0), createdAt: '5 Dec 2026' } })
        ],
        [
            'a fish made more than a day after the import',
            only({ status: 'swimming', fish: { ...fish(A, 0), createdAt: '2026-12-07T00:00:00.001Z' } })
        ],
        ['a hidden fish that does not wait', only({ status: 'hidden', fish: fish(B, 1, 'Dory') })],
        ['an unknown status', only({ status: 'eaten', fish: fish(A, 0) })],
        ['a links lock that is not true', only({ status: 'swimming', fish: fish(A, 0), unlinked: 'yes' })],
        ['a deleted fish with a links lock not true', only({ ...backup.fish[2], unlinked: 1 })],
        [
            'a links lock on a fish that still has links: an unlink during the export',
            only({ status: 'swimming', fish: { ...fish(A, 0), links: { github: 'Nexlein' } }, unlinked: true })
        ],
        ['an id that is not a fish id', only({ status: 'removed', id: 'nemo', number: 0 })],
        ['a fish whose id is not a fish id', only({ status: 'swimming', fish: fish('nemo', 0) })],
        ['an id twice', only(backup.fish[0], { status: 'removed', id: A, number: 2 })],
        ['a number twice', only(backup.fish[0], { status: 'removed', id: C, number: 0 })],
        ['a number not yet taken', text({ ...backup, made: 3 })],
        ['a deleted fish waiting', text({ ...backup, waiting: [B, C] })],
        ['a fish that waits twice', text({ ...backup, waiting: [B, B] })]
    ])('refuses %s', (_case, content) => {
        expect(readBackup(content, NOW)).toBeUndefined();
    });

    it('sums up its fish by state, and the next number', () => {
        expect(summary(backup)).toBe('3 fish (1 swimming, 1 hidden, 1 deleted), the next one #4');
    });
});
