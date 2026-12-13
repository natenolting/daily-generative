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

Append an entry to `INSTRUCTIONS` in `index.html`:

```js
{
  id: 'my-rule',
  title: 'My rule',
  text: 'The instruction, written for a human drafter.',
  draw(p, rng) {
    // p is the p5 instance; use rng (not Math.random / p.random) so seeds reproduce
    // rng.random(), rng.range(a, b), rng.int(a, b), rng.pick(array)
  }
}
```

Constants available: `W`, `H`, `MARGIN`, `BG`, `INK`, and the `hatch()` helper.

## Ideas for later

- Scheduled job (e.g. GitHub Actions + headless browser) that renders the day's carousel and publishes it through the Instagram API.
- Follower-submitted instructions, executed as their own series.
