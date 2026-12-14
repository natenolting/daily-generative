# daily-generative

Instruction-based generative art for a daily Instagram page, in the spirit of Sol LeWitt's wall drawings: the written instruction is the work, and code executes it.

## How it works

Open `index.html` in a browser (or enable GitHub Pages on `main`).

- **Instruction**: pick a rule. Each rule is plain text plus a `draw()` function that carries it out.
- **Seed**: any string; defaults to today's date. The same seed always gives the same images.
- **Post no.**: the number shown on the card and in the filenames.
- **Outputs**: how many executions to render (1–9).

Each render makes a carousel: slide 0 is the instruction card, slides 1–N are executions. Output is 1080×1350 (4:5). Change `H` to 1080 for square. A caption is generated under the frames.

## Adding an instruction

Create `instructions/<id>.js` with an entry registered using `INSTRUCTIONS.push`:

```js
INSTRUCTIONS.push({
  id: 'my-rule',
  title: 'My rule',
  text: 'The instruction, written for a human drafter.',
  draw(p, rng) {
    // p is the p5 instance; use rng (not Math.random / p.random) so seeds reproduce
    // rng.random(), rng.range(a, b), rng.int(a, b), rng.pick(array)
  }
});
```

Add a script tag for the new file between the instruction markers in `index.html`. For AI-assisted drafting, put the original instruction in `inbox/` using the format in [inbox/README.md](inbox/README.md) and follow [AGENTS.md](AGENTS.md). Approved instructions are frozen.

Constants available: `W`, `H`, `MARGIN`, `BG`, `INK`, and the `hatch()` helper.

## Ideas for later

- Scheduled job (e.g. GitHub Actions + headless browser) that renders the day's carousel and publishes it through the Instagram API.
- Follower-submitted instructions, executed as their own series.

## Rendering regression tests

Run `npm install` and `npx playwright install chromium`, then `npm test`. Set `CHROME_PATH` to use an existing Chrome/Chromium executable instead. The tests check PNG dimensions, repeated seed determinism, variation, registration and cross-instruction state isolation for the three original instructions. These are within-environment comparisons, not a historical golden-image baseline. Commit the npm-generated lockfile once installation has been verified; use `npm ci` thereafter.
