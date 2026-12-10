# Where data lives

Terrane keeps its data in three trees. Each tree has one job. Mixing them is a
bug.

| Tree | Holds | Written by | Edited by hand? |
| --- | --- | --- | --- |
| `data/` | The raw climbing source: spot snapshots, verification and audit reports, and the hand-reviewed records. | The harvest and audit scripts in `scripts/`, and a person for the hand-reviewed files. | **Yes. This is the tree a person edits.** |
| `src/data/` | The app's shipped data: climbing shards, via ferrata routes, alpine objectives, summit and photograph records. The app imports or bundles it. | `npm run climbing:build`, `alpine:build`, `ferrata:build` and the other build scripts. | **No** for every generated folder. |
| `public/data/` | Built output served to the browser: the doability manifest, `verification.json`. | The doability gate and `npm run build`. | **No.** |

## The rule

**A person edits `data/`. Generated trees are never edited by hand.**

To change a shipped record, change its source in `data/` (or the script that
reads it), then regenerate `src/data/` and `public/data/` with the matching
command. A hand edit in a generated tree is overwritten by the next run and
cannot be reproduced.

Which files inside `src/data/` are hand-maintained and which are generated is in
[`src/data/README.md`](src/data/README.md). Field-level provenance, licences and
known gaps for every dataset are in
[`docs/data-provenance.md`](docs/data-provenance.md).

`npm run check:data-fresh` fails when a built or shipped tree is older than the
raw data it comes from.
