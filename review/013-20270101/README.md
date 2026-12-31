# 013-20270101 review

Render command: `node tools/render.mjs 013-20270101 --seeds 6 --post 13 --out review --contact-sheet --card-style artwork`.

Seed `test`; preview post 13; one instruction card and six executions. Post numbering is provisional. Contact sheet and full-size frames 03, 04 and 06 inspected.

Interpretation (loose): one imperfect hand copying itself. Each line is calculated only from the line above it. The hand has habits that last the whole drawing: tremor, making small bumps slightly bigger until they reach a natural size, copying slightly to one side, and an occasional slip. Errors are inherited, so an almost level first line turns into waves. Lines sit 3 to 13 px below the one above and never touch. The surface is the area inside the margins, 900 by 1170 px; lines run off its bottom edge, and drawing stops when a whole line would fall outside.

Validation: tests on 4 seeds (plus a 200-seed sweep of the same checks, 183 to 244 lines) cover a near-level but unruled first line, every line 3 to 13 px below the one before it, no perfect copies, no touching strokes, everything inside the surface, and every column filled to within 13 px of the bottom. They also check the exact quote and repeatable seeds. Mutation checks (lines too close, stopping early) make the test fail. Card plus six executions render in under 1 s.
