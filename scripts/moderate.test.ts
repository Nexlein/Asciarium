import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawFish } from '../shared/fish.ts';
import { DAY_MS } from '../shared/time.ts';
import { REPORTS } from '../server/rules.ts';
import { MemoryStore } from '../server/store/memory.ts';
import type { OwnerOutcome } from '../server/store/store.ts';
import { StoreUnavailable } from '../server/store/store.ts';
import type { Io } from './moderate.ts';
import { errorText, moderate, readEnv, writeWhole } from './moderate.ts';
import { newFish } from '../tests/fixtures.ts';

const USAGE =
    'Usage: npm run moderate -- list | find <number>... | hide <id or number>... | delete <id or number>... | ' +
    'restore <id>... | unlink <id>... | swap <id> <id> | rename <id or number> <name> | export <file> | import <file>';

/** A terminal that answers every question with `yes`, and keeps what was printed and asked, and the files written. */
function terminal(yes = true): Io & { printed: string[]; asked: string[]; files: Map<string, string> } {
    const printed: string[] = [];
    const asked: string[] = [];
    const files = new Map<string, string>();
    return {
        printed,
        asked,
        files,
        ask: (question) => {
            asked.push(question);
            return Promise.resolve(yes);
        },
        print: (text) => {
            printed.push(text);
        },
        read: (file) => {
            const text = files.get(file);
            const missing = Object.assign(new Error(`${file}: no such file`), { code: 'ENOENT' });
            return text === undefined ? Promise.reject(missing) : Promise.resolve(text);
        },
        write: (file, text) => {
            files.set(file, text);
            return Promise.resolve();
        }
    };
}

/** A store with a swimming, a hidden and a deleted fish. */
async function threeFish(): Promise<MemoryStore> {
    const store = new MemoryStore();
    await store.create(newFish('Nemo'));
    await store.hide((await store.create(newFish('Dory'))).id);
    await store.remove((await store.create(newFish('Gone'))).id);
    return store;
}

