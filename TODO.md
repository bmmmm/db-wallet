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

[`docs/bughunt-plan.md`](docs/bughunt-plan.md): 26 findings (4 S1, 13 S2, 9 S3) in 23
packages H1.1 to H5.6, nothing fixed yet. Start with H1.1 (the Pages workflow, no app
release). H2.4 and H4.1 to H4.3 wait for the decisions E8 to E11 listed there. The
repro scripts are in `docs/bughunt-repro/`.
