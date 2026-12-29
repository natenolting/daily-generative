# 010-20261228 review

Render command: `node tools/render.mjs 010-20261228 --seeds 6 --post 10 --out review --contact-sheet --card-style artwork`.

Seed `test`; preview post 10; one instruction card and six executions. Post numbering is provisional. Contact sheet and full-size frame 01 inspected.

Interpretation: "Repeat #1 nine times" is read as the first cluster plus nine repeats: ten clusters of 100 shapes, 1000 in all (confirmed with Nate). Shapes are circles, equilateral triangles and diamonds (rhombuses 1.4 to 1.8 times taller than wide), each turned at random; every cluster starts with one of each, then picks kinds at random. Sizes vary within a cluster, and each cluster has its own overall size (0.55 to 1 times the largest). Packing: each new shape slides along a few random directions and takes the spot closest to the cluster's centre where it fits, always against a neighbour, with a 1 px black gap between strokes. Strokes are mitred, so a stroke covers exactly the shape grown and shrunk by half its width; widths are spread on a log scale between 0.01% and 0.5% of the canvas's average side (0.12 px to 6.1 px). Each cluster is kept inside its own circle, and the ten circles are placed in the drawing window at least 12 px apart, so clusters never overlap. If the ten do not fit, every cluster is rebuilt slightly smaller.

Corrected during drafting: a slide that began in open space left some shapes floating loose; such slides now move inward until they meet a neighbour.

Validation: tests on 3 seeds (plus a 150-seed sweep of the same checks) cover exactly 1000 shapes; equal-sided triangles and diamonds and true circles; widths in range; every stroke inside the window; no two strokes touching anywhere; shapes grouping into exactly ten clusters of 100, each with all three kinds; every shape within 3 px of a neighbour; and cluster outlines (convex hulls) that never overlap. They also check the exact quote and repeatable seeds. A mutation check (negative gap) makes the test fail.
