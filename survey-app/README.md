# Shared Spaces · Phase 3 supervisor survey

**Research demonstration / Not live study.** Use demonstration answers only. The three-wave walkthrough runs in a browser with IndexedDB storage. It has no response upload or connected model service.

## Run locally

Install Node.js 22 or later and run these commands from this directory.

```sh
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). For a production-build preview, run `npm run build && npm run preview` and open [http://localhost:4173](http://localhost:4173).

## Walk through the study

1. Choose **Study area**, **Development**, the first demo pair, and seed **31415**. Start either the full demonstration or the guided fixture session. The latter offers clearly labeled buttons to enter example solo answers.
2. For each context, place five objects and lock the arrangement. Use the Q2 grid to preview single-object moves and the Q3 cards to rate complete layouts. Finish all three contexts for your assigned room.
3. At the summary, choose **Test A · re-paired**. This retains the current development participant’s solo record and assigns a new held-out pair edge. For each shared task, act as each person in turn, complete four private ratings and a private choice, then open the discussion. Record a candidate, a new arrangement, or no agreement. If you record an arrangement, answer the endorsement question as each person.
4. Hand the screen back and forth for two blinded tasks. With the default fixture setting, the second task collapses identical outputs into one rating per person. Choose **One method abstains** at setup to exercise the no-output condition.
5. Close the session and download the verified JSON and long-form CSVs. **Research view** shows coverage, allocation and layout manifests, fit-only export, and reset.

For a shorter Q4–Wave 3 preview, begin directly in **Test A**. This assigns already-known demonstration identities without importing previous personal data. **Test B** requires each person’s own context A support set before the pair can continue.

The placement editor supports dragging and keyboard placement. Select an object with Enter or Space, tab to a feasible destination, and activate it. Q2 returns focus to the grid after a rating. Refresh and open the saved session to continue from the last committed action. Choices, arrangements, and ratings can be changed before their corresponding lock.

## Verify

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run examples
```

When using a local Chromium binary, set `PHASE3_CHROMIUM=/path/to/chromium` for Playwright. Set `PHASE3_CAPTURE=1` to regenerate the [browser screenshots](docs/screenshots/README.md). The example generator recreates the [explicit fixture exports](examples/) and the [session JSON Schema](schemas/session.schema.json).

See the [protocol](../docs/PROTOCOL.md), [deviations](../docs/protocol-deviations.md), and [deployment handoff](../docs/DEPLOYMENT.md) before proposal review.
