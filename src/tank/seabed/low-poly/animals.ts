// The seabed's animals in low poly (docs/adr/0076-low-poly-on-the-seabed.md): a crab, a hermit crab, a shrimp, a snail,
// a seahorse, each drawn from rules and ranges (docs/adr/0030-the-decor-is-generated-from-rules.md), its poses as many
// as in pixels (src/tank/seabed/figures.ts), so it lives the same way. Pure: no page.
import { cap, facesOf, limb, mesh, moved, near, ring, roundAt } from '../../low-poly/solids.ts';
import type { Point } from '../../low-poly/solids.ts';
import { drawCount, drawOne, drawWeighted, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { eye, framed, strip } from './model.ts';
import type { Faces, Model } from './model.ts';
import type { Tint } from './tints.ts';
import { coil, spire } from './shells.ts';

/** Left and right. */
const SIDES = [-1, 1] as const;

/** A crab: how high its middle is; its body, half as wide and as high as this; how many legs a side; its claws, how
 * long, how much longer the larger one is, how wide they open and how high they are held as it walks, and as it stops;
 * how high its eyes stand; how far a foot moves in a step; how large it is, beside all this. */
const CRAB = {
    up: 8,
    body: { half: [7.5, 9.5], high: [7, 8.5] },
    legs: [3, 4],
    claw: { long: 5.4, larger: 1.25, thick: [1.75, 1.25] },
    walking: { open: [0.2, 0.4], lift: [0, 1.5] },
    stopped: { open: [0.7, 1], lift: [4.5, 7.5] },
    stalk: [2, 3],
    step: 1.2,
    size: [1, 1.25]
} as const;

/** A crab, from the front: its legs one way, then the other, and its claws up and open when it stops. */
export function crab(random: Random): Model {
    const [half, high] = [within(random, CRAB.body.half), within(random, CRAB.body.high)];
    const y = -CRAB.up;
    const count = drawCount(random, CRAB.legs);
    const bent = Array.from({ length: 2 * count }, () => random());
    // The far legs first: the near ones over them
    const legs = (step: number) =>
        SIDES.flatMap((side, which) =>
            Array.from({ length: count }, (_, at) => count - 1 - at).flatMap((leg) => {
                const share = leg / (count - 1);
                const stride = (leg + step) % 2 ? CRAB.step / 2 : -CRAB.step / 2;
                return limb(
                    [
                        [side * half * 0.55, y + 0.5 + share * 1.6],
                        [side * (half + 4.6 - share * 3.2), y - 1.6 + share * 2.6 + bent[which * count + leg]!],
                        [side * (half + 5.8 - share * 3.6 + stride), 0]
                    ],
                    [1.15, 1, 0.3]
                );
            })
        );
    // Its larger claw on one side or the other, or neither
    const larger = drawOne(random, [-1, 0, 1] as const);
    const claws = ({ open, lift }: { open: number; lift: number }) =>
        SIDES.flatMap((side) => {
            const size = side === larger ? CRAB.claw.larger : 1;
            const long = CRAB.claw.long * size;
            const wrist = [side * (half + 2.2), y - 4.6 - lift] as const;
            const arm = limb(
                [[side * half * 0.7, y - 1.4], [side * (half + 2.6), y - 2.4 - lift * 0.5], wrist],
                [1.2, 1.1, 1.2]
            );
            // Its two fingers, bent toward each other, the outer one thinner
            const fingers = [-1, 1].flatMap((way, at) => {
                const from = -Math.PI / 2 - side * 0.15 + way * side * open;
                const tip = from - way * side * 0.55;
                const thick = CRAB.claw.thick[at]!;
                return limb(
                    [
                        wrist,
                        [wrist[0] + Math.cos(from) * long * 0.55, wrist[1] + Math.sin(from) * long * 0.55],
                        [wrist[0] + Math.cos(tip) * long, wrist[1] + Math.sin(tip) * long]
                    ],
                    [1.3 * size, thick * size, 0.2]
                );
            });
            return [...arm, ...fingers];
        });
    const eyes = SIDES.flatMap((side) => {
        const top = [side * 2.6, y - high * 0.62 - within(random, CRAB.stalk)] as const;
        return [
            ...facesOf('under', limb([[side * 2.2, y - high * 0.45], top], [0.7, 0.6])),
            ...eye(random, top, 1.5, 'pale')
        ];
    });
    const outline = [
        [-1, -0.6 / high],
        [-0.72, -0.48],
        [-0.3, -0.64],
        [0.3, -0.64],
        [0.72, -0.48],
        [1, -0.6 / high],
        [0.62, 0.32],
        [0.2, 0.42],
        [-0.2, 0.42],
        [-0.62, 0.32]
    ].map(([across, down]) => near(random, [across! * half, y + down! * high, 0], 0.7));
    const domes = [
        near(random, [-half * 0.42, y - high * 0.16, 3.4], 0.8),
        near(random, [half * 0.42, y - high * 0.16, 3.4], 0.8),
        near(random, [0, y + high * 0.1, 4], 0.8)
    ];
    const body = facesOf('body', mesh(outline, domes));
    const held = (how: typeof CRAB.walking | typeof CRAB.stopped) =>
        claws({ open: within(random, how.open), lift: within(random, how.lift) });
    const [walking, stopped] = [held(CRAB.walking), held(CRAB.stopped)];
    const pose = (step: number, arms: Point[][]) => [
        ...facesOf('under', legs(step)),
        ...facesOf('body', arms),
        ...eyes,
        ...body
    ];
    return framed([pose(0, walking), pose(1, walking), pose(0, stopped)], 'front', {
        size: within(random, CRAB.size)
    });
}

/** A hermit crab: its shell, coiled or a spire, how wide, where its coil begins; how far ahead its feet stand; how its
 * claw is turned; how high its eyes stand; how large it is, beside all this. */
const HERMIT = {
    coil: { across: [6.6, 8], from: [0.1, 0.5] },
    spire: { long: [13, 16], wide: [5.4, 6.4], tilt: [0.25, 0.6] },
    feet: [2.6, 5.4, 8],
    claw: [0.15, 0.5],
    eyes: [0, 1.2],
    size: [0.95, 1.15]
} as const;

/** A point of a hermit crab's claw, `long` from its elbow at this angle. */
const clawAt = (angle: number, long: number) => [6.4 + Math.cos(angle) * long, -4.4 + Math.sin(angle) * long] as const;

/** A hermit crab peeking out of its shell, facing right, then gone into it, the shell down on the sand, a claw across
 * its mouth. */
export function hermit(random: Random): Model {
    const isSpire = random() < 0.5;
    const size = within(random, isSpire ? HERMIT.spire.wide : HERMIT.coil.across);
    const shell = isSpire
        ? spire(random, [0, -6.6], {
              long: within(random, HERMIT.spire.long),
              wide: size,
              tilt: Math.PI + within(random, HERMIT.spire.tilt)
          })
        : coil(random, [-4.5, -7.4], { across: size, from: within(random, HERMIT.coil.from), way: -1 });
    const tilt = -within(random, HERMIT.claw);
    const legs = HERMIT.feet.flatMap((ahead, leg) =>
        limb(
            [
                [1, -5],
                [2.6 + ahead * 0.72, -5.8 + (leg % 2)],
                [2.4 + ahead, 0]
            ],
            [1.1, 0.95, 0.25]
        )
    );
    const head = limb(
        [
            [0.6, -5.2],
            [4, -6.4],
            [6, -5.6]
        ],
        [2.6, 2.2, 1.2]
    );
    const claw = [
        ...limb([[5, -5], clawAt(tilt - 0.3, 3.2), clawAt(tilt + 0.1, 6)], [1, 1.8, 0.2]),
        ...limb([[5, -4.6], clawAt(tilt + 0.5, 3), clawAt(tilt + 0.35, 5.4)], [1, 1.2, 0.2])
    ];
    const eyes = [0, 1].flatMap((which) => {
        const top = [4.8 + which * 2.3, -11 + which * 0.8 - within(random, HERMIT.eyes)] as const;
        return facesOf<Tint>('under', limb([[3.6 + which, -7], top], [0.55, 0.5])).concat(
            eye(random, top, 1.3, 'pale')
        );
    });
    const out: Faces = [
        ...facesOf('shell', shell),
        ...facesOf('under', legs),
        ...facesOf('body', [...head, ...claw]),
        ...eyes
    ];
    // Gone in: the shell lower by what lay between it and the sand, its claw across its mouth
    const drop = -Math.max(...shell.flat().map(([, y]) => y));
    const fallen = moved(facesOf('shell', shell), ([x, y, z]) => [x, y + drop, z]);
    const mouth: Point = isSpire ? [0.4, -6.4 + drop, 0] : [-0.6, -5.2 + drop, 0];
    const door = cap(ring(random, mouth, { across: 2.1, down: 2.7, sides: 6, stray: 0.1 }), [
        mouth[0] - 0.4,
        mouth[1] - 0.6,
        1.6
    ]);
    const shut: Faces = [
        ...fallen,
        ...facesOf('deep', [ring(random, mouth, { across: 2.9, down: 3.5, sides: 7, stray: 0.08 })]),
        ...facesOf('body', door)
    ];
    return framed([out, shut], 'right', { size: within(random, HERMIT.size) });
}

/** A shrimp: how often it comes long, bent or curled up, which rests; how far it bends, in radians, and how much of
 * that lifts its head end; its length in how many plates; how thick; how far its nose rises; how many legs, how long
 * under it; its feelers; how large it is, beside all this. */
const SHRIMP = {
    kinds: [
        { weight: 0.4, bend: [0.5, 0.9], lift: 0.46, rests: false },
        { weight: 0.4, bend: [1.2, 1.7], lift: 0.42, rests: false },
        { weight: 0.2, bend: [2.5, 3.1], lift: 0.25, rests: true }
    ],
    long: 23,
    plates: [5, 6],
    thick: [3.1, 3.7],
    nose: [1.2, 2.8],
    legs: { count: [3, 4], under: [3, 4.6] },
    feeler: [4, 7],
    size: [1.1, 1.45]
} as const;

/** A shrimp facing left: its body in plates, its nose, its feelers, its fanned tail; one that walks has its legs one
 * way, then the other. */
export function shrimp(random: Random): Model {
    const { bend: bends, lift, rests } = drawWeighted<(typeof SHRIMP.kinds)[number]>(random, SHRIMP.kinds);
    const count = drawCount(random, SHRIMP.plates);
    const [bend, thick] = [within(random, bends), within(random, SHRIMP.thick)];
    const line: [number, number][] = [[0, 0]];
    let angle = -bend * lift;
    for (let at = 0; at < count; at++) {
        angle += bend / count;
        const [x, y] = line[at]!;
        line.push([x + (Math.cos(angle) * SHRIMP.long) / count, y + (Math.sin(angle) * SHRIMP.long) / count]);
    }
    const widths = line.map((_, at) => thick * (at ? 1.08 - 0.62 * (at / count) : 0.92));
    const end = line.at(-1)!;
    const tail = [-0.55, 0, 0.55].flatMap((turn) => {
        const along = (long: number) =>
            [end[0] + Math.cos(angle + turn) * long, end[1] + Math.sin(angle + turn) * long] as const;
        return facesOf(turn ? 'body' : 'under', limb([end, along(3), along(5.4)], [0.6, 1.2, 0.3]));
    });
    const seams = line.slice(1, -1).flatMap(([x, y], at) => {
        const [fromX, fromY] = line[at]!;
        const long = Math.hypot(x - fromX, y - fromY);
        const [acrossX, acrossY] = [(-(y - fromY) / long) * widths[at + 1]!, ((x - fromX) / long) * widths[at + 1]!];
        return strip(
            'seam',
            [
                [x + acrossX, y + acrossY],
                [x - acrossX, y - acrossY]
            ],
            0.45
        );
    });
    const tip: Point = [-5.6, -within(random, SHRIMP.nose), 0];
    const [brow, cheek, chin, throat] = [
        [1.4, -thick, 0],
        [-0.6, 0, 2.6],
        [-1.4, thick * 0.8, 0],
        [1.4, thick, 0]
    ] as const satisfies readonly Point[];
    const nose = facesOf('body', [
        [brow, tip, cheek],
        [tip, cheek, chin],
        [cheek, chin, throat]
    ]);
    // Between its nose and its first plate, whichever way that leans
    const neck = facesOf('body', [
        [brow, cheek, [5, 0, 2.6]],
        [cheek, throat, [5, 0, 2.6]]
    ]);
    const feelers = [0, 1].flatMap((which) => {
        const rise = within(random, SHRIMP.feeler);
        return strip(
            'under',
            [
                [-4, -1.4 + which],
                [-7 - which, -rise + which * 3],
                [-4 - which * 5, -rise - 2 + which * 5]
            ],
            0.6
        );
    });
    const front = eye(random, [-1.6, -1.1], 1.25, 'dark');
    // Its feet on the sand, as low as its tail; one curled up keeps them to itself
    const legCount = drawCount(random, SHRIMP.legs.count);
    const under = within(random, SHRIMP.legs.under);
    const belly = Math.max(...line.slice(0, 3).map(([, y], at) => y + widths[at]!));
    const sand = Math.max(belly + under, ...tail.flatMap(({ points }) => points.map(([, y]) => y)));
    const legs = (step: number) =>
        Array.from({ length: legCount }, (_, leg) => {
            const [x, y] = line[1 + Math.floor(leg / 2)]!;
            const hip = x - 2 + (leg % 2) * 2.6;
            const foot = rests ? y + thick + under : sand;
            const stride = (leg + step) % 2 ? 0.9 : -0.7;
            return limb(
                [
                    [hip, y + 2],
                    [hip - 0.9, (y + 2 + foot) / 2],
                    [hip + stride, foot]
                ],
                [0.7, 0.6, 0.2]
            );
        }).flat();
    const pose = (step: number) => [
        ...tail,
        ...facesOf('under', legs(step)),
        ...neck,
        ...facesOf('body', limb(line, widths)),
        ...seams,
        ...nose,
        ...feelers,
        ...front
    ];
    return framed(rests ? [pose(0)] : [pose(0), pose(1)], 'left', { size: within(random, SHRIMP.size) });
}

/** A snail: how wide its shell, a coil, which begins anywhere in this stretch, or now and then a spire; how far its
 * tail trails, and how high its neck; how large it is, beside all this. */
const SNAIL = {
    shell: [6.4, 8],
    coiled: 0.75,
    from: [0.5, 1.1],
    spire: { long: [13, 15], wide: 5.8, tilt: [0.45, 0.9] },
    tail: [2, 4.5],
    neck: [5, 7.5],
    feelers: [2.6, 4.2],
    size: [0.95, 1.15]
} as const;

/** A snail, its feelers up, facing right: its foot along the sand, its shell on its back. */
export function snail(random: Random): Model {
    const size = within(random, SNAIL.shell);
    const [tail, neck] = [within(random, SNAIL.tail), within(random, SNAIL.neck)];
    const foot = mesh(
        [
            [-size - tail, 0, 0],
            [-size * 0.5, -3, 0],
            [size * 0.8, -3.4, 0],
            [size + 3, -neck, 0],
            [size + 6.4, -neck + 0.4, 0],
            [size + 7, -neck + 2.8, 0],
            [size + 4.6, -1.2, 0],
            [size + 3.2, 0, 0]
        ],
        [
            [0, -1.4, 1.6],
            [size + 2.4, -2.4, 2],
            [size + 4.8, -neck + 2, 1.6]
        ]
    );
    const feelers = [0, 1].flatMap((which) => {
        const tip: Point = [size + 4.4 + which * 3, -neck - within(random, SNAIL.feelers), 0];
        const from = [size + 4 + which * 1.8, -neck + 1] as const;
        const end = facesOf('dark', [ring(random, tip, { across: 0.85, sides: 5 })]);
        return facesOf<Tint>('under', limb([from, [tip[0], tip[1]]], [0.55, 0.4])).concat(end);
    });
    const shell =
        random() < SNAIL.coiled
            ? coil(random, [0, -2.2 - size * 0.9], {
                  across: size,
                  from: within(random, SNAIL.from),
                  way: drawOne(random, SIDES)
              })
            : spire(random, [3.4, -7.6], {
                  long: within(random, SNAIL.spire.long),
                  wide: SNAIL.spire.wide,
                  tilt: Math.PI + within(random, SNAIL.spire.tilt)
              });
    return framed([[...facesOf('under', foot), ...feelers, ...facesOf('body', shell)]], 'right', {
        size: within(random, SNAIL.size)
    });
}

/** A seahorse: how thick its belly is, how far its shoulders and its belly lean out; how long its tail is before it
 * curls, how wide it curls and how far round, in radians; how far its head nods, its snout, how many spikes on its
 * crown and how high; how far its fin reaches; how large it is, beside all this. */
const SEAHORSE = {
    belly: [3.2, 4.8],
    shoulder: [-2.6, -0.8],
    lean: [-0.6, 1.4],
    tail: [2.6, 5],
    curl: { across: [2, 3.2], round: [3.8, 5.6] },
    nod: [-0.16, 0.3],
    snout: [5, 7.2],
    crown: { count: [2, 4], high: [2, 4] },
    fin: [3.4, 5.4],
    size: [0.9, 1.15]
} as const;
/** Where a seahorse's neck holds its head, which nods round it. */
const NECK = [0.8, -25] as const;
/** The points of a seahorse's curl. */
const CURL = 5;

/** A seahorse, its tail curled, facing right: its crowned head, its snout out, its plates, its fin at its back. */
export function seahorse(random: Random): Model {
    const [belly, lean] = [within(random, SEAHORSE.belly), within(random, SEAHORSE.lean)];
    const [curl, round] = [within(random, SEAHORSE.curl.across), within(random, SEAHORSE.curl.round)];
    const end = -9 + within(random, SEAHORSE.tail);
    const line: (readonly [number, number])[] = [
        [1.2, -26.4],
        [within(random, SEAHORSE.shoulder), -22.6],
        [-0.8, -18],
        [0.8 + lean, -13.6],
        [-0.8, -9],
        // Its tail curls forward, tighter and tighter
        ...Array.from({ length: CURL }, (_, at) => {
            const [x, y] = roundAt([-2 + curl, end], Math.PI - (at * round) / (CURL - 1), curl * (1 - 0.14 * at));
            return [x, y] as const;
        })
    ];
    const widths = [2, 1.9, belly * 0.72, belly * 0.9, 2.5, 1.8, 1.4, 1.15, 0.9, 0.4];
    const fins = [0, 1].map((which): Point[] => [
        [-3 - 0.3 * which, -18 + which * 3, 0],
        [-3 - within(random, SEAHORSE.fin), -17.6 + which * 3, 0],
        [-3, -14.6 + which * 2.6, 1]
    ]);
    const plates = line.slice(2, 6).flatMap(([x, y], at) => {
        const wide = widths[at + 2]!;
        return strip(
            'seam',
            [
                [x - wide, y + 0.3],
                [x + wide, y - 0.3]
            ],
            0.5
        );
    });
    const snout = within(random, SEAHORSE.snout);
    const nose = limb(
        [
            [3, -26.2],
            [1.6 + snout, -25.1],
            [2.7 + snout, -25]
        ],
        [1.6, 0.8, 1.05]
    );
    const skull = mesh(
        [
            [-1.6, -26.6, 0],
            [-0.2, -29.6, 0],
            [3.2, -29.6, 0],
            [5, -27.2, 0],
            [3.6, -24.2, 0],
            [0, -24, 0]
        ],
        [[1.4, -27, 2.6]]
    );
    const spikes = drawCount(random, SEAHORSE.crown.count);
    const crown = Array.from({ length: spikes }, (_, at): Point[] => {
        const x = -1.2 + (3 * at) / (spikes - 1);
        return [
            [x - 0.7, -28.9, 0],
            [x - 0.9, -29 - within(random, SEAHORSE.crown.high), 0],
            [x + 0.8, -29.4, 0.8]
        ];
    });
    const nod = within(random, SEAHORSE.nod);
    const head = moved(
        [
            ...facesOf<Tint>('body', [...nose, ...skull]),
            ...facesOf('under', crown),
            ...eye(random, [2.5, -27.2], 1.2, 'dark')
        ],
        ([x, y, z]) => {
            const [across, down] = [x - NECK[0], y - NECK[1]];
            return roundAt(NECK, Math.atan2(down, across) + nod, Math.hypot(across, down), z);
        }
    );
    return framed([[...facesOf('under', fins), ...facesOf('body', limb(line, widths)), ...plates, ...head]], 'right', {
        size: within(random, SEAHORSE.size)
    });
}
