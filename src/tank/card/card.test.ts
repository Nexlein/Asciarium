import { describe, expect, it } from 'vitest';
import { cardSpot, withName } from './card.ts';

describe("the card's place", () => {
    const tank = { width: 1440, height: 900, top: 68 };
    const card = { width: 252, height: 190 };
    const fish = { left: 400, top: 400, width: 100, height: 18 };

    it('sits to the right of its fish, level with it', () => {
        expect(cardSpot(fish, card, tank)).toEqual({ x: 522, y: 314 });
    });

    it('goes to the left when the right has no room', () => {
        expect(cardSpot({ ...fish, left: 1150 }, card, tank)).toEqual({ x: 876, y: 314 });
    });

    it('stays inside the tank, under the bar, as tall as it is, and above the floor of the window', () => {
        expect(cardSpot({ ...fish, top: 100 }, card, tank)?.y).toBe(68);
        expect(cardSpot({ ...fish, top: 100 }, card, { ...tank, top: 136 })?.y).toBe(136);
        expect(cardSpot({ ...fish, top: 880 }, card, tank)?.y).toBe(900 - 190 - 16);
    });

    it('goes under its fish when neither side has room, as on a phone, centred on it and inside the tank', () => {
        const phone = { width: 412, height: 800, top: 68 };
        expect(cardSpot({ left: 160, top: 300, width: 90, height: 14 }, card, phone)).toEqual({ x: 79, y: 336 });
        expect(cardSpot({ left: 250, top: 300, width: 100, height: 14 }, card, phone)?.x).toBe(412 - 252 - 12);
    });

    it('goes over its fish when there is no room under it either', () => {
        const phone = { width: 412, height: 800, top: 68 };
        expect(cardSpot({ left: 160, top: 600, width: 90, height: 14 }, card, phone)?.y).toBe(600 - 190 - 22);
    });

    describe("under a phone's words, which take its whole width", () => {
        const phone = { width: 390, height: 664, top: 86 };
        const words = { left: 23, top: 86, width: 344, height: 99 };

        it('goes right under them for a fish behind them', () => {
            const behind = { left: 160, top: 120, width: 90, height: 14 };
            expect(cardSpot(behind, card, phone, words, true)).toEqual({ x: 79, y: 207 });
        });

        it('stays as near its fish as it can, when neither over nor under it leaves the words uncovered', () => {
            const low = { left: 160, top: 660 - 260, width: 90, height: 14 };
            const tall = { width: 252, height: 230 };
            expect(cardSpot(low, tall, phone, words, true)).toEqual({ x: 79, y: 664 - 230 - 16 });
        });
    });

    describe('with the list of fish open', () => {
        it('keeps clear of the list, on the next side that has room', () => {
            const right = { left: 722, top: 290, width: 368, height: 410 };
            expect(cardSpot({ ...fish, left: 600 }, card, tank, right)).toEqual({ x: 326, y: 314 });
            const beside = { left: 300, top: 150, width: 700, height: 200 };
            expect(cardSpot({ ...fish, left: 600, top: 310 }, card, tank, beside)).toEqual({ x: 524, y: 350 });
        });

        it('goes beside the list, level with its fish, when the fish swims behind it', () => {
            const list = { left: 88, top: 290, width: 368, height: 410 };
            expect(cardSpot({ ...fish, left: 150 }, card, tank, list)).toEqual({ x: 478, y: 314 });
        });

        it('stays away when every place would cover the list, as on a phone', () => {
            const phone = { width: 412, height: 915, top: 68 };
            const pane = { left: 22, top: 240, width: 368, height: 415 };
            expect(cardSpot({ left: 160, top: 690, width: 90, height: 14 }, card, phone, pane)).toBeUndefined();
            expect(cardSpot({ left: 160, top: 150, width: 90, height: 14 }, card, phone, pane)).toBeUndefined();
        });
    });
});

describe("the visitor's own fish, with the name under it", () => {
    const fish = { left: 100, top: 50, width: 60, height: 18 };

    it('takes the name centred under it, wider than the fish, and as deep as it goes', () => {
        expect(withName(fish, { left: -20, width: 100, bottom: 33 })).toEqual({
            left: 80,
            top: 50,
            width: 100,
            height: 33
        });
    });

    it('takes the name where a wall moved it, to either side', () => {
        expect(withName(fish, { left: 20, width: 100, bottom: 33 })).toEqual({
            left: 100,
            top: 50,
            width: 120,
            height: 33
        });
        expect(withName(fish, { left: -60, width: 100, bottom: 33 })).toEqual({
            left: 40,
            top: 50,
            width: 120,
            height: 33
        });
    });

    it('is the fish alone without a name', () => {
        expect(withName(fish, undefined)).toEqual(fish);
    });
});
