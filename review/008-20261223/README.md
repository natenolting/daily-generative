# 008-20261223 review

Render command: `node tools/render.mjs 008-20261223 --seeds 6 --post 8 --out review --contact-sheet --card-style artwork`.

Seed `test`; preview post 8; one instruction card and six executions. Post numbering is provisional. Contact sheet and full-size frame 01 inspected.

Interpretation: the drawing window is cut into triangular cells, as in 007, so cells never overlap. Each cell holds a nest of triangles, one inside the next, all scaled about the cell's incentre. Each nest has one stroke width, picked between 0.01% and 1% of the canvas's average side (0.12 px to 12.15 px) and skewed hard toward hairlines; each triangle varies that width by 0.6 to 1.6 times. Strokes are mitred, so a stroke covers exactly the band between the triangle moved in and out by half its width. Between neighbouring strokes there is always a black gap of at least 0.75 px, or 0.6 to 1.4 times the stroke width when that is larger. Cells are cut until the nests hold at least 10000 triangles, then innermost triangles are removed from random nests until there are exactly 10000. Every triangle keeps a hole in the middle at least as wide as its stroke (and at least 1 px). Hairline nests read as grey shading; the rare heavy nests read as solid white.

Rejected during drafting: stroke widths spread evenly on a log scale. Heavy strokes and their gaps used up the room, and 10000 triangles did not fit.

Validation: tests on 4 seeds check exactly 10000 triangles, widths within 0.01% to 1%, every stroke inside the window, and, for every pair of triangles whose strokes come near, that the strokes are either fully apart or one sits wholly inside the other's hole. Touching counts as a failure. More than 1000 triangles sit inside others. The test also checks the exact quote and repeatable seeds. A mutation check (nested strokes overlapping by half a width) makes the test fail. A 300-seed sweep found no failures.
