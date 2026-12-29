# daily-generative: agent instructions

Instruction-based generative art for a daily Instagram page, in the spirit of Sol LeWitt's wall drawings. Nate writes instructions; the coding agent acts as the drafter who turns each one into code; seeds produce the daily variations.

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
- Check `Notes:` for `Interpretation: loose` or `Interpretation: tight` (no marker means tight). **Tight:** take the closest, plainest reading of each open point. **Loose:** act like one of LeWitt's installers and take a bold, surprising reading of the open points (structure, scale, what the "things" are, how `rng` varies the result). In both modes the quote's actual words stay hard rules, checked in code. Name the mode in the PR and explain each bold choice.
- Every seed must produce a valid execution of the instruction, not just most of them. Check counts, overlaps and "not touching"-style constraints in code.

## Weekly drafting run

1. `git pull` on `main`. If `inbox/` has no `.md` files besides `README.md`, no open `draft/*` PR has an unaddressed comment from Nate, and `npm run baseline -- check` passes, stop: no branch, no PR.
2. Preserve newly merged artwork: if `npm run baseline -- check` lists instructions and no open `preserve/*` PR already covers them, create branch `preserve/YYYY-MM-DD` from a clean `main`, run `npm run baseline -- add` (it appends one `additional` entry and never edits existing ones), run `npm test`, commit `tests/history-baseline.json`, push, and open a PR titled `Preserve: <titles>`. Keep it separate from any draft PR.
3. Address redraft comments on open `draft/*` PRs before drafting anything new: revise on that PR's branch, re-render, push, reply to the comment summarising the change.
4. Run `npm run inbox:validate` before drafting. Report malformed notes to Nate; do not silently rewrite them. For new valid inbox files: create branch `draft/YYYY-MM-DD` from `main`. Delete any `review/` folders for instructions already merged to `main`. For each inbox file:
   - `git mv inbox/<id>.md instructions/<id>.md`, write `instructions/<id>.js`, add its `<script>` line inside the markers in `index.html`.
   - Render six executions using `--seeds 6 --out review --contact-sheet` into `review/<id>/` (use a fresh directory for redrafts and replace obsolete review files only after successful rendering). **Look at the contact-sheet.png and full-size frames as needed.** If any seed is empty, degenerate, clipped, or breaks the instruction, fix and re-render.
5. Use `.github/PULL_REQUEST_TEMPLATE/draft.md` for review evidence and the approval checklist. Commit, push, open one PR titled `Draft: <titles>`. Body per instruction: the text, the interpretation choices, what `rng` varies, a contact sheet link, and image links of the form `https://github.com/natenolting/daily-generative/blob/<branch>/review/<id>/01.png?raw=true`.
6. Never merge, never push to `main`, never edit merged instructions unless Nate asks. Merged code is frozen.

Step 2 is how merged artwork joins the history baseline; it records the merged commit, the new instruction blob hashes, the review seed `test` plus two fixed seeds, post 1 and six variations. Never replace or edit an existing baseline entry to make tests pass.
