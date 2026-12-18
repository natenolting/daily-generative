# 005-20261219 review

Render command: `node tools/render.mjs 005-20261219 --seeds 6 --post 5 --out review --contact-sheet --card-style artwork`.

Seed `test`; preview post 5; one instruction card and six executions. Post numbering is provisional. Contact sheet inspected.

Interpretation: 50 points by seeded best-candidate sampling, as in 004. The start point is random; every later point is the one furthest from the last among those not yet drawn to. One Catmull-Rom spline, converted to cubic Bézier segments, passes through every point. Each segment is a filled outline that swells from 0.5% of the canvas's average side (6.1 px) at each point to 2% (24.3 px) midway. Plain white on black; overlaps stay white. If any outline would leave the drawing window, all points are pulled toward the centre by 1% steps until the path fits; no clipping.

Rejected during drafting, after review with Nate: stroke widths of 2% to 10% (a solid white mass), plain white strokes at those widths, and difference blending that flipped overlaps to black (Nate chose plain white).

Validation: geometry tests cover 32 seeds: 49 joined segments through 50 distinct points, minimum spacing above half the ideal grid spacing, each step goes to the furthest remaining point, widths at the points are 0.5%, every outline inside the drawing window, exact quote and repeatable seeds. A 500-seed sweep found no outline outside the window.
