# ADR 0075: Low poly, a third way to draw

- Status: Accepted
- Date: 2026-12-24
- Links: supersedes [ADR 0069](0069-the-owner-s-fish-in-several-styles.md), partly; [ADR 0032](0032-ascii-and-pixel-art-mixed.md), [ADR 0030](0030-the-decor-is-generated-from-rules.md), [ADR 0025](0025-each-hue-as-vivid-as-srgb-holds-it.md), [ADR 0010](0010-accessibility-and-motion.md)

## Context

The tank is drawn in characters and in pixel art. The owner wants a third style, low poly, and his fish to be the first in it: [ADR 0069](0069-the-owner-s-fish-in-several-styles.md) left it a place.

Low poly is few flat faces, each lit by how it leans. Drawn face by face with its colours by hand, it would be a finished picture: the tank draws each thing anew from ranges ([ADR 0030](0030-the-decor-is-generated-from-rules.md)), in two themes, on a page that loads no 3D library.

## Decision

Things are made of faces in space and lit by one light, then flattened to a few SVG paths (`src/tank/low-poly/`). No library, no canvas: the page holds SVG as for pixel art.

```mermaid
flowchart LR
    accTitle: How a low poly thing is drawn
    accDescr: A thing draws its faces in space from ranges, in named colours. The visit's light gives each face one of six tones. Faces of one tone side by side become one SVG path, with a colour for each theme. The page and the downloaded picture show those paths.
    faces["faces in space, from ranges<br/>solids.ts"] --> light["the visit's light: a tone for each<br/>light.ts"]
    light --> tones["six tones of each colour, in each theme<br/>tones.ts"]
    tones --> paths["one path for each tone side by side<br/>facets.ts"]
    paths --> page["the page<br/>svg.ts"]
    paths --> picture["the downloaded picture<br/>king-picture.ts"]
```

| Point          | Rule                                                                                                                                                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The shapes     | few and large, never hollow: limbs, cut stones, rings, and outlines cut in triangles (Delaunay, `mesh`). Their points have a depth, so their light is worked out, never written face by face                                                                                          |
| The light      | one for the whole tank, drawn once a visit: from the left or the right, soft as on paper to clear as on crystal, more or less warm (`DRAWN` in `light.ts`). What is shown mirrored is lit from the other side, so all stands in the same light                                        |
| The tones      | six for each colour (`STEPS` in `tones.ts`): three in shade, itself, two in the light. A shade turns toward the blue of the water, a light away from it, chroma kept: mixed with blue, an orange went to mud. Always in sRGB ([ADR 0025](0025-each-hue-as-vivid-as-srgb-holds-it.md)) |
| The themes     | each face holds a colour for the night and one for the day, and the styles take one (`.facet` in `src/styles/tank/low-poly.css`): a new theme shows at once, with nothing drawn again                                                                                                 |
| The seams      | a line of its own colour, a hair wide, closes each path on its neighbours: without it, water shows between two faces                                                                                                                                                                  |
| Forced colours | shades of the text's colour, a hole in the window's: a skull is still a skull, its eye in its socket                                                                                                                                                                                  |
| His fish       | a third style of [ADR 0069](0069-the-owner-s-fish-in-several-styles.md)'s, as likely as the others: over the same nine characters as in pixels, so its wave, its half-turns, its card and its picture need nothing more (`src/tank/draw/king/faceted-skeleton.ts`)                    |
| His crown      | a fourth style, as likely as the others, on any of his bodies (`src/tank/draw/king/faceted-crown.ts`)                                                                                                                                                                                 |
| His jaw        | turns round the corner of its mouth on a crumb, where a jaw in pixels drops one                                                                                                                                                                                                       |

Not chosen:

- WebGL or a 3D library: hundreds of kilobytes and a second way to draw, for things that never turn in space.
- Gradients on the faces: they round what should be cut.
- Relative colours (`oklch(from …)`) to work the tones out in CSS: later than the site's oldest browsers ([Rules](../architecture.md#rules)). For the same reason a script never writes `light-dark()`: the build rewrites it in style sheets only.
- A light of its own for each thing: side by side, they would not be in the same water.
- One path for each face: his fish would hold nearly three times as many.

## Consequences

- A thing in low poly is its faces and what paints them (`Solid` and `Paint`); `facetArt` puts it in the page.
- The visit's light is drawn once, as the first thing in low poly asks for it (`visitLight`).
- The width of the seam is written twice, in `src/styles/tank/low-poly.css` and as `SEAM` in `src/tank/picture/king-picture.ts`; `src/tank/css-values.test.ts` keeps them the same.
- On the downloaded picture, a drawn fish throws its glow as one shape: a blur for each face would take a phone seconds.

## Errata

- 2027-01-01, Consequences: `src/tank/card/king-picture.ts` → `src/tank/picture/king-picture.ts`, what paints a picture sorted into a folder of its own ([ADR 0087](0087-share-and-take-a-fish-away.md))
- 2027-01-02, Decision: `src/tank/draw/faceted-skeleton.ts`, `src/tank/draw/faceted-crown.ts` → `src/tank/draw/king/faceted-skeleton.ts`, `src/tank/draw/king/faceted-crown.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
