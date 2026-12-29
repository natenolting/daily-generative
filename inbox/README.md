# Inbox

Drop new instructions here, one Markdown file each. The weekly drafting run picks up every file in this folder (except this README), writes a `draw()` for it, renders test frames, and opens a pull request for you to review.

## Quick start

Run `npm run inbox:new`. It asks for the slug (suggesting the next `NNN-YYYYMMDD`), title, instruction, notes and credit, then writes a valid `inbox/<slug>.md`. Or skip the questions:

```sh
npm run inbox:new -- my-slug --title "Arcs" --quote "Arcs from the four corners." --notes "sparse" --credit "Instruction by …"
```

## File format

Name the file with a short slug, which becomes the instruction's id, e.g. `inbox/arcs-from-corners.md`:

```markdown
# Arcs from corners

> Arcs from the four corners, each a different radius, not touching.

Notes: keep it sparse. Black on white. Lines should feel hand-drawn, slightly wobbly.

Credit: Instruction by Sol LeWitt
```

- **`# Title`**: optional. The drafter names it if you leave it out.
- **`> quote`**: required. The instruction exactly as it should appear on the card and in the caption. Vague is fine; the drafter makes the open decisions.
- **`Notes:`**: optional, never published. Mood, colours, constraints, things to avoid. Add `Interpretation: loose` or `Interpretation: tight` anywhere in the notes to set how freely the drafter reads the quote (see below).
- **`Credit:`**: optional. Shown on the card and in the caption, for instructions that aren't yours.

## Loose or tight

- **tight** (the default): the drafter takes the closest, safest reading of the quote. Open points get plain choices, and seeds vary only small things.
- **loose**: the drafter acts like one of LeWitt's installers and takes a bold reading of the open points, aiming to surprise. The quote's actual words are still hard rules (counts, "not touching", and so on).

Either way, the PR lists every choice and why.

## What happens next

1. The drafting run moves your file to `instructions/<slug>.md` and adds `instructions/<slug>.js`.
2. It commits test renders under `review/<slug>/` and opens a PR describing the choices it made.
3. You merge it, or comment on the PR (e.g. "redraft: fewer lines, more overlap") and the next run revises it.

Once merged, an instruction is frozen: its code doesn't change, so every seed keeps rendering the same image.

## Validate before drafting

Run `npm run inbox:validate`. Use lowercase hyphenated slugs, one contiguous blockquote (prefix each line with `>`), optional title before the quote, and optional Notes then Credit after it. Existing instruction IDs and the reserved slug `catalog` are rejected. Private notes guide drafting but do not belong in public captions or PR descriptions. The validator reports filenames and errors, not private note content.
