# 004-20261218 review

Render command: `node tools/render.mjs 004-20261218 --seeds 6 --post 4 --out review --contact-sheet --card-style artwork`.

Seed `test`; preview post 4; one instruction card and six executions. Post numbering is provisional. Contact sheet and full-size frame 05 inspected.

Interpretation: 50 points by seeded best-candidate sampling (40 candidates each, farthest from existing points), inset one maximum stroke width from the drawing window. The path starts at a random point and always continues to the nearest point not yet drawn to. One Catmull-Rom spline, converted to cubic Bézier segments, passes through every point with no corners. Stroke width swells from 2% of the canvas's average side (24.3 px) at each point to 10% (121.5 px) midway between points. White on black.

Rejected during drafting: choosing each next point at random. With strokes this wide, the long crossing jumps filled almost the whole window white and the path was unreadable.

Validation: inbox validator passed. Geometry tests cover 32 seeds: exactly 50 distinct points, one unbroken path, minimum spacing above half the ideal grid spacing, stroke widths within range, every stroke inside the drawing window, exact quote and repeatable seeds.
