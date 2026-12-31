// The tank's world, apart from the page (docs/adr/0018-tank-engine.md): its one entry. The modules are in sim/, from
// what the world is made of (types.ts) up to its steps (world.ts).
export { blow, setVents } from './sim/bubbles.ts';
export { flowAt, letCurrents, reachedIn, swell } from './sim/currents.ts';
export { addFish, cruiseOf } from './sim/entering.ts';
export type { Launch } from './sim/entering.ts';
export { tap } from './sim/frights.ts';
export { isOut, leaveBy, sideTime } from './sim/leaving.ts';
export type { Exit } from './sim/leaving.ts';
export { MAX_CRUMBS, mouthOpen } from './sim/crumbs.ts';
export type { Crumb } from './sim/crumbs.ts';
export { clearSand, full, leftovers, pinchNews, scatter } from './sim/meals.ts';
export { doing } from './sim/minds.ts';
export type { Doing } from './sim/minds.ts';
export { STEP, clamp, inSight, middleOf, swimmerOf } from './sim/place.ts';
export { RIPPLE_LIFE, ripple } from './sim/ripples.ts';
export { pointAt } from './sim/sights.ts';
export { hold, release } from './sim/swim.ts';
export { lineBox } from './sim/turning.ts';
export type { Box, Bubble, Current, Depth, Sight, Swimmer, Tank, World } from './sim/types.ts';
export { MAX_GAP, advance, createWorld, removeFish, resize, settleWorld } from './sim/world.ts';
