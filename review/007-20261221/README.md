# 007-20261221 review

Render command: `node tools/render.mjs 007-20261221 --seeds 6 --post 7 --out review --contact-sheet --card-style artwork`.

Seed `test`; preview post 7; one instruction card and six executions. Post numbering is provisional. Contact sheet and full-size frame 01 inspected.

Interpretation: the drawing window is cut into two triangles along a random diagonal, then one triangle at a time is cut in two across its longest side, at a random point between 35% and 65% along it, until there are exactly 1000. The pieces of a cut never overlap, so no two triangles ever overlap; neighbours touch along shared sides. Various sizes: which triangle is cut next is a weighted draw that favours big ones only a little (area^0.6), so some stay large while others are cut many times; nothing smaller than 240 px² is cut. White 0.25% stroke (3 px) on black, round joins.

Rejected during drafting: shrinking a random 60% of the triangles toward their centres. The shrunk triangles sat inside their neighbours' outlines and read as overlapping.

Validation: tests on 12 seeds check exactly 1000 triangles, every vertex inside the window, the largest at least 20 times the smallest, and no two triangle interiors overlapping (separating-axis test), plus the exact quote and repeatable seeds. A mutation check (cuts that overlap) makes the test fail. A 500-seed sweep found no failures; slowest draw 237 ms in Node.
