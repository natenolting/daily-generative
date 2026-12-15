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

New instructions can opt into `font: 'EB Garamond'` for their instruction card and artwork footers. The font is bundled in `lib/fonts/eb-garamond.css` with its SIL Open Font License. Its font data is embedded so both the studio and headless renderer work offline from `file://`; rendering waits for the font to load. Instructions without a font setting retain Georgia. Renderer version 1.1.0 adds this optional typography setting to standard and print renders.

## Ideas for later

- Expand the approved-instruction rotation used by the daily publishing workflow.
- Follower-submitted instructions, executed as their own series.

## Rendering regression tests

Run `npm ci` and `npx playwright install chromium`, then `npm test`. Set `CHROME_PATH` to use an existing Chrome/Chromium executable instead. The tests check PNG dimensions, repeated seed determinism, variation, registration and cross-instruction state isolation for the three original instructions. These are within-environment comparisons, not a historical golden-image baseline. Keep the committed lockfile in sync with package.json and use `npm ci` for reproducible installations.

## Archival renders

Use a clean Git checkout and a unique output directory for every candidate post:

```sh
npm run render -- bands --seed 2026-12-14 --post 1 --seeds 4 --out renders/post-001
```

The headless renderer writes the PNGs, caption and `manifest.json` under `renders/post-001/bands/`. Existing instruction output directories are rejected to prevent accidental overwrites; use a fresh directory for a redraft (including weekly draft reviews).

The manifest records the original instruction text, seed, post number, execution count, renderer/schema versions, Git commit and dirty status, browser and Node environment, and SHA-256 hashes of each exported file. Preserve the complete folder outside the gitignored renders directory when archiving an approved work. Publication fields start as unpublished and are not updated automatically. A dirty or unknown Git state is not a reproducible source reference. Fonts, OS and browser differences can still affect pixels; retain the original images.

For a publishing card with the artwork's background and ink and no visible seed label, add `--card-style artwork` to the render command. This changes only the instruction card; artwork PNGs and the caption retain their original content. The seed remains in the manifest and caption. Renderer 1.2.0 records `presentation.cardStyle` in new manifests so print and vector verification can reproduce the chosen card. Omit the flag to reproduce historical standard cards.

Revised unpublished publishing packages may be archived under a separate `archive/revisions/<revision>/` archive root, preserving the original package. Use `DAILY_GENERATIVE_ARCHIVE` pointing to that revision root for any subsequent queue or publication records for the revised package.

Renderer version 1.0.0 identifies the initial archival format's rendering baseline. Bump the renderer version when shared drawing behavior changes; use the Git commit to identify the exact source. Browser-only downloads do not yet include a manifest.

## Historical artwork regression

The tests also verify the three original instruction files against their frozen Git blob hashes and compare their cards, captions and four executions for three seeds against archived source revisions in `tests/history-baseline.json`: the original pre-tooling renderer (f7f1973) and the revision that introduced render manifests (d8d0df4). Both versions render in the same browser on the same machine, so the comparison detects changes to shared drawing behavior without requiring platform-specific PNG fixtures.

Run `npm test` from a Git checkout containing the recorded commit (fetch full history if using a shallow clone). Do not refresh the baseline merely to make a failing test pass. Investigate differences and preserve old rendering behavior; intentional changes require the artist's approval. `npm run baseline -- check` lists approved instructions that no baseline entry covers yet; `npm run baseline -- add` appends an entry for them at the current commit. The weekly drafting run does this in its own preservation PR after Nate merges new artwork. Preserve actual published PNGs separately; the comparison does not guarantee identical pixels across browser/OS versions.

## Review contact sheets

Run `npm run render -- bands --seeds 6 --out review --contact-sheet` to generate a labeled contact sheet alongside the original frames. Use a fresh output directory for redrafts. Optionally specify `--columns 2` through `--columns 5` (default 3). The sheet includes the instruction card, each execution, post number and seed. It is a review aid, not an Instagram slide; its checksum is recorded in the export manifest. Inspect individual full-size frames as needed.

## Drafting studio preview

Open `index.html` and render an instruction. Select a thumbnail or use Previous / Next to browse frames. Inspect at full size opens the original 1080 × 1350 PNG in a scrollable dialog. Download frame saves the selected original PNG; Download all saves the entire rendered carousel. Downloads use the last successful render, not unsaved control changes. The layout stacks on narrow screens.

