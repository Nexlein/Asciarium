import { describe, expect, it } from 'vitest';
import { cardSpot } from './card.ts';

describe("the card's place", () => {
    const tank = { width: 1440, height: 900 };
    const card = { width: 252, height: 190 };
    const fish = { left: 400, top: 400, width: 100, height: 18 };

    it('sits to the right of its fish, level with it', () => {
        expect(cardSpot(fish, card, tank)).toEqual({ x: 522, y: 314 });
    });

    it('goes to the left when the right has no room', () => {
        expect(cardSpot({ ...fish, left: 1150 }, card, tank)).toEqual({ x: 876, y: 314 });
    });

    it('stays inside the tank, under the bar and above the floor of the window', () => {
        expect(cardSpot({ ...fish, top: 100 }, card, tank).y).toBe(70);
        expect(cardSpot({ ...fish, top: 880 }, card, tank).y).toBe(900 - 190 - 16);
    });

    it('goes under its fish when neither side has room, as on a phone, centred on it and inside the tank', () => {
        const phone = { width: 412, height: 800 };
        expect(cardSpot({ left: 160, top: 300, width: 90, height: 14 }, card, phone)).toEqual({ x: 79, y: 336 });
        expect(cardSpot({ left: 250, top: 300, width: 100, height: 14 }, card, phone).x).toBe(412 - 252 - 12);
    });

    it('goes over its fish when there is no room under it either', () => {
        const phone = { width: 412, height: 800 };
        expect(cardSpot({ left: 160, top: 600, width: 90, height: 14 }, card, phone).y).toBe(600 - 190 - 22);
    });
});
