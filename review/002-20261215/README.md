# Draft: 20261215

Instruction ID: `002-20261215`. The original inbox note is preserved in `instructions/002-20261215.md`; its filename was renamed by Nate to pass validation. The display title omits the note heading's post-number prefix because the renderer already supplies `No. 002`.

> Select 1000 points on the canvas
> 1. Between two random points from the selected A and B, draw an arc. This arc can not intersect with any other arcs.
> 2. Continue with another arc from B to another point, continuing until an intersection occurs.
> Loop back to 1 until all points are connected or no more can be connected.

## Interpretation

Select exactly 1,000 latent points inside a padded drawing area. Their locations are not rendered as separate dots. Each arc is a quarter circle joining two selected points, with either of its two possible orientations. Randomly choose a starting pair from the remaining points and continue from B to an unused point. Proposed intersections end the current sequence before the invalid arc is drawn. A point is used once, except for the shared endpoint that continues its own sequence; separate sequences are not merged.

Each sequence keeps its chosen stroke width. Randomness varies point positions, pair order, arc orientation, and sequence width. Broad round caps are intentional; very short arcs can read as rounded solid forms. Nate liked this visual direction in chat.

Circle intersections are checked analytically. Additional conservative stroked-polyline clearance prevents unrelated stroke overlaps. The polyline's sagitta bound accounts for its approximation error; only the common cap region of adjacent arcs may join. All painted extents stay inside margins and above the footer. Starting a new sequence exhausts all remaining pairs, both quarter-circle directions, and every allowed width before concluding that no further connections are available within this construction. Some of the selected points can remain unconnected and invisible.

The script uses EB Garamond for the card and footer. Review uses the artwork-colored card without a visible seed label. The original quote is preserved verbatim, including line breaks. Categories are metadata in `instructions/catalog.js`.

## Review evidence

- [Contact sheet](contact-sheet.png)
- [Card](00-card.png)
- Full-size executions: [1](01.png), [2](02.png), [3](03.png), [4](04.png), [5](05.png), [6](06.png)
- [Manifest](manifest.json): post 2, seed `test`, six executions, source `08c44ad`, clean source, renderer 1.2.0.
- Render time: 1,058 ms for the card and all six executions. Contact sheet, full-size card, and execution 1 visually inspected.
- All **55 tests pass**, including exact point selection count, endpoint membership, painted extents, circle intersections away from shared endpoints, exact quote, seed repeatability, distinct PNGs, and historical artwork preservation.

The [real rehearsal](https://github.com/natenolting/daily-generative/actions/runs/49625999659) passed with date seed `2026-12-15` and provisional post 2. See its [cloud-rendered contact sheet](rehearsal-contact-sheet.png) and [receipt](rehearsal-report.json). All seven JPEGs were delivered through temporary private R2 URLs to actual Meta child containers; the ordered parent reached `FINISHED`. `published` is false and `productionStateUnchanged` is true. The complete package remains in the isolated R2 rehearsal namespace and the downloadable Actions artifact. This mode never calls `media_publish` or reserves a production post number.

This draft changes the selected instruction in `config/instagram.json` only on this branch. After artist approval and merge, a separate preservation PR must register the merged artwork before the production baseline gate allows daily publication. Existing approved artwork sources and baseline entries are unchanged.
