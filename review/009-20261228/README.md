# 009-20261228 review

Render command: `node tools/render.mjs 009-20261228 --seeds 6 --post 9 --out review --contact-sheet --card-style artwork`.

Seed `test`; preview post 9; one instruction card and six executions. Post numbering is provisional. Contact sheet and full-size frame 01 inspected.

Interpretation: the drawing window is cut into rectangular cells, each cut across the longer side at 35% to 65%, so cells never overlap. Each cell holds a nest of regular polygons (3 to 6 sides, random turn), one inside the next, sharing a centre, side count and turn, kept inside the circle that fits the cell. Each nest has one stroke width, between 0.01% and 0.5% of the canvas's average side (0.12 px to 6.1 px), skewed hard toward hairlines; each shape varies it by 0.6 to 1.6 times. Strokes are mitred, so a stroke covers exactly the band between the polygon moved in and out by half its width. Between neighbouring strokes there is always a black gap of at least 0.75 px, or 0.6 to 1.4 times the stroke width when that is larger. Every shape keeps a hole at least as wide as its stroke. Cells are cut until the nests hold at least 10000 shapes, then innermost shapes are removed from random nests until there are exactly 10000.

Rejected during drafting: polygons of up to 8 sides. Small heptagons and octagons read as circles.

Validation: tests on 4 seeds check exactly 10000 closed shapes, every one a regular polygon of 3 to 6 equal sides (no ellipse or circle calls), widths within 0.01% to 0.5%, every stroke inside the window, and, for every pair of shapes whose strokes come near, that the strokes are either fully apart or one sits wholly inside the other's hole. Touching counts as a failure. More than 1000 shapes sit inside others. The test also checks the exact quote and repeatable seeds. A mutation check (nested strokes overlapping by half a width) makes the test fail. A 300-seed sweep found no failures; slowest draw 203 ms in Node.
