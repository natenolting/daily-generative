# Daily publishing for As Interpreted

The primary readiness and publishing slots remain 8 a.m. and 10:15 a.m. Central. Backup slots at 8:10 a.m. and 10:35 a.m. repeat the same operations if a scheduler event is dropped or delayed. The production ledger prevents a second daily post, and the reminder issue markers prevent duplicate same-day notifications. An unfinished or uncertain publication still blocks automatic republishing and needs recovery.

The **Daily Instagram** Actions workflow checks readiness at **8 a.m. America/Chicago** and publishes at **10:15 a.m. America/Chicago**, including daylight-saving changes. GitHub schedules can be delayed. Approved instructions are consumed in order from `config/instruction-queue.json`, with six executions and the white-on-black card without a visible seed. The Chicago calendar date is the seed. An empty queue pauses publication. No new instruction is drafted automatically. A newly merged instruction must join the history baseline in its separate preservation PR before the production workflow's baseline gate permits publication.

The account, instruction, API host/version, style, and manual post 001 receipt are in `config/instagram.json`. Post 001 was already published on December 15, 2026; the cloud ledger starts at **002** and skips that first day. The account ID and username must both match before publishing. Unified Login requests go to `graph.facebook.com`; this is not the older Instagram Login token-refresh flow.

## One-time December 17 verification

`Verify 003 scheduled publication` runs in GitHub Actions at 10:45 a.m. Central on December 17, with a 10:55 backup. It checks 003's production ledger and immutable publication receipt, plus actual scheduled readiness and publishing jobs. It waits up to five minutes for already-running jobs. It reports success or a blocker in one issue assigned to the repository owner, closing that issue on success. Missing or failed scheduled jobs are reported even if a manual post succeeded. The check has no Instagram token and never publishes, reconciles, or writes production storage.

The script is active only on December 17, **2026**, after 10:45 a.m. Central. The cron's annual match is inert in later years. Manual runs default to summary-only; the optional notify input updates the same issue within the target window. Remove this one-time workflow after review if desired. The former Codex device-only reminder is paused.

## Preparing several instructions ahead

1. Add several notes to `inbox/`, one file per instruction, using valid hyphenated filenames and the format in `inbox/README.md`.
2. Draft and review them together. Each instruction still gets six review executions, its verbatim quote, and its own drawing script. Do not publish private notes as caption text.
3. Add their stable instruction IDs to `config/instruction-queue.json` in the desired publication order. This can be prepared in the same draft PR; only merged, preserved artwork is ready for production.
4. Approve and merge the draft batch, then merge its separate preservation PR. The daily workflow takes one approved queue entry per day.

Example queue (illustrative IDs; add only real approved instructions):

```json
{
  "schemaVersion": 1,
  "whenEmpty": "pause",
  "entries": [
    { "key": "002-20261215", "instruction": "002-20261215" },
    { "key": "003-20261216", "instruction": "003-20261216" },
    { "key": "004-20261217", "instruction": "004-20261217" }
  ]
}
```

For already preserved instructions, use `npm run instruction:queue -- list`, `npm run instruction:queue -- add <id> [unique-key]`, or `npm run instruction:queue -- remove <key>`, then review and merge the configuration change. Keys are stable: never rename a consumed key to reorder history. You can reuse a preserved instruction deliberately by giving a new entry its own unique key. Reordering unconsumed entries changes the upcoming order. Removing a pending entry from configuration does not cancel an already reserved or uncertain publication.

The cloud ledger records the queue key when reserving a post and consumes it only after successful publication. Failed runs resume their original instruction and format; they never skip ahead. Legacy publications from before queues existed consume their matching default entry once, so installing the queue after 002 has posted does not repeat it. Post numbering and date seeds remain independent of instruction IDs.

## The 8 a.m. reminder

