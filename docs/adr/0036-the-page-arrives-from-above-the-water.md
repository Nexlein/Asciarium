# ADR 0036: The page arrives from above the water

- Status: Accepted
- Date: 2026-12-13
- Links: [ADR 0010](0010-accessibility-and-motion.md), [ADR 0030](0030-the-decor-is-generated-from-rules.md), [ADR 0035](0035-three-ways-into-the-water.md)

## Context

The page opened straight on the tank, every fish already swimming. The owner wanted a better arrival (2026-12-13). Two ideas were weighed: a screen above the sea with a button to dive, or the page diving by itself and the tank's pieces coming in one after another. They chose the second, from a prototype filmed and shown live: the camera starts above the water and sinks into the tank. They asked for as much drawn at random as the look allows: the bubbles, where the fish come from and how, every fish its own way, and a sky that follows the visitor's real hour, with weather that changes. Ideas for later are in the owner's notes: a hut on stilts, a pier, a lighthouse, a boat, birds landing, rain going on under the water.

## Decision

| Point       | Choice                                                                                                                                                                                                                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The camera  | starts above the water, as high as a share of the screen drawn, and sinks into the tank in a time drawn, after a short wait drawn (`DESCENT` and `planDescent` in `src/tank/descent.ts`). Each layer starts lower by its own share of the way, the near ones most, so the depth shows (`src/styles/descent.css`)          |
| CSS first   | the camera is CSS keyframes, so it runs from the first paint, before the scripts; the script only draws its numbers. It plays only with JavaScript on, motion allowed and the pause off (the `js` and `still` classes the head script sets): a reload with motion reduced or paused shows the tank as it always was       |
| The sky     | the visitor's own hour, read in the browser and never sent, gives the light: dawn, day, dusk or night (`PHASE_START` in `src/tank/sky.ts`); the sun or the moon stands where the hour has it, the moon in its phase of the date. Its colours follow the hour and the theme's colour scheme; the theme stays the visitor's |
| The weather | drawn on each visit: clear, a few clouds, overcast or rain (`WEATHER`), now and then a rare sight (a rainbow by day in rain or broken cloud, a shooting star on a night with stars out). Clouds, stars, birds and drops are each drawn within ranges (`SKY`), fewer on a phone. No lightning: flashes are a seizure risk  |
| Under water | the weather holds for the visit: an overcast or rainy sky dims the rays coming down; a clear or cloudy one leaves them as they were (`.tank[data-weather]`)                                                                                                                                                               |
| The plunge  | a flash on the water and a rush of bubbles rising past the camera, each bubble's character, place, size, sway, speed and start drawn (`DESCENT.rush`); then the light, the words and the bar come in                                                                                                                      |
| The fish    | the first cast comes in one by one after the plunge, each its own way and time (`ENTRY` and `planEntries`): past a wall, alone or in a school of two to four; out of the water where it swims; falling from the sky, splashing in and diving; or up from the floor. The visitor's own fish comes first, alone             |
| Landing     | any press, key, wheel or scroll lands it all at once, as the pause does: under the water, every fish in, where it swims. So does a link to a part of the page                                                                                                                                                             |

## Consequences

- The world takes two more ways in (`Launch` in `src/tank/sim.ts`): `fall`, which drops from above a dive's start, faster and faster, splashes in and dives; and `rise`, up from the bottom of the water, slower and slower. `settleWorld` ends both.
- The school lets the first cast in at the times an `Entrance` gives (`src/tank/school.ts`): past a wall or from the sky whole, out of the water or from the floor fading in (`comesWhole`).
- The water a fish comes into is measured from the layout, not the screen, so the words' way down moves none of it (`water` in `src/tank/tank.ts`).
- The sky, the sea, the splash and the rush are four empty layers in `index.html`, painted by `src/tank/descent-view.ts` and emptied once under the water.
- Tests: `src/tank/sky.test.ts` (the light by the hour, the sun and the moon, the moon's phase, the weather's weights, the pieces), `src/tank/descent.test.ts` (every range, the schools, the visitor's fish first), `src/tank/sim.test.ts` (a fall and a rise in the world), `src/tank/school.test.ts` (the first cast coming in), `e2e/tank-descent.spec.ts`. Every other spec lands the descent as the page loads (`landed` in `e2e/fixtures.ts`); the visual tests run with motion reduced, so they never see it.
- Revisit if the descent tires returning visitors (play it once a day, say), or to add a piece of the sky or a way in: a range in `SKY` or a row in `ENTRY`.
