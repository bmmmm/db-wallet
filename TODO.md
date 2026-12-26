# TODO

Still open:

- O1 in [`docs/open-points.md`](docs/open-points.md): the checks that need a real
  phone (offline start, installed icon, share sheet, update notice of an installed
  app).
- `await dbWalletSelfCheck.run()` in a real browser on the published release: not
  recorded since the 2026-12-09 release.
- GitHub → Settings → Actions → General: workflows of pull requests from forks must
  need an approval. `pages.yml` deploys only a push to `main` of this repo; the
  setting is the second guard and was never recorded as checked.

Known gap: a wallet whose very first save failed counts as deleted after the page
comes back from the back/forward cache.

Not planned, only if exports outgrow one QR: an export per peer with only the new
events, a QR in several parts, a compact `se` block (edits still carry two ids as
text).

Before a release: update every device before syncing (an app from before 2026-11-17
refuses an export that contains deletions). What users see during the update is in
README § Update; `node scripts/upgrade-check.js <published commit>` measures it
before a push to `main` (docs/upgrade-compat.md).
