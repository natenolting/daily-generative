# 012-20261231 review

Render command: `node tools/render.mjs 012-20261231 --seeds 6 --post 12 --out review --contact-sheet --card-style artwork`.

Seed `test`; preview post 12; one instruction card and six executions. Post numbering is provisional. Contact sheet and full-size frames 01, 04 and 05 inspected.

Interpretation (loose): the walk tries to make the same turn at every point. Left alone it would trace one star pattern forever; the points already placed, and the sides of the square, push it to the nearest free direction, so the pattern drifts and accumulates. A point is a small open circle 9 to 15 px across, with at least 1 px of black between circles. The square is 900 px wide, centred and not outlined. The fixed distance is 16% to 50% of its side. Connecting lines may cross each other and pass behind points. The walk ends when every direction from the last point is blocked, worked out exactly from the blocked arcs.

Validation: tests on 4 seeds (plus a 100-seed sweep of the same checks, 582 to 4272 points) cover equal steps, every point joined to its predecessor, no overlapping points, every point inside the square, and no room for another point at the end (20,000 directions tried). They also check the exact quote and repeatable seeds. Mutation checks (overlap allowed, stopping early) make the test fail. Card plus six executions render in about 1.5 s.
