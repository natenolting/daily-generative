# 006-20261220 review

Render command: `node tools/render.mjs 006-20261220 --seeds 6 --post 6 --out review --contact-sheet --card-style artwork`.

Seed `test`; preview post 6; one instruction card and six executions. Post numbering is provisional. Contact sheet and a zoomed crop of frame 01 inspected.

Interpretation: 1000 points scattered at random inside the drawing window, never closer than four stroke widths (12 px), so lines never merge at a point. Which points to join: the minimum spanning tree, the shortest set of lines that reaches every point. As straight lines it can never cross itself. Each of its 999 lines is drawn as a quadratic Bézier arc that bows to a random side by 25% to 50% of its length. Where two arcs cross, pass within one stroke of each other, leave a shared point less than 20° apart, or leave the window, the arc first bows the other way, then bows less. It never goes below 10% of its length, so no line is straight. White 0.25% stroke (3 px) on black, round caps.

Validation: tests on 6 seeds check 1000 distinct points, one connected web, every line bowing at least 5% of its length off straight, every vertex inside the window, no crossings, no two lines closer than one stroke except right at a shared point, plus the exact quote and repeatable seeds. A mutation check (untangling turned off) makes the test fail. A 500-seed sweep found no seed that could not be untangled.
