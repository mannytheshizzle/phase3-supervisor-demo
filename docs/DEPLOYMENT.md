# Review and deployment

## Audit of the existing publication

The GitHub repository’s baseline was commit `ebe3d499a4919ed089681ea0793e6d5537f4cf91` on `main`. It has a compiled static `site/` with bundled JS/CSS and no editable source app in the checkout. The scene, GLBs, legacy session schema and attribution live under `site/`. The legacy release verifier confirmed 170 files for release `167dd2eb985bef18`. The Pages URL returned HTTP 200 on 15 December 2026. [Existing published demonstration](https://mannytheshizzle.github.io/phase3-supervisor-demo/)

The original notices identify HSSD under CC BY-NC 4.0, ReplicaCAD assets under the retained installed CC BY-NC 4.0 notice, and YCB under CC BY 4.0. Third-party software has separate notices and the per-file provenance records include revisions and hashes. The new schematic uses its own protocol configuration and reuses measured bounds from five matching legacy objects. Legacy meshes and notices stay with the original release, pending a separately reviewed scene match and licensed integration. [Original attribution](../site/licenses/ATTRIBUTION.txt)

The workflow listens only for `workflow_dispatch`, requires `PUBLISH_DEMO` and calls `python3 verify_release.py` before uploading `site/`. The feature branch adds an independent app under `survey-app/`. See the [local setup](../survey-app/README.md) to preview it.

## Approval path

The review PR provides editable source, fixtures, tests and screenshots. A later publication change requires explicit owner approval of a specific artifact. After approval, produce a reproducible app build, document asset and software notices, stage and verify the exact release through the repository’s release process, then use the existing authorised manual workflow. Verify the URL from the successful job in a clean browser. The current Pages URL is the earlier compiled release.

## What a static site can support

Pages can serve the compiled survey and load its local fixtures. IndexedDB allows resume on the same browser and origin. The facilitator explicitly switches one browser between assigned roles. The screens hide the other person’s answers and the method mapping, while the browser’s developer tools and local store remain accessible to whoever controls the browser. The local database has no production authentication or access controls.

Independent cross-device pairing requires an approved backend with private authenticated views, authoritative synchronization and append-only audit records. It also needs consent, retention, deletion, access rules, incident handling, owner and ethics approval, and an approved pre-registered split manifest. The [PairTransport interface](../survey-app/src/pairTransport.ts) supports a local facilitator; a future transport must submit decisions to an authoritative service and receive only server-projected views. This feature branch provisions no hosted services and includes no credentials.
