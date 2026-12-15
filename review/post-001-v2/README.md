# Post 001: revised publishing card

Nate requested a white-on-black instruction card without the visible seed label. [Card](00-card.png) and [contact sheet](contact-sheet.png) show the revised package. EB Garamond, instruction wording, positions, and font sizes are unchanged.

All six artwork PNGs match `archive/post-001/01.png` through `06.png` byte-for-byte. Seed `test` remains in the caption and manifest for reproduction. The original archived package has not been altered; the revised verified archive root is `archive/revisions/post-001-v2/`, containing `post-001/`. Use that root as `DAILY_GENERATIVE_ARCHIVE` when recording publication of this revision.

Rendered from clean commit `4b12038` with renderer 1.2.0:

```sh
node tools/render.mjs 20261214 --seed test --post 1 --seeds 6 --card-style artwork --out renders/final-post-001-v2 --contact-sheet
```

The manifest records `presentation.cardStyle: artwork`; standard cards and historical baseline entries remain unchanged. All 34 tests pass, including exact artwork preservation, card text and colors, deterministic print output, and historical comparisons. Print CLI reproduction of the revised package also passed at scale 2. Card visually inspected. The upload ZIP contains the seven numbered PNGs and `caption.txt` only.
