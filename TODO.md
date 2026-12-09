# TODO

Phase 0 to 5 of [`docs/improvement-plan.md`](docs/improvement-plan.md) are done
(phases 0 to 3 published 2026-11-10, phases 4 and 5 implemented 2026-11-17), and
so is the cleanup release of 2026-11-25 (`5e81555`, CHANGELOG).

Still open: O1 in [`docs/open-points.md`](docs/open-points.md), the checks that need
a real phone (offline start, installed icon, share sheet, update notice of an
installed app). Update every device before syncing: since P5.5 an older app refuses
an export that contains deletions. What users see during the update is in README
§ Update; `node scripts/upgrade-check.js <published commit>` measures it before
a push to `main` (docs/upgrade-compat.md).

## Bughunt 2026-12-09

[`docs/bughunt-plan.md`](docs/bughunt-plan.md): all 25 packages (H1.1 to H6.2, with
E8 to E11 decided) are done on branch `t3/implement-wallet-bughunt`, commits in
§ Fortschritt. Waiting for the go to integrate into `main` (a release: Pages deploys
after the push). Before it: `node scripts/upgrade-check.js 5e81555`, the full suite,
and `await dbWalletSelfCheck.run()` in a real browser. The repro scripts are in
`docs/bughunt-repro/`.