If no approved instruction is ready, the workflow opens an issue titled **As Interpreted: daily publishing needs attention**, assigns the repository owner, and mentions them. Continued empty days add one reminder comment per day to the same open issue. Retries on the same date do not duplicate the reminder. A later successful readiness check closes the resolved issue. The issue can also identify an unfinished publication or missing preservation as the blocker.

GitHub handles delivery through the owner's notification preferences; enable email or mobile notifications for assigned issues and mentions. The workflow does not send separate emails or external messages. No notification is opened on a healthy day. The 8 a.m. job has issue-write permission but does not create Instagram media or change the production ledger. At 10:15, an empty queue returns `queue-empty` without a post reservation or publication, preserving the next post number.

To inspect without notifying, run **Daily Instagram → queue-status**, which reads the cloud ledger and reports the next selected instruction and remaining entries. Mode **readiness** performs the same check and sends the configured GitHub reminder if needed; notifications are restricted to main. PR runs and previews never send reminders.

## Cloudflare R2 setup

1. Create a private R2 bucket named `asinterpreted`. Keep Public Access disabled; no public domain or `r2.dev` access is needed.
2. In the R2 overview, open **Manage R2 API Tokens**. Create an account or user API token with **Object Read & Write** permission scoped only to this bucket.
3. Save its **Access Key ID** and **Secret Access Key**. The Secret Access Key is only shown when created. These are S3 credentials, not the general Cloudflare API token value.
4. Copy the bucket's **S3 API endpoint** from Settings. It normally resembles `https://<account-id>.r2.cloudflarestorage.com`, with an additional jurisdiction segment if Cloudflare supplies one. Do not append the bucket name.
5. In GitHub **Settings → Secrets and variables → Actions → Secrets**, save:

| Repository secret | Value |
| --- | --- |
| `INSTAGRAM_ACCESS_TOKEN` | The Meta-generated access token, already saved |
| `R2_ENDPOINT` | The exact HTTPS S3 API endpoint |
| `R2_BUCKET` | `asinterpreted` |
| `R2_ACCESS_KEY_ID` | The R2 S3 Access Key ID |
| `R2_SECRET_ACCESS_KEY` | The R2 S3 Secret Access Key |

No tokens, access keys, or signed download URLs are printed. The runner generates one-hour presigned GET URLs for JPEGs; Meta can fetch them without a public bucket. R2 charges and limits follow the account's plan. Account setup or any billing confirmation is completed by the owner.