describe('npm run moderate', () => {
    it('says when nothing waits', async () => {
        const io = terminal();
        expect(await moderate(['list'], new MemoryStore(), io)).toBe(0);
        expect(io.printed).toEqual(['Nothing waits for you.']);
    });

    it('lists what waits: number, name, drawing, state, id', async () => {
        const store = new MemoryStore();
        const fish = await store.create(newFish());
        await store.hide(fish.id);
        const io = terminal();
        expect(await moderate(['list'], store, io)).toBe(0);
        expect(io.printed).toEqual([`#0  Nemo  ${drawFish(fish)}  hidden  ${fish.id}  reported from 0 blocks`]);
    });

    it('lists who reported each fish that waits, under its links: number, name, state, id', async () => {
        const store = new MemoryStore();
        const target = await store.create({ ...newFish('Target'), links: { github: 'Nexlein' } });
        const troll = await store.create(newFish('Troll'));
        const gone = await store.create(newFish('Gone'));
        for (const [reporter, block] of [
            [troll, 'n1'],
            [gone, 'n2']
        ] as const) {
            const blockYesterday = `${block}-yesterday`;
            await store.report({
                target: target.id,
                reporter: reporter.id,
                block,
                blockYesterday,
                now: Date.now(),
                ...REPORTS
            });
        }
        await store.hide(target.id);
        await store.remove(gone.id);
        const io = terminal();
        expect(await moderate(['list'], store, io)).toBe(0);
        expect(io.printed).toEqual([
            [
                `#0  Target  ${drawFish(target)}  hidden  ${target.id}  reported from 2 blocks`,
                '    https://github.com/Nexlein',
                `    reported by #1  Troll  swimming  ${troll.id}`,
                `    reported by #2  (deleted)  ${gone.id}`
            ].join('\n')
        ]);
    });

    it('finds swimming fish by their number, with their ids, and asks nothing', async () => {
        const store = new MemoryStore();
        const old = await store.create(newFish('Old'));
        const hidden = await store.create(newFish('Hidden'));
        await store.hide(hidden.id);
        const io = terminal();
        expect(await moderate(['find', '0'], store, io)).toBe(0);
        expect(await moderate(['find', '1', '2'], store, io)).toBe(1);
        expect(io.printed).toEqual([
            `#0  Old  ${drawFish(old)}  swimming  ${old.id}`,
            '#1: no fish swims with that number (see list)',
            '#2: no fish swims with that number (see list)'
        ]);
        expect(io.asked).toEqual([]);
    });

    it('finds the swimming fish of a range of numbers, a # or not', async () => {
        const store = new MemoryStore();
        const [first, second, third] = [
            await store.create(newFish('One')),
            await store.create(newFish('Two')),
            await store.create(newFish('Three'))
        ];
        await store.hide(second.id);
        const io = terminal();
        expect(await moderate(['find', '0-2'], store, io)).toBe(1);
        expect(await moderate(['find', '#2', '#0-#0'], store, io)).toBe(0);
        expect(io.printed).toEqual([
            `#0  One  ${drawFish(first)}  swimming  ${first.id}`,
            '#1: no fish swims with that number (see list)',
            `#2  Three  ${drawFish(third)}  swimming  ${third.id}`,
            `#2  Three  ${drawFish(third)}  swimming  ${third.id}`,
            `#0  One  ${drawFish(first)}  swimming  ${first.id}`
        ]);
    });

    it('hides and deletes a wave by its numbers, hidden fish too, after showing each; a number no fish has is left out', async () => {
        const store = new MemoryStore();
        const mine = await store.create(newFish('Mine'));
        const spam = [
            await store.create(newFish('Spam')),
            await store.create(newFish('Spam')),
            await store.create(newFish('Spam'))
        ];
        const keep = await store.create(newFish('Dory'));
        await store.hide(spam[1]?.id ?? '');
        const io = terminal();
        expect(await moderate(['delete', '1-3', '7'], store, io)).toBe(0);
        expect(io.printed.slice(0, 4)).toEqual([
            '#7: no fish swims or waits with that number, left out',
            ...spam.map(
                (fish, at) =>
                    `#${fish.number}  Spam  ${drawFish(fish)}  ${at === 1 ? 'hidden' : 'swimming'}  ${fish.id}`
            )
        ]);
        expect(io.asked).toEqual(['Delete these 3 fish for good?']);
        expect(await store.list(60)).toEqual([keep, mine]);
        expect(await store.waiting(Date.now(), DAY_MS)).toEqual([]);
    });

    it('leaves your fish #0 out of a range, and changes it only when named alone', async () => {
        const store = new MemoryStore();
        const mine = await store.create(newFish('Mine'));
        const other = await store.create(newFish('Other'));
        const io = terminal();
        expect(await moderate(['hide', '0-1'], store, io)).toBe(0);
        expect(io.printed[0]).toBe('#0: your fish, left out of a range: name it alone to change it');
        expect(io.asked).toEqual(['Hide it?']);
        expect(await store.list(60)).toEqual([mine]);
        expect(await moderate(['hide', '0'], store, io)).toBe(0);
        expect(io.asked).toEqual(['Hide it?', 'Hide it?']);
        expect((await store.find(other.id))?.status).toBe('hidden');
        expect((await store.find(mine.id))?.status).toBe('hidden');
    });

    it('takes ids and numbers together, each fish once', async () => {
        const store = new MemoryStore();
        const [first, second] = [await store.create(newFish('One')), await store.create(newFish('Two'))];
        const io = terminal();
        expect(await moderate(['hide', first.id, '0-1', '1'], store, io)).toBe(0);
        expect(io.asked).toEqual(['Hide these 2 fish?']);
        expect((await store.find(second.id))?.status).toBe('hidden');
    });

    it('changes nothing when no number names a fish', async () => {
        const io = terminal();
        expect(await moderate(['hide', '3'], new MemoryStore(), io)).toBe(1);
        expect(io.printed).toEqual(['#3: no fish swims or waits with that number, left out', 'Nothing done.']);
        expect(io.asked).toEqual([]);
    });

    it.each([
        ['find', '0-100'],
        ['delete', '140-2390']
    ])('refuses to %s a range wider than 100 numbers, and asks nothing', async (command, range) => {
        const store = new MemoryStore();
        await store.create(newFish());
        const io = terminal();
        expect(await moderate([command, range], store, io)).toBe(1);
        expect(io.printed).toEqual([`${range}: a range takes 100 numbers at most.`]);
        expect(io.asked).toEqual([]);
        expect(await store.list(60)).toHaveLength(1);
    });

    it('hides, restores and deletes a fish, each after asking', async () => {
        const store = new MemoryStore();
        const fish = await store.create(newFish());
        const io = terminal();
        expect(await moderate(['hide', fish.id], store, io)).toBe(0);
        expect((await store.find(fish.id))?.status).toBe('hidden');
        expect(await moderate(['restore', fish.id], store, io)).toBe(0);
        expect((await store.find(fish.id))?.status).toBe('swimming');
        expect(await moderate(['delete', fish.id], store, io)).toBe(0);
        expect(await store.find(fish.id)).toEqual({ status: 'removed', id: fish.id, number: 0 });
        expect(io.asked).toEqual(['Hide it?', 'Put it back in the tank?', 'Delete it for good?']);
        expect(io.printed.filter((text) => text === 'Done.')).toHaveLength(3);
    });

    it('shows a fish’s links, the addresses they lead to, and takes them off after asking', async () => {
        const store = new MemoryStore();
        const fish = await store.create({ ...newFish(), links: { github: 'Nexlein', site: 'https://nexlein.dev' } });
        const io = terminal();
        expect(await moderate(['unlink', fish.id], store, io)).toBe(0);
        expect(io.printed.join('\n')).toContain('\n    https://github.com/Nexlein\n    https://nexlein.dev');
        expect(io.asked).toEqual(['Take the links off it?']);
        const { links: _, ...bare } = fish;
        expect(await store.find(fish.id)).toEqual({ status: 'swimming', fish: bare, unlinked: true });
    });

    it('deletes several fish with one answer, and says what became of each', async () => {
        const store = new MemoryStore();
        const spam = [await store.create(newFish('Spam')), await store.create(newFish('Spam'))];
        const keep = await store.create(newFish('Dory'));
        const io = terminal();
        expect(await moderate(['delete', ...spam.map(({ id }) => id)], store, io)).toBe(0);
        expect(io.asked).toEqual(['Delete these 2 fish for good?']);
        expect(io.printed.slice(-2)).toEqual(spam.map(({ id }) => `${id}: Done.`));
        expect(await store.list(60)).toEqual([keep]);
    });

    it('exits with 1 when one of several changes did not go through, and says which', async () => {
        class Changing extends MemoryStore {
            override remove(id: string) {
                return id === this.stuck ? Promise.resolve('changed' as const) : super.remove(id);
            }
            stuck = '';
        }
        const store = new Changing();
        const [first, second] = [await store.create(newFish('One')), await store.create(newFish('Two'))];
        store.stuck = second.id;
        const io = terminal();
        expect(await moderate(['delete', first.id, second.id], store, io)).toBe(1);
        expect(io.printed.slice(-2)).toEqual([
            `${first.id}: Done.`,
            `${second.id}: A fish changed meanwhile: nothing done, look again.`
        ]);
    });

    describe('when the store fails for one fish of several', () => {
        /** A store whose changes to one fish get no answer, until it is mended. */
        class Failing extends MemoryStore {
            broken: string | undefined;
            #orFail(id: string, change: () => Promise<OwnerOutcome>): Promise<OwnerOutcome> {
                const cause = new Error('timeout');
                return id === this.broken
                    ? Promise.reject(new StoreUnavailable('Upstash did not answer', { cause }))
                    : change();
            }
            override remove(id: string) {
                return this.#orFail(id, () => super.remove(id));
            }
            override hide(id: string) {
                return this.#orFail(id, () => super.hide(id));
            }
            override restore(id: string, now: number) {
                return this.#orFail(id, () => super.restore(id, now));
            }
            override unlink(id: string) {
                return this.#orFail(id, () => super.unlink(id));
            }
        }
        const AGAIN = 'A fish with an error may be changed or not: run the same command again.';

        it.each(['hide', 'delete', 'restore', 'unlink'])(
            'says what became of each fish on %s, and exits with 1',
            async (command) => {
                const store = new Failing();
                const ids: string[] = [];
                for (let made = 0; made < 3; made += 1) ids.push((await store.create(newFish())).id);
                store.broken = ids[1];
                const io = terminal();
                expect(await moderate([command, ...ids], store, io)).toBe(1);
                expect(io.printed.slice(-4)).toEqual([
                    `${ids[0]}: Done.`,
                    `${ids[1]}: Upstash did not answer: timeout`,
                    `${ids[2]}: Done.`,
                    AGAIN
                ]);
            }
        );

        it('takes the same delete again: the fish already deleted are said and left out', async () => {
            const store = new Failing();
            const ids: string[] = [];
            for (let made = 0; made < 3; made += 1) ids.push((await store.create(newFish())).id);
            store.broken = ids[1];
            const io = terminal();
            await moderate(['delete', ...ids], store, io);
            store.broken = undefined;
            io.printed.length = 0;
            expect(await moderate(['delete', ...ids], store, io)).toBe(0);
            expect(io.printed[0]).toBe(`#0  (deleted)  ${ids[0]}  nothing left to change, left out`);
            expect(io.printed[2]).toBe(`#2  (deleted)  ${ids[2]}  nothing left to change, left out`);
            expect(io.printed.at(-1)).toBe('Done.');
            expect(io.asked.at(-1)).toBe('Delete it for good?');
            expect(await store.list(60)).toEqual([]);
        });

        it('says the error of a single fish, and exits with 1', async () => {
            const store = new Failing();
            const { id } = await store.create(newFish());
            store.broken = id;
            const io = terminal();
            expect(await moderate(['delete', '0'], store, io)).toBe(1);
            expect(io.printed.slice(-2)).toEqual(['Upstash did not answer: timeout', AGAIN]);
        });
    });

    it('swaps nothing with a deleted fish', async () => {
        const store = new MemoryStore();
        const [first, second] = [await store.create(newFish('One')), await store.create(newFish('Two'))];
        await store.remove(first.id);
        const io = terminal();
        expect(await moderate(['swap', first.id, second.id], store, io)).toBe(1);
        expect(io.printed.at(-1)).toBe('That fish was deleted: nothing left to change.');
        expect(io.asked).toEqual([]);
    });

    describe('with the clock set', () => {
        afterEach(() => vi.useRealTimers());

        it('puts a fish back in the tank as of now', async () => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
            class Watching extends MemoryStore {
                at: number | undefined;
                override restore(id: string, now: number) {
                    this.at = now;
                    return super.restore(id, now);
                }
            }
            const store = new Watching();
            const fish = await store.create(newFish());
            await store.hide(fish.id);
            expect(await moderate(['restore', fish.id], store, terminal())).toBe(0);
            expect(store.at).toBe(Date.parse('2026-12-09T12:00:00Z'));
        });
    });

    it('swaps two numbers after asking', async () => {
        const store = new MemoryStore();
        const visitor = await store.create(newFish('Visitor'));
        const owner = await store.create(newFish('Owner fish'));
        const io = terminal();
        expect(await moderate(['swap', owner.id, visitor.id], store, io)).toBe(0);
        expect(io.asked).toEqual(['Swap their numbers?']);
        expect((await store.list(60)).map(({ name, number }) => `${number} ${name}`)).toEqual([
            '1 Visitor',
            '0 Owner fish'
        ]);
    });

    it('renames a fish, by its number or its id, a reserved name too, after showing it and asking', async () => {
        const store = new MemoryStore();
        const fish = await store.create(newFish('Nielsen'));
        const io = terminal();
        expect(await moderate(['rename', '0', 'Nexlein'], store, io)).toBe(0);
        expect(io.printed).toEqual([`#0  Nielsen  ${drawFish(fish)}  swimming  ${fish.id}`, 'Done.']);
        expect(io.asked).toEqual(['Rename it "Nexlein"?']);
        expect((await store.numbered(0))?.name).toBe('Nexlein');
        expect(await moderate(['rename', fish.id, ' Le  premier '], store, io)).toBe(0);
        expect((await store.numbered(0))?.name).toBe('Le premier');
    });

    it('renames nothing to what is no name, nor several fish at once, nor when the owner says no', async () => {
        const store = new MemoryStore();
        await store.create(newFish('Nemo'));
        await store.create(newFish('Dory'));
        await store.create(newFish('Marlin'));
        for (const [args, said] of [
            [['0', 'A name far too long'], '"A name far too long" cannot be a name: too-long.'],
            [['0', '<b>'], '"<b>" cannot be a name: bad-character.'],
            [['0'], USAGE],
            [['0', 'Le', 'premier'], USAGE],
            [['1-2', 'Nexlein'], USAGE]
        ] as const) {
            const io = terminal();
            expect(await moderate(['rename', ...args], store, io)).toBe(1);
            expect(io.printed).toEqual([said]);
            expect(io.asked).toEqual([]);
        }
        expect(await moderate(['rename', '0', 'Nexlein'], store, terminal(false))).toBe(0);
        expect((await store.list(60)).map(({ name }) => name)).toEqual(['Marlin', 'Dory', 'Nemo']);
    });

    it('changes nothing when the owner says no', async () => {
        const store = new MemoryStore();
        const fish = await store.create(newFish());
        const io = terminal(false);
        expect(await moderate(['delete', fish.id], store, io)).toBe(0);
        expect(io.printed.at(-1)).toBe('Nothing done.');
        expect((await store.find(fish.id))?.status).toBe('swimming');
    });

    it('exports every fish to a file, replacing an older backup, and asks nothing', async () => {
        const store = await threeFish();
        const io = terminal();
        await moderate(['export', 'fish.json'], store, io);
        await store.create(newFish('Since'));
        expect(await moderate(['export', 'fish.json'], store, io)).toBe(0);
        expect(io.files.get('fish.json')).toBe(`${JSON.stringify(await store.backup(), undefined, 2)}\n`);
        expect(io.printed.at(-1)).toBe(
            'Saved 4 fish (2 swimming, 1 hidden, 1 deleted), the next one #4, to fish.json.'
        );
        expect(io.asked).toEqual([]);
    });

    it('asks before replacing the backup of another database, or a file that is not a backup', async () => {
        const io = terminal(false);
        await moderate(['export', 'fish.json'], await threeFish(), io);
        const saved = io.files.get('fish.json');
        io.files.set('notes.txt', 'my notes');
        expect(await moderate(['export', 'fish.json'], new MemoryStore(), io)).toBe(0);
        expect(await moderate(['export', 'notes.txt'], new MemoryStore(), io)).toBe(0);
        expect(io.asked).toEqual([
            'fish.json holds 3 fish (1 swimming, 1 hidden, 1 deleted), the next one #3. This database does not have 3 of them: #0 "Nemo", #1 "Dory", #2 (deleted). They will be lost for good. Replace it?',
            'notes.txt is not a backup: replace it?'
        ]);
        expect(io.printed.slice(-2)).toEqual(['Nothing done.', 'Nothing done.']);
        expect([io.files.get('fish.json'), io.files.get('notes.txt')]).toEqual([saved, 'my notes']);
        const yes = terminal();
        yes.files.set('notes.txt', 'my notes');
        expect(await moderate(['export', 'notes.txt'], new MemoryStore(), yes)).toBe(0);
        expect(yes.printed).toEqual(['Saved 0 fish (0 swimming, 0 hidden, 0 deleted), the next one #0, to notes.txt.']);
    });

    it('asks before replacing a backup whose fish this database lacks, however many it holds, and names them', async () => {
        const io = terminal(false);
        const old = new MemoryStore();
        for (let made = 0; made < 7; made += 1) await old.create(newFish(`Old ${made}`));
        await moderate(['export', 'fish.json'], old, io);
        const saved = io.files.get('fish.json');
        // The database was lost, and visitors made more fish than the old one had
        const fresh = new MemoryStore();
        for (let made = 0; made < 9; made += 1) await fresh.create(newFish(`New ${made}`));
        expect(await moderate(['export', 'fish.json'], fresh, io)).toBe(0);
        expect(io.asked).toEqual([
            'fish.json holds 7 fish (7 swimming, 0 hidden, 0 deleted), the next one #7. This database does not have 7 of them: #0 "Old 0", #1 "Old 1", #2 "Old 2", #3 "Old 3", #4 "Old 4" and 2 more. They will be lost for good. Replace it?'
        ]);
        expect(io.printed.at(-1)).toBe('Nothing done.');
        expect(io.files.get('fish.json')).toBe(saved);
    });

    it('asks for one fish lost among others, even with the same numbers', async () => {
        const io = terminal(false);
        const full = await threeFish();
        await moderate(['export', 'fish.json'], full, io);
        // A partial loss: one fish's key is gone while the count of numbers taken stays
        const whole = await full.backup();
        const lost = Object.create(full, {
            backup: { value: () => Promise.resolve({ ...whole, fish: whole.fish.slice(1) }) }
        }) as MemoryStore;
        expect(await moderate(['export', 'fish.json'], lost, io)).toBe(0);
        expect(io.asked).toEqual([
            'fish.json holds 3 fish (1 swimming, 1 hidden, 1 deleted), the next one #3. This database does not have 1 of them: #0 "Nemo". It will be lost for good. Replace it?'
        ]);
    });

    it('asks before replacing a backup that took more numbers, its fish all here', async () => {
        const io = terminal(false);
        const store = await threeFish();
        await moderate(['export', 'fish.json'], store, io);
        const older = { ...(await store.backup()), made: 9 };
        io.files.set('fish.json', JSON.stringify(older));
        expect(await moderate(['export', 'fish.json'], store, io)).toBe(0);
        expect(io.asked).toEqual([
            'fish.json holds 3 fish (1 swimming, 1 hidden, 1 deleted), the next one #9: more numbers than this database. Replace it?'
        ]);
    });

    it('asks nothing once a fish of the backup was deleted, hidden or given another number', async () => {
        const io = terminal();
        const store = new MemoryStore();
        const [first, second, third] = [
            await store.create(newFish('One')),
            await store.create(newFish('Two')),
            await store.create(newFish('Three'))
        ];
        await moderate(['export', 'fish.json'], store, io);
        await store.remove(first.id);
        await store.hide(second.id);
        await store.swap(second.id, third.id);
        expect(await moderate(['export', 'fish.json'], store, io)).toBe(0);
        expect(io.asked).toEqual([]);
    });

    it('writes nothing over a file it cannot read: only a missing one is a first export', async () => {
        const io = terminal();
        const locked = Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });
        io.read = () => Promise.reject(locked);
        await expect(moderate(['export', 'fish.json'], await threeFish(), io)).rejects.toBe(locked);
        expect(io.files.size).toBe(0);
    });

    it('writes nothing when the database changed during the export', async () => {
        // A fish hidden between two reads: it waits, but the fish were read before it was made
        class Changing extends MemoryStore {
            override async backup() {
                return { ...(await super.backup()), waiting: [crypto.randomUUID()] };
            }
        }
        const io = terminal();
        expect(await moderate(['export', 'fish.json'], new Changing(), io)).toBe(1);
        expect(io.printed).toEqual(['The database changed during the export: nothing written. Run it again.']);
        expect(io.files.has('fish.json')).toBe(false);
    });

    it('imports a backup into an empty database after asking', async () => {
        const io = terminal();
        const source = await threeFish();
        await moderate(['export', 'fish.json'], source, io);
        const empty = new MemoryStore();
        expect(await moderate(['import', 'fish.json'], empty, io)).toBe(0);
        expect(io.asked).toEqual([
            'Load 3 fish (1 swimming, 1 hidden, 1 deleted), the next one #3, into this database?'
        ]);
        expect(io.printed.at(-1)).toBe('Done.');
        expect(await empty.backup()).toEqual(await source.backup());
    });

    it("names the fish whose names today's rules would refuse or change, one a line, on export and on import", async () => {
        const io = terminal();
        const source = new MemoryStore();
        const old = await source.create({ ...newFish(), name: 'Bartholomew Finnegan' });
        await source.create(newFish('Nemo'));
        const spaced = await source.create({ ...newFish(), name: ' Dory' });
        await moderate(['export', 'fish.json'], source, io);
        const lines = [`  #0 "Bartholomew Finnegan" ${old.id}`, `  #2 " Dory" ${spaced.id}`];
        expect(io.printed).toEqual([
            'Saved 3 fish (3 swimming, 0 hidden, 0 deleted), the next one #3, to fish.json.',
            "2 names today's name rules would refuse or change, kept as they are:",
            ...lines
        ]);
        io.printed.length = 0;
        const empty = new MemoryStore();
        expect(await moderate(['import', 'fish.json'], empty, io)).toBe(0);
        // The names first, then the question, then what the load did with them
        expect(io.printed).toEqual([
            "2 names today's name rules would refuse or change:",
            ...lines,
            'Done, those 2 names as they are. Delete any you would not keep: npm run moderate -- delete <id>.'
        ]);
        expect(io.asked).toEqual([
            'Load 3 fish (3 swimming, 0 hidden, 0 deleted), the next one #3, into this database, those 2 names as they are?'
        ]);
        expect(await empty.backup()).toEqual(await source.backup());
    });

    it('names one odd name in the singular', async () => {
        const io = terminal();
        const source = new MemoryStore();
        const old = await source.create({ ...newFish(), name: ' Dory' });
        await moderate(['export', 'fish.json'], source, io);
        expect(io.printed.slice(1)).toEqual([
            "1 name today's name rules would refuse or change, kept as it is:",
            `  #0 " Dory" ${old.id}`
        ]);
    });

    it('names 20 odd names at most, then says how many more', async () => {
        const io = terminal();
        const source = new MemoryStore();
        for (let made = 0; made < 23; made += 1) await source.create({ ...newFish(), name: ` Fish ${made}` });
        await moderate(['export', 'fish.json'], source, io);
        expect(io.printed).toHaveLength(1 + 1 + 20 + 1);
        expect(io.printed.at(-1)).toBe('  and 3 more');
    });

    it('imports nothing into a database that holds a fish', async () => {
        const io = terminal();
        await moderate(['export', 'fish.json'], await threeFish(), io);
        const store = new MemoryStore();
        const fish = await store.create(newFish());
        expect(await moderate(['import', 'fish.json'], store, io)).toBe(1);
        expect(io.printed.at(-1)).toBe(
            'This database already holds fish: nothing done. Import only into an empty one.'
        );
        expect(await store.list(60)).toEqual([fish]);
    });

    it('imports nothing when the owner says no, or from a file that is not a backup', async () => {
        const io = terminal(false);
        await moderate(['export', 'fish.json'], await threeFish(), io);
        const store = new MemoryStore();
        expect(await moderate(['import', 'fish.json'], store, io)).toBe(0);
        expect(io.printed.at(-1)).toBe('Nothing done.');
        io.files.set('notes.txt', 'my notes');
        expect(await moderate(['import', 'notes.txt'], store, io)).toBe(1);
        expect(io.printed.at(-1)).toBe('notes.txt: not a backup from `npm run moderate -- export`.');
        expect(io.asked).toHaveLength(1);
        expect((await store.backup()).made).toBe(0);
    });

    it.each([
        ['no command', []],
        ['an unknown command', ['drop', crypto.randomUUID()]],
        ['a name inherited by every object', ['constructor', crypto.randomUUID()]],
        ['a change without an id', ['hide']],
        ['a list with an id', ['list', crypto.randomUUID()]],
        ['a find without a number', ['find']],
        ['a find by name', ['find', 'Nemo']],
        ['a find by a number with a minus sign', ['find', '-12']],
        ['a range the wrong way round', ['find', '9-3']],
        ['a restore by number: hidden fish wait in list with their ids', ['restore', '3']],
        ['an id that is not one', ['delete', 'Nemo']],
        ['a swap of one fish', ['swap', crypto.randomUUID()]],
        ['a swap of a fish with itself', ['swap', ...Array<string>(2).fill('6f1c2a3e-8b4d-4c5e-9f60-718293a4b5c6')]],
        ['a swap of three fish', ['swap', crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]],
        ['one id twice', ['delete', ...Array<string>(2).fill('6f1c2a3e-8b4d-4c5e-9f60-718293a4b5c6')]],
        ['an export without a file', ['export']],
        ['an export to two files', ['export', 'a.json', 'b.json']],
        ['an import of two files', ['import', 'a.json', 'b.json']]
    ])('shows the usage for %s, and asks nothing', async (_label, args) => {
        const io = terminal();
        expect(await moderate(args, new MemoryStore(), io)).toBe(1);
        expect(io.printed).toEqual([USAGE]);
        expect(io.asked).toEqual([]);
    });

    it('asks nothing for an unknown or a deleted fish', async () => {
        const store = new MemoryStore();
        const fish = await store.create(newFish());
        await store.remove(fish.id);
        const unknown = crypto.randomUUID();
        const io = terminal();
        expect(await moderate(['hide', unknown], store, io)).toBe(1);
        expect(await moderate(['restore', fish.id], store, io)).toBe(1);
        expect(io.printed).toEqual([
            `${unknown}: no fish has that id`,
            `#0  (deleted)  ${fish.id}`,
            'That fish was deleted: nothing left to change.'
        ]);
        expect(io.asked).toEqual([]);
    });
});

