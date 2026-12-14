# daily-generative: agent instructions

Instruction-based generative art for a daily Instagram page, in the spirit of Sol LeWitt's wall drawings. Nate writes instructions; The coding agent acts as the drafter who turns each one into code; seeds produce the daily variations.

## Layout

- `index.html`: the renderer. Defines `W`, `H` (1080×1350), `MARGIN`, `BG`, `INK`, `makeRng`, `hatch()`, and `window.renderFrames(id, postNo, seed, n)`. Loads p5 from `lib/p5.min.js` (no CDN).
- `instructions/<id>.js`: one instruction each, `INSTRUCTIONS.push({...})`. Listed in `index.html` between `<!-- instructions:start -->` and `<!-- instructions:end -->`.
- `instructions/catalog.js`: discovery metadata only; add category entries for newly approved instructions without editing frozen artwork files. This is not an artwork implementation or an instruction script to register in the markers.
- `instructions/<id>.md`: the original inbox note for that instruction.
- `inbox/*.md`: instructions waiting to be drafted (format in `inbox/README.md`).
- `review/<id>/`: test renders committed on draft PRs.
- `tools/render.mjs`: headless renderer, `node tools/render.mjs <id> --seeds 6 --out <dir>`; `--list` prints ids.

### Running the renderer in a cloud session

Playwright is preinstalled under `/opt/npm-tools/node_modules` and Chrome at `/usr/bin/google-chrome`:

```sh
ln -sfn /opt/npm-tools/node_modules node_modules   # gitignored
CHROME_PATH=/usr/bin/google-chrome node tools/render.mjs <id> --seeds 6 --out review
```

Elsewhere: `npm install && npx playwright install chromium`, then the same command without `CHROME_PATH`.

## Writing an instruction (the drafter's brief)

```js
// <id>
INSTRUCTIONS.push({
  id: '<id>',                 // = the inbox file's slug
  title: '<Title>',
  text: '<instruction, verbatim from the inbox quote>',
  credit: 'Instruction by …', // only if the inbox note has Credit:
  bg: '#…', ink: '#…',        // optional artwork background / initial stroke and fill
  draw(p, rng) { … }
});
```

Rules for `draw(p, rng)`:

- Optional `ink` sets initial stroke and fill for the artwork only; explicit drawing colors override it. Without `ink`, existing drawing behavior is unchanged. Use `p.stroke()` / `p.fill()` explicitly for precise palette control. The instruction card retains its standard palette.
- **All randomness from `rng`** (`rng.random()`, `range(a,b)`, `int(a,b)`, `pick(arr)`). Never `Math.random`, `p.random`, or unseeded `p.noise`; if noise is needed, call `p.noiseSeed(rng.int(0, 1e9))` first. Same seed must give the same image.
- Draw in the `W`×`H` space and respect `MARGIN` unless the instruction implies otherwise. Leave the bottom ~60px clear for the footer.
- No state outside the function; no `setup`/`draw` loop, no async, no DOM. Should render in well under a second.
- `text` is the instruction **verbatim**. Never polish or extend Nate's wording.
- Read the instruction literally first. Where it's open, make a deliberate choice and let `rng` vary only what the instruction leaves free; note every choice in the PR. `Notes:` from the inbox steer the choices but are never published.
- Every seed must produce a valid execution of the instruction, not just most of them. Check counts, overlaps and "not touching"-style constraints in code.

## Weekly drafting run

1. `git pull`. If `inbox/` has no `.md` files besides `README.md` and no open `draft/*` PR has an unaddressed comment from Nate, stop: no branch, no PR.
2. Address redraft comments on open `draft/*` PRs first: revise on that PR's branch, re-render, push, reply to the comment summarising the change.
3. Run `npm run inbox:validate` before drafting. Report malformed notes to Nate; do not silently rewrite them. For new valid inbox files: create branch `draft/YYYY-MM-DD` from `main`. Delete any `review/` folders for instructions already merged to `main`. For each inbox file:
   - `git mv inbox/<id>.md instructions/<id>.md`, write `instructions/<id>.js`, add its `<script>` line inside the markers in `index.html`.
   - Render six executions using `--seeds 6 --out review --contact-sheet` into `review/<id>/` (use a fresh directory for redrafts and replace obsolete review files only after successful rendering). **Look at the contact-sheet.png and full-size frames as needed.** If any seed is empty, degenerate, clipped, or breaks the instruction, fix and re-render.
4. Use `.github/PULL_REQUEST_TEMPLATE/draft.md` for review evidence and the approval checklist. Commit, push, open one PR titled `Draft: <titles>`. Body per instruction: the text, the interpretation choices, what `rng` varies, a contact sheet link, and image links of the form `https://github.com/natenolting/daily-generative/blob/<branch>/review/<id>/01.png?raw=true`.
5. Never merge, never push to `main`, never edit merged instructions unless Nate asks. Merged code is frozen.

After Nate merges an artwork, use a separate preservation PR to append an entry to `additional` in `tests/history-baseline.json` with the merged commit, new instruction blob hashes, review seeds, post number and variation count (same fields as the original baseline). Never replace the original baseline to make tests pass.
