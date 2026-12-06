import { describe, expect, it } from 'vitest';
import { drawFish } from '../shared/fish.ts';
import { newFish } from '../server/store/contract.ts';
import { MemoryStore } from '../server/store/memory.ts';
import type { Io } from './moderate.ts';
import { moderate } from './moderate.ts';

const USAGE =
    'Usage: npm run moderate -- list | find <number>... | hide <id>... | delete <id>... | restore <id>... | swap <id> <id>';

/** A terminal that answers every question with `yes`, and keeps what was printed and asked. */
function terminal(yes = true): Io & { printed: string[]; asked: string[] } {
    const printed: string[] = [];
    const asked: string[] = [];
    return {
        printed,
        asked,
        ask: (question) => {
            asked.push(question);
            return Promise.resolve(yes);
        },
        print: (text) => {
            printed.push(text);
        }
    };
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

    it('changes nothing when the owner says no', async () => {
        const store = new MemoryStore();
        const fish = await store.create(newFish());
        const io = terminal(false);
        expect(await moderate(['delete', fish.id], store, io)).toBe(0);
        expect(io.printed.at(-1)).toBe('Nothing done.');
        expect((await store.find(fish.id))?.status).toBe('swimming');
    });

    it.each([
        ['no command', []],
        ['an unknown command', ['drop', crypto.randomUUID()]],
        ['a name inherited by every object', ['constructor', crypto.randomUUID()]],
        ['a change without an id', ['hide']],
        ['a list with an id', ['list', crypto.randomUUID()]],
        ['a find without a number', ['find']],
        ['a find by name', ['find', 'Nemo']],
        ['a find by a number with a sign', ['find', '#12']],
        ['an id that is not one', ['delete', 'Nemo']],
        ['a swap of one fish', ['swap', crypto.randomUUID()]],
        ['a swap of a fish with itself', ['swap', ...Array<string>(2).fill('6f1c2a3e-8b4d-4c5e-9f60-718293a4b5c6')]],
        ['a swap of three fish', ['swap', crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]],
        ['one id twice', ['delete', ...Array<string>(2).fill('6f1c2a3e-8b4d-4c5e-9f60-718293a4b5c6')]]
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
