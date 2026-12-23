# Sourcewiz image copy — local preparation only

Standalone maintenance script. It does not start/stop Nexus, change permissions/roles,
run migrations/seeds, or delete originals. No new packages are required. Use Node 22+
and the existing backend dependencies/build config.

## Current scope

Only `catalogue_products.image` and `catalogue_products.images` string/`url`/`previewUrl`
references to HTTPS `directus-g-p.sourcerer.tech:443` are copied. Raw source metadata,
other hosts, swatches, historical catalogue snapshots and other modules are untouched.
Therefore this is NOT a backup of every image reference throughout Nexus.

Default: read-only dry run, first 20 selected active rows, no network image requests,
no files written. `--all` explicitly scans all selected rows. Date filters are IST;
`--to-ist` is exclusive. Output contains counts, never source URLs/tokens.

From `apps/backend`, local inventory example:

```bash
node scripts/migrate-sourcewiz-images.cjs --from-ist 2026-12-22 --to-ist 2026-12-23 --all
```

This inventory does not test remote availability or estimate remote image byte sizes.
Do not run apply/rollback on VPS until the user approves a separate deployment/pilot.

## Later approved pilot (not executed during local preparation)

Apply requires an absolute private state-directory path outside the application tree,
and an absolute path to a full SQL dump made within the last 24 hours containing its
`Dump completed` marker. This guard checks presence/recency/completion, not restorability;
retain and restore-test the actual backup independently. The state directory must have
0700 permissions. Keep uploads backed up independently too.

Example shape only; replace placeholders after approval:

```text
node scripts/migrate-sourcewiz-images.cjs --apply --limit 20 \
  --from-ist 2026-12-22 --to-ist 2026-12-23 \
  --state /absolute/private/migration-state \
  --backup /absolute/private/recent-full-backup.sql
```

Inspect pilot images in the browser before a later `--all` run with the SAME state/date
options. Run one worker (the script is sequential), preferably at low process priority.
A pilot limit counts selected rows, including rows with no eligible source reference.

## Safety / online behavior

- Only exact approved HTTPS host/port, no embedded userinfo; redirects to another host,
  HTTP, credentials or port are rejected. IPv4 DNS answers are checked for private,
  link-local, loopback and reserved ranges and pinned to the checked connection.
  TLS certificate verification stays enabled. IPv6-only sources are not supported.
- No source images are fetched by tests. Apply has a 25 MiB/file limit, total per-hop
  request deadline 20s, maximum three redirects, three bounded attempts and 500ms pacing
  after a verified new copy. At least 10 GiB free space is reserved.
- Accepts PNG, JPEG and WebP only. Validates signatures, known image MIME labels, PNG CRC/chunk
  completeness, JPEG frame/EOI structure and WebP RIFF/chunk structure. JPEG/WebP entropy
  is NOT fully decoded by a pixel decoder; a pilot visual check remains necessary.
  Unsupported/truncated/HTML/error responses leave the product unchanged.
- Downloads are size-bounded in memory, written to a private `.part` file, fsynced, then
  linked atomically without overwriting. Final URLs are content-addressed under
  `/uploads/catalogue/migrated/`. Created media files are 0644 and that new directory
  is 0755, following the existing uploads serving model. Unexpected existing directory/file
  permissions cause a stop rather than a chmod of existing content. The catalogue
  uploads parent must already exist. No existing image is deleted.
- Identical URLs reuse verified copies; identical bytes across different URLs share
  the same final file. Resume rereads and hashes cached files; tampered/missing files
  stop that row, rather than trusting a stale journal or overwriting a mismatched file.
- Private fsynced JSONL journal records each original product JSON/version BEFORE its
  atomic compare-and-swap update. It contains sensitive product/source information:
  keep it outside web roots, private and backed up. Public console output is aggregate.
- SQL updates only product JSON and increments its version. Original creator, name/SKU
  columns, creation/update dates and unrelated JSON fields stay unchanged. An active
  editor's subsequent stale save is rejected by existing version checks; they should
  reload before editing again. Any intervening version/JSON change or deletion causes
  the migration row update to skip safely. No HTTP transfer holds a row transaction.
- An advisory MySQL lock plus exclusive local lock prevents duplicate workers. SIGINT
  /SIGTERM stops gracefully. Verified unreferenced files may remain for resume and are
  intentionally not deleted. Do not `kill -9` unless necessary. If a process crashes,
  inspect lock ownership and running processes before manually recovering its stale
  `running.lock`; the script never steals a lock automatically. Corrupt journals stop.
- Rate-limit/503, uncertain DB commit, or three consecutive row failures pause the job.
  Read final counts/journal and investigate before resuming. The summary exits nonzero
  when rows failed. A source deleting images before they can be copied cannot be fixed
  by this migration; existing links are retained for failed rows.

## Resume / rollback

Reuse the same state/database/upload root/date scope and a current backup. Completed
rows already have local URLs, so will not be reapplied. A durable intent allows recovery
when the DB committed but its acknowledgement or completion journal entry was lost.

A later explicit `--rollback` (instead of `--apply`) uses that same state/date scope and
fresh full-backup guard. It restores only rows still matching the exact migrated JSON
and expected next version; edited/deleted rows are skipped. Restoring increments the
version again rather than rewinding it. It never deletes local files. Repeating rollback
is safe; after rollback, apply requires a new state directory. Rollback restores old
external references, not source-server availability.

## Isolated verification

From `apps/backend`:

```bash
node scripts/test-sourcewiz-image-migration.cjs
node scripts/test-sourcewiz-image-migration-network.cjs
node scripts/test-sourcewiz-image-migration-dry-run.cjs
node scripts/test-sourcewiz-image-migration-sql.cjs
```

The first three use temporary filesystem/mock DB/network fixtures, including actual
CLI default behavior. SQL verification is LOCAL-ONLY and uses a connection-local
TEMPORARY table. No original product/FMS records, image files or external hosts are
modified/contacted. A real Sourcewiz pilot and full production image-decode/display,
space/I/O and downtime monitoring remain deployment-time checks.

## Source server MIME-label mismatch handling

A known PNG/JPEG/WebP Content-Type may disagree with the detected file format.
The full existing structural checks still run before acceptance. Extension and MIME
identity are chosen from the detected format, not the URL suffix or server label.
New verified-file journal entries record declaredMime, detectedMime and mimeMismatch;
bytes are not converted/recompressed. HTML, binary, missing/unsupported Content-Type,
unsupported formats, malformed structures, bad CRCs and truncated files still fail.
JPEG/WebP pixel decoding limitations above still apply; visual pilot verification
remains necessary. Existing journals without these optional fields remain resumable;
previous local rows are skipped and cached files are hash/structure checked as before.
This does not prove every outstanding failure is a MIME-label problem.
