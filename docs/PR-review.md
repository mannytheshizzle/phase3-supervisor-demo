# Review summary

The revised survey follows the attached Phase 3 study slides for room contents, scenarios and participant questions. It preserves the domain IDs, placement constraints and seeded candidate rules. The three original furniture illustrations show every assigned object, with inspection controls for drawers and cabinets. Q2 compares the original room and the one-object move side by side. The paired sequence keeps private ratings and choices separate from discussion and endorsement.

Supervisor Preview opens through the landing page or `?preview=1`. It jumps to Q1–Q4d and Wave 3, switches between rooms, activities and actor views, and fills the displays with deterministic examples. Its state is separate from normal survey responses and cannot be exported.

Verification covered type checking, the production build, 14 protocol tests and six Chromium tests. Browser checks covered placement in all three rooms, the full study-area session, required locks, private and joint response separation, one-move consistency, refresh under the Pages path, the Test B support handoff, mobile controls and the preview route. [Screenshots](../survey-app/docs/screenshots/README.md)

The exact release builder replaces the older hosted bundle with the revised survey, its schema and attribution. The original publication is recoverable from commit `ebe3d499a4919ed089681ea0793e6d5537f4cf91`. The existing manual Pages workflow and release verifier remain the publication checks. [Release and rollback instructions](DEPLOYMENT.md)

This is a 2D, same-browser demonstration. Live pairing, use of candidate variants from study histories, and physical validation are research follow-ups. [Protocol deviations](protocol-deviations.md)
