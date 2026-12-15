# Shared Spaces · Phase 3 supervisor survey

**Research demonstration / Not live study.** Use demonstration answers only. The three-wave survey stores submitted demonstration responses in the browser.

## Preview the experiment

From this directory, use Node.js 22 or later.

```sh
npm ci
npm run dev
```

Open [the local survey](http://localhost:5173/phase3-supervisor-demo/) or [Supervisor Preview](http://localhost:5173/phase3-supervisor-demo/?preview=1). Supervisor Preview jumps between Q1, Q2, Q3, Q4a–Q4d and Wave 3 in any room. It fills in example answers, switches between activities and actor views, and exposes no response exports. Practice edits stay in memory.

For a production-build preview, run `npm run build && npm run preview` and open [the production path locally](http://localhost:4173/phase3-supervisor-demo/).

## Complete the normal survey

1. Choose a room and begin the assigned session. Under **Researcher setup** the facilitator can set a different demo cohort, pair code, role or seed.
2. Place all five objects and lock the arrangement. Rate applicable single-object moves, then whole-room alternatives in each assigned situation.
3. Hand the browser between assigned people. Complete all four private ratings and the separate private choice before discussing the joint decision. If the pair agree on a layout, record each person’s independent endorsement.
4. Eligible demonstration pair assignments continue to independent blinded review. The frozen fixture can illustrate deduplication or abstention.
5. Close the session to access the complete JSON and CSV exports. **Research view** includes response coverage, manifests, and reset.

Use mouse drag, click-to-place or the keyboard. Select an object with Enter or Space, tab to a destination, and activate it. Drawer and cabinet contents can be inspected. Refresh to resume the last committed normal survey action.

## Verify and review

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run examples
```

Set `PHASE3_CHROMIUM=/path/to/chromium` to use an installed Chromium and `PHASE3_CAPTURE=1` to regenerate the [verified screenshots](docs/screenshots/README.md). The example generator recreates the [fixture exports](examples/) and the [session JSON Schema](schemas/session.schema.json).

See the [protocol](../docs/PROTOCOL.md), [deviations](../docs/protocol-deviations.md), and [release process](../docs/DEPLOYMENT.md).
