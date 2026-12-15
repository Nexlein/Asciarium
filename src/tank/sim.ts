// The tank's world, apart from the page (docs/adr/0018-tank-engine.md): its one entry. The modules are in sim/, from
// what the world is made of (types.ts) up to its steps (world.ts).
export { bubbleLooks, setVents } from './sim/bubbles.ts';
export { addFish, cruiseOf } from './sim/enter.ts';
export type { Launch } from './sim/enter.ts';
export { isOut, leaveBy, sideTime } from './sim/leaving.ts';
export type { Exit } from './sim/leaving.ts';
export { MAX_CRUMBS, mouthOpen } from './sim/feeding.ts';
export type { Crumb } from './sim/feeding.ts';
export { full, pinchNews, scatter } from './sim/meals.ts';
export { STEP, clamp, inSight } from './sim/place.ts';
export { RIPPLE_LIFE, ripple } from './sim/ripples.ts';
export { EXIT_RUSH, hold, release, tap } from './sim/swim.ts';
export { lineBox } from './sim/turning.ts';
export type { Box, Bubble, Depth, Swimmer, Tank, World } from './sim/types.ts';
export { advance, createWorld, removeFish, resize, settleWorld } from './sim/world.ts';