Sources: [R2 S3 setup](https://developers.cloudflare.com/r2/get-started/s3/), [temporary download links](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), [atomic conditional operations](https://developers.cloudflare.com/r2/api/s3/api/).

## Verification and activation

1. Review and merge the workflow PR. The **Instagram connection** PR check makes read-only account/quota calls using the saved secret. When R2 secrets are present, it also verifies private object read/write, atomic conditional updates, and an externally fetchable presigned URL. It never creates an Instagram post.
2. After merge, Actions → **Daily Instagram** → **Run workflow** → mode **preview**, branch **main**. Download `daily-preview` and inspect the PNGs, JPEG copies, and caption. Preview does not touch production state or publish. Its post number and queue selection are provisional unless storage is configured in the environment; the Actions preview intentionally receives no secrets and cannot see which queue entries have been consumed. Use **queue-status** to inspect the actual cloud selection.
3. Run **Instagram connection** manually from main to verify all configured secrets. Saving secrets does not itself trigger a workflow.
4. Under GitHub **Settings → Secrets and variables → Actions → Variables**, add `INSTAGRAM_DAILY_ENABLED` with value `true` when ready for unattended daily publishing. Before then, scheduled runs do nothing and manual publish refuses to post.
5. For a supervised first publication, set the variable and run **Daily Instagram → publish** from **main**, inspect its permalink and receipt, then leave the schedule active. Do not also post that day's set manually. The first bootstrap date is already marked published, so running publish on that date skips it.

No workflow publishes from a PR, fork, or non-main ref. Manual **check**, **queue-status**, **readiness**, and **reconcile** modes do not require the activation variable; **rehearse** creates unpublished containers and **publish** can post. The 8 a.m. and 10:15 scheduled jobs both require `INSTAGRAM_DAILY_ENABLED=true`. Set it to `false` to pause the schedule and reminders. Deleting or rotating secrets also stops access, but pausing is the normal control.

## Stored files and receipts

R2 contains:

```text
asinterpreted/state.json
asinterpreted/archive/post-001/...
asinterpreted/archive/post-002/00-card.png
asinterpreted/archive/post-002/01.png ... 06.png
asinterpreted/archive/post-002/caption.txt
asinterpreted/archive/post-002/manifest.json
asinterpreted/archive/post-002/publication.json
asinterpreted/delivery/post-002/00-card.jpg ... 06.jpg
asinterpreted/checks/<random-id>.json
```

The first existing card/artworks are copied unchanged from their approved review package on initialization. The initial manual post's URL, timestamp, and manifest hash are retained in `state.json`. The originals, caption, manifest, and review contact sheet are uploaded before new JPEGs. A manifest uploaded last marks a complete archive. Archive and delivery objects are write-once; mismatched retries stop rather than replacing them. JPEG copies use quality 95 and 4:4:4 chroma sampling, retaining 1080×1350 dimensions. Original PNGs are not converted or overwritten.

The state ledger uses atomic compare-and-swap writes and a 30-minute lease, plus a single GitHub concurrency group. Workflow runs have a 20-minute timeout. Never delete `state.json`: it tracks which days and post numbers were used. Durable R2 storage is the source of truth; GitHub run artifacts expire after 14 days and are only a convenient preview/download. Back up the bucket separately if desired. Tiny `checks/` objects can be periodically removed without affecting publication history; do not apply blanket expiry to the archive or ledger.

## Rehearse a new instruction before publishing

Use **Daily Instagram → Run workflow → rehearse**, enter the registered instruction slug in **instruction**, and select its committed draft branch. For example:

```sh
gh workflow run daily-instagram.yml --ref codex/draft-002-20261215 -f mode=rehearse -f instruction=002-20261215
```

This mode renders the draft using the date seed and the current next post number, writes a checksummed package and JPEG copies under a unique `asinterpreted/rehearsals/<id>/` R2 prefix, creates seven real Meta child containers and an ordered parent, and waits for `FINISHED` readiness. It **never calls `media_publish`**, reserves no production post number, and verifies that production state is unchanged. The report and images are available in the `instagram-rehearsal` Actions artifact. Containers expire without becoming public; rerun rehearsal after any draft change rather than publishing an old rehearsal container. The production publisher builds its own approved package later.

Draft artwork is still reviewed and approved by Nate before merge. The rehearsal does not imply artist approval or change the production schedule. Its test namespace may be removed later after review without affecting production archives.

## Failure recovery

- GitHub marks a failed run and uses the owner's normal Actions notification preferences. No messages or emails are sent by project code.
- If rendering or child-container creation stops, use **Re-run failed jobs** on that original run. It uses the original source revision and reserved post number, reuses immutable archived bytes and known container IDs, and checks processing status before publishing.
- If the final publish request loses its response, the ledger marks it uncertain. A retry **does not publish again**. Use **Daily Instagram → reconcile** on main; it looks for one exact caption match in recent media and records the ID, URL, and time if found. If no unambiguous match exists, it stops for inspection. Check Instagram before any manual recovery. Container expiry also requires operator review rather than automatically making a second public post.
- A successful publish followed by a failed receipt write stores the media ID and can finish recording it through reconcile. Future days are blocked while an earlier post remains unresolved.
- A canceled run may hold its lease for up to 30 minutes. Wait for expiration before retrying; do not remove a lease while a job might still be running.
- If Meta rejects the token, stop and generate/reconnect credentials in Meta, then replace the repository secret. A configuration labeled non-expiring can still be revoked; the workflow does not assume permanent access.

The legacy local `publication` command does not automatically read the cloud ledger. Do not use its local next-number result to allocate cloud post numbers. For manually published future posts, pause automation and reconcile the cloud ledger before resuming; that manual-import operation is not automated yet.

## Local commands

```sh
npm run instagram:daily -- preview
npm run instagram:daily -- check
npm run instagram:daily -- reconcile
```

Use a clean committed checkout. Preview needs no credentials. Check needs `INSTAGRAM_ACCESS_TOKEN`; reconcile additionally needs the four R2 variables. Live publish also requires `INSTAGRAM_DAILY_ENABLED=true`. Never put secret values in command arguments or shell history. Local `.env` files are not automatically loaded.

## Independent Cloudflare watchdog

If GitHub's morning schedule is delayed, its readiness invocation can now also run the existing publisher after 10:15 Central. Publishing results must match the immutable R2 receipt before they are treated as verified (the historical bootstrap post uses its existing receipt). Queue-empty is an intentional pause. The new independent watchdog does not call Meta, does not change the production ledger or artwork, and has no public HTTP route.

### Setup (after the PR is merged)

1. At https://github.com/settings/personal-access-tokens/new create a fine-grained personal access token for only `natenolting/daily-generative`. Choose an expiration and repository permissions: Actions **read and write**, Variables **read**, Contents **read**, Issues **read and write** (Metadata read is automatic). No contents write or administration permissions.
2. From the local Windows checkout, pull main and deploy using Wrangler:

```powershell
cd C:\projects\daily-generative
git switch main
git pull origin main
npx wrangler login
npx wrangler deploy --config cloudflare/wrangler.toml
npx wrangler secret put GITHUB_TOKEN --config cloudflare/wrangler.toml
```

Paste the GitHub token only at the interactive secret prompt. Pick the Cloudflare account that owns the existing private `asinterpreted` R2 bucket. The Wrangler config binds that bucket as `ARCHIVE`; do not create a new bucket, enable public access, or copy Instagram/R2 S3 secrets to the Worker.

3. In Cloudflare Workers & Pages, select **asinterpreted-watchdog**. Check Settings/Bindings for ARCHIVE and Settings/Variables and Secrets for the encrypted GITHUB_TOKEN. Enable the Worker by deploying with:

```powershell
npx wrangler deploy --config cloudflare/wrangler.toml --var WATCHDOG_ENABLED:true
```

The checked-in config is disabled by default. Include the enable override on subsequent deployments, or they will pause the Worker. To disable, deploy without the override. The existing GitHub `INSTAGRAM_DAILY_ENABLED` switch also prevents recovery dispatches. No new Instagram token is needed. Rotate the fine-grained token before expiry.

4. Verify the cron trigger and logs in the Worker dashboard. Cron is UTC; the code checks actual Chicago time, including DST. The active window is 10:45 through 11:59 Central, with checks every 15 minutes. Check the next eligible scheduled invocation for structured status such as `verified`, `queue-empty`, `recovery-requested`, or `workflow-active`. A dispatched run is only a request, not a verified publication. The next check verifies the ledger and immutable receipt.

At 11:00 or later, if an expected publication still lacks a matching receipt, the Worker attempts to create one assigned GitHub issue for that date. Empty queues are intentional pauses and rely on the morning readiness notification. No repeat request within the same 15-minute slot; an active workflow or ledger lease suppresses dispatch. An uncertain Meta result requests reconcile only. A prior-day unfinished post or inconsistent receipt requires human review. The Worker writes only small watchdog markers under `asinterpreted/watchdog/`; do not expire these during their active day. If GitHub itself is unavailable, the Worker cannot dispatch or deliver a GitHub issue, so monitor Worker execution errors too. This is independent scheduling, not a separate publishing engine.

The existing one-time 003 verifier remains historical. Daily receipt verification is now shared between the publishing action and this Worker. A manual publication can legitimately satisfy the daily receipt check; it is not proof that a scheduled job published on time.
