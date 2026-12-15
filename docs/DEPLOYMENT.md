# GitHub Pages release and rollback

The older hosted release is `167dd2eb985bef18` at commit `ebe3d499a4919ed089681ea0793e6d5537f4cf91`. It contains the original `site/`, release ledger, legacy scenes and notices. The commit is the rollback source. The revised demonstration is built from `survey-app/` at the Pages base path `/phase3-supervisor-demo/`.

## Prepare and verify

From the repository root, with Node 22 and Python 3 installed, run the lockfile install and the tests.

```sh
cd survey-app
npm ci
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
cd ..
python3 scripts/prepare_release.py
python3 verify_release.py
```

The preparation script derives the visible release ID from the source inputs, builds the app, stages only the expected assets, versioned schema and notices, and runs the existing verifier before and after replacing `site/` and `RELEASE.json`. `site/build-info.json` exposes the release ID for deployment verification. Retained legacy notices identify the provenance and licensed restrictions of the earlier assets. The revised site uses original schematic artwork and excludes all legacy GLB meshes. Package notices come from the lockfile installation. The private slide reference and example responses are outside the public artifact.

## Publish and verify

The existing Pages action accepts manual dispatch only. Review and merge the exact verified release on `main`. Using a GitHub account authorised to dispatch the workflow, run **Publish approved demo release** with `main` selected and `PUBLISH_DEMO` in the approval field. Any configured deployment-environment review remains a separate approval. [GitHub Actions workflow](https://github.com/mannytheshizzle/phase3-supervisor-demo/actions/workflows/pages.yml)

After the workflow succeeds, open the site from a clean browser. Check the footer release ID and `build-info.json` against `RELEASE.json`. Open the normal route and the Supervisor Preview, refresh each, and confirm that question navigation works. [Public survey](https://mannytheshizzle.github.io/phase3-supervisor-demo/) · [Supervisor Preview](https://mannytheshizzle.github.io/phase3-supervisor-demo/?preview=1)

To roll back, restore `site/` and `RELEASE.json` from the recorded legacy commit onto a review branch. Run the verifier against that exact restoration, then use the same review, merge, manual dispatch and verification process.

## Demonstration scope

The survey uses IndexedDB and same-browser facilitator handoff. Participants’ private views are separate within the interface. Identifiers and responses in browser storage can be inspected by a browser owner. Supervisor Preview creates no session and stores no responses. Cross-device research sessions need an approved backend with authenticated views, consent, retention, deletion, and audit controls. See the [protocol deviations](protocol-deviations.md).