## Seed exploration

Random seed enters a new seed without replacing the current render. Explore four seeds compares the first execution of four randomly generated seeds for the selected instruction, post and output count. Choose Use seed to render the complete carousel, or Bookmark to save its settings. Bookmark rendered seed saves the last successful render, even if controls have changed. Bookmarks retain instruction, seed, post and output count in local browser storage (up to 100); they are not synced or archival records. If storage is unavailable, bookmarks last only for the current session.

## Instruction library

Search by instruction ID, title, original text, credit or category, and narrow results using the category selector. Search terms are matched together with the selected category. Filtering does not replace the last successful render. Loading a bookmarked seed clears filters so the saved instruction is available. Categories live separately in `instructions/catalog.js` to avoid editing frozen artwork; instructions without a catalog entry appear as Uncategorized.

## Permanent artwork archive

After reviewing a render from a clean, committed checkout, explicitly archive the approved package:

```sh
npm run archive -- add renders/post-001/bands
npm run archive -- list
npm run archive -- verify archive/post-001
```

The archive copies the exact original PNGs, caption, manifest and optional contact sheet after checking expected filenames, PNG headers, sizes and SHA-256 checksums. Each post number is unique; existing archive directories are never overwritten. Dirty or unidentified source revisions are rejected. The archive is local, not a publication action or a backup. Generated packages are ignored by Git; back up the archive separately. Set `DAILY_GENERATIVE_ARCHIVE` to an external archive location if preferred. The list is derived from manifests, not a separate database.

## Publication queue

After archiving an approved artwork, explicitly add its post number to the local queue:

```sh
npm run queue -- add 1
npm run queue -- add 2 2027-01-02T10:00:00-06:00
npm run queue -- list
npm run queue -- due
npm run queue -- remove 2
```

An unscheduled entry is queued; a timestamped entry is scheduled until its due time. Timestamps require an explicit timezone and are normalized to UTC. Remove and re-add an entry to change its schedule. Duplicate queue entries are rejected, and each entry is bound to the verified archive manifest checksum. Removing an entry does not delete the artwork. Queue files live in the archive's local `queue/` folder and should be backed up along with artwork packages. The queue is a manual planning aid: it does not run a scheduler, send notifications or publish anything to Instagram. Published-post tracking is a separate feature.

## Publication tracking

Use the next available archive number when preparing a new artwork:

```sh
npm run publication -- next
npm run publication -- record 1 https://www.instagram.com/p/EXAMPLE/ 2026-12-14T10:00:00-06:00
npm run publication -- history
```

The example URL is a placeholder; supply the actual Instagram permalink after manually publishing. The optional timestamp defaults to the current time. The next-number command returns the largest archived post number plus one (or 1 for an empty archive), not a reservation; use the number when rendering. Recording a publication creates a separate immutable record bound to the original manifest checksum. The archive listing displays the publication record and active queue listings exclude published entries without deleting their original queue records. The original manifest and artwork bytes remain unchanged. Back up the archive's published/ directory along with the rest of the archive.

This is a single-user manual workflow. Duplicate post records and duplicate normalized Instagram URLs are rejected during sequential use. Use a filesystem supporting hard links for the atomic record creation. The command validates URL format, not whether a post actually exists on Instagram; it never publishes or contacts Instagram.

## Instagram publishing preflight (offline only)

Run `npm run instagram -- plan 1` for an archived, explicitly queued post. Scheduled posts must be due. The command verifies the package, checks publication history, lists the ordered carousel frames and caption, and reports missing configuration and delivery requirements. It never sends network requests, uploads files or publishes.

The separate daily publisher uses [Instagram API with Unified Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login), a professional account, and private Cloudflare R2 storage. The existing offline planner still accepts `INSTAGRAM_API_VERSION`, `INSTAGRAM_ACCOUNT_ID`, and token-presence settings. Never commit tokens or put them in browser code. The offline preflight checks configuration presence/format, not token validity. Local .env files are ignored, but not automatically loaded.

The daily workflow renders six executions, archives originals privately, delivers JPEG copies through temporary URLs, polls container readiness, publishes one carousel, and saves a durable publication receipt. It is disabled until the `INSTAGRAM_DAILY_ENABLED` repository variable is set to `true`. See [Daily Instagram setup](docs/daily-instagram.md) for secrets, activation, preview, and recovery steps. The local queue and archive remain separate from the daily cloud ledger.