describe('the backup file on disk', () => {
    it('is replaced whole, and a refused move leaves no draft', async () => {
        const folder = await mkdtemp(join(tmpdir(), 'asciarium-'));
        try {
            const file = join(folder, 'fish.json');
            await writeWhole(file, 'first');
            await writeWhole(file, 'second');
            expect(await readFile(file, 'utf8')).toBe('second');
            // A folder where the file should go: the move fails, as it does over a file held open
            const held = join(folder, 'held.json');
            await mkdir(held);
            await expect(writeWhole(held, 'third')).rejects.toHaveProperty('code');
            expect((await readdir(folder)).toSorted()).toEqual(['fish.json', 'held.json']);
        } finally {
            await rm(folder, { recursive: true, force: true });
        }
    });
});

describe('the .env.local file', () => {
    const env = 'KV_REST_API_URL=http://localhost:8079\r\nKV_REST_API_TOKEN=test-token\r\n';
    it.each([
        ['UTF-8', new TextEncoder().encode(env)],
        ['UTF-8 with a byte order mark, as Notepad may save it', new TextEncoder().encode(`\uFEFF${env}`)],
        ['UTF-16, as PowerShell 5.1 writes it with >', Buffer.from(`\uFEFF${env}`, 'utf16le')]
    ])('reads in %s', (_label, bytes) => {
        expect(readEnv(bytes)).toEqual({ KV_REST_API_URL: 'http://localhost:8079', KV_REST_API_TOKEN: 'test-token' });
    });
});

describe('what stopped the script', () => {
    it('says the error, then each reason under it', () => {
        const dns = new Error('getaddrinfo ENOTFOUND example.upstash.io');
        const fetchFailed = new TypeError('fetch failed', { cause: dns });
        expect(errorText(new Error('Upstash did not answer', { cause: fetchFailed }))).toBe(
            'Upstash did not answer: fetch failed: getaddrinfo ENOTFOUND example.upstash.io'
        );
        expect(errorText(new Error('Nothing under it'))).toBe('Nothing under it');
        expect(errorText(42)).toBe('42');
        expect(errorText({ a: 1 })).toBe('{ a: 1 }');
    });
});
