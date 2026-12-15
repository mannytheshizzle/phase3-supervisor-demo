# Phase 3 survey protocol map

The experimental setup and Waves 1–3 in `Phase3_User_Study_Research_Story_REVISED_CLEAN2.pdf` govern the scenarios and question wording. The deck is a provisional research reference. The task brief governs the implementation and publication. The app uses one room in a session. Each room has five objects and five destinations, with the same illustrated 2D scene across contexts A, B, and C. See [room definitions](../survey-app/src/domain/rooms.json).

| Stage | Participant interaction | Saved record |
| --- | --- | --- |
| Q1 | Place five objects for the assigned activity. Confirm to lock the baseline. | `solo[].layout`, `openedAt`, `q1LockedAt`; `q1_place` events include object, destination, input, and time. Returning an object to the tray is logged as `q1_remove`. |
| Q2 | Select a cell to preview the full layout after a single object changes destination. Enter 1–5 for each applicable move. | `q2Cells`, `q2Ratings`, `q2LockedAt`. Original, impossible, outside support, absent, deferred, and rated statuses are distinct. Neutral is a rated 3. |
| Q3 | Rate one complete layout at a time. Review earlier responses until lock. | `q3.candidates` in presentation order, layout ID and mapping, context, seed, bank, split, reference flag, planned and actual Hamming distance bands and warnings. |
| Q4a | Independently rate four fixed complete candidates. | `paired[].task.candidates`, `private[actor].ratings`, tied to the person and task. |
| Q4b | Independently choose A–D or None, then lock. | `private[actor].choice`, separate from ratings. The timestamp also locks the ratings. |
| Q4c | Discuss together after both private submissions lock. Select a candidate, construct a new feasible arrangement, or record no agreement. | `joint` records origin, submitting actor and time. Selected and constructed layouts include the exact final arrangement and a coded reason. |
| Q4d | Each person independently endorses the exact collective layout on the five-point scale. | `endorsements[actor]` includes the final layout ID, score and time. No agreement closes the task without endorsement. |
| Wave 3 | Independently rate anonymous, frozen proposals for two new shared task instances in a held-out pair. | `assessment[].task` stores fixture version, lock timestamp, anonymous layout mapping, method-to-layout map, and order for each actor. `ratings` and `locked` remain actor-specific. |

The scale runs from 1 Completely unacceptable, 2 Unacceptable, 3 Unsure / neutral, 4 Acceptable, to 5 Completely acceptable. Feasibility, private ratings, private choice, the collective decision, and private endorsement are recorded independently.

## Feasibility and sampling

[rooms.ts](../survey-app/src/domain/rooms.ts) checks depth and height and sums occupied width in one usable row on each destination. Each object has a fixed orientation. The dimensions represent a physical arrangement under these assumptions. For book, notebook, headphones, remote, and mug, the configured dimensions round up the measured legacy mesh bounds. They are configurable in `rooms.json`, and every context in a room uses the same values. Robot reachability and placement in Habitat still require separate checks.

[candidates.ts](../survey-app/src/domain/candidates.ts) enumerates all 3,125 mappings per room and caches feasible results and seed-specific banks. A seeded permutation assigns the first floor(0.8 × feasible count) to development and the remainder to reserved. The two shared references come from the development bank, at the minimum and maximum occupied-destination counts with seed-based ties. Q3 locks at the Q1 submission. It selects one variant for each distance band from each bank, with seeded nearest-band fallbacks within that bank and shortfall warnings. The variants exclude Q1, references, and one another. Q2 can earmark one alternative per object and context when at least two feasible choices exist. Its grid always recomputes the whole resulting layout from the locked Q1 mapping.

For a full development solo session, the Q3 target is 15 fit and 9 held-out responses. [exports.ts](../survey-app/src/domain/exports.ts) allow-lists fit rows and excludes reserved Q1 layouts, reserved Q2 target or baseline layouts, Q2 masked cells, validation, and Test B support. The fit file contains no pair records, evaluation responses or event log. Candidate identity and bank allocation can be inspected before ratings are entered.

## Dimension provenance

The source is [the legacy scene definition](https://github.com/mannytheshizzle/phase3-supervisor-demo/blob/ebe3d499a4919ed089681ea0793e6d5537f4cf91/site/study/scene.json) at baseline revision `ebe3d499a4919ed089681ea0793e6d5537f4cf91`. The source stores mesh dimensions as x, y, z in metres. The table maps x to width, z to depth, and y to height in centimetres, rounded up for clearance. The remaining object dimensions and usable destination subregions are demonstration assumptions.

| Scene object ID | Configured object | Width × depth × height (cm) |
| --- | --- | --- |
| `home_01` | Book | 14 × 22 × 6 |
| `home_02` | Remote | 5 × 18 × 2 |
| `home_04` | Notebook | 14 × 22 × 2 |
| `home_05` | Headphones | 23 × 23 × 6 |
| `home_06` | Mug | 12 × 10 × 9 |

## Assignments, pair edges and assessment

[cohorts.ts](../survey-app/src/domain/cohorts.ts) defines 60 development, 20 validation, and 40 new Test B people. Test A reuses 30 development IDs in 15 new within-room edges. Across 75 pair assignments, no edge repeats. Both people in each pair receive one of the two activity roles. Seeded context-order blocks use each of the six permutations within each complete block of six participants in a room and cohort. Per-person repeats keep their original ID and Test A records flag them for clustered evaluation. This illustrative allocation is separate from a power calculation.

Test B enforces one Q1, four Q2, and two Q3 support answers for each person, all in A. Both support sets lock before the pair begins. The static demo freezes precomputed fixtures when the held-out pair starts, supplies no learner, and keeps model IDs out of participant screens. [tasks.ts](../survey-app/src/domain/tasks.ts) generates Q4 stimuli independently of answers and excludes the frozen proposals from the Q4 candidate lists. Two different fixture proposals can appear in Task 1. Task 2 demonstrates either identical outputs or a method abstention. Each person rates a duplicate layout once. Export maps that single assessment to both methods. Success is counted when a feasible output receives 4 or 5 from both people. A no-output task contributes no success and remains in the success denominator. Coverage counts tasks with an output.

## Audit and exports

[session.ts](../survey-app/src/domain/session.ts) enforces transitions. Events have a monotonic index, timestamp, actor and target. The [JSON Schema](../survey-app/schemas/session.schema.json) describes the record shape. Before full export, the app validates the shape and replays ordered events to check the assignments, feasibility, lock sequencing, stimuli, and recorded responses. JSON preserves exact layouts and presentation order. CSV provides Q1 object rows, Q2 cell rows, Q3 candidate rows, Q4 question/person rows and Wave 3 person/method rows. A separate evaluation metrics export gives coverage and success counts.

All entries are labeled `demonstration` or `demo_fixture`. [Examples](../survey-app/examples/) are generated only from explicit fixture commands. Free-text names, contact details and explanations are absent from the interface.


## Supervisor Preview

`?preview=1` mounts [a separate presentation route](../survey-app/src/components/SupervisorPreview.tsx). It shares the room renderer, layout editor, Q2 comparison, rating scale and wording with the survey. The study-area Situation A example follows the Q1 arrangement shown in the deck. The route uses deterministic preview fixtures derived from feasible layouts and the same sampling functions. Direct stage navigation, actor switching, and practice edits use transient view state. This route creates no session, opens no browser response database, and has no export or metrics controls.