Prepare multiple notes in the inbox, review and preserve the batch, and order the approved IDs in `config/instruction-queue.json`. The daily cloud publisher uses one queue entry per successful post. It checks readiness at 8 a.m. Central and opens an issue assigned to the owner if attention is needed. Publishing at 10:15 pauses when the queue is empty; it does not automatically repeat the previous instruction. The local `npm run queue` tool manages archived packages and is separate from this instruction queue. See the setup guide for queue commands and notification behavior.

## Continuous integration

The Regression tests workflow runs on pull requests and pushes to main using Node 22 and the locked Playwright dependency. It checks out full Git history for the historical artwork comparison, installs Chromium, runs all regression tests, and smoke-tests rendering, contact sheets, archive verification, queueing and offline Instagram planning. Smoke-test images are available as a short-lived Actions artifact. No production archive, publishing credentials or live publication is involved.

Review the workflow result before merging. A successful run is evidence for that runner environment, not a guarantee of identical images across all browsers and operating systems. Consider making the regression job a required status check in GitHub branch protection after its first successful run.

## Fine-art print exports

From a clean checkout, export an archived artwork to a fresh directory:

```sh
npm run print -- archive/post-001 --out renders/print-001 --scale 5
```

The print renderer first checks that the standard render reproduces every archived PNG byte-for-byte in the current browser environment. It then re-executes the same instruction and seed in an isolated high-density canvas, rather than upscaling the Instagram image. Original archives remain unchanged. Scale 2–5 produces 2160 × 2700 through 5400 × 6750 pixel PNGs with the same 4:5 composition. At 300 pixels per inch, scale 5 supports an 18 × 22.5 inch print, or a 16 × 20 inch print at 337.5 pixels per inch. The output includes the card, executions and a separate checksum manifest. Specify physical print size with the print provider; PNG resolution metadata is not set to 300 PPI. Inspect the high-resolution result before printing; rasterization and fonts can differ at higher densities. No CMYK conversion, custom ICC profile or bleed is applied.

## SVG vector exports

From a clean checkout, export the artwork executions of an archived post:

```sh
npm run vector -- archive/post-001 --out renders/vector-001
```

The exporter verifies that the standard render reproduces the archived PNGs before re-executing the same seeds through a limited vector adapter. Grid Walk, Bands and Nearest are supported. The output contains native SVG lines, circles, polylines and clip paths with a 1080 × 1350 viewBox, plus a separate provenance/checksum manifest. The artwork background is retained; instruction cards and publication footers are intentionally omitted. No raster tracing or embedded PNGs are used. Unsupported instructions fail instead of silently dropping drawing operations. The standard renderer and approved instruction files remain unchanged.

Inspect SVGs against their archived artwork before printing. Stroke rasterization can differ between p5 and SVG; exact visual equivalence is not yet established. For pen plotters, remove the background rectangle and flatten clipping paths as required by the plotter software; these are editable artwork files, not machine-ready toolpaths.

## Public gallery

The public exhibition is separate from the private drafting studio. Select each approved execution explicitly in a private `archive/gallery-selection.json` file:

```json
[
  {"post": 1, "execution": 2, "medium": "Creative code, p5.js"}
]
```

Then run:

```sh
npm run gallery -- --selection archive/gallery-selection.json --out gallery-dist
```

Open the generated index.html for local review. Each work displays the selected archived image, the original instruction verbatim, its credit if any, and the medium you supply. The gallery is ordered newest post number first, with execution order within each post. It uses no JavaScript or external resources. Only the generated directory is intended for public hosting, never the repository root or archive. Export to a new directory for each revision; an existing output directory is rejected.

The selection is explicit public-release approval, independent of Instagram publication. No seed fields, instruction cards, captions, contact sheets, manifests, source code, notes or unselected images are copied. Selected PNGs are copied unchanged, including any visible footer or embedded metadata; inspect images and instruction/medium text for anything you do not wish to disclose before deploying. No hosting or deployment is configured by this command. The selection and default generated output are gitignored. The instruction's credit line, when it has one, is shown with the work automatically, as on the instruction card and caption.
