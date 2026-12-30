// Whether this browser saw the page arrive today: back the same day, it arrives short
// (docs/adr/0081-a-shorter-arrival-the-same-day.md). Only the day is kept, in this browser, sent nowhere.
import { withStorage } from '../ui/storage.ts';

/** localStorage key set to the visitor's day once the page has arrived in full. */
export const ARRIVED_KEY = 'tank-arrived';

const today = () => new Date().toDateString();

/** Whether the page arrived in full here today, by the visitor's own clock. Storage blocked: not known, so no. */
export function arrivedToday(): boolean {
    return withStorage((storage) => storage.getItem(ARRIVED_KEY) === today()) ?? false;
}

/** Keeps today as the day the page arrived in full. */
export function rememberArrival(): void {
    withStorage((storage) => storage.setItem(ARRIVED_KEY, today()));
}
