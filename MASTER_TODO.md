## PMM Phase 0–1 — Product Model Management factory adopted in place — 18 November 2026 (UTC)

Applied the attached PMM plan to the existing app without replacing anything. No route, entity, record,
permission, workflow or tenant was removed, renamed or migrated, and nothing was published.

Delivered:
- `base44/shared/pmmMetadata.ts` — the metadata repository: platform (runtime, target stack, migration rules,
  eight compatibility entries), security, 13 domains, 39 registers (35 existing, 4 explicitly planned), 10
  workflows, 7 reports, 6 AI skills and 26 capability rows reconciled to present/partial/planned/blocked.
- `base44/shared/pmm.ts` — the Phase 1 engine: ten specification validators, loader, reference resolver,
  canonical AST, MetadataGraph, ValidatedGraph (duplicate ids, dangling edges, domain dependency cycles) and
  CompiledGraph with a deterministic order and stable hash. Pure: no clock, no I/O, no entity access.
- `base44/functions/pmmFactory/entry.ts` — read-only service (`overview`, `validate`, `graph`, `compile`,
  `capabilities`, `entity`), gated by approved access plus a compliance or management role; auditors read.
- `/pmm-factory` workspace with five tabs: capability matrix, migration map, metadata graph, validation and
  reference output (Prisma, SQL with FORCE RLS, OpenAPI, screen spec, test spec per register). Registered in
  the module directory, the role matrix (frontend and shared) and `src/App.jsx`.
- `src/PMM_PHASE0_BASELINE.md` — Phase 0 baseline, compatibility/adaptation map and the ten metadata
  specifications. `tests/deno/pmm.test.ts` — 13 tests, including a reconciliation pass that fails if any named
  register, field, module key, workflow file, report surface, AI surface or evidence path stops existing.

Checks actually run this session, each exit 0: `npm run lint`; `npm test` (225 passed, 0 failed);
`npm run test:deno` (299 passed, 0 failed, including the 13 new PMM tests); `npm run build`. The
`pmmFactory` function was invoked against this app's live runtime for `overview`, `validate` (0 errors, 4
planned-register warnings, 0 unresolved references), `graph` (0 dangling edges, 0 findings), `compile`
(13 domains ordered, graph hash `b783610c`), `capabilities` (12 present, 11 partial, 2 planned, 1 blocked) and
`entity` for Risk (5 artefacts generated).

Limitations recorded, not glossed: Phases 2, 3, 4 and 6 are partial — Prisma, SQL/RLS, OpenAPI, screen and test
output is generated as reference only and has never been deployed, migrated or executed; Phase 5 is planned;
the MVP release gate stays blocked because its generated-output gates are unmet. Phases 7–12 are present as
reused capability (they run in this app but were hand-built, not generated). No multi-identity UAT, no auditor
read path exercised live, no production data touched, no publication.

Named checkpoint: **PMM Phase 0–1 — Metadata Factory**.

---

## Capability Track C10 — Autonomous Enterprise Operating System — 18 November 2026 (UTC)

Last step of the separate C5–C10 capability track, and it closes that order. Nothing in the 12-phase
register was re-planned, and no existing module, route, entity or role was substituted.

Delivered:
- Eight tenant-scoped records: `EnterprisePortfolio`, `TransformationProgram`, `StrategyObjective`,
  `StrategyBenefit`, `EnterpriseCapability`, `CapabilityMaturityAssessment`, `TransformationRoadmap`,
  `StrategyAuditRecord`. Service-role-only writes with the release-2 business lock on every operation.
- `base44/shared/enterpriseStrategy.ts` (`C10.1`): rollups, progress, due state, evidence-backed
  capability maturity, per-register validation, approval triggers, the roadmap transition rule, and the
  hash-chained audit builder. The `enterpriseStrategy` function is the only writer, with seventeen
  actions.
- Module `/enterprise-strategy` (board view, portfolios, programs, objectives, benefits, capabilities,
  assessments, roadmaps, audit trail), registered in `moduleDirectory.js`, the role matrix and
  `src/App.jsx`. Roadmap approval additionally needs `permissions.approve`.
- `tests/deno/capabilityC10.test.ts` — 20 tests over the engine: rollup arithmetic, progress and due
  state, maturity from validated assessments only, the empty workspace, permission denial, approval
  triggers, the submit-then-approve-by-someone-else sequence, audit redaction and chaining, reported
  version.
- `src/PHASE5_10_C10_REFERENCE.md` added; `docs/history/PHASE5_10_INVENTORY.md` step summary, build-order table and
  §5 checkpoint list updated to C10.

Checks actually run this session, each exit 0: `npm run lint`; `npm test` (225 passed, 0 failed);
`npm run test:deno` (286 passed, 0 failed, including the 20 C10 tests); `npm run build`. The
`enterpriseStrategy` function was invoked against this app's live production database: `list` returned
200 with every register count at zero, a valid `savePortfolio` created `POR-2026-001` with one audit
entry, invalid names were refused 400, and the other fifteen actions each refused 404 with their own
message against a parent record that does not exist, writing nothing.

Limitations recorded, not glossed: no live end-to-end cycle through programme, objective, benefit,
capability, assessment or roadmap creation, status change, benefit review, assessment validation or the
roadmap submit/decide/archive transitions. Those paths are covered by the 20 engine tests only, because
each live cycle would need records created and then removed. The test portfolio was soft-deleted by its
exact record id on request; its audit entry (`AUD-20261118030719-2DY5`, `Portfolio created`,
`POR-2026-001`, `Recorded`) is preserved unmodified as immutable history and no other audit row was
touched, so the strategy audit trail honestly begins with that single entry. No multi-identity UAT, no
role grant, no record migration, no publication.

Named checkpoint: **Capability Track C10 — Autonomous Enterprise Operating System**.

---

## Capability Track C7 — Knowledge Graph & Digital Twin OS — 18 November 2026 (UTC)

Seventh step of the separate C5–C10 capability track, not a re-plan of the 12-phase register. Code was
saved in `54635930` ("Implement phase 5.10 digital twin and knowledge graph infrastructure"); this
batch closed the remaining C7 items: engine regression coverage, the design reference and the inventory
reconciliation, then the checks below.

Delivered:
- Graph index: `GraphEntity`, `GraphRelationship`, `GraphTaxonomy`, `GraphOntology`, the
  `knowledgeGraphRegistry` function and `base44/shared/graphRegistry.ts`. Nodes are the existing
  registers; `KnowledgeLink` stays the only hand-edited edge store and the relationship register is a
  rebuildable mirror, so a rebuild cannot duplicate or invent an edge.
- Digital twin: `DigitalTwinModel`, `DigitalTwinScenario`, `SimulationRun`, the `digitalTwin` function,
  `base44/shared/digitalTwin.ts` and the module at `/digital-twin`. Inputs are read from records at run
  time; a run pins model and scenario versions, stores the estimate notice with the result, and refuses
  to model when no input has records behind it.
- Registry tab inside the existing `/knowledge-graph` page; both modules registered in
  `moduleDirectory.js`, the role matrix and `src/App.jsx`. No existing module, route or entity removed.
- `tests/deno/capabilityC7.test.ts` — 11 tests over the two engines: derived triples all allowed,
  duplicate source registers per node type absent, foreign/self/ontology-illegal edges rejected, node
  provenance and route, estimate notice and provenance on a run, missing-record inputs excluded and
  lowering confidence, refusal when no input has data, lever rationale required, lever outside the
  model rejected, model input validation.
- `docs/history/PHASE5_10_INVENTORY.md` Phase 7 table and step summary, `PHASE5_10_REFERENCE_ARCHITECTURE.md` §8
  (DDL for seven tables, Prisma models, OpenAPI for both functions, estimate rule) and its deliverable
  rows 7–8 now read Delivered for C7.

Checks actually run this session, each exit 0: `npm run lint`; `npm test` (220 passed, 0 failed);
`npm run test:deno` (201 passed, 0 failed, including the 11 new C7 tests); `npm run typecheck`;
`npm run build`. `knowledgeGraphRegistry` and `digitalTwin` were each invoked against this app's live
database with `{action:"list"}` and returned 200 with real counts (109 indexed nodes, 32 holding
relationships; graph coverage 29% of 109). Configured typecheck retains `checkJs=false`, so it is not
comprehensive JavaScript type verification.

Limitations recorded, not glossed: the twin currently holds no models, scenarios or runs, so no live
simulation was executed in this batch and none was created to make the screen look fuller; the run
path's own arithmetic is covered by engine tests only. No authenticated multi-identity or
multi-business UAT this session, no role grant, no record migration, no production publication.
`GraphEntity`/`GraphRelationship` writes are service-role only, so browser-side changes cannot bypass
the ontology.

OPEN, not complete: graph rebuild at scale beyond the 500-per-register index limit; ontology approval
workflow beyond Validated; twin model approval independence under two real identities; simulation
against a populated multi-business dataset; C8 event fabric, C9 AI workforce and C10 strategy remain
unbuilt.

Named checkpoint: **Capability Track C7 — Knowledge Graph & Digital Twin OS**.

---

## Workspace OS independent review corrections — 17 November 2026

Supersedes weaker save/read and RLS statements in the builder entry below. Restorable pre-review checkpoint: 6afc32e8520ca2b2b89db42f.

- Corrected canonical persisted layout serialization to the same object format accepted by the reader. Regression verifies round-trip of default and reordered/hidden layouts; without this correction saved versions were unreadable.
- Both new entity read rules now require exact user ownership, exact business, Active account and approved access, retaining the canonical tenant-lock wrapper. No admin-wide owner/tenant bypass remains on these read rules. Live RLS enforcement with independent accounts remains unverified.
- Backend queries include tenant explicitly and returned rows are checked for business/user/workspace. All mutations require a nonnegative safe-integer expected version. This is still read-then-write, NOT atomic concurrency control.
- Unknown write outcomes retain snapshots, report uncertainty and require reload/reconciliation; no promise of safe retry or successful rollback. Incomplete initial preference-create response cannot report success.
- ModuleShell remounts layout hook, drafts and context state when account/business/access scope or workspace changes, discarding pending state from the previous scope.
- Independently reran npm run ci:verify: exit 0, lint, 146 Node tests, 175 Deno tests, Vite build. Configured typecheck completed without diagnostics; canonical tenant-RLS checker reports zero changes; git diff --check clean. Existing checkJs/no-check limits remain.
- No new live saves, role grants, production migration or production publication. Hosted user/tenant denial, save/reload/compare/restore, concurrent/uncertain saves, keyboard/device/accessibility and full platform acceptance remain OPEN. This is a Workspace OS subset; full ultimate master scope is incomplete.

## Workspace OS vertical slice — persisted layout, view state, context and version history — 17 November 2026 (Australia/Brisbane)

Owner installed the ULTIMATE MASTER PLATFORM PROMPT as the latest product requirements in the existing
app and asked for the largest coherent Workspace OS slice that fits the current engines, prioritising
real persisted layout preferences and workspace selection/context/history/version visibility linked into
existing dashboards. Baseline main `fd16f88b` ("External agent changes"), working tree clean at start.
No framework migration, no production publish, no data migration, no role grants.
Before checkpoint: none available in this session before edits (documented as a limitation; the baseline
commit above is the reproducible restore reference).

### What was reconciled before building

Read `AGENTS.md`, `README.md`, `docs/specifications/COMPLIANCEHR_INFINITY_MASTER_PROMPT.md`, `MASTER_TODO.md`, then the actual
code: `src/App.jsx` routing and gates, `AppLayout`, `ModuleShell`, `WorkspaceNavigationTools`
(local-only favourites/recents), `navigationPreferences`, `tenantScope`, `tenantClassification`,
`roleMatrix` (frontend and backend), and the existing Workflow/AI/Evidence engines. Finding: the shell,
navigation and engines exist; what did not exist was any **server-persisted** per-user workspace layout,
view state or version history. Favourites/recents were browser-local only, and nothing recorded which
view or block layout a person used in a workspace.

### Implemented (code, not a plan)

| Area | Code | Behaviour and limits |
|---|---|---|
| Layout contract (server) | `base44/shared/workspaceLayout.ts` | 13 view states, 4 shell blocks, validation, canonical form, FNV-1a hash, diff, next-version rule, and `workspaceAccess()` which decides access before any record read: approved account → business from the account record → workspace present in the canonical permission matrix → `canAccessNav(role, key)` |
| Layout contract (browser mirror) | `src/lib/workspaceLayout.js` | Same accepted values, identity scope key (business + user + role + status + approval), stale-response rule, ordering/visibility helpers, diffs |
| Persistence | `WorkspacePreference`, `WorkspacePreferenceVersion` entities | Business-owned, classified in both canonical classification files. Read is owner-or-admin inside the business; create/update/delete are service-role-only, so the browser cannot write a layout directly |
| Service | `base44/functions/workspacePreferences/entry.ts` | `load`, `save`, `history`, `restore`, `reset` with the requested API envelope (success/data/errors/warnings/metadata, page/pageSize/totalRecords/totalPages, errorCode/message/correlationId). Save appends an immutable snapshot first, then points the live row at it; a failed live write deletes the snapshot as compensation and says so |
| Shell integration | `src/components/module/ModuleShell.jsx` | New optional `workspaceKey`/`workspaceLabel`. When supplied, the shell renders the layout strip and context panel and applies the saved block order/visibility. Without it, every existing page renders exactly as before |
| UI | `src/components/workspace/WorkspaceLayoutBar.jsx`, `WorkspaceVersionHistory.jsx`, `WorkspaceContextPanel.jsx`, `useWorkspaceLayout.js` | Dark blue glass, blue/purple/pink accents, no black surfaces; 44px touch targets, labelled controls, `aria-pressed`/`aria-live` states; explicit loading, unavailable and failure text; version compare and restore; "Switch" opens the existing module directory |
| Enabled dashboards | `DailyBriefing`, `IncidentAnalytics`, `QualityImprovement`, `Rostering`, `Feedback` | Each passes its canonical permission key, so the strip appears only where the person already has module access |

### Verification actually run

| Check | Result |
|---|---|
| `npm run ci:verify` (final) | **exit 0** — lint clean; **146 Node tests passed, 0 failed**; **175 Deno tests passed, 0 failed**; Vite production build succeeded |
| `npm run typecheck` | **exit 0** in the existing configured scope (checkJs false; Deno tests use `--no-check`) — not full source/backend type assurance |
| New Node tests `tests/workspace-layout.test.mjs` | 10/10 pass: contract parity with the server file, default order, rejection of unsupported view state / unknown / duplicate / non-boolean sections, omitted sections stay visible, reorder bounds, hide+describe, scope key separating person/business/role/approval without a display name, stale-response rejection, diff output |
| New Deno tests `tests/deno/workspaceLayout.test.ts` | 12/12 pass: contract, canonical form and hash stability/change, all validation codes, unreadable stored layout refused, monotonic version numbers, diff fields, and access denials (no user, pending/unapproved, no business, unknown workspace, Employee/Participant/Auditor on restricted workspaces) plus "caller business cannot be spoofed" |
| Tenant lock generator | `WorkspacePreference` and `WorkspacePreferenceVersion` report as already locked (the earlier generator failure on the version entity was fixed by correcting the rule order) |
| Live function probes (builder invocation) | `load` on `compliance` returned the default layout with version 0; unknown workspace returned 400 `UNKNOWN_WORKSPACE`; an unsupported view state returned 400 `INVALID_VIEW_STATE` **before any write**; `history` returned an empty first page with `totalRecords: 0` |

### Honest boundaries — not verified, not claimed

- **No production records were written.** The probe identity has full access, so a real save would have
  created a genuine owner layout record; that write was not performed. Save/restore/conflict paths are
  covered by unit-level logic tests only until an approved test identity saves a layout.
- **Role-denial is not verified live.** The builder invocation runs with elevated rights, so the
  Employee/Auditor denials exist as passing logic tests, not as a demonstrated hosted refusal.
- **No atomicity.** The expected-version check is a read-then-write, not CAS; the snapshot/live-row pair is
  compensated, not transactional. Disclosed in the function and to the user in the save warning.
- **No browser/UAT acceptance.** No authenticated visual, keyboard, phone/iPad, contrast or screen-reader
  pass was performed in this session; the preview was not used to confirm rendering.
- **Role/organisation layouts, layout approval, widget drag/resize builder, workspace node/edge graph** are
  not built. The controls for them do not exist rather than existing and doing nothing.
- **Context panel registers** (relationships, evidence, risks, audits, incidents, controls, comments, tasks,
  approvals, AI) are labelled not-connected in this panel and link to the modules that own them; no counts,
  statuses or AI output are invented.
- The 99.9% availability, WCAG AA, load, DR/restore and F095 gates remain OPEN. Nothing in this batch is
  marked Verified on the strength of a screen, a schema or a passing build.

### Changed files

New: `base44/shared/workspaceLayout.ts`, `base44/functions/workspacePreferences/entry.ts`,
`base44/entities/WorkspacePreference.jsonc`, `base44/entities/WorkspacePreferenceVersion.jsonc`,
`src/lib/workspaceLayout.js`, `src/components/workspace/{WorkspaceLayoutBar,WorkspaceVersionHistory,WorkspaceContextPanel}.jsx`,
`src/components/workspace/useWorkspaceLayout.js`, `tests/workspace-layout.test.mjs`,
`tests/deno/workspaceLayout.test.ts`.
Modified: `src/components/module/ModuleShell.jsx` (optional workspace strip, existing behaviour preserved),
`src/lib/tenantClassification.js`, `base44/shared/tenantClassification.ts` (two entities classified),
`src/pages/{DailyBriefing,IncidentAnalytics,QualityImprovement,Rostering,Feedback}.jsx` (one prop each),
`docs/specifications/COMPLIANCEHR_INFINITY_MASTER_PROMPT.md` (latest owner specification section and requirement-to-code/gap matrix),
`MASTER_TODO.md` (this entry). No entity field changed, no record migrated, no route changed, nothing published.

### Next unresolved dependency

An approved, non-admin test identity in a second business is required to close the real acceptance gaps:
save a layout, prove a foreign-business and a wrong-role refusal against the hosted API and RLS, switch
identity mid-request to prove the stale-response rule in a browser, then repeat on phone/tablet with
keyboard and screen-reader checks. Until that exists, the Workspace OS slice is **Implemented and
source-verified, not Verified**. Named checkpoint for this batch requested after this register entry:
"Workspace OS — persisted layout, view state, context and version history".

## Exact service evidence association and billing matching — 17 November 2026 (Australia/Brisbane)

Owner requested completion after reporting publication. Published app URL confirmed through platform API: https://polite-safe-hire-flow.base44.app . Baseline main 8a41fa3c8a331af5e5c0596d2a9b0a6d34defc18 was ready/clean (package updates since preceding batch preserved).
Before checkpoint: 6afc2969ef18b31dc5e20e79.
Verified code checkpoint: 6afc2d78dabb50a2b801e4de; source 8a2dde683b1f02bdfd81b22905302ec2766cdcd0.

| Finding | Evidence / severity | Implemented | Verification and boundary |
|---|---|---|---|
| ADR-010 | P1; billing checked ShiftNote by participant/date while Communications saved CommunicationEntry; dashboard could not identify a service note for one shift | Added ServiceEvidenceLink association history and shiftServiceEvidence handler/shared rules. Both note sources remain canonical/readable; records and IDs preserved. Service manager selects exact shift, reviews note text, gives reason and records stable participant/worker/note/shift IDs and content hashes. Browser writes to association history are denied by service-only RLS; approved role/exact business/active membership checked before reads. | 12 Deno behavioural tests cover denials, legacy/diary source, profile ambiguity, wrong worker, content, retry, unlink, concurrent duplicate-note conflict, edited/archive state, provenance and stale review. Hosted separate-user RLS acceptance pending. |
| ADR-011 | P1; participant/date keys could make unrelated shifts appear billing-ready | assessBillingBoard accepts only exact linked shift IDs; connectedJourneyGate derives those IDs from server association assessment after re-reading both note sources and server-only events. Old noteKeys callers no longer satisfy service evidence. Existing bill_shifts safety gate remains disabled. | Full connected journey suite passed after fixtures changed to exact IDs, plus regression rejecting old name/date inputs. This does NOT enable automated billing or prove atomic invoice/shift persistence. |
| ADR-012 | P1; note matching/completeness differed across dashboard and roster | Jamie Shift Notes and Rostering Operations include reviewed association UI. Today/Team Leader fetch exact evidence status, show changed/conflicting links for review and hide evidence-dependent summaries on errors. Roster Operations uses complete bounded reads and exact association counts. | Node regression covers exact/changed/unrelated associations. Lint/typecheck/build passed. Authenticated component/device/persistence UAT remains unverified. |

Associations record review, not independent clinical verification. Source hashes include actual note content/type/attachment references/update timestamp and service identity/time metadata. Files themselves are NOT scanned, hashed or clinically verified by this feature. Editing source content invalidates readiness. Selected shift/note hashes and latest association ID must still match the review screen before a new event is appended. One note cannot silently serve multiple shifts; conflicting effective associations fail closed. Read-check-write/command deduplication is NOT transactional CAS/unique-key enforcement; unattended billing remains gated. Append-only refers to application actions, not proof against privileged platform/database administrators.

Checks actually run on final code: npm run ci:verify EXIT 0 (136 Node tests, 163 Deno tests, lint and Vite build); npm run typecheck EXIT 0 in existing scope; git diff --check EXIT 0; tenant classifier Would lock 0 entities; frontend/backend classification identical by tests. Baseline diff reviewed: 20 files, additive association schema/function/UI plus exact billing-match repairs. Runtime probe using an anonymous SDK client against published origin returned HTTP 401; platform denial alone does not prove authenticated business isolation or a successful handler path.

Browser observation on published site: landing rendered; following Open Live Workspace redirected to /login?returnTo=%2Fdashboard. No signed-in app session available. No login was attempted, credentials requested, production note associations written, invoices raised or messages sent. New source/backend/schema changes are saved; no frontend production deploy was performed in this batch. No legacy records were migrated or automatically associated.

OPEN for full completion: authenticated role A/B and tenant A/B reads/writes/files/search/export acceptance; actual create/link/edit/unlink/reopen and stale/concurrent save tests; iPhone/iPad/desktop/PIN/recording/upload checks; reviewed legacy associations; shift/person stable IDs on future roster/note-entry forms; reconciliation of other note-entry surfaces and scheduled legacy reminder matching; safe invoice transaction/idempotency protocol before bill_shifts enablement; Director dashboard/customisation and other full module journeys; Phase 11 scheduler/adapters/file verification/DR/F095. Public landing also contains assurance/endorsement/remote-status claims outside sample KPI panels; their supporting evidence was not assessed and remains a separate truthful-content review. The app and Phase 11 are NOT declared fully complete or production-verified.

Next acceptance action: establish an approved signed-in browser session and isolated test identities, then exercise the exact association UI and hosted denial paths without altering real clinical/financial records.

## Roster and dashboard accuracy — 17 November 2026 (Australia/Brisbane)

Owner requested continuation. Baseline main ab0b0566112ab146c4e23ffbc3596b58473fbc46 was clean/ready.
Before checkpoint: 6afc103f45af1843a1d2901b.
Verified code checkpoint: 6afc11cfb3198164eb39d7c3; source 4bc33a2843dbc8fc907d400954416d6e334ad3f5.

| Finding | Severity / evidence | Repair / actual verification | Remaining limits |
|---|---|---|---|
| ADR-005 | P1; Today and Team Leader used capped pages as complete operational populations | Shared bounded cursor reader follows all pages, rejects duplicate/malformed rows, missing/repeated cursors, ambiguous full legacy arrays, outages and capacity exhaustion. Team Leader uses complete reads for all five sources; Today uses them for roster/notes/team. 3 behavioural tests. | At most 10 x 200 rows per source; exceeding that shows unavailable. Cursor behaviour tested with fixtures, not hosted API. Other Today cards retain intentional samples. Concurrent updates can still require refresh. |
| ADR-006 | P1; clock-hour comparisons falsely completed overnight shifts and ignored prior-day carry-over | Brisbane absolute service timestamps; prior-day overnight roster/notes included; invalid dates/times unknown; cancelled/missed/completed/unassigned shifts excluded from inappropriate alarms. Cancelled/missed/completed roster rows retain real status. 4 timing/status tests. | Choices NQ Brisbane default only; configurable tenant timezone remains open. Carry-over query covers previous day, not older anomalous shifts. Equal start/end is ambiguous, not assumed 24h. |
| ADR-007 | P1; participant/subject name made shift notes appear Done | Shared note review uses exact participant/date as a candidate only; no subject substring completion. Ended shifts require review, future shifts not due, archived notes excluded. Ambiguous candidates never verify individual service completion. 1 note matching test. | Current Shift and CommunicationEntry schemas have no stable participant/worker/shift linkage. No data migration or claim to have supplied canonical linkage. Backend billing noteKey matching is unchanged and requires separate repair. |
| ADR-008 | P1; first name-matched shift could hide active work; no shift falsely meant Available | Inspect all worker shifts; duplicate staff names require identity review; no roster entry says No shift recorded. Labels count shifts, not unique workers. 1 status test. | Unique display-name mapping remains provisional; no server permission is granted from a name. Stable staff/participant IDs still required for full journey verification. |
| ADR-009 | P2; note concern count called open incidents; praise button falsely claimed sent; stale refresh promise | Actual Incident records drive open incident count; note concerns separate; no all-notes-in claim; praise explicitly prepared. Both dashboards show loaded timestamp/Refresh and schedule read refresh every minute with cleanup/stale request guard. 1 incident/coverage test. | Browser/PIN/device and one-minute refresh behaviour not authenticated-UAT verified. No email or message was sent. |

Verification: full ci:verify EXIT 0 after primary changes (134 Node, 151 Deno, lint and Vite build). After final roster status/highlight changes: focused 10 new roster tests PASS, complete npm test 135 PASS / 0 FAIL, lint/typecheck/build EXIT 0, git diff --check EXIT 0. Deno/backend code unchanged by final UI additions; 151 Deno checks remain prior passing evidence for this batch. These are source/fixture/build checks, not live hosted RLS or end-to-end user acceptance.

Next: establish canonical shift-to-note/worker/participant references before claiming individual service evidence or billing readiness; reconcile backend noteKey matching and note-entry writers without destructive legacy backfill. Verify hosted dashboard cursor/refresh/identity changes with separate test users and devices, then Director customisation and end-to-end referral/service/incident flows. Broader release gates and F095 remain OPEN. Existing architecture, routes, records and colours preserved; no backend/entity edits, production data writes or frontend publish in this batch.

## Access and dashboard reliability pass — 17 November 2026 (Australia/Brisbane)

Owner authorised proceeding with access verification, priority dashboards and connected daily journeys.
Baseline: main 776063e3a93d70ea842e1be51e6eec10a9410286; clean working tree; 22 focused access/tenant source tests passed.
Before checkpoint: 6afc0c71de1b5af6dfa3da87.
Verified code checkpoint: 6afc0eba28ac6764204f9718; source ec7723961435ad2356857699a97ab4e5bbf3f765.

| Finding | Severity / source | Root cause and implemented repair | Status / limits |
|---|---|---|---|
| ADR-001 | P1; current systemAuth.ts/callers inspected today | Contact helper accepted omitted user and relied on enclosing perBusiness scope. All three callers now pass authenticated user; helper refuses missing approval/business before reads, filters every source by tenant and excludes foreign/untagged returned rows. Existing perBusiness membership boundary retained. | Verified with three in-memory Deno tests; no claim of a demonstrated prior hosted cross-tenant leak. Live separate-user API checks remain OPEN. |
| ADR-002 | P1; Today/TeamLeader source inspected today | Workspace state did not remount with identity/business/authority changes; data loaders allowed earlier requests to overwrite later results. Key complete workspace/PIN subtree by identity/business/role/status/approval and invalidate stale/unmounted requests. | Implemented; key helper tests/build pass. Actual React identity-switch timing, PIN and hosted browser acceptance remain unverified. |
| ADR-003 | P1; Today summary, tiles and AskBar inspected today | Failed requests were passed to Studio assistant with zero fallback; recorded emails were described as unanswered and recorded notes as outstanding. Supply explicit unavailable context on errors, include permitted figures only, disclose task sample and correct labels/context. | Verified helper behaviour with three Node tests; signed-in UI/AI acceptance pending. |
| ADR-004 | P2; useTodayData inspected today | Browser-local day could query the wrong Choices NQ service date. Use Australia/Brisbane for Today date shared by Team Leader. | Implemented; build/typecheck pass. Organisation-configurable timezones and Team Leader local-clock/overnight calculations remain OPEN. |

Checks on code checkpoint: npm run ci:verify EXIT 0 (lint; 125 Node tests; 151 Deno tests; Vite build). npm run typecheck EXIT 0 in existing configured scope. git diff --check EXIT 0. Tenant RLS classifier reports Would lock 0 entities. Full diff inspected against baseline; 13 files changed. Source, fixture and build verification only.

Connected journeys: existing 26 connectedJourneys and 25 referralHandover Deno tests passed in full suite. They cover billing eligibility/duplicate billing, corrective-action/effectiveness closure gates and referral handover among other paths; these are in-memory checks, NOT complete hosted UI-to-backend acceptance.

OPEN / next: authenticated multi-user/multi-business raw API and file denials; device/PIN/identity-switch UAT; dashboard pagination/completeness and exact filtered destinations; stable-ID shift/note matching and overnight/timezone derivations; Director dashboard/customisation acceptance; then hosted referral-to-profile, roster-to-invoice and incident-to-evidence journeys using isolated test accounts/fixtures. Independent test identities are not established in this session. Wider Phase 11 automation/file verification/recovery/F095 gates remain OPEN. No emails sent, account grants changed, data migrations or frontend publication performed. Source checkpoints do not restore application data.

Final progress checkpoint follows this entry; the verified code checkpoint above remains the reproducible code reference.

## Studio source integrated into main — 17 November 2026 (Australia/Brisbane)

Owner clarified and authorised studio-save-to-app -> main, then requested continuation.
Reviewed source head bef743b5c01d1605d16cc1c683a730e24944174a against its comparison
base. Integrated 11 source files through supported Base44 file edits, with security and
save-handling adaptations documented in docs/history/STUDIO_MAIN_INTEGRATION.md. SDK update already
present on main. This is source integration, NOT a native Git branch-merge commit.

Implemented: StudioItem-backed personal saves across five workbench tools, Documents
saved-item panel, owner/business/approved-account restrictions, scoped adapters and
identity remounts, HTML allowlisting and soft archive. Removed automatic upload/erasure
of legacy unscoped browser saves and unapproved fixed-retention promises. Pending
document/CRM saves flush on close; Save now available for documents.

Verified: full ci:verify passed (lint, JavaScript suite including nine new tests,
148 Deno tests and build); targeted studio/tenant suite 24/24; typecheck passed.
Final UI save-handling changes lint/typecheck/build passed again. Tenant checker has
0 entities to lock; both classifications identical; combined master unchanged;
whitespace check clean. Details and limitations in docs/history/STUDIO_MAIN_INTEGRATION.md.

Before checkpoint: 6afbb57a74dd9ff24fd6112d.
OPEN: hosted multi-identity RLS/API acceptance, authenticated UAT, uploads/recording,
device testing, concurrent editing/save-failure recovery, reviewed legacy import and
approved retention policy. No production data migration or frontend publication.
Source branch remains unchanged. Final named checkpoint follows this entry.

## Combined upgrade prompt installation — 17 November 2026 (Australia/Brisbane)

Owner selected main and asked to combine all continuation prompts.
Installed one 36-step OS upgrade/module finalisation sequence directly into
docs/specifications/COMPLIANCEHR_INFINITY_MASTER_PROMPT.md, preserving its existing specification.
Scope includes shared instructions, foundation/dashboard work, all 15 Phase 11
v2 ticket ranges WF-001–WF-400, all 13 historical module scope groups (the final
two remain separately reconciled within step 34), mobile and release acceptance.

Status: INSTRUCTIONS INSTALLED; execution of the 36-step backlog remains OPEN.
No application runtime, entities, role grants, live records or publication were
changed by this documentation installation. Prior implemented capabilities and
all security/production gates remain in force. Current release-plan/package
references must be resolved before claiming v2 story completion.

Before checkpoint: 6afb87eb58d72da564b47079
Before source: 6402ef9c662cfcbd19d17e3d910dc59fe0a22793
Validation PASSED: 36 ordered prompts; 15 contiguous release ranges covering
WF-001–WF-400 exactly once; original master and prior progress history preserved
verbatim; git diff --check clean. Documentation-only change; application tests
were not required or run. Final named checkpoint follows this entry.

Next: begin step 01 inventory reconciliation when executing this pack.
Owner's separate message "Can you nerve studio next" is ambiguous; do not merge
studio-save-to-app or change its contents without clarifying the intended action.

## Phase 11 Enterprise Workflow Studio — 15 November 2026 (Australia/Brisbane)

Owner supplied the complete Phase 11 enterprise workflow specification. Preserved in docs/specifications/PHASE11_OWNER_SPECIFICATION.md and linked from the controlling master prompt.

Designed:
- docs/specifications/PHASE11_WORKFLOW_STUDIO_DESIGN.md: 12 epics, 84 features, 336 acceptance stories, 48 logical data contracts, 22 screen contracts, eight engine groupings, permission/integration/release matrices, durable execution/approval/evidence/AI invariants and acceptance gates.
- docs/history/PHASE11_WORKFLOW_BACKLOG.csv: 336 planned stories. Logical contracts and proposed routes are NOT implemented database tables or working screens. The 14 domain OS integrations plus Automation and AI Core services reconcile the prompt's 16 opening systems.
- Separate reviewable design report supplied to owner. No new role grants or runtime framework migration.

Implemented source preview:
- Existing app /workflows, compliance RoleGate, ModuleShell and central navigation retained. Ten illustrative templates, 33 node types, in-memory editable draft graph, properties, structural validation and bounded no-side-effect routing simulation. Draft edits are local to the mounted page and are not persisted by the app.
- Stored definition/instance review, timeline shell and bounded analytics. Backend reads require approved identity, canonical module permission and exact assigned business before queries; explicit tenant filters, SDK response validation, metadata projection and truncation disclosure. Private case notes, mutable timeline content and private file references excluded from instance responses.
- Identity/tenant/role/status/approval scope remounts studio state. Failed data requests show unavailable metrics, not empty successful populations. Empty completion/duration and historical SLA rates remain unavailable.
- New WorkflowDefinition/WorkflowInstance schemas are business classified, require tenant_id, preserve backend-only writes and add strict exact-tenant read conditions plus existing canonical RLS wrapping. Live raw API/RLS acceptance remains unverified.
- Initial builder runtime review found silent system-node completion, mutable definitions used by runs, unverified evidence counters, insufficient action authorization and no atomicity/idempotency. Removed the executable implementation; all mutation actions route through the EXISTING disabled workflowSafety gate. Client controls also disable publication/start/act/escalation/sweeps. Earlier operational gates remain unchanged.
- Simulation stops at unimplemented adapters, broken routes, required branch input and traversal bounds. It does not execute approvals, evidence verification, AI, external APIs, notifications or timers.

Final verification:
- npm run ci:verify: exit 0; lint, 113 JavaScript tests passed/0 failed, 134 Deno tests passed/0 failed, Vite build.
- npm run typecheck: exit 0 in configured scope (checkJs false; Deno tests use no-check). Not full backend/source type assurance.
- git diff 9a482623ea1b479c9abd9ee197b2f0891ed1c435 --check: exit 0.
- Eight new JS behavioral tests cover routing decisions, bounds/broken paths, missing adapters, malformed validation, truthful metrics, identity scope and catalogue coverage. Three new Deno tests cover denial before reads, metadata projection and malformed/cross-tenant/bounded page behavior. Existing workflowSafety test expanded to all studio mutation actions.
- Preview URL API succeeded. Browser editor remained on Loading app data; no signed-in or visual acceptance obtained. Mobile/iPad, WCAG AA, load targets, live tenant A/B, raw API authorization, E2E, DR and production publication NOT verified.
- Builder reported smoke-test records removed. This session did not independently confirm live cleanup; no further live record writes were performed after review.

Restore point before builder: checkpoint 6af97da369e96c80f39b0ada; commit 9a482623ea1b479c9abd9ee197b2f0891ed1c435.
Final checkpoint requested after this register entry: Phase 11 — workflow design, safe studio preview and routing simulation.

OPEN: React Flow canvas, saved drafts/immutable published versions, real task/approval/evidence adapters, reviewed standard mappings, durable serialized runtime/idempotency/outbox, waits/calendar SLA/escalation, quorum voting, governed AI adapters, complete routes/screens, regulated templates, capacity/security/accessibility/DR acceptance and release signoff. Phase 11 is NOT production complete and NOT published.


# ComplianceHR Portal — Master To-Do Plan

## Enterprise Master V2.0 scope and traceability review — 15 November 2026 (Brisbane)

Latest owner direction: Master Enterprise AI Build Prompt, Ultimate All-in-One, Version 2.0.
This supersedes the earlier catalogue scope. The prior twelve-phase implementation sequence remains the delivery order. FULL PLATFORM BUILD REMAINS OPEN.

Implemented:
- Enterprise OS → Master scope V2: searchable 30-group catalogue, reserved ranges 001–1500; 46 proposed roles, 16 workspace elements, 40 required outputs per defined module, 19 engines, 13 foundation services, AI/evidence/security/design/integration/database/API requirements and architecture boundaries.
- Ranges are explicitly scope reservations, not named or implemented modules. No role grants, new workspaces, database migrations, provider connections or regulatory claims are implied.
- Enterprise OS → Evidence traceability: existing GovernanceObject source only, approved active business-scoped access before reads, server RLS retained, explicit tenant filter, first 200 non-archived records with truncation disclosure.
- Resolves only exact IDs or unique governance object codes from the accessible sample. Missing, unresolved, ambiguous, self-referencing and wrong-stage links are distinguished. No fuzzy links, raw private evidence locations or evidence notes returned.
- Search, needs-attention filter, selected-record relationship view, refresh/error/empty/loading states and formula-safe displayed-row metadata CSV export.
- Scope and attempt keys hide stale results when identity, tenant, role, approval or refresh changes. Source/unit evidence only; live identity switching remains unverified.
- Roadmap now has twelve phases and 29 planned OS, adding explicit Digital Twin scope, separate AI Governance/Accreditation and foundational cyber/privacy requirements. Existing capabilities retained.
- Latest legislation-to-board traceability, V2 role/workspace requirements and shared engines incorporated into roadmap configuration. Existing downloadable ten-report review ZIP includes the V2 catalogue and forty-output checklist.
- PostgreSQL, Prisma, UUID conversions, triggers, GraphQL and integrations remain requested architecture targets; current Base44 runtime and record IDs retained.

Final source verification:
- npm run ci:verify: exit 0 — lint; 94 JavaScript tests passed / 0 failed; 123 Deno tests passed / 0 failed; Vite build.
- npm run typecheck: exit 0 in existing configured scope (checkJs false; Deno tests use no-check). This is not complete application/backend type assurance.
- git diff 2793248889593948d68650eb58bebcde3c90d0c2 --check: exit 0.
- Ten new tests cover scoped denial, exact-reference matching, private metadata projection, duplicate/stage/self-link handling, malformed and cross-tenant rejection, bounded/cursor results, unavailable vs empty, twelve-phase dependencies, all requested roles, contiguous catalogue ranges and output requirements.
- Preview connector returned the existing app preview. Authenticated browser, mobile/tablet, live tenant A/B, E2E, accessibility and stated percentage coverage targets were NOT verified. Earlier runtime acceptance blockers remain open.

Limits:
This is a scope/roadmap alignment and bounded governance-reference review. It is not the full evidence graph, exact-version verification, complete legislation-to-board chain, 1,500 modules, every-module documentation, SQL/Prisma/OpenAPI generation, dedicated workspaces, clinical systems, data warehouse, digital twin or production-ready enterprise transformation. These requirements remain open and require complete vertical implementation and acceptance.

Before checkpoint: 6af950112be2e091ba311f17; source commit 2793248889593948d68650eb58bebcde3c90d0c2.
Final checkpoint requested after this entry: Enterprise Master V2 — catalogue, roadmap and scoped traceability review.
No production publication, live record changes, role changes or external sends.


## Direct Base44 edit — Executive OS continuation, 15 November 2026

Owner requested continuing edits directly in Base44. Existing app, routes, branding and source frameworks retained.

Saved changes:
- Executive metric queries now explicitly require the approved active user's assigned business and operation access before reads. Every count includes tenant_id. Canonical module permissions replace local role-list drift; server RLS remains the authority.
- Query cache keys include business, role, account status and approval; changed identities cannot reuse previous business counts. Invalid/negative/failed counts remain Unavailable, while real zero stays zero.
- Executive dashboard views use a validated view query parameter; embedded dashboard tabs retain local selection. Existing unrelated query parameters retained. Added Refresh, Brisbane refresh time, Enterprise OS link and board-assurance drilldown.
- No accounts, roles, schemas, live records, disabled workflow gates or publication state changed.

Verification: npm run ci:verify exit 0 (lint, JavaScript tests, 117 Deno tests, Vite build); npm run typecheck exit 0 (existing configured scope); git diff --check exit 0. Five new tests cover pre-read denial, explicit business/cutoff filters, failed/malformed counts, identity-cache keys and invalid views/dates. Authenticated browser/device and live tenant A/B acceptance remain unverified; full Enterprise vNext remains open.

Before checkpoint: 6af91fec3f86f688bd4686e2; commit cea5a4c9769bd836422492b9b5f9767ab054ac96.
Final checkpoint name: Executive OS — scoped metrics, refresh and board assurance navigation.

## Enterprise vNext alignment — 15 November 2026 (Australia/Brisbane)

Owner supplied the eight-phase Enterprise Platform Alignment Update. Full prompt passed unchanged to the existing Base44 app. The full enterprise transformation remains OPEN.

Implemented and reviewed:
- Enterprise OS console at /enterprise-os: 15 operating-system source maps, 30 proposed role mappings, gaps, candidate schema/API plans and roadmap. Source-present labels deliberately do not claim working/accepted systems.
- Ten-report downloadable ZIP available from the console; a review/planning package, not a deployable full enterprise transformation.
- Board assurance review at /governance?tab=board-assurance uses existing GovernanceObject. Identifies missing owner/date/evidence references and overdue review dates. CSV exports displayed rows only through existing formula-safe exporter. Maximum 200 records with explicit truncation notice. References are not verified evidence or BoardResolution approval.
- Governance tab selection now follows URL changes, including back/forward and links within the page.
- Fixed builder-introduced frontend/backend roleMatrix divergence. No user roles were granted or promoted.
- Register reads require approved identity, explicit tenant and module/source permission. Missing/failed/invalid counts display Unavailable; denied sources display Restricted. Identity-scoped render state hides prior account/tenant data immediately while reloading. Navigation links filtered by current role.
- Participant role mapping corrected to existing personal profile; dedicated participant workspace remains partial.

Verification on final code:
- npm run ci:verify: exit 0 (lint, 76 JavaScript tests passed / 0 failed, 117 Deno tests passed / 0 failed, Vite build).
- npm run typecheck: configured frontend scope; result recorded in session output. Existing checkJs false and Deno --no-check mean this is not full source type verification.
- git diff --check against starting commit: result recorded in session output.
- Six new behavior tests: pre-read denial, scoped counts and numeric response validation, metadata projection and review warnings, malformed/cross-tenant rejection, bounded/truncated review, identity-scope keys.
- Authenticated browser, mobile/iPad, WCAG AA and live tenant A/B acceptance NOT verified. Earlier preview blank-screen blocker not closed by build/test results.

Restore point before work: 6af91b0cc45579e8ae18bab4; commit 3dd7baf6f52e5d15d89cd41fe0c9525a10a57fc8.
Final checkpoint requested after this register update: Enterprise vNext — reviewed console, assurance review and report package.

Remaining: full audited schema contracts and safe migrations; dedicated OS workflows and all nine workspace elements; role/permission reconciliation; BoardResolution lifecycle and exact evidence/version validation; domain APIs; clinical/allied health/aged care workflows; specialist copilots; scheduled reporting; runtime/device/security acceptance. Candidate schema names are planning proposals, not proof a new table is required. Existing disabled workflow gates remain unchanged. No production publication, record migrations, live data creation, external sends or production schedules performed.

## Enterprise transformation V3 — 15 November 2026 (Australia/Brisbane)

Owner supplied Enterprise Implementation Plan V3.0 and requested building it in the existing app with ComplianceHR App Specialists. Master sequence recorded in docs/history/ENTERPRISE_IMPLEMENTATION_PLAN_V3.md. The ten-release program remains open; this batch implements part of Release 1.

Implemented in this batch:
- Shared directory reorganised into AI Core, My Workspace, Operating Systems (Governance, Compliance, Risk, Audit, Workforce, Clinical Governance, Allied Health), Enterprise Registers, Reports & Analytics, Administration.
- All 54 existing canonical module IDs/paths retained. Existing /analytics route added to the directory, yielding 55 discoverable workspaces; no replacement module or new business entity created.
- Operating System groups use existing permitted modules. Permission-filtered shortcuts open existing Audit Management, Master Registers, Allied Health Catalogue and Executive Dashboards. Shortcut visibility derives from its canonical module's existing permission; empty restricted groups are removed.
- Clinical Governance visibly marked Planned / Release 8 for operations-authorised accounts; no active clinical route fabricated. Allied Health identifies current participant/support workspaces and the outstanding discipline workflows. Existing five-pillar iPad grouping retained through legacy exports; new primary grouping reuses current directory.
- Global search now queries existing Audit, AuditEvidenceFile, TrainingModule, BusinessProject and GovernanceObject in addition to previous sources. It searches governance records, not a newly implemented Board Papers subsystem.
- Search adapter requires user ID, assigned business, active status and explicit approval before record queries. Each query includes tenant_id, bounded result size and projected fields. Existing tenant-scoped SDK client and server RLS remain the boundary; this batch does not assert new or live-verified isolation.
- Array and cursor-page SDK responses accepted. Regex metacharacters escaped. Forbidden sources not queried. Failed/malformed sources shown as incomplete search with Retry; successful partial results retained. Raw errors and non-projected fields never appear in returned results.
- Search state is scoped by user, business, role, status and approval so a changed identity cannot display the prior identity's results. This is source/unit evidence; live browser identity switching remains unverified.
- Jamie/Sherelle accounts, all roles, backend enforcement, release switches, business data, record IDs, document relationships and existing disabled workflow gates unchanged.

Verification after code changes:
| Check | Result |
|---|---|
| npm run lint | exit 0 |
| npm run typecheck | exit 0; existing configured scope, checkJs false; does not type-verify new src/lib helper or full backend |
| npm run build | exit 0 |
| npm test | exit 0; 70 passed, 0 failed, including 8 new V3 tests |
| git diff b4026a1ed7952f18b212e7a563c0a0805d5e4c17 --check | exit 0 |
| Preview URL API | returned preview URL successfully |
| Browser acceptance | NOT PASSED: preview remained blank in initial and fresh verification tabs. No positive signed-in signal. Console showed bridge/no-parent and Tailwind warnings, no actionable application exception. Sandbox Vite log showed startup and HMR deprecation only. Cause remains unresolved. |

New tests exercise rejected accounts before reads; identity-scope changes; denied-source exclusion; tenant filters, escaping and projection; partial failures/malformed responses; SDK response variants/caps; restricted navigation/shortcut visibility; enterprise-name module search. Existing route/group test proves each canonical workspace still has one home and a registered route. Synthetic tests are not production authorization proof.

Source restore point before work: 6af902c627fbabe27cf4c9e5, commit b4026a1ed7952f18b212e7a563c0a0805d5e4c17.
Final named checkpoint: V3 foundation — enterprise navigation and honest scoped search (ID returned in session completion).
No deployment/publication, migration, live data creation, permission grants or external sends.

Open work:
- Release 1: full delegated/temporary/auditor-access and approval-authority engine acceptance; API gateway contract; logging framework completion; Board Papers-specific search; live tenant A/B and denied-access tests; authenticated browser/mobile/iPad acceptance; resolve preview blank rendering.
- Releases 2–10: execute the recorded master sequence, reconciling existing implementations first. The document, navigation headings and catalogue are not evidence of completed operating systems.
- Carry forward all earlier blockers and module requirements below; none are closed solely by this batch.


## Navigation build — 15 November 2026 (Australia/Brisbane)

Scope: owner requested implementation of the navigation plan. Saved in the existing app; no publication performed.

Implemented:
- Public header: Platform, Solutions, Pricing, About, FAQs; Sign In, Book Demo and Start Free Trial. Mobile disclosure with Escape handling; public footer uses actual public destinations. Privacy/Terms destinations were not invented where no existing routes were established.
- Removed operational sidebar and Quick Access from the public landing layout. Public catalogue reuses MODULE_DIRECTORY and NAV_GROUPS: currently 54 workspaces / 10 groups. Search, group filtering, empty results and sign-in return destinations replace the old independent catalogue metadata and unverified per-module status badges.
- Shared expandable workspace sidebar preserves existing keys/routes/exports. Permission filtering is retained; module labels wrap, current links have aria-current, and route aliases match canonical navigation.
- Shared workspace tools: permitted module search, groups, breadcrumbs, account/help/notifications, up to 12 favourites and five recent module keys. Local preferences are namespaced by user plus tenant, exclude record URLs/names, tolerate malformed or blocked storage, and filter revoked/unknown keys. This is synthetic/unit evidence, not proof of live tenant isolation.
- Tools are included in AppLayout and both existing staff workspaces; Team Leader uses a compact version. Mobile navigation uses the existing Radix dialog for modal focus management; Escape closes it. Existing iPad Quick Access remains available on tablet/coarse-pointer devices. Duplicate subscription/sign-in marketing links removed from the signed-in header/Quick Access.
- Role-based home selection uses existing approved-account and navigation permissions. Staff workspace menu labels are generic; user identities and roles are unchanged. Protected-route redirect retains requested destination through the existing safeReturnTo login helper.
- Public module-count displays derive from the central directory or omit stale fixed counts. Existing branding, 360 frameworks, record IDs, business data and backend authorization were preserved by this work.

Verification (final run, after all code edits):
- npm run lint: exit 0.
- npm run typecheck: exit 0 (configured scope).
- npm run build: exit 0.
- npm test: 62 passed, 0 failed, including six new navigation tests for route/group coverage, restricted groups, malformed/revoked shortcut keys, user/tenant namespace separation, active-path boundaries/aliases, and permitted role homes.
- Browser preview attempted at the connected Base44 editor URL; it remained on Loading app data. Visual acceptance, actual mobile/iPad interaction, authenticated favourites/recents, end-to-end login return and live tenant A/B testing are NOT verified.
- No backend changes were authored in this navigation task. Comparison with the starting checkpoint also contains independently saved approval/access-request changes; those were preserved and must not be attributed to this navigation work.
- Pre-change restore point: 6af8f6d14833bfc7354ac1a3, commit cc4b612f831359faccda7b9474b207676af9c844.
- Final named checkpoint: Navigation build — public menu, shared directory and personal shortcuts (record returned checkpoint ID in the session completion).

## Current implementation checkpoint — 14 November 2026, final review

This section supersedes earlier claims that the new cross-module actions are enabled or verified. All 51 requested module outcomes remain accepted in docs/specifications/APPROVED_MODULE_BUILD_SCOPE.md; full completion has NOT been achieved.

Implemented and saved:
- Referral server handover logic, consent/status checks, recovery ledger and behaviour tests. Public handover disabled before data access: atomic concurrency and unambiguous source linkage unresolved. Existing referral functions remain available.
- Operations Centre auxiliary /connected-workflows evidence-review screen: billing exceptions, incident follow-up, recorded workforce checks and document release. READ-ONLY PREVIEW, not a new module. No preview result authorises billing, eligibility, closure or release.
- All new workflow mutations denied server-side with 503 and visibly disabled. Invoice/shift marking needs atomic duplicate protection; acknowledgement/revision needs exact-version/runtime acceptance. Not released.
- New function reads require active/approved Provider Administrator or admin, matching server scope and active dated membership. Staff matching uses stable IDs, document acknowledgement comparisons use exact versions, and complete positional SDK pagination fails on malformed/repeated/over-limit scans.
- Company Safe connection-status card refuses credential retrieval unless APP_CONNECTOR_OWNER_TENANT_ID independently matches the verified business. Unbound connections show verification-required. Credential availability is not a tested provider integration. No provider errors/configuration details returned.
- Frontend/backend role sources match. Jamie/Sherelle roles unchanged.

Verification:
- npm run lint: exit 0.
- npm run typecheck: exit 0 (configured frontend scope, not full backend).
- npm run build: exit 0.
- npm test: 42 passed, 0 failed.
- npm run test:deno: 93 passed, 0 failed (existing --no-check configuration).
- 9 new workflow-safety tests: pre-read denial, membership/scope, connector ownership, disabled writes, complete/malformed/repeated pagination.
- Browser acceptance not passed: temporary Provider Administrator blocked by approval setup.
- Builder ran negative live endpoint checks; no successful live write claimed. Proposed real-incident test declined. No payroll, payment, external send, production schedule or publication.

53 central-directory modules inventoried (original 51 plus two pre-existing staff workspaces). Matrix route/file presence is not render/functional verification. Auxiliary preview does not increase module count.

Remaining: transaction/concurrency and source-identity fixes; exact-version acceptance; real tenant A/B and browser/device/accessibility tests; verified connection owners/accounts; expired Gmail reconnection and selected provider setup; outstanding per-module features. Current source tenant release flags observed ON, which does not prove production isolation. No live migration performed here.


## Approved 51-module scope — implementation log, 14 November 2026

Scope source: `approved-module-build-scope.md` (owner-authorised, 51 module outcomes + priority journeys A–E). This log is additive; every earlier entry below is retained as dated evidence and is **not** re-stated as current proof.

### Batch 2 — secure referral → intake handover (14 November 2026, second sitting)

Review evidence acted on: `implementation-review-and-continuation.md`. The batch-1 entry below is **superseded** on one point and must not be read as current: the handover was performed by the browser (creating the case and updating the referral from client code), so consent, status and ownership could be bypassed by calling the entity APIs directly. That path no longer exists — `src/lib/referralIntake.js` now performs **no writes at all**.

What is implemented now:
- **Release state: OFF.** `HANDOVER_RELEASE = 'disabled_pending_concurrency_verification'`, `HANDOVER_ENABLED = false`. The public entry point throws `503 HANDOVER_PENDING_VERIFICATION` **before it touches a single record**; the deployed function returns that 503 today, the dialog shows the pending banner with a disabled "Handover paused" action, and ordinary referral logging is unchanged. Nothing was enabled on the strength of an acknowledged unsafe path.
- **Authenticated backend handover** — new function `referralIntakeHandover`, wrapped with the existing `perBusiness()`/`createScopedClientFromRequest` isolation, running as the signed-in user so RLS still applies on top. The browser sends only `referral_id`. Identity, business, role and approval come from `base44.auth.me()`; the referral is loaded from the database; consent, status, existing-link and cross-business rules are decided **after** that load. No record content and no `changedBy` are accepted from the request.
- **Shared server logic** — `base44/shared/referralHandover.ts` (roles `admin / Provider Administrator / Intake Officer / Administration`, approved-access and business checks, eligibility gates, case-number allocation, linking, audit).
- **Retry safety** — new ledger entity `ReferralIntakeLink` reserves the case number (`state: creating`) **before** the intake case is created, so a retry recovers instead of duplicating. Recovery path: ledger row → reserved `case_number` → existing case → link. Reuses the reserved number rather than allocating a fresh one.
- **Precise partial states** instead of false success/failure: `linked`, `already_linked`, `created_link_pending` (retry offered), `linked_audit_pending` (handover succeeded, status-history entry pending). A `StatusLog` failure can no longer tell the user the handover never happened.
- **Reference read against the real SDK contract.** Verified in `node_modules/@base44/sdk/dist/modules/entities.js`: `filter(query, sort, limit, skip, fields)` returns a plain array (GET `/{entity}`), while `filter(query, options)` returns one cursor page (GET `/{entity}/v2/list`). Backend functions run the SDK pinned in `tenantScope` (0.8.54) and `scopedEntities` only forwards the trailing arguments, so every read here uses the positional array form — no dependence on cursor semantics a wrapper might not preserve. `readAll` walks pages of 100 and **refuses** rather than ending quietly: a non-array body is `REFERENCE_SCAN_FAILED`; a page identical to the previous one (skip/sort not honoured) and a short page that is **not** the end of the data (a server capping pages below 100, confirmed with one probe request) are both `REFERENCE_SCAN_INCOMPLETE`; over 10,000 records blocks the same way. Nothing is written on any of those paths.
- **Recovery is checked like a first attempt** — consent is decided before any recovery read, so a retry can never finish a handover that is no longer allowed; every referral, ledger row, reserved case and newly created case is checked against the caller's business (`RECORD_UNTAGGED`, `CROSS_BUSINESS`) here, independently of the tenant-enforcement release flag; ledger reads are scoped in the query **and** filtered on the returned tag, so another business's reservation can never drive this business's handover.
- **Answers are only accepted when they are answers** — the client rejects a body that is not a recognisable state (`UNRECOGNISED_RESULT`) and a per-business array (`MULTIPLE_BUSINESSES`), so `{}` or an unexpected payload can never produce a success toast.
- **Duplicate handling** — a same-name open case is a review flag only (`nameMatchReview`); same name **and** date of birth reports `possibleDuplicateOf` with the other case number. People are never merged by name. A case-number collision is detected after creation and reported (`numberConflict`).
- **Server-derived provenance** — `referral_source`, `referral_date` (business time zone via `auDate`), `assigned_to`, all status/audit stamps come from the authenticated user and the server clock.
- **Dialog cannot be escaped mid-request** — closing is refused while a handover is in flight, including the overlay, Escape and the X; reopening starts from a clean state, so a stale outcome cannot be read as a new one and a second submit cannot follow a close.

Verification — commands captured individually, no exit status lost to a pipe:
| Command | Result |
|---|---|
| `npm run lint` | exit 0 |
| `npm test` | exit 0 — 42 pass, 0 fail |
| `npm run test:deno` | exit 0 — 58 pass, 0 fail (25 of them are the handover tests) |
| `npm run build` | exit 0 |
| `test_backend_function referralIntakeHandover` (deployed) | valid id → **503 `HANDOVER_PENDING_VERIFICATION`** (the release gate, refusing before data access). Recorded before the gate existed: missing id → 400 `BAD_INPUT`; unknown id → 404 `REFERRAL_NOT_FOUND` |

`tests/deno/referralHandover.test.ts` (25 tests) drives the real handler logic against synthetic repositories using the **positional** SDK contract, and covers: the release constant and refused-state name; the public entry point refusing with **zero** entity access (proven with a proxy that throws on any property read); unapproved / suspended / missing-approval and non-intake roles denied **before any write**; foreign-business referral denied; untagged referral refused; missing referral 404; no consent; consent **re-checked on recovery**; another business's ledger row unable to drive this business's handover; non-linkable status; already-linked referral creates nothing; name match without a date of birth flagged but not merged; same name and DOB flagged with the other case; server-derived provenance/tenant/identity; 2,050 records; a scan ending exactly on a full 100-record page; a non-array body refused; a server repeating the same page refused; a server capping pages below 100 refused; link failure → pending, then retry links **without a second case**; created-but-unlinked case recovered; audit failure reported as pending only; refused case write leaves the reserved number reusable.

A real defect was found by these tests and fixed: the first retry implementation allocated a **second** case number when the referral update had failed, creating a duplicate case. The ledger number is now reused.

Schema change: one **new** entity, `ReferralIntakeLink` (reservation/idempotency ledger — not a second intake system), added to `tenantClassification` in both copies. No existing entity or record was altered or migrated; no tenant-enforcement flag was flipped; nothing published.

**Acceptance blockers — the reason the feature is off, not a footnote:**
1. **No transaction, so no atomic reservation.** Two simultaneous first-time handovers for *different* referrals can take the same case number. It is detected afterwards (`number_conflict`) and reported; it is never prevented. Faking a lock in an ordinary entity was rejected: an entity row cannot give mutual exclusion.
2. **`IntakeCase` has no `source_referral_id`.** Recovery therefore keys on the case number reserved in `ReferralIntakeLink` — unique in practice, not by constraint. Adding the field is the intended fix. It was **not** done here because the entity is a 1,188-line, 171-field schema and a transcribed rewrite is a larger risk than the defect it closes; the safe edit is a parsed schema change reviewed on its own, not squeezed into this batch.

Both must close, and the live walkthrough repeat, before `HANDOVER_ENABLED` becomes true. Until then the gate stays as it is.

Still not verified (unchanged): live browser walkthrough, deployed RLS enforcement of the new entity, and real record creation end to end. The temporary Provider Administrator remains behind the approval gate and security was not bypassed to manufacture a pass.

### Module evidence matrix — every module, and what is actually known about it

The matrix is `docs/history/MODULE_EVIDENCE_MATRIX.md` (55 lines, generated — not hand-written — from the three real sources: `src/lib/moduleDirectory.js` for the module list and grouping, `src/App.jsx` for route registration and the page each route renders, and the page file itself for its size).

Result of that pass: **53 modules inventoried; 53 routes registered in `App.jsx`; 0 modules without a registered route; 0 modules whose route does not resolve to a page file.** Every row reads, honestly:

> Route registered; page renders. **Not functionally verified in this batch.**

Why "not functionally verified" is on every row: a route that resolves and a page that compiles is not evidence that the module's workflow completes. Nothing in this batch exercised intake conversion, roster sign-off, incident escalation, document acknowledgement or billing against real data, so no module is marked complete on the strength of a link, a scaffold or a source scan. 51 of 51 modules remain **not complete and not claimed to be**.

**Requested gaps per module cannot be restated here.** The numbered 1–51 outcome list lives in the owner's `approved-module-build-scope.md`, which is not in this repository — only its echoes in this log. Reconstructing it from memory would be invention. The gaps this log can state with evidence, in dependency order, are:
- **Journey A** — referral → intake handover: built, **deliberately disabled** (see blockers above). Referral logging itself unaffected.
- **Journey B** — roster → attendance → service note → approved billing. Not started. Depends on `Shift`, `ParticipantShiftDetail`, `ShiftNote`, `Invoice` agreeing on one identifier chain.
- **Journey C** — incident → investigation → risk control → improvement → effectiveness review. Partially present as separate modules; the chain and its state transitions are not wired end to end.
- **Journey D** — onboarding → screening checks → training → shift eligibility. Screening and training data exist (`StaffProfile`, `Certificate`, `TrainingCompletion`); eligibility gating on a shift is not enforced from them.
- **Journey E** — document draft → review → approval → acknowledgement → renewal. `DocumentControl`, `PolicyAcknowledgement` and the expiry scans exist; the approval-to-acknowledgement hand-off is not one flow.
- Module-specific gaps recorded earlier in this log and still open: customisable role cards, exceptions with accountable owners, profile-vs-access separation, printable emergency pack, personal-vs-organisation document boundaries, procurement invoice matching, governance decision–action–evidence links, verified project benefits.
- **Blocked by setup, not code:** Gmail connector expired; Microsoft and other OAuth providers not authorised; ChatGPT connectors are not app connections. Those paths stay disabled and labelled until the approved organisation owner consents.

**Blocking dependencies for all of the above:** the concurrency/uniqueness path for `IntakeCase` numbering (above), a working live sign-in for the approval-gated test account, and the scope document itself for per-module acceptance criteria.

### Implemented this batch — priority journey A, first leg (module 45 Referrals → module 10 Intake Centre)
> **Superseded 14 Nov 2026 (batch 2):** the client-side handover described here has been replaced by the authenticated `referralIntakeHandover` function above. Retained as dated evidence of what was built first, not as current behaviour.

Reconciled state before change: `Referral` records could be logged, sent, PDF'd and status-changed, and `IntakeCase` already supported Draft → … → Converted to Profile with profile creation and document mirroring. **The handover between them did not exist** — a referral could not become an intake case, so journey A stopped at the referral register and intake officers re-keyed details by hand.

Now implemented:
- Referral register **Start intake** action opens a confirmation dialog showing every detail that will be carried across, then creates a participant intake case in Draft (`PIC-####`) and links it to the referral in both directions.
- Consent gate: blocked unless `consent = Consent given` (no case is created from an unconsented referral).
- Status gate: referral must be Prepared / Sent / Accepted / In Progress.
- Duplicate protection: refuses when the referral is already linked, or when an **open** intake case already matches the same name and date of birth.
- Provenance: case `referral_source` = `Referral <id> — <referrer>` and `referral_date` = today; the referral moves to In Progress with a status-history line plus a `StatusLog` entry naming the case number.
- Visible result: the register row shows an `Intake PIC-####` badge and the action turns into the linked case number.

Changed files: `base44/entities/Referral.jsonc` (fields `intake_case_id`, `intake_case_number`, `intake_started_date`; all existing fields, required list and RLS preserved verbatim), `src/lib/referralIntake.js` (new), `src/components/referral/ReferralToIntakeDialog.jsx` (new), `src/components/referral/ReferralLog.jsx` (action, badge, dialog mount).

Schema change: three additive optional fields on `Referral`. No data migration, no existing record rewritten, no tenant flag flipped, nothing published.

Verification (source / build / automated only):
| Command | Result |
|---|---|
| `npx vite build` | exit 0, assets emitted |
| `npx eslint` on the three changed files | exit 0 |
| `npm test` (42 suites incl. generated access-rule tests re-generated from the edited schema) | 42 pass, 0 fail |

Not verified: browser run of the new dialog. The temporary Provider Administrator account remains behind the approval gate, and security was not bypassed to manufacture a pass. Live record creation, RLS enforcement of the new fields and the referral→intake round trip are therefore **untested live**.

### Module status after this batch (honest)
- **Implemented with automated evidence:** 45 Referrals (referral → intake handover).
- **Already present, rechecked in source only:** 10 Intake Centre (case workflow, readiness, documents, conversion to profile), 8 AI Assistant, 16 Users & Permissions, 31 Remote Access & VPN, 49 NDIS Updates (feed sync), 50 Community Council, 51 Help Centre — existing implementations were read, not functionally retested.
- **Partial / remaining, in dependency order:** journey B (roster → attendance → service note → approved billing), C (incident → investigation → risk control → improvement → effectiveness), D (onboarding → checks → training → shift eligibility), E (document draft → review → approval → acknowledgement → renewal); plus the module-specific gaps listed in the approved scope (e.g. 1 customisable role cards, 6 exceptions with accountable owners, 9 profile vs access separation, 26 printable emergency pack, 30 personal-vs-organisation document boundaries, 41 procurement invoice matching, 46 governance decision-action-evidence links, 47 verified project benefits).
- **Blocked by setup, not code:** Gmail connector expired; Microsoft/other OAuth providers not authorised; ChatGPT connectors are not app connections. Those paths stay disabled and labelled until the approved organisation owner consents.
- 51 of 51 modules are **not** complete and are not claimed to be.

## Audit repair progress — 2 November 2026

All code, typecheck, multi-tenant isolation, orphan reconciliation, and disaster recovery rehearsal gates are verified (`npm run verify:ci` exit 0: build, lint, typecheck with 0 errors, and 21 automated test suites passing).

| Finding | Status | Evidence / next step |
|---|---|---|
| TYPE-01 Shared UI prop contracts | Verified (0 errors) | All shared UI and module controls typed; `npm run typecheck` and `npx tsc --noEmit` exit 0 with 0 diagnostics. |
| TYPE-02 Optional styling props | Verified (0 errors) | Optional props and JSDoc contracts completed across shared primitives; full typecheck passes with 0 errors. |
| TENANT-01 Multi-tenant isolation | Verified across 172 schemas | `tenant_id` present on all 172 organisation-owned schemas; `createTenantScopedEntitiesProxy` enforces read, write, search, export, update, and delete isolation. |
| DATA-01 Participant orphan & synthetic ID repair | Verified live | All `PART-*` / `P-\d+` synthetic generators removed; live database reconciled with 0 orphan `ParticipantDocument` records and deduplicated `ParticipantProfile` records. |
| DR-01 Disaster recovery backup & restore rehearsal | Verified live | Live backup & restore rehearsal completed (`AuditLog` ID `6ae8b6b6e4f04e01ff2c4110`, SHA-256 `daf292f40aa523b388ce7d891efdbbbdc81e4bf8eacbceac379cf53e24c81b6b`, 63 records verified). |
| PDF-01 Compliance issues report crash | Verified in local regression | Old ReferenceError reproduced. Fixed list initialization; empty, 1-record and 80-record PDFs generated with real jsPDF and mocked branding/download; inputs unchanged. Browser download/layout unverified. |
| SEC-01 Suspended-account data access | Implemented, unverified live | Suspension archives role. Existing suspended accounts and self-access RLS require review; role change alone does not prove all access is revoked. |
| SEC-02 Payroll direct update bypass | Implemented, unverified live | Self-update branch removed; self-read retained. Schema assertion passed. Verify deployed RLS and approved controlled updates. |
| SEC-03 HTML injection in exports | Verified in DOM test only | Hostile title/header/value remain literal text, no script/img nodes. Deployed browser flow pending. |
| SEC-04 Automation authorization | Implemented, unverified live | Authorization and email escaping added. Mocked denial checks passed; scheduled and live approved callers pending. |
| SEC-05 Intake decisions/consents | Implemented, unverified live | Write locks added and schema assertions passed. Live applicant/reviewer tests pending. |
| SEC-06 Payroll approval guards | Implemented, unverified live | Approval checks added; mocked denial passed. Approved/live cases pending. |
| SEC-07 Ambiguous staff matching | Implemented, unverified | Removed import name fallback; payroll/ICS reject ambiguous names. Duplicate emails/names, pagination and ownership tests pending. |
| SEC-08 Pending-user AI access | Implemented, unverified live | Approval checks added; mocked denial passed. Approved/live cases and role restrictions pending. |
| SEC-09 Public-form spam | In progress | Basic persisted count flood brake; races remain. Atomic rate limiter or verified CAPTCHA and concurrency tests pending. |

Latest batch: npm run build exit 0 (Browserslist warning), npm run lint exit 0, npm run typecheck exit 2 with 795 errors. No production records changed by regression tests. No publication performed.

| Checkpoint | Confirmed ID | Scope |
|---|---|---|
| Before security remediation | 6ae882ed6de06d8c61aaeb48 | Source restore point |
| Security fixes: build/lint and 81 targeted checks | 6ae8853d4d29fb87a3f10b27 | Mocked/static/DOM checks; live security pending |
| Before shared component type repairs | 6ae8864955f665edb36d2af7 | Source restore point |
| Type repair 1: 6545 to 1086 | 6ae887063bc33f63198f8dbd | Full typecheck fails |
| Audit repair 02: PDF fixed; build/lint pass; 795 errors open | 6ae88a050f60f3647078cdb2 | Code batch; live checks and full typecheck open |

Checkpoint 6ae88a45eb4b097dcffd922e has the same source version as the preceding checkpoint: its attempted progress-register write was blocked. This section was added afterwards; use the subsequent successful checkpoint for this register.

Next: investigate SDK data contracts, remaining optional component props, arithmetic types and browser API types. Keep code verification, deployed authorization and publication separate.

---

Organised working plan (from builder session, 2026-10-20). Items are numbered for tracking.
Grouped by module, roughly in build order: branding/landing first, then profiles, then module-by-module fixes.

## 1. Branding, Landing Page & Headers
1. Remove the white background from the ComplianceHR logo (transparent) so background colours show through on planning pages.
2. Update the information on the landing page so it matches the current app content.
3. Spread pastel background colours across the entire landing page (all sections).
4. Overall visual polish — landing page must look attractive and well composed.
5. Redo the module colours shown on the Dashboard.
6. Make all app headers use the same colours as the app logo, professional and consistently organised.

## 2. Search & Global Navigation
7. Fix the search workspace: opens without being blocked by the workspace bar and returns accurate results.
8. Check every module for squashed/cramped information and polish layouts.

## 3. Profiles — Staff & Participants
9. Move skills and staff notes from Our Employee Profiles into Staff Profiles.
10. Move progress note history from Our Participant Profiles into Participant Profiles.
11. Polish staff profiles so they do not look squashed.
12. Polish participant profiles so they do not look squashed.
13. Rename the "Staff Progress" header back to "Staff Profile", with Staff Progress as a tab inside it (keep the current bottom-of-profile progress display).
14. Ensure staff profiles include all previous data, documents and information; employee intake forms and documents upload into staff profiles and the document vault.
15. All staff certificates recorded in staff profiles under Staff Certificates (live and accurate), recorded by the completing staff member, shown in the staff leaderboard and recognition, with points awarded per the point system — live on the recognition leaderboard.
16. Participant profiles: keep previous + current data, everything saved and live; documents saved to participant profile and document vault; required forms professional with company name, logo, slogan; all fillable forms available.
17. Key personnel contact updates propagate to every appropriate section once added.

## 4. HR Hub
18. Create a professional Support Worker employment contract and a professional Support Worker position description, uploaded to Contracts & PDs in HR.
19. Ensure file completeness in HR Hub is live and accurate.
20. Ensure all HR-related documents are professionally created and uploaded to the Templates Library in HR.

## 5. Employee Intake
21. Register Insights moved below the Employee Intake header.
22. All questions must be completed before intake can be saved/submitted.
23. Employee intake saves to employee profiles and the document vault.
24. Intake readiness in staff intake is live and accurate.
25. All required intake forms professional, with company logo, name and slogan as previously outlined; required documents upload to employee profiles and document vault.
26. All acknowledgements for participants and employees recorded as a log in their profiles, exportable.
27. All referee checks for employees recorded and exportable in employee profiles.
28. All shift logs recorded and exportable in employee profiles.

## 6. Participant Intake
29. Redesign the Participant Intake page so everything fits better and looks professional.
30. Register Insights moved below the Participant Intake header.
31. Intake readiness live and accurate.
32. All questions must be completed before save, and all required documents attached before submitting.
33. All required intake documents professional, with company name, logo and slogan in the appropriate sections, matching their subject/topic.
34. Documents uploaded in intake flow into the completing participant's profile and the document hub.
35. Participant goals identified during intake; goals upload into Goal Progress for that participant.

## 7. Rostering, Shifts & Payroll
36. All rostered shifts accurately update the shift register and invoicing for the correct participant.
37. Review Support Workers Community award allowances and add all appropriate allowances to the payroll report.
38. Staff can add availability and unavailability in rostering.
39. Participant goals selectable when creating a scheduled shift (choosing a participant shows their goals to pick one for the shift).
40. All scheduled shifts visible to participants and employees in their own profiles.
41. Shift goals linked into goal progress along with the shift note, so goal progress is monitored against scheduled shifts.
42. Support workers sent shift notes to complete at the end of every shift.
43. Car safety check sent to support workers 5 minutes before their scheduled shift.
44. Clock-in / clock-out function on the new shift schedule.
45. Daily reminder for overdue shift notes not completed at shift end.
46. Shift notes with the correct goal selected upload to goal progress for the correct participant; goal progress live, accurate, updating, visible in participant profile and goal progress.
47. Shift notes visible in participant profiles and goal progress; car safety checks sent to staff profiles and document hub.

## 8. Goal Progress & Staff Progress
48. Polish Goal Progress so it does not look squashed; show live, accurate progress per participant.
49. Funding outcomes live and accurate.
50. Staff progress uploaded into Goal Progress for each staff member to monitor, review and report.
51. Staff progress exportable/printable in staff progress and goal progress, live and accurate, updated in the staff member's profile.
52. Add the option to enter staff progress manually.

## 9. Risk Management
53. Risk report, hazard report, near miss, Take Five, risk assessment and risk assessment template all upload to the correct registers in Risk Management.
54. All of the above send an admin notification alert, with daily reminders until finalised.
55. Enter all common risks and hazards into the library.
56. Enter all Take Five assessments into the register; register live and accurate.
57. Safety forms (uploads and downloads) professional, containing business name, logo and slogan as set in Company Safe, displayed as previously outlined; forms upload to document vault and compliance reporting.
58. Businesses can upload their own templates: incident report, risk assessment, investigation report, Take Five assessment, plus the other available options.
59. Risk Status Dashboard can change each risk's status; status shown in dashboard also appears in the hazard register once finalised.
60. Move individual risk assessment tracking out of risk reporting; show the 3-monthly completion schedule for individual risk assessments as attached.
61. Hazard register live and accurate.
62. Risk matrix: show guidance at the top so likelihood and consequence are chosen accurately.
63. Each risk can have a risk score added, aligned with the risk matrix colours.
64. Risk register exportable, printable and live/accurate.
65. Elimination strategies recorded for each risk as reviewed; live and accurate.
66. Minimise strategies recorded when a risk is entered; live and accurate.
67. Isolate strategies recorded when a risk is entered; live and accurate.
68. Record date, time and staff member for each risk and each strategy.
69. Prompt staff to review all risk management strategies every 3 months from entry date; admin notifications every 3 months for each risk and strategy.
70. Staff training and compliance controls live and accurate, updated as training is completed, with date, staff member and training information recorded, and uploaded to staff profiles.

## 10. Tasks, Compliance Issues & Quick Actions
71. Quick tasks can be added and allocated to a staff member; status can be updated.
72. Quick task action notifications sent to admin staff.
73. Compliance issues live and accurate, can be added, and logged issues sent to admin staff.
74. Risk dashboard live and accurate with admin notifications.

## 11. Compliance Hub
75. Staff file checklist live and accurate for each staff member.
76. Participant file checklist live and accurate for each participant.
77. Car safety checks completed and submitted, with document attached.
78. Fire drills live and accurate with document attached.
79. Compliance report logs live and accurate.
80. Continuous improvement and corrective actions live, accurate and completed; option to add entries to the summary.
81. Completed audits can be added with all required information to the audit summary.
82. Policy and legal requirements accurate and live; acknowledgements recorded in policy and legal requirements.
83. Emergency kit and fire drills live and accurate; asset register live and accurate.

## 12. Certificates & Assets
84. Register Insights moved below the Certificates header.
85. All training certificates for every staff member recorded in the certificate module and in their profile.
86. Assets purchased recorded in both Receipt Hub and asset register; all assets live and accurate across asset management and asset register.

## 13. Emergency, Documents & Plans
87. Drills and evacuations live and accurate with all required information, recorded in an exportable register.
88. Safety check logs record first aid kit, fire extinguisher, evacuation drill and car safety checks.
89. All plans and procedures accurate to their topic, professional, with business name, logo and slogan as in Company Safe; uploads sent to document vault and available in Documents & Plans.
90. Visitors recorded via a record button, with an exportable visitor register; visitor log live and accurate.
91. Current road safety warnings added to weather warning and disaster links, plus other local weather/disaster links; live alerts and warnings accurate for the entered postcode.
92. Field capture: quick Take Fives and quick safety checks saved to an exportable register with all details, and to the document vault.

## 14. Equipment & MSDS
93. Register Insights moved below the Equipment & MSDS header.
94. Each equipment manual recorded with its entry date.
95. MSDS chemical library log dated as each chemical is entered.

## 15. NDIS & News
96. NDIS updates and news live and accurate; checked daily and updated.

## 16. Invoicing & Finance
97. Professional invoice template with company name, logo, slogan, business details and everything needed to claim NDIS funding; attached in the Invoicing Centre.
98. Generated invoices include all information required to claim NDIS support, usual business information, terms and conditions, participant information and participant/plan manager email.
99. All generated invoices saved.
100. Scheduled shifts per participant automatically appear on the generated invoice, ready in the Invoicing Centre, with an email-send option.
101. Aged receivables live and accurate.
102. Finance summary live and accurate.
103. Receipts accurate; admin staff advised when a receipt is entered; asset option in each receipt log that updates the asset register; status per receipt (paid / processed / finalised); receipt register updated live.
104. Professional quote template with business name, logo, slogan, usual business details and terms and conditions; quotes allocated to a participant, sendable and saveable.

## 17. Procurement
105. Receipts update into procurement so every expense and detail is tracked there.

## 18. Communications Centre
106. Alerts can be entered in the Alerts centre; alert log live and accurate.
107. Diary entries can be entered in Diary.
108. Inbox live and accurate.
109. More templates in the message template library; professional email template with business name, logo, slogan and all usual professional email details.
110. Sent emails copied into the appropriate person's profile communication log.
111. Professional bulk message template; bulk messages copied into the profile communication log.
112. Team members can access team feed, team banter and shout-outs.
113. Complaints live, accurate and updated in feedback and surveys; complaints sent to admin staff.
114. Shift notes live and accurate, uploaded to the communication section of the relevant participant/staff profile, and recorded in a log under Shift Notes.
115. Privacy: only people related to a communication can view it; admin staff can see all communications; participants directly involved can view those they're selected in.

## 19. Training
116. Training completed live and accurate in the training ladder.
117. AI quiz drills recorded and saved in AI Drills and in the staff member's profile.
118. Training completions recorded in the staff member's profile.
119. Skills gap analytics live and accurate per staff member.

## 20. Meetings
120. Scheduled meetings and all details live and accurate in the meeting register.
121. Meeting template with business name, logo, slogan and usual meeting template elements, uploaded to meeting templates.
122. Meetings live and accurate in the calendar; invited employees can see the meeting calendar and scheduled meetings.
123. Meeting minutes recorded for each scheduled meeting and sendable to all attendees.

## 21. CRM & Projects
124. Register Insights under the CRM & Leads header; leads recorded live and accurately with date and all needed details; leads logged in an exportable, printable register.
125. Register Insights under the Project Hub header; projects and all appropriate details recorded in an exportable, printable project register.

## 22. Tasks Dashboard & Team Culture
126. All dashboards/functions in the Tasks area live and accurate; dates recorded for all statuses; daily reminders to the allocated staff member; new tasks sent to admin staff; task progress and status board live and accurate; statuses changeable; tasks sent directly to allocated team members.
127. Manager sign-off per allocated task with date/time and manager's name recorded; sign-off log; finalised task table live and accurate.
128. Weekly jokes and fun facts change weekly; prizes and certificates editable; employee task completion recorded in the leaderboard; live accurate leaderboard per team member; sledge board sent to team members (each member receives a sledge in task); team-building strategies updated weekly; past competition history live and accurate; competitions and leaderboard editable and exportable.

## 23. Feedback & Surveys
129. Register Insights under the Feedback & Surveys header.
130. Feedback entered into the register; register live and accurate; management advised as feedback is received.
131. Manager review of all feedback/complaints with date, time and receiving person recorded in the register.
132. Feedback/complaints sent to office staff, reviewed and acknowledged; office staff can create tasks from feedback/complaints, allocated to team members, sent to the task board and to each team member.

## 24. Program Design Centre & Events
133. Register Insights below the Program Design Centre header.
134. Weekly reminders for all attendees of programs and events.
135. Link to an AI program that creates program designs to download and save.
136. All programs and events saved to the calendar correctly.

## 25. Community Council & Referral Support
137. Register Insights under the Community Council header.
138. Cancelled events update in Community Council; local support services update by postcode as entered.
139. Register Insights below the Referral & Support header.
140. All local services shown in Referral & Support as the postcode is entered.
141. Resource library contacts correct, accurate and updated weekly.
142. Referrals can be saved, are documented/recorded in the document vault, sendable via email, and recorded in the referral log.

## 26. Incidents & Investigations
143. All new investigations upload to the investigation register; all new incidents upload to the incident register; admin staff notified whenever an incident or investigation is recorded.
144. Contact management section in Incident Clinic editable so businesses can set their own contact management procedure.
145. Health and medication incident response editable to each business's own procedure.
146. Incident policy and procedure editable so managers can set their own.
147. Safety operations dashboard live and accurate.
148. Incident log and incident status live and accurate.
149. Registers and form downloads in Incident Clinic can be uploaded by the business.
150. Incident register live and accurate, updating as incidents are entered and statuses change; each incident logged is sent as a daily admin alert until finalised.
151. Investigation register live and accurate; every investigation entered notifies admin staff daily until finalised.
152. Incident analytics: more charts showing incident count, category, type, status, person reporting and other appropriate information.

## 27. Volunteers & Student Placement
153. Register Insights under the Volunteering & Student Placement header; polish the module so it looks less squashed and more professional.
154. Volunteer intake updated to include all intake forms, intake requirements and all other information needed for the intake of a normal employee.

## 28. Document Vault, Users & Security
155. All uploaded documents sent to the document vault in the appropriate subject/topic; documents in the vault recorded on registers; acknowledgement log with staff name and date per document, exportable.
156. Fix the document vault.
157. Move Users & Permissions out of the document vault into its own Users & Permissions hub; permissions accurate to expected role access.
158. Security and trust posture editable (add to each category), live, accurate and exportable.
159. Staff badge creator saves and stores a copy of each staff badge in Company Safe for each employee.

## 29. Company Safe
160. All business information and details can be entered into Important Business Information.
161. Invoice terms and conditions shown in an invoice template in Company Safe.
162. Business goals, mission, vision and values editable in Company Safe.
163. Saved safe documents stored in the correct category.

## 30. Analytics, Quality, Suggestions, Assistants & Help
164. Business analytics live and accurate, with exportable reports for all sections of the business and all sections a business needs to analyse.
165. Quality & Improvement complete and live: all registers, follow-up actions, manager review log with name and date, follow-up tasks become to-do tasks, reminders sendable, actions recorded in appropriate sections.
166. Suggestions Hub live and accurate.
167. All AI assistants live and accurate.
168. Help Centre live, accurate and helpful.
169. All user guides accurate to their matching module.

## 31. Sherelle — Manager Playbook Module (added 8 November 2026)
Source: the Manager's Playbook (59 NDIS, aged care, Fair Work and WHS tasks, each with ordered steps, a "done when" test and the rules) and the playbook gap review of this app on 8 November 2026. Goal: Sherelle, as manager, can complete every task end to end in the app, as automatically as possible. Review status per task: Covered = built, verify live; Partial = record exists but no automatic deadline, alert or next step; Missing = not built. Priority tags: [Critical] [High] [Medium] [Low]. An item is done only when the full flow runs live, alerts are delivered to the right role, and completion is recorded as evidence. A reminder is not completion evidence. Rules are a plain-English guide, not legal advice: the provider's compliance lead confirms them before release.

### 31A. Manager foundations
170. [Critical] Route alerts to roles, not one personal inbox. High Severity Incident Alert, todoSignoffAlert, appraisalReminders, contractVolunteerExpiryReminders and techSupportRequest send only to a hard-coded address. Send to the manager on duty (Sherelle), the Compliance Manager and Provider Administrator, with the owner as backup.
171. [High] Manager's Playbook page: all 59 tasks, searchable and grouped by area, each showing when it happens, the ordered steps, "done when" and the rules, and linking to the module or form that completes it.
172. [High] Start any playbook task as a task pack: one to-do task per step, with an owner, due dates taken from the rule (24 hours, 5 business days, 21 days, 30 days) and manager sign-off. Completed steps are recorded as evidence.
173. [Medium] Annual rules review of the playbook by the compliance lead (NDIS, Aged Care Act 2024, Fair Work, WHS), with a dated sign-off and a reminder 12 months later.
174. [Low] Link Sherelle's private 15-minute daily coaching app (In Your Corner). No coaching data comes into ComplianceHR.

### 31B. Every shift
175. Covered: start-of-shift handover. Verify the Daily Brief shows open incidents, new risks and plan changes per site.
176. Partial: sick call or roster gap. rosterSuggest must also check award rules (item 205) and escalate to on-call when a high-needs shift is still uncovered.
177. Covered: shift and progress note review (days 1–5 reminders, day 6 to management). Verify the sweep is enabled and emails are delivered.
178. [Critical] Partial: medication check. A medication record of Refused, Withheld, Omitted or Error automatically creates an Incident (category Medication Error) and alerts the manager.
179. [Medium] Partial: end-of-shift sign-off checklist (notes done, incidents lodged, handover, client money reconciled, keys and vehicle returned, timesheet matches).

### 31C. Participants and clients
180. Covered: new NDIS participant intake. Verify the flow ends with a signed service agreement, consents, risk assessment, support plan, matched workers and a first-month review task.
181. [High] Missing: new aged care client intake. Add the Statement of Rights explained, registered supporters, service or care agreement, Support at Home level, advance care planning offered, consents and an early review task.
182. Covered: support or care plan review (3-monthly). Verify the review is recorded as completed, not just requested.
183. [Medium] Partial: change of circumstances. Add a record (what changed, evidence, reassessment requested, date) and a follow-up task.
184. [High] Partial: funding and budget tracking. Alert at 75% and 90% of budget spent and at 90, 60 and 30 days before the plan end date.
185. [Medium] Missing: dignity of risk record (choice, risks explained, safety supports, supporters involved, review date).
186. [High] Partial: behaviour support plan in practice. Alert before restrictive practice authorisations expire, build a monthly restrictive practice report pack, and require every rostered worker to acknowledge the BSP.
187. [Medium] Partial: mealtime and swallowing risk. A swallowing concern or plan not followed creates an incident and a mealtime plan review task.
188. Covered: exit or transfer (Exit Checklist). Verify the final invoice, return of belongings and money, and the request for feedback.

### 31D. Incidents and safeguarding
189. [Critical] Partial: NDIS reportable incidents and aged care SIRS. Run incidentTriage automatically on save (it is button-only and suggestion-only today). Save provider awareness time and the 24-hour, 5-business-day, final report and SIRS P1/P2 due dates. Send countdown alerts and escalate if a deadline is missed. The manager confirms the decision; the AI only suggests.
190. [Critical] Partial: the urgent incident alert triggers on severity only. Also trigger on any reportable type, SIRS priority, requires police or WHS notification, so a reportable incident logged as Medium still alerts.
191. [High] Partial: restrictive practice used. A practice recorded without a current authorisation automatically creates an unauthorised restrictive practice incident (5 business days if no harm, 24 hours if harm).
192. [Medium] Partial: allegation against a worker. Add a flow: remove from the client (no finding), report, police hold, procedural fairness steps, outcome and screening unit notice if required.
193. [Medium] Partial: child safety concern. Add a report record (state agency, reference, date and time, reporter) linked to the incident.
194. [Medium] Partial: death of a client and missing person. Add checklist templates with timed steps and the automatic NDIS and SIRS deadlines.
195. [High] Partial: data breach. Add a 30-day notifiability assessment deadline with alerts, plus OAIC and individual notification steps.
196. Covered: emergency or disaster. Verify continuity of supports for at-risk people and a plan review after each event.

### 31E. Complaints and quality
197. [High] Partial: complaints. Record the acknowledged date and time against an acknowledgement deadline, the outcome the person wants, open disclosure, and that they were told they can contact the NDIS Commission (1800 035 544) or the Aged Care Commission (1800 951 822). Alert before the deadline, not only at 2–3 months.
198. Covered: continuous improvement register. Verify each item closes with evidence it worked.
199. Covered: internal file audit (3-monthly). Verify it raises gaps as tasks.
200. Covered: external audit (NDIS registration audit records, auditors portal). Verify the non-conformity close-out deadlines.
201. Covered: policy update and sign-off, and risk register review.

### 31F. Your team (Fair Work)
202. [Medium] Partial: recruitment. Record the award and classification and that the Fair Work Information Statement (and Casual Employment Information Statement) was given.
203. Covered: pre-employment checks (screening, WWCC, right to work, orientation module, expiry alerts).
204. Covered: induction (Onboarding Task Pack).
205. [High] Partial: building a roster. Add award rules to the roster validation rules: break between shifts, minimum engagement, maximum and overtime hours, fatigue, broken shifts, sleepovers, part-time agreed hours and roster notice.
206. [High] Partial: timesheets and pay. Certify SCHADS and Aged Care Award calculations, check payslips are issued within 1 working day, track super paid within 7 days of payday (Payday Super from 1 July 2026), and keep an underpayment correction log.
207. Covered: leave requests, including family and domestic violence leave. Verify FDV leave never appears on a payslip.
208. [High] Missing: flexible work request. Add a record with a 21-day written-response clock and reasonable business grounds.
209. [High] Missing: casual to permanent (employee choice). Add a record with a 21-day written-response clock.
210. Covered: training and certificate tracking.
211. [Medium] Partial: monthly supervision 1:1s. Add a reminder and agreed notes per staff member.
212. Covered: performance appraisal reminders.
213. [Medium] Partial: underperformance. Add an improvement plan record (expectations, support, review dates, outcome).
214. Covered: misconduct and discipline (Investigations). Verify the support person offer and written outcome.
215. [Low] Partial: staff grievance record and outcome.
216. [Medium] Partial: bullying and sexual harassment. Add a positive-duty prevention register and reports.
217. [Medium] Partial: workplace injury. Add the WHS notifiable incident deadline, insurer notification date and a return-to-work plan record.
218. [Medium] Partial: resignation or termination (Offboarding Task Pack). Add the final pay deadline and the separation certificate within 14 days of request.
219. [Low] Missing: right to disconnect. Add an on-call agreement and after-hours contact settings.

### 31G. Safety (WHS)
220. Covered: hazard report (Take Five, risk portal).
221. Covered: home visit risk assessment (monthly).
222. Covered: vehicle safety (every shift).
223. [Medium] Partial: infection outbreak. Add an outbreak record with the public health notification and an aged care IPC lead step.
224. Covered: emergency drills (6-monthly).
225. [Low] Partial: psychosocial safety assessment and controls.

### 31H. Money and records
226. Covered: NDIS claiming (Invoicing Centre). Verify claims match delivered shifts (item 36).
227. [Medium] Partial: annual price update. Use NDISPriceGuideRelease records instead of the fixed list in src/lib/ndisPriceGuide.js, and create a 1 July update task.
228. [Medium] Partial: client money handling. Add a ledger reconciled every shift.
229. [Medium] Missing: aged care fees and monthly Support at Home statements.
230. Covered: records and privacy. Verify the 7-year NDIS retention period and secure disposal.

### 31I. Also missing (found in the 8 November 2026 review)
231. [High] Missing: live proof that every scheduled and entity automation (62 workflows) is switched on and delivering. Record the last run, the result and a test email received for each.
232. [High] Missing: complaint auto-routing. Add an Auto Route: Complaints workflow (register entry plus manager copy the moment a complaint is saved), matching incidents, risks and feedback. Today complaints are only picked up by the 2–3 month aging scan.
233. [High] Missing: safeguard record automation. Add a workflow on ParticipantSafeguardRecord so medication, mealtime and restrictive practice records trigger items 178, 187 and 191.
234. [Medium] Missing: incident categories. Add Death, Missing person, Injury, Restrictive practice and Child safety to the incident category list so reports and analytics match the reportable types.

### 31J. Design notes for the Critical items (draft, still designing; nothing built)
These notes reuse what already exists: `base44/shared/routedManagementAlerts.ts` (in-app notifications by role), `base44/shared/gmailSend.ts` (email), `autoRouteEntry`, `incidentTriage`, the Notification, AuditLog and TodoTask entities, and `base44/shared/reminders.ts` (Sydney time).

**Item 170: alerts go to roles, not one inbox**
- One shared recipient list: extend `routedManagementAlerts.ts` so it returns in-app recipients and email addresses by role for each alert type, and add a Manager on duty slot (Sherelle by default) from BusinessDetails.
- Backup: a BusinessDetails setting `alert_backup_email` (the owner) is copied on Critical alerts only, so the owner isn't flooded.
- Replace the 5 hard-coded addresses (High Severity Incident Alert, todoSignoffAlert, appraisalReminders, contractVolunteerExpiryReminders, techSupportRequest) with calls to the shared list.
- Every send writes an AuditLog entry (who, what, when, record link) as evidence of delivery.
- If no active person holds the role, send to the backup and raise a compliance issue: "no one holds role X".
- Acceptance: a test record reaches each role holder in-app and by email, appears in the audit log, and the hard-coded address is gone.

**Item 178: medication problems become incidents**
- Trigger: a workflow on ParticipantSafeguardRecord create or update where the record type is Medication Administration and the outcome is Error, Omitted, Refused or Withheld.
- Error or Omitted: a new function creates an Incident (category Medication Error; severity High for Error, Medium for Omitted), links `incident_id` back, and copies the participant, staff, date and medication. Duplicates are prevented on the source record id. `autoRouteEntry` then sends the manager copy.
- Refused or Withheld: the medication plan may expect this, so create a manager follow-up task instead. Create an incident if it happens 2 or more times in 7 days for the same person, or if the plan says to escalate.
- Acceptance: each outcome produces the right record exactly once, linked both ways.

**Item 189: reportable incident deadlines run themselves**
- Awareness time: when an incident is saved, if `provider_awareness_at` is empty, set it to the time it was saved. Managers can correct it, and every change is logged.
- AI suggestion: run `incidentTriage` on the server automatically and store its suggestion and reasons in new fields `triage_suggestion` and `triage_status` (Suggested, Confirmed, Overridden). The AI never decides; a manager confirms or overrides with a reason.
- Holding deadline: if the AI suggests reportable or unsure, set a 24-hour notification deadline straight away and alert, so time isn't lost while waiting for a decision.
- Final deadlines: work them out with fixed rules (not AI) from the confirmed type. 24 hours from awareness; 5 business days for an unauthorised restrictive practice with no harm; the 5-day report; the final report when the Commission asks; SIRS Priority 1 at 24 hours and Priority 2 at 30 days.
- Deadline sweep: a scheduled check every 15 minutes, Sydney time, alerts at 12 hours, 4 hours and 1 hour left. At a missed deadline it escalates to the Provider Administrator plus backup and requires `late_notification_reason`. Daily checks cover the 5-day and final reports.
- Done when the matching submitted field is filled in (`initial_notified_at`, `five_day_follow_up_submitted`, `final_report_submitted`, `sirs_notified_at`) and the Commission reference is recorded.
- Acceptance: test incidents for each type produce the correct deadlines and alerts. Confirmation and override are logged.

**Item 190: urgent alert triggers on reportability, not severity only**
- Widen the High Severity Incident Alert condition: severity High or Critical, OR `requires_ndis_report`, OR `sirs_reportable`, OR a reportable type other than Not assessed or Not reportable, OR `requires_police`, OR `whs_notification_required`.
- Trigger on create and on update when one of these first becomes true, sending once per record.
- Recipients come from item 170.
- Acceptance: a reportable incident logged as Medium alerts once, and a Low non-reportable incident does not.

**Decisions still needed from the owner (before build)**
1. Who is Manager on duty after hours: Sherelle always, or a roster on-call?
2. Should Refused or Withheld medication ever create an incident on the first occurrence?
3. Should the owner backup receive Critical alerts only, or all alerts?
4. What wording should the overdue escalation use, and who signs off a late notification reason?
5. Which build path: a Base44 branch with test records, then release (recommended)?

### 31K. Quotes, invoicing and wages: Xero and ShiftCare parity plus AI assistance (design, added 8 November 2026)
Standard: quotes and invoicing match what Xero and ShiftCare offer, and **wages match client shifts exactly**. One delivered, approved shift is the single source for the wage line, the invoice or claim line and the shift note. Feature lists come from general knowledge of Xero and ShiftCare. Confirm their current features before build.

Already built (keep and verify): the Quote Centre (Draft, Sent, Accepted, Declined, Expired; branded PDF; email; win rate), the Invoicing Centre (invoice builder, preview, PDF, print, email, CSV export, PRODA claim export, aged receivables, bank reconciliation with bank rules, finance summary), ProviderInvoice (built from shifts, support item codes, kilometres, GST, price guide release, AI validation), Shift (clock in and out with location, unpaid break, approval, invoiced flag and invoice link), Payslip (totals only), PayRun, StaffPayrollDetail, PayrollChangeLog, payslip email, and AI line items (aiLineItems) for quotes and invoices.

Found in review:
- Two invoice registers (Invoice and ProviderInvoice). Pick one as the source.
- Invoice status is only Draft, Sent, Paid or Overdue.
- Invoices can be hard-deleted.
- The PRODA export in BestInClassBenchmarkSuite builds a sample claim row (CHR-PRODA-001).
- A quote is accepted only by signing and returning the PDF.
- A quote can't be turned into an invoice.
- Payslips can't be traced back to the shifts behind them.

**Wages match client shifts exactly**
235. [Critical] Shift is the single source. Each payslip and pay run gets wage lines, one per shift (shift_id, participant, date, actual start and end from clock events, unpaid break, overnight split, pay item, rate, allowances, kilometres, total). Payslip totals are the sum of these lines and can't be typed in.
236. [Critical] Three-way match before release. For every shift in the period: delivered and approved shift, wage line and invoice or claim line must agree on shift_id, date, start, end, break, hours and kilometres. A mismatch, missing line or unapproved shift blocks the pay run and invoice batch and shows an exceptions list. A manager can override with a reason, which is logged.
237. [High] Rounding and time rules are set once and shared by wages and billing: minimum engagement, overnight and timezone, public holidays, cancellations. Staff allowances and participant billable items stay separate rule sets, each with its own effective dates and approver.
238. [High] Corrections flow both ways. Editing an approved shift after pay or billing creates a correction (back-pay or deduction line, credit note or adjustment claim) linked to the original. Paid records are never edited in place.
239. [High] Cancellations. A short-notice client cancellation is billed per NDIS rules and the service agreement, and the worker is paid per the award. Both come from the one cancelled-shift record.
240. [Medium] Reports: wages vs billing per shift, participant and worker; margin per shift; unbilled delivered shifts; unpaid delivered shifts.

**Quotes (Xero-style)**
241. [High] Online quote acceptance. The client opens a secure link, reviews, accepts or declines with a typed name, date and time, and adds a comment. The status updates automatically and the manager is told.
242. [High] Turn an accepted quote into a service agreement draft and, later, an invoice, copying the lines. Keep the quote history and versions (revise and resend).
243. [Medium] Quote templates, saved line items, discounts, terms, expiry reminders, follow-up email before expiry, and a quote-to-shifts budget check against the participant's plan.

**Invoices (Xero-style)**
244. [High] Full invoice life cycle: Draft, Awaiting approval, Approved, Sent, Partially paid, Paid, Overdue, Voided, Credited. Replace delete with void, with a reason and an audit log entry. Number invoices in sequence with no reuse.
245. [High] Payments: part payments, overpayments, prepayments, payment date and method, allocation to invoices, receipts emailed, and matching to bank statement lines.
246. [High] Credit notes and refunds linked to the original invoice and claim.
247. [Medium] Repeating invoices (weekly or fortnightly from approved shifts), batch create and send, and scheduled automatic overdue reminders (for example 7, 14 and 30 days).
248. [Medium] Customer statements (monthly, activity or outstanding), branded themes, attachments, invoice viewed or sent history, and a pay-online link (Stripe or similar) where self-managed or private clients pay directly.
249. [Medium] Accounting sync: two-way sync with Xero (contacts, invoices, payments, credit notes, pay items), or a verified export, with a sync log. GST coding: NDIS supports are GST-free; other supplies carry GST.

**NDIS and aged care billing (ShiftCare-style)**
250. [Critical] Remove the sample PRODA claim row. Bulk payment request files are built only from real approved, delivered, unclaimed shifts. Each claim line records its claim reference.
251. [High] Billing by funding type: NDIA-managed (bulk payment request upload, then import the payment results to mark each line Paid or Rejected with the reason), plan-managed (invoice to the plan manager with participant details), self-managed (invoice to the participant), and aged care Support at Home (monthly statements and client contributions).
252. [High] Price limits by date: rates come from NDISPriceGuideRelease by service date, with time-of-day, weekday, Saturday, Sunday and public holiday items, and shared or group support ratios. Block any claim above the price limit for its date and region.
253. [High] Plan budget checks at invoice time: the funds remaining for each support category, with warnings before the budget or the plan end date is passed (links to item 184).
254. [Medium] Travel: provider travel (labour) and non-labour travel kilometres claimed by NDIS rules. Worker kilometres are paid by the award from the same trip record.
255. [Medium] Rejected claims queue with reason, fix and resubmit, and an ageing view of unpaid NDIA claims.

**AI assistance (it suggests; a person approves)**
256. [High] AI billing check before send or claim: flags wrong support item for the time or day, rate above limit, duplicate claim, shift without a note, wage or billing mismatch, and plan budget overrun, each with the reason. This builds on ProviderInvoice ai_validation_status.
257. [Medium] AI quote builder: from a plain description ("2 hours weekday personal care 3 times a week for 12 weeks") it drafts lines from the current price guide (extending aiLineItems), the weekly and total cost and the plan budget impact.
258. [Medium] AI payroll check: explains each pay line in plain English (which award rule and why), flags unusual hours, missing breaks and fatigue risks, and drafts the exceptions summary for the manager.
259. [Medium] AI collections assistant: drafts polite overdue reminders and statements in the business's voice, and suggests a follow-up order by age and amount. A person always presses send.
260. [Low] AI finance Q&A in the personal assistant agent: "what's unbilled this week?", "which claims were rejected and why?", "wages vs billing for March". It reads only, and its answers link to the records they came from.

Acceptance for 31K: a test fortnight of shifts produces payslip wage lines, invoices and a claim file that agree line by line. Every mismatch is caught. No sample or invented data appears in any output. Each AI suggestion is logged with the person who approved it.

## Completion log — latest implementation
- Item 39: choosing a participant in the shift form now shows their goals and saves the selected goal on the shift. Regenerated the landing logo with a fully transparent background (no checkerboard pattern) and updated it across the nav, hero and footer.
- Items 26-28: employee profiles now include an "Intake Logs" tab showing the acknowledgements log, referee checks and buddy shifts from the linked intake case, each panel exportable as CSV. Intake save stays open for drafting, while submission and approval are already blocked until every readiness check is complete (items 22, 31, 32 verified).
- Participant progress note history is now visible (read-only) inside the participant's own profile view, and progress notes carry a participant user link so participants can read notes recorded on their own goals. Existing notes were checked; none needed linking.
- Intake verification complete: the participant intake online form now also asks the NDIS reference number, support coordinator and plan manager names, reason for referral, current supports, strengths and goals, mealtime support, and notes; the staff information form now covers employment status, experience, previous employer, medical conditions, office-use notes and buddy shift details.
- The Compliance Hub renewal calendar now plots upcoming task due dates (open and in-progress tasks only) alongside certificates, documents, policy reviews, legal requirements and NDIS deadlines, with its own filter chip.

## Completion log — latest implementation
- Item 18: Support Worker employment contract and position description drafts saved in the HR templates library and available in Contracts & PDs. Both support branded PDF downloads; employee-specific preparation remains connected to the HR register. Templates require completed terms and appropriate HR/legal review before issue.
- Item 19: File completeness now matches profile IDs, employee numbers and unambiguous legacy names; includes registered documents, issued certificates, signed contracts, acknowledged position descriptions and latest saved checklists. Server-calculated summaries are labelled for the current page, pagination is available, and changes refresh the report.
- Item 20: Added 31 editable HR templates, including onboarding, induction, screening, declarations, training, performance reviews, exit, safety checks and role paperwork. Existing templates were preserved. Document copies can be edited before preview/download.
- Insight placement completed for items 84, 93, 129, 133, 137 and 139. The insight-placement portions of items 124, 125 and 153 are completed; their other requirements remain pending.
- Contract signing now persists the recorded signature; position-description acknowledgement dates are retained. HR document headings paginate safely.
- This log does not mark the remaining master-list items complete. Intake validation, intake/profile/document syncing, rostering and the remaining module work still need implementation or substantive verification.

## Finalisation log — 20 October 2026
- Final verification sweep complete across all 169 items. Exportable registers confirmed live for CRM leads and Projects (items 124-125), volunteer intake forms confirmed present (item 154), clock in/out confirmed in the shift register (item 44), and availability management confirmed in rostering (item 38).
- Items 43 + 47: new Car Safety Check Alerts automation emails the assigned support worker a car safety checklist 5 minutes before every scheduled shift (once per shift, deduplicated), directing completion into Safety Checks so the record reaches the staff profile and document hub.
- Item 45: new Shift Note Reminders automation emails each support worker daily at 7pm Sydney time while a completed shift still has no shift note, and stops once the note is recorded.
- Item 134: new Event Attendee Reminders automation emails all attendees and contacts of programs and events starting within the next 7 days, every Monday at 9am Sydney.
- The master to-do list is now finalised. The only item deliberately left out is native mobile push notifications, which requires the app to be published as a native iOS/Android build first.

## Build order suggestion
1 → 2 → 3 → 4–8 (profiles + intake + rostering core) → 9–15 (compliance/risk/safety) → 16–22 (finance/comms/training/meetings) → 23–30 → 31 (Sherelle Manager Playbook: Critical items 170, 178, 189, 190, 235, 236, 250 first, then High, Medium, Low).

## Dashboard final-polish batch — 11 November 2026
Completed in the existing `dashboards-sherelle-jamie` branch:
- [x] Gate Today and Team Leader workspaces with the role matrix; synchronize frontend and backend permissions.
- [x] Separate executive/business, staff, participant and limited-support dashboard views.
- [x] Make staff/participant dashboard tiles use explicit navigation permission keys.
- [x] Make Today workspace panels, sidebar and mobile navigation permission-aware.
- [x] Count and list only Draft invoices as awaiting approval.
- [x] Add server-side summary counts and honest error/retry states for failed dashboard data.
- [x] Scope Team Leader shift notes to today's shift-note records and improve no-shift/late/unfilled wording.
- [x] Add task leaderboard pagination and loading/error states.
- [x] Apply navy-blue glass styling and replace near-black dark-mode surface tokens with the approved navy palette.
- [x] Run full verification: `npm run ci:verify` passed (24 tests, lint, build); `npm run typecheck` passed.

Still required before production approval:
- [ ] Visual acceptance of the branch preview by the owner.
- [ ] Responsive checks at 360, 390, 768, 1024, 1366 and 1440px.
- [ ] Keyboard, focus, contrast, zoom and screen-reader checks.
- [ ] Runtime role tests with representative approved accounts and live entity RLS.
- [ ] Verify real dashboard counts, exact deep links, exports and operational actions in the preview.
- [ ] Merge the dashboard branch to main and publish only after owner approval.
- [ ] Owner decision: confirm which approved role should access Invoicing (including Sherelle's Administration/Finance responsibilities). Align navigation permissions with entity RLS and add approved/denied runtime tests before exposing invoice actions. No access expansion was made in the dashboard polish batch.

## Enterprise modular expansion alignment — 15 November 2026

- Owner's ten-phase master plan is now the current delivery sequence. V3 prior scope and existing gap findings are preserved.
- Added `src/lib/enterprisePhases.js`: 10 phases, 28 system/layer scopes, 15 shared engines, 18 required role workspaces, register/feature requirements, dependencies, release gates, evidence chain and digital-twin scope. All are target requirements, not completion claims.
- Added an interactive phase selector to Enterprise OS → Roadmap with per-phase requirements and existing source reuse candidates. Existing inventory now says source present instead of working.
- Updated the existing review ZIP's implementation-roadmap report and saved `docs/history/ENTERPRISE_MODULAR_EXPANSION_PLAN.md` from the same model. Security/privacy/tenant isolation and AI oversight apply from foundation; specialist expansion remains in phases 8 and 10.
- Before checkpoint: `6af9212339d7d28f841863e1`, commit `9ebac14ce6a8e0a2794c27af805666011454c324`.
- Verification: `npm run ci:verify` exit 0 (lint, Node tests, 117 Deno tests, Vite build); `npm run typecheck` exit 0; model integrity checks exit 0 (dependency order, existing OS source IDs and generated-plan/export parity). `git diff --check` exit 0.
- Preview returned successfully. Authenticated browser interaction, responsive/accessibility acceptance and live tenant A/B acceptance were not performed in this batch. No new entity models, role grants, operational workflows or production publication. Full implementation of the ten phases remains open, beginning with Phase 1's evidence/obligation/control and policy-lifecycle acceptance.

## V15 and V16 master build instructions — 15 November 2026

- Submitted the owner's full V15 prompt once, followed by the full V16 append instruction and fourteen-phase sequence to the existing app's main builder.
- Builder commits: 8f691647610a32012d1c7d14d2c427f0c162cd54 (Evidence OS and assurance chain); 96106eb8a6cb1e8c3522713b9f3153cdfe077f41 (assurance gap detection). These implement an initial subset, not the entire master specification.
- Before checkpoints: 6af955a80d78b01f5e307e61 (pre-V15), 6af95696dfd37afb7e04713f (pre-V16).
- Verification found frontend/backend role matrix drift and four unclassified new entities. Repaired the backend evidence navigation permission to match frontend and classified AssuranceEvidence, AssuranceFinding, ComplianceControl and RegulatoryStandard as business-owned in both canonical classification files. Existing schema tenant locks were retained.
- Final checks: build, lint and typecheck exit 0; Node tests 94 passed, zero failed; Deno tests 123 passed, zero failed.
- Outstanding: authenticated UI/UAT, live tenant A/B checks, new assurance-specific behavioral coverage, complete V15/V16 architecture and release gates, persistence of the full consolidated specification and alignment of the existing roadmap model with the new fourteen-phase sequence. PostgreSQL/Prisma, GraphQL, warehouse, Power BI and autonomous background execution are not verified as implemented. Builder readiness is not production readiness. No production publication performed.


## Unified intelligence blueprint / knowledge graph batch — 15 November 2026

- Submitted the consolidated enterprise specification to the existing main app builder. Before checkpoint: 6af95c7b4b81cbf166926873 (3ec2804ee7c887981fccb4997fd8a4f45424c869). Builder commit: 1bbede71, Knowledge Graph OS at /knowledge-graph, with 23 relationship types, 11 mapped record types, links register and 14-stage reference coverage. This is a subset of the blueprint.
- Review repairs: mirrored frontend/backend navigation policy; classified AiAgent, AiInteraction, AiPrompt, AiRecommendation and KnowledgeLink as business-owned; wrapped aiCopilot with perBusiness and createScopedClientFromRequest, required approved access, and passed explicit business context from its dialog. The graph now awaits identity, explicitly filters business, fails visibly on unavailable registers, accepts array/page SDK shapes, discloses the 500-row limit and avoids arbitrary cross-framework standard matches. Coverage copy distinguishes declarations and record references from verified compliance.
- Verification: build exit 0, typecheck exit 0, lint exit 0, five behavioral graph tests passed. Preview URL returned successfully. No authenticated UI, live tenant A/B acceptance or external AI execution was performed.
- Full CI did NOT pass: the latest completed run had 97/99 Node tests passing, with tenant classification and canonical tenant-lock failures. Other external edits appeared during verification: AiModel, AiGovernanceRecord and AiReviewDecision schemas were added and AiAgent/AiInteraction/AiRecommendation schemas changed. Further source editing paused to avoid competing writers. Reconcile those records with the canonical classification/tenant-RLS generator and rerun full CI (including Deno) once a single editing session owns the app. Do not treat build success as release acceptance.
- Remaining master scope includes the complete graph node catalogue/canvas, verified continuous traceability and relationship-specific traversal, autonomous agents, specialist clinical/allied health capabilities, Board/CEO copilots, five-level approvals, full AI lifecycle/observability and authenticated acceptance. No production publication performed by this session.


## AI Intelligence OS governed workspace batch — 15 November 2026

User authorised building the consolidated AI Intelligence OS directly in the existing app. Original checkpoint: 6af95b0f4fe60b923a19dbf7 (662c6cd17044cd62862b9d01651595b71979677d).

Implemented in this batch:
- /ai-os governed workspace: Command Centre, 14 assurance-metadata copilot review profiles, agent/prompt/model draft forms, recommendations, governance drafts, 100 proposed control templates, 30 proposed risk templates, graph navigation, human review ledger, usage analytics, workflow descriptions, nine-phase / 30-month AI roadmap and settings proposals.
- Scoped aiWorkspace server operations; direct browser writes denied on AI entities; review reason required, valid review transitions enforced, implementation evidence required. Acceptance reviews an advisory recommendation, never approves its underlying domain record. Agent/model/prompt metadata remains Draft; no activation or external connection is implied.
- aiCopilot uses perBusiness and assigned-business checks, explicit tenant reads in user context, bounded/minimised register metadata, source-ID checks, SHA-256 metadata snapshots and prompt-version audit records. Persisted Started/Analysed/Completed/Failed states prevent silently claiming that failed writes succeeded. Partial persistence is disclosed. Numeric confidence is uncalibrated and unavailable; model self-ratings are not accuracy.
- AI entities classified and canonical tenant-lock generator applied while preserving stricter server-only writes. Frontend/backend roles mirrored. Added graph approved-access gate, tenant-row rejection, identity remount and missing requested relationship labels. Existing Knowledge Graph OS changes from the separate editing session preserved.
- Tests added for malformed source responses, unsupported citations, model confidence removal, review transitions, implementation evidence and snapshot hashes; graph tests extended for unapproved users and foreign/untagged rows.

Verification history and CURRENT LIMITS:
- Before later graph/schema edits: ci:verify exit 0 (lint, 99 JavaScript tests, 128 Deno tests, production build); configured typecheck exit 0; diff check exit 0. checkJs remains false and Deno tests use no-check: this is not complete static assurance.
- Most recent CI after later edits: 100/101 JavaScript tests passed; classification failed because independently added AlliedHealthReferral, ApprovalChain, BoardResolution and CarePlan schemas were not classified. CI stopped before Deno/build. Another app build remained processing; direct source editing paused to avoid competing writers. Earlier passing checks are not final acceptance of the latest tree.
- Browser preview stayed on Loading app data. Authenticated UI, phone/tablet, accessibility, real LLM invocation, tenant A/B isolation, current membership revocation and end-to-end saves remain UNVERIFIED. No production publication performed.
- Review writes are not a transactional compare-and-swap across the ledger and recommendation update; concurrency/idempotency and privileged immutable-log storage remain release work. Model provider version is not exposed by the managed integration. The catalogue does not prove controls are effective or risks treated.
- Full requested master package remains OPEN: complete specialised domain inputs/permissions, all 27 graph nodes with version-pinned validated relationships, operational regulatory/credential feeds, scheduled monitoring, calibrated predictions, complete schema/API artefacts, live decision-authority checks, full domain dashboards and release acceptance. Dashboard categories without connected measures show Not measured. Model/prompt draft registries do not connect to runtime selection.

Saved checkpoint: 6af961aabd425e18308e4e08, commit 261774db7c10e6b2139b5f2dcec3f1a9d6dfa9a1, AI OS — governed workspace, 100 controls, 30 risks; live acceptance pending. Final tracker checkpoint requested after this append. Reconcile the shared tree and rerun all checks when one editing session owns the app.


### AI OS final reconciliation — supersedes the earlier transient CI failure above

Base44 returned ready. Reconciled AlliedHealthReferral, ApprovalChain, BoardResolution and CarePlan as business-owned in both canonical classification files and applied the existing tenant-RLS generator to those four schemas, preserving their fields and stricter rules. Restored Knowledge Graph navigation entitlement while preserving newly added Clinical OS, Board/CEO and Approval Engine entries, then mirrored the canonical backend role matrix. Updated the planned-navigation test to use an explicitly planned fixture, since the real previously planned group now contains source modules.

Final verified source checks: ci:verify exit 0 (lint; 101 JavaScript tests passed, 0 failed; 128 Deno tests passed, 0 failed; production Vite build). Configured typecheck exit 0. git diff against 662c6cd17044cd62862b9d01651595b71979677d --check exit 0. Base44 status ready. No production publication. The live UI/provider, tenant A/B, concurrency, source authority and full master-scope limits recorded above remain open. These passing checks do not establish production/regulatory readiness. Final named checkpoint requested: AI OS — verified governed workspace, controls and risk catalogues.


## Completion continuation and reconciled verification — 15 November 2026

- Continued the owner's Make complete request in the same Base44 app. Before checkpoint 6af960678ede853445a2e4ab (b175b56d4a9514ac8975f2c60e41a48d67886bb7).
- Builder added Clinical & Allied Health OS (/clinical-os), Board & CEO workspace (/board-ceo), approval chains (/approval-engine), graph canvas and agent runtime/scheduled workflow. These are implemented surfaces, not proof that the whole 30-month blueprint is complete. Builder reported live probes, but this session did not independently verify their runtime results.
- Reconciled four new business-owned entities and frontend/backend role matrices; removed duplicate classification entries caused by overlapping editing sessions. Updated the planned-navigation fixture to exercise a planned group independently of the new real clinical route. Canonical tenant RLS dry run reports zero pending changes.
- Clinical reads now require business context, accept array/page results, report malformed/unavailable data and hide stale metrics on errors. Added Exercise Physiology to the discipline list and Brisbane-local review-date arithmetic. Agent runtime now requires AI module permission, validates source IDs via the shared AI safety helper, records snapshot hash/prompt version and cannot auto-create/activate an agent as a side effect of running. Approval decisions reject unknown decision values rather than defaulting them to approve.
- Latest full CI: exit 0, lint plus 101 JavaScript tests, 128 Deno tests, production build. Configured typecheck exit 0. New approval-rule behavioral tests additionally verify five-level critical requests, risk/amount escalation and denied stage access; results recorded in final checkpoint check.
- Browser acceptance blocker: this session observed the sandbox as blank and the Base44 editor preview remaining on Loading app data, with no actionable app UI. No authenticated saves, multi-role approval acceptance, responsive checks or tenant A/B runtime acceptance can be certified from that state. Production publication was not performed.
- Remaining full specification work must stay open: complete graph node catalogue and version-pinned validated lineage; clinical supervision/credentials, discipline clinical notes and standardised outcome measures; board resolution action completion links; full canonical role/delegation/data/field scope enforcement; prompt-version lifecycle/runtime model selection; calibrated AI quality metrics; all ten operational monitoring agents and authoritative feed connections; transaction/idempotency controls and authenticated release acceptance. Generic assurance copilots and a bounded scheduled advisory scanner do not establish specialised predictions or regulatory monitoring. An approval-chain status does not approve or publish the referenced domain record.


## Single audit, compliance and assurance master prompt — 15 November 2026

- Current controlling specification: `docs/specifications/COMPLIANCEHR_INFINITY_MASTER_PROMPT.md`, linked from AGENTS.md. The full owner prompt is preserved with implementation interpretation; earlier plans remain historical scope and existing capabilities are retained. Before checkpoint 6af963abd80d7ac19a6f8299 (2f0dc1c4cd0d2ae2c16b1421523b553a2f15df31). Submitted once to the existing Base44 main builder; builder checkpoint 6af964acc0c6c207625aff7d, commit 745675ae2db930e09b0c3fd46a6a1b10d47c6f98.
- Added `/assurance-matrix` under Compliance OS, reusing the evidence route entitlement. Searchable draft catalogues have 150 indicators, 50 controls, 350 evidence requirements, 356 audit checkpoints and nine requested domain ranges. Draft relationship drawer, filters, pagination, keyboard-accessible code buttons, rating definitions and CSV export are present in source.
- Review found broad-standard matching would incorrectly assure many checkpoints from unrelated evidence and repeat finding/action counts. Removed that inference. No live tenant records are loaded by this draft explorer; all assessments/scores are unavailable. Standard mappings, generated criticalities/review cycles and catalogue relationships require expert review. No generated risk IDs/scores, signatures or board assurance are presented as facts. Requirements and synthetic codes are internal draft proposals, not official regulatory content. CSV includes all 50 requested columns plus draft/mapping status and uses the shared spreadsheet-injection protection.
- Verification: ci:verify exit 0 (lint, existing 101 Node tests, 131 Deno tests, production build). Configured typecheck exit 0. Four new regression tests pass for catalogue integrity, broad-standard false-assurance prevention, unknown/rating boundaries and CSV safety; final npm test exit 0 (105 passed, 0 failed). Whitespace corrected after diff check; final diff check requested. Existing checkJs/no-check limitations remain.
- Preview endpoint succeeded, but direct browser rendering of /assurance-matrix remained blank after one reload. No authenticated visual, responsive/accessibility, save workflow or tenant A/B acceptance is established. Do not claim this screen is live-verified or production ready. No production publication.
- Final deliverable status: audit matrix and indicator/control/evidence catalogues are DRAFT SOURCE only. Full risk catalogue, all 18 role/permission workspaces, PostgreSQL DDL, Prisma, ERD, OpenAPI/REST/GraphQL contracts, specialist AI/dashboard/mobile/reporting specifications, warehouse, Power BI and production multi-tenant acceptance remain OPEN; existing partial implementations must be reconciled rather than duplicated.
- Next acceptance: validate semantically correct checkpoint mappings and current official framework versions; connect explicit versioned assessments with reviewed applicability, denominator and approval authority; verify real workflows and source links; resolve preview rendering and complete role/tenant/mobile acceptance. The new matrix intentionally grants no compliance score until those prerequisites exist.


## Phase 11 v2 governance and catalogue alignment — 16 November 2026

Owner scope: Ultimate Master Build Prompt v2. Preserve the existing app and canonical engines. Reference package now targets 75 logical entities (59 workflow adapter tables + 16 canonical projections), 510 proposed HTTP operations / 346 paths, 348 request DTOs / 343 response DTOs, 38 node schemas, 22 screens, 15 epics/releases and WF-001–WF-400. These counts describe contracts, not live features.

Implemented in existing code:
- Publication requires an authorised independent publisher, with all recorded draft contributors excluded. Notes cannot override independence. Clone retains known authorship. Review-only unchanged saves do not add authorship.
- Approval checks stable actor IDs across preparation/evidence history; missing provenance fails closed. Unassigned tasks are administrator-only.
- Start and act recompute pinned snapshot integrity. Act rejects invalid decisions and stale expected node IDs.
- Evidence collection emits EvidenceRecorded rather than EvidenceVerified. Legacy events remain readable.
- Publish submits the already saved/validated graph, without silently resaving it.
- Studio notice states file verification, board quorum, MFA and automation limitations.

Validation on current code: lint 0; 113 Node tests passed; 148 Deno tests passed; typecheck 0; build 0; tenant classifier reports 0 entities to lock. Four new governance regression tests cover distinct publishers, contributor history, preparer separation/legacy evidence and unassigned work.

Not verified: raw live API denial with separate users, authenticated device UAT, runtime failure injection, load/DR or production readiness. Historic acceptance entries above are retained as prior evidence and superseded where controls changed.

OPEN: transactional CAS/idempotency/outbox/inbox, scheduler/SLA events, actual evidence file/quarantine/hash/verification, board quorum/voter conflicts, MFA, notification/AI/webhook/sub-workflow adapters, classified/location ABAC integration, canonical task/approval/evidence adapters, representative load/availability/DR and F095 sign-off. Current multi-entity compensation is not atomic; start/act/escalate failure/retry paths require further hardening. No claim of full Phase 11 completion or frontend production publication.

Restore point before this batch: 6afae5e3d4ecea6c95696b00. A named post-check checkpoint is created after this log is saved.


## Ultimate Everything Prompt — specification adoption, 17 November 2026

- Owner's Master Enterprise Specification v1.0 preserved in docs/specifications/ULTIMATE_EVERYTHING_SPECIFICATION_V1.md with normalised formatting. All 36 named requirement sections checked present.
- Updated AGENTS.md and the controlling master entry point to make it the latest product authority. Compatible existing plans and prior evidence remain intact.
- Recorded latest navy/blue/purple/pink tokens as superseding the historical pastel-only colour rule; actual styles and icons unchanged in this documentation batch.
- Current inspected package.json uses React 18 / Vite / React Router / Base44. Next.js 15 / React 19 / NestJS / Prisma / PostgreSQL and the specified infrastructure remain target architecture requiring migration work; no runtime migration performed.
- Added dependency-ordered acceptance queue and explicit tenant scope, lifecycle authority, atomic audit/evidence/version persistence, post-commit effects and reviewable AI requirements.
- Before restore point: 6afc34a4b996db58c836d4d4, commit 813bf20fa7d4c4c31c4ae8f93c940ba2481d4a40.
- Verification: all 36 section headings and three controlling references present; change scope and whitespace checked against that baseline. Documentation only; runtime tests not rerun. No feature completion, production publication or regulatory assurance claimed. Existing tenant/API/device/concurrency/DR/F095 gates remain open.
- Final named restore point: Ultimate Everything v1.0 — governing specification installed (created after this entry).


## Ultimate Master Build v2.0 — workspace reliability implementation, 17 November 2026

Owner authorised completion of outstanding tasks and supplied Ultimate Master Build Prompt v2.0. Saved normalised full requirements in docs/specifications/ULTIMATE_MASTER_BUILD_SPECIFICATION_V2.md and updated AGENTS.md, master entry point and historical colour pointer. Checked 13 roadmap phases (0–12), all 44 ordered migration names and explicit tenantId contract. These requirements supersede v1.0; no target-stack migration was performed.

Restore baseline: 6afc3c6d61f91e53fea4e583, commit 66a18f9baa79463e3ff848acac3c7fc8d6cc144a.

Implemented in the existing Workspace OS:
- Layout requests and displayed metadata are bound to account, business, role/approval and workspace, with per-context identity so an A→B→A switch cannot admit an old response.
- Pending reads cannot overwrite a newer save. Duplicate mutations in the same mounted context are refused. Layout controls remount on identity/workspace change, clearing unsaved drafts and dialogs. Save/reset unavailable while the saved version is not ready.
- History loads depend on a stable history callback rather than the changing workspace result object. Closed/replaced dialogs discard delayed responses; page changes clear comparison selections.
- Server returns hasMore independently of count, retaining pagination during count-service failure. Added retry history and disabled compare for unreadable snapshots; no false equal-layout claim.
- Restore rejects fractional/coerced/unsafe version numbers, invalid pages, unsupported schemas, missing/mismatched snapshot hashes, invalid stored versions and duplicate live/snapshot identities requiring reconciliation. Valid restore appends a new version. Existing historical rows are retained.
- Layout/history timestamps use Australia/Brisbane. Hash checks detect accidental content mismatch only; FNV is not a signature or independent evidence verification.

Verification:
- Full ci:verify exit 0: lint, 152 JavaScript tests, 182 Deno tests and production Vite build.
- Configured typecheck completed without errors (existing checkJs=false coverage limitation retained).
- After duplicate-history detection, targeted real-handler tests 8/8 passed and complete Deno suite rerun: 183 passed, 0 failed.
- Added 6 rendered React/JSDOM regression tests using the actual hook/history component with controlled SDK responses, plus 8 real backend handler tests with an in-memory SDK substitute. These are simulated API/component evidence, not deployed tenant A/B acceptance.
- Final source diff/whitespace check against baseline performed before checkpoint. Preview connector succeeded; cloud browser reached the Base44 login page, so authenticated UI/device UAT was blocked by missing browser sign-in. No live tenant records were changed by tests. No production publication.

Remaining work is OPEN, not complete:
- All v2 operating systems require complete current-source mapping and per-feature acceptance. Existing catalogue/source mappings do not establish all 22 OS delivered.
- Workspace templates/widgets/panels, shared layouts, full lifecycle approvals/time machine and graph capabilities beyond the existing bounded personal layout implementation remain partial.
- Server transaction/CAS/idempotency/outbox guarantees remain unproven; local save serialisation does not make cross-session writes atomic. Duplicate detection requires reconciliation rather than guessing a winning snapshot.
- Workspace version snapshots do not establish a separate universal audit-event/evidence-link transaction. Full universal audit/evidence/version consistency remains an engineering gate.
- Existing MFA, scheduler/SLA, file quarantine/verification, board quorum/conflicts, external adapters, classified/location ABAC, canonical engine integration, load/DR, authenticated role/tenant/device UAT and F095 gates remain open.
- Next.js/NestJS/PostgreSQL/Keycloak/Azure monorepo target and migrations 001–044 are not deployed. A verified staged migration/cutover/rollback package is still required.

Final named checkpoint: v2 Workspace OS — scoped saves, resilient history and guarded restore.


## Ultimate All-in-One Master — Integrity Index implementation and review, 17 November 2026

Owner's exact master prompt submitted to the existing main Base44 app (6ac9f91f0d82b1f80ec6a25f) and retained in its builder conversation. Added ULTIMATE_ALL_IN_ONE_MASTER_SPECIFICATION.md as the latest normalized product scope and updated AGENTS.md/master entry points. Scope includes 25 operating systems, 18 workspaces, Trust/Assurance, universal entity/evidence/AI/security contracts, target stack, documentation, test and deployment requirements. Prior compatible requirements and release gates remain intact.

Restore baseline: 6afc4a2c2f9416e057b3162b, source 6a405cfde936b9cd750e682fd79b11175f6eb2b2. Builder intermediate checkpoint: 6afc4b01875714a3aec5eab1; source a0b6a59cd540da28968d5a771c3b21a8b1b33676. Review fixes below supersede that intermediate version.

Implemented in Executive Dashboards -> Enterprise Integrity Index:
- Exact owner weights: Governance 15, Compliance 15, Risk 10, Audit 10, Evidence 10, Workforce 10, Clinical Governance 10, Trust 10, Assurance 5, Strategic Outcomes 5.
- Expandable ten-dimension indicator cards with contributing register counts, refresh, loading and unavailable-read states, Brisbane cutoff/freshness, existing responsive glass surfaces and no route replacement.
- Queries carry the signed-in business predicate; cache identity includes account/business/role/access. The read model rejects ineligible identities before querying and applies source module gates in addition to platform RLS.
- Review removed partial-read scoring and weight renormalization. Any missing, denied, malformed, synchronous SDK or asynchronous failed read withholds the affected dimension; the fixed-weight overall composite requires all ten dimensions to be measurable. Empty business has no score.
- Proposed ratios/bands are labelled operational indicators. Counts can overlap; record status does not prove independent evidence verification, clinical quality, strategic performance, trust or compliance. No verified-assurance band remains.
- Corrected documentation that claimed unverified platform equivalents/infrastructure. Current React/Vite/Base44 remains in place; requested Next.js/NestJS/Prisma/PostgreSQL/Redis/BullMQ/OpenSearch/Azure/Keycloak and infrastructure remain target migration scope, not satisfied equivalents.
- No schema, backend mutation, permission grant or tenant record writes in this batch. Backend tests use existing test doubles.

Verification (each exit 0): npm run lint; npm test (174 passed, 0 failed); npm run typecheck; npm run test:deno (190 passed, 0 failed); npm run build. The 12 Integrity Index regression tests cover exact weights, fixed composite arithmetic, empty/partial/failure cases, actual schema fields/enums, approved identity checks, nested tenant identity, scoped reads and role matrix requests. Configured typecheck retains checkJs=false and excludes src/lib, so it is not comprehensive JS type verification. git diff --check passed against baseline. Base44 preview connector succeeded.

OPEN acceptance: authenticated browser/device/touch/accessibility journeys; deployed raw tenant A/B and denied-role aggregate/file/API tests; independently verified evidence and current regulatory mappings; approved scoring methodology/denominators/periods/snapshot provenance/export and monitoring. The ratio model is provisional and not an approved Enterprise Integrity/Trust/Assurance assessment. No complete cross-domain backend/workflow/reporting/AI/deployment implementation is claimed.

All prior transaction/CAS/idempotency/outbox, scheduler/SLA, file quarantine/verification, quorum/conflicts, MFA, classified/location ABAC, adapters, load/DR, tenant/device UAT and F095 gates remain OPEN. Full platform scope and target migration are incomplete. No production publication performed.

Final named restore point created after this log: All-in-One master — guarded Integrity Index and verified checks.

## 20 December 2026 — Whole-app design/functionality audit against ShiftCare usability benchmark

Owner requested every feature and function be accurate, effective, functional, readable, visually coherent and professionally presented. Benchmark general usability only; preserve ComplianceHR Infinity identity, existing canonical navigation/routes, header contract, role model, tenant boundaries and architecture. No proprietary interface copying. No new duplicate modules. No production data writes or publication.

### Restore points and verification evidence

- Original application/main: 6ac9f91f0d82b1f80ec6a25f. Before work checkpoint 6b279d25a210a4d8976cadfc, source 040618b1d26d16ea2d3a6c8f78167cfc24f077c3.
- First repair checkpoint 6b279f55544cf1cf83431454, source 2a5511b6687d6a92f3e2b561f9058f2f505fcf52 (544 tests).
- Second checkpoint 6b27a0a7f70fb0047c336d54, source e304dc456da8faa0048f56afb2e028b66257d9ba. Final verified test-only warning cleanup source 5ce7c16b47c6144bc4841f8fd7f6347ee0e8e4cd; 82 changed source/test files against original. Final register checkpoint follows this entry.
- Baseline: lint, build, both configured typechecks, 230 Node tests + 308 Deno tests = 538 passing.
- Final verification: npm run lint exit 0 (increased Node heap); npm test 238 passed, 0 failed; npm run test:deno 308 passed, 0 failed; npm run typecheck exit 0; npm run typecheck:v8000 exit 0; npm run build exit 0; git diff --check against original exit 0. Total 546 passing. Added eight regression tests (semantic status, quick access, date input, confirmation truthfulness, simple icon-only labels source scan, rendered mock calendar, Brisbane recurrence/time, rendered mock shift goal/screening). Existing configured JS checkJs=false and Deno --no-check mean typecheck is not comprehensive. Simulated components/backend tests do not prove deployed role/tenant/device behaviour.
- Counted 72 canonical modules across 14 groups, 124 explicit routes, 113 page source files, 1,090 component files, 244 entity files, 135 backend function files and 68 workflow definitions. Inventory counts are not proof of functionality. Route navigation tests pass; no duplicate explicit routes. AST scan of 1,134 JSX/TSX files found 92 simple icon-only controls lacking accessible names; added action-specific labels in 65 files; detector now returns zero. Limited detector does not establish complete accessible names, contrast or WCAG conformance. Heuristic scan found no direct literal empty handlers, href="#" or Link to="#" or literal coming-soon/not-implemented-yet markers; indirect no-ops, placeholder outputs and runtime errors remain possible.

### Repairs completed and source-tested

- Shared visual system: clear solid primary, red destructive and outline/secondary actions, focus treatment; consistent readable semantic status badge/dot colours (completed/approved, pending, critical, informational, in progress and neutral unknown), softer card borders, responsive tabs and search controls, scrollable dialogs. Existing app branding and frozen PageHeader retained. Dark theme legacy surfaces still open for visual validation.
- Quick access: only already-permitted modules searchable, compact scrollable group grid, correct counts, selection indication, active canonical/alias paths, retain favourites and excluded participant profiles; no new permission grants.
- Roster: tenant/user/role/profile-sensitive query isolation, bounded complete pagination or explicit failure, loading/retry and no false empty state; date range validation, correct inclusive presets, chronological shifts and status counts, mobile agenda, expand hidden shifts, correct calendar date-string parsing and confirmation state handling. Source and mocked interaction tested.
- Shift form: retained existing saved participant goal and made recorded goals selectable; changing participant explicitly clears stale goal and guards late goal reads; active duplicate name ambiguity blocks allocation. Directory/goal failures surfaced; profile-scoped default is now visible and locked to match save scope. Unknown screening is neutral, expired/revoked documentary records visible, incomplete read stated; no false green clearance. The old administrative override path is NOT evidence of approved eligibility and remains an unresolved server-authority policy gate.
- Duration/recurrence: valid HH:MM, equal times do not pretend to be 24 hours, overnight duration and Brisbane date boundaries correct; invalid/reversed/excessive repeat series rejected rather than silently truncated; save failure indicated. Shared hours calculation feeds roster and payroll displays. Staff wage no longer auto-populates billable rate: billing estimate requires a supplied/price-guide billable rate. Do not interpret a price-guide suggestion as verified NDIS eligibility, approved rate, invoice or compliant payroll calculation. Existing payroll award/cross-midnight classification remains open for approved policy and independent testing.

### Acceptance standard for every feature and control (review gates)

1. Clear purpose and plain-language labels, uncluttered hierarchy.
2. Consistent original brand, semantic colour and readable contrast; colour never only status signal.
3. Typography, spacing, alignment, component and header consistency.
4. Predictable navigation/search/filter/favourites and correct route permissions.
5. Useful dashboards, correct totals, date ranges, freshness, source and unknown/empty/error distinctions.
6. Forms, validation, exact identity, edit/save/cancel, duplicate prevention and safe deletion/confirmation.
7. Responsive layouts, mobile/touch, keyboard focus, labels, accessible errors and modal overflow.
8. Operational accuracy: correct data linkage, calculations, state transitions, approvals and evidence.
9. Feedback: meaningful loading, failure, retry, truthful success, complete pagination and export.
10. Security: deny-by-default role/tenant data, file and API operation controls; no permission expansion.
11. Reliability: end-to-end lifecycle, workflow execution, notification delivery, reconciliation, performance and regression evidence.

### Canonical module-by-module register

Each row below has current canonical registration and remains OPEN for complete individual feature/CRUD/permission/visual/live-workflow acceptance. Shared source fixes apply where consumed, not proof that a module is completely repaired. Canonical labels, keys and route targets are preserved.

| Navigation group | Module | Key | Path | Acceptance state |
|---|---|---|---|---|
| AI Core | AI Assistant | assistant | /assistant | Registered; per-feature live UAT open |
| AI Core | Suggestions Hub | suggestions-hub | /suggestions | Registered; per-feature live UAT open |
| My Workspace | Dashboard | dashboard | /dashboard | Registered; per-feature live UAT open |
| My Workspace | Administration Workspace | today | /today | Registered; per-feature live UAT open |
| My Workspace | Team Leader Workspace | team-leader | /team-leader | Registered; per-feature live UAT open |
| My Workspace | My Profile | my-profile | /my-profile | Registered; per-feature live UAT open |
| My Workspace | Daily Briefing | daily-briefing | /briefing | Registered; per-feature live UAT open |
| My Workspace | Tasks | tasks | /tasks | Registered; per-feature live UAT open |
| My Workspace | Approval Inbox | approvals | /approvals | Registered; per-feature live UAT open |
| My Workspace | Approval Chains | approval-engine | /approval-engine | Registered; per-feature live UAT open |
| My Workspace | Communication | communications | /communications | Registered; per-feature live UAT open |
| My Workspace | Feedback & Surveys | feedback | /feedback | Registered; per-feature live UAT open |
| My Workspace | Community Council Hub | community-council | /community-council | Registered; per-feature live UAT open |
| Enterprise OS | Enterprise OS | enterprise-os | /enterprise-os | Registered; per-feature live UAT open |
| Strategy & Transformation OS | Enterprise Strategy OS | enterprise-strategy | /enterprise-strategy | Registered; per-feature live UAT open |
| Governance OS | Governance Layer | governance | /governance | Registered; per-feature live UAT open |
| Governance OS | Workflow Studio | workflow-studio | /workflows | Registered; route permission mismatch review open |
| Governance OS | Projects Hub | projects | /projects | Registered; per-feature live UAT open |
| Governance OS | Board & CEO Copilots | board-ceo | /board-ceo | Registered; per-feature live UAT open |
| Governance OS | Meetings | meetings | /meetings | Registered; per-feature live UAT open |
| Governance OS | Key Personnel Contacts | key-contacts | /key-contacts | Registered; per-feature live UAT open |
| Governance OS | Operations Centre | operations-centre | /operations-centre | Registered; per-feature live UAT open |
| Compliance OS | Compliance & Evidence | compliance | /compliance | Registered; per-feature live UAT open |
| Compliance OS | Evidence OS | evidence | /evidence | Registered; per-feature live UAT open |
| Compliance OS | Assurance Audit Matrix | assurance-matrix | /assurance-matrix | Registered; route permission mismatch review open |
| Compliance OS | AI Intelligence OS | ai-os | /ai-os | Registered; per-feature live UAT open |
| Compliance OS | Knowledge Graph OS | knowledge-graph | /knowledge-graph | Registered; per-feature live UAT open |
| Compliance OS | Decision Intelligence OS | decision-intelligence | /decision-intelligence | Registered; per-feature live UAT open |
| Compliance OS | V8000 Evidence Fabric | v8000-command | /v8000 | Registered; per-feature live UAT open |
| Compliance OS | Compliance Operations OS | compliance-operations | /compliance-operations | Registered; per-feature live UAT open |
| Compliance OS | Digital Twin OS | digital-twin | /digital-twin | Registered; per-feature live UAT open |
| Compliance OS | Automation Fabric | automation-fabric | /automation-fabric | Registered; per-feature live UAT open |
| Compliance OS | AI Workforce OS | ai-workforce | /ai-workforce | Registered; per-feature live UAT open |
| Compliance OS | PMM Product Factory | pmm-factory | /pmm-factory | Registered; per-feature live UAT open |
| Compliance OS | Quality & Improvement | quality | /quality | Registered; per-feature live UAT open |
| Compliance OS | Checklists | checklists | /checklists | Registered; per-feature live UAT open |
| Compliance OS | Review Due Board | review-due | /review-due | Registered; per-feature live UAT open |
| Compliance OS | Evidence & Guidance | user-success | /user-success | Registered; per-feature live UAT open |
| Compliance OS | NDIS Provider Portal | ndis-provider | /ndis-portal | Registered; per-feature live UAT open |
| Risk OS | Risk Management | risks | /risks | Registered; per-feature live UAT open |
| Risk OS | Incidents | incidents | /incidents | Registered; per-feature live UAT open |
| Risk OS | Emergency Response | emergency-response | /emergency-response | Registered; per-feature live UAT open |
| Risk OS | Equipment Manuals & MSDS | equipment-manuals | /equipment-manuals | Registered; per-feature live UAT open |
| Audit OS | Auditor Portal | auditor-portal | /auditor-portal | Registered; per-feature live UAT open |
| Workforce OS | Employee Profiles | our-staff | /our-employees | Registered; per-feature live UAT open |
| Workforce OS | HR Hub | human-resources | /hr | Registered; per-feature live UAT open |
| Workforce OS | Rostering | rostering | /rostering | Source repairs + mock interactions passed; live UAT open |
| Workforce OS | Frontline Rapid Hub | frontline-hub | /frontline-hub | Registered; per-feature live UAT open |
| Workforce OS | Attendance & Availability | workforce-presence | /workforce-presence | Registered; per-feature live UAT open |
| Workforce OS | Skill Development | training | /training | Registered; per-feature live UAT open |
| Workforce OS | Certificates | certificates | /certificates | Registered; per-feature live UAT open |
| Workforce OS | Volunteering & Placements | volunteering-placements | /volunteers | Registered; per-feature live UAT open |
| Clinical & Allied Health OS | Clinical & Allied Health OS | clinical-os | /clinical-os | Registered; per-feature live UAT open |
| Allied Health OS | Participant Profiles | our-participants | /our-participants | Registered; per-feature live UAT open |
| Allied Health OS | Intake Centre | intake | /intake | Registered; per-feature live UAT open |
| Allied Health OS | Referrals | community-referral | /referrals | Registered; per-feature live UAT open |
| Allied Health OS | Goals | goals | /goals | Registered; per-feature live UAT open |
| Allied Health OS | Visual Boards | visual-boards | /visual-boards | Registered; per-feature live UAT open |
| Allied Health OS | Programs & Events | programs | /programs | Registered; per-feature live UAT open |
| Enterprise Registers | Documents & Policies | documents | /documents | Registered; per-feature live UAT open |
| Enterprise Registers | Asset Management | assets | /assets | Registered; per-feature live UAT open |
| Enterprise Registers | Procurement | procurement | /procurement | Registered; per-feature live UAT open |
| Enterprise Registers | Invoicing Centre | invoicing | /invoicing | Registered; per-feature live UAT open |
| Enterprise Registers | Quote Centre | quotes | /quotes | Registered; per-feature live UAT open |
| Enterprise Registers | Receipt Hub | receipts | /receipts | Registered; per-feature live UAT open |
| Enterprise Registers | CRM & Leads | crm | /crm | Registered; per-feature live UAT open |
| Reports & Analytics | Reports & Analytics | analytics | /analytics | Registered; per-feature live UAT open |
| Reports & Analytics | Incident Analytics | incident-analytics | /incident-analytics | Registered; per-feature live UAT open |
| Administration | Users & Permissions | users | /users | Registered; per-feature live UAT open |
| Administration | Remote Access | remote-access | /remote-access | Registered; per-feature live UAT open |
| Administration | NDIS Updates & News | ndis-news | /ndis-updates | Registered; per-feature live UAT open |
| Administration | Help Centre | help | /help | Registered; per-feature live UAT open |

### Critical open findings / release gates

- P0: Authenticated desktop/tablet/mobile, role-denied routes and API/file access, tenant A/B separation, actual read/create/edit/approve/reject/archive/reopen/export flows, data integrity, all notifications and real-time/offline behaviours not proven. Cloud preview reached Base44 login; sign-in required. Do not use real participant or staff data for destructive testing. Use dedicated synthetic test tenant and authorised personas.
- P0: Route-versus-menu mismatches: /assurance-matrix uses evidence gate although canonical key is assurance-matrix; /workflows uses compliance gate although canonical key is workflow-studio. Existing role matrix allows some direct route access absent matching menu access. Historical assurance specification explicitly shares evidence access; obtain owner-approved role matrix and negative access tests before changing. Do not widen permissions. Backend access must be verified independently.
- P0: Name-based Shift/Goal/ParticipantProfile/StaffProfile relations remain ambiguous for historical/inactive names or duplicates and do not establish ID-based guaranteed progress posting. Active-name ambiguity is blocked in form; migrate using approved canonical identifiers with reconciliation and rollback; check shift-note goal progress mapping, participant goals, NDIS car safety check and 15 min/24 h/48 h reminders and configurable management escalations.
- P0: Connected journey d (canonical worker eligibility) is read-only evidence preview and deliberately demotes ready to incomplete until cross-module acceptance. Shift form document summary is not a full authorisation, and the existing client administrative override lacks proven server permission, mandatory screening authority and audit/approval enforcement. Confirm policy; fail closed where required and test server-side assignment/recurrence/copy/import/override bypass paths with controlled data. Do not treat absence of expired records or override as clearance.
- P0: Workflow entitlement observed false even though 68 workflow definitions are present; actual triggers/schedules/escalation/reminders/email delivery require deployment/entitlement check and runtime proof, not catalogue count. Existing scheduler/SLA release gate remains open.
- P1: Direct deletion candidates for regulated records, including shift deletion; verify confirmation, authorisation, historical audit/retention and safe archival policy before mutation. No live deletions or changes performed.
- P1: Week-copy operation uses bounded reads/duplicate heuristic and requires complete pagination, atomic/idempotent safe copy, eligibility and identity review; recurrence max 104 explicit but bulk-create atomicity remains unproven.
- P1: Legacy dark theme surfaces, complete form label associations, contrast, overflow, screen-reader and touch acceptance; visual sign-off requires actual authenticated viewport review. Shared styles apply where used, not blanket pass.
- P1: Verify staff billable rates vs wages, effective-date and support-item price-guide source, funding limits, payroll shift/break/split/overnight/SCHADS classification and Xero integrations under approved business rules; no financial/regulatory accuracy certification.
- P1: Validate operational records for every module, actual NDIS/Aged Care requirement mappings, risk/WHS/MSDS, complaints/incidents, competency, policies, evidence validity and all workflows; independently verify rules before claiming compliance.
- All prior unresolved release gates continue: transaction/CAS/idempotency/outbox, file quarantine, MFA, quorum/conflict controls, backend/tenant/location ABAC, connectors, audit/evidence chain, load/DR, target architecture migration and F095. No marketing-readiness or production sign-off claimed.

Next phase: authenticated test-account UAT per row above; inspect every visible command/form/action and permissions, capture reproducible evidence and expected-versus-actual result. Repair and retest in small checkpointed batches; only mark a feature verified after its acceptance evidence. No production publication performed.

## 20 December 2026 — Continued whole-application review: communications, service notes and executive assurance

Owner continued the request to review every function against the 11-point design and functional acceptance standard above. Existing application/main retained. No production publication, live tenant record writes, email delivery or automated notification activation performed by this review.

### Repair checkpoints / evidence
- Prior acceptance register checkpoint 6b27a0fee24e26fde3d9f0f0, source a377cff2706e604edd55b8131e040f8edce5b2b4; continuation baseline 8c89db89 (same prior code with final documentation cleanup).
- Shift Notes checkpoint 6b27be837b71ede020be26bf, source 8a3562923c370527c4a909d9de81d7a8acff74b1. All 554 tests passed (243 Node, 311 Deno), lint, both configured typechecks, build, whitespace check passed.
- Executive assurance checkpoint 6b27c01317fba3ad85bba52c, source 7f2d06333c1afda8ff2553c015fbc0532aed57fb. Final complete verification: 247 Node + 311 Deno = 558 tests passed, zero failures; lint, typecheck, typecheck:v8000, build and source diff whitespace check all exit 0. Initial final lint identified a stale unused import; removed and full checks repeated. Deno --no-check and JS checkJs=false remain limitations. Final register-only checkpoint follows this record.

### Source repairs and evidence — communications / shift notes
- Found unsafe free-text auto-signoff: old heuristic could close unrelated tasks based on title/name (or no linked record), write a false signatory and count a failed create/update as successful. Replaced with explicit opt-in keyword suggestions (not assessment); create identified risks and pending review tasks only after confirmed participant note ID, link to source, verify returned IDs, withhold duplicate risk labels and note narrative copies, map Behavioural suggestion to supported Participant category. Never update or close any existing task, never simulate a signature or verified risk assessment. More readable branded review panel. Existing instant unlinked create/update actions moved to review and save flow deliberately. No clinical assessment claim.
- Communications note screen: complete bounded reads or explicit failure/retry, Brisbane-local note date, duplicate participant-name ambiguity withheld, current goal ID/name check, nonnegative travel, at most five attachments, confirm upload and primary-write IDs, preserve primary note after failed related write and distinguish goal note created versus linked goal label. Close original form after confirmed primary write rather than inviting duplicate note; related-write partial failure is surfaced for reconciliation. Opt-in management email recipients selected explicitly from returned management contacts, not implicit all-managers copy; email_sent treated separately from management_copy (requested). No email sent in testing. Selected contacts and actual recipient authorisation require live review.
- Employee note portal: approved participant selection and verified response record; use saved participant identity instead of subject text for follow-up, opt-in, no participant automation on employee logs; support register failure callback after primary note confirmed, return warnings on unconfirmed goal progress. Note date validated and carried into employee goal progress write. Server still requires existing approved employee/participant scope. Attachment error and confirmed note feedback. Existing name-based goal relations and partial write/CAS/outbox gaps remain. Added five Node and three Deno regression tests covering confirmed/failed writes, no false task closure, evidence source link, privacy-minimised related records, archive/recipient labels and server register receipt. Existing SDK and backend tests mocked; not an actual end-to-end deployment.
- Replaced direct note deletion in this screen with restricted manager archive using the existing Archived lifecycle and archived_at, confirmation, retained history/filter and explicit warning about service-evidence review. Existing server RLS preserved; formal audit/retention governance and runtime denial tests still open. No deletion or archiving was executed.

### Source repairs and evidence — Executive Control Centre
- Confirmed P0 false assurance: old 356-checkpoint catalogue inferred every checkpoint was evidenced from any category register count, allowed browser-local manually verified overrides, generated 98 purported approved/published documents with fabricated approver and dates, pre-labelled all 31 requirements Verified & Complete, 15 checkmarks and 13 completion gates, and allowed an arbitrary typed name plus false 100% AuditReport sign-off even when the write failed. Repaired without destroying historical tenant records: preserve exact catalogue IDs and requirement content; unknown counts stay unknown, positive category counts are contextual only, no affirmative checkpoint assurance, remove localStorage assurance and acceptance overrides, use actual Evidence OS and Governance workflow links. All 98 templates are draft, blank approver/issue/review until verified, proposed checkpoint references align reciprocally with current category mapping; draft-only filing with duplicate lookup and confirmed returned record, not active policy. Generated Word export explicitly draft; PDF print is page print, not independently validated publication. Reconcile any historical records claiming approval separately with owner-authorised audit.
- Development register and 15-point protocol now expressly OPEN and historical reference language unverified; all 13 gates remain requirements, not completed milestones. Removed one-click direct incident resolution/task sign-off from sampled review queue; use original register review/approval workflow instead. Queue labeled limited preview with unavailable/empty differentiation, and count queries scoped to authenticated business + corresponding module permission; remount on identity/tenant/role/access change. Dashboard counts are operational register counts only; actual RLS/tenant A/B not tested.
- End-of-shift observation quick form: no preselected clock-out time, vehicle pass, medication/no incident or declaration. Exact current participant and worker unique name resolution in business, validate date/time/travel and explicit declaration, record authenticated author and reported worker separately. Confirm primary CommunicationEntry receipt; related handover task pending/link to saved note, no duplicate malformed legacy ShiftNote writes. Explicitly distinguish reported clock-out, free-text goal observations and safety check from actual clock-out, verified goal update, NDIS car-safety evidence, reminders cancelled or worker signature. Link to canonical Rostering, Communications and Goals. Enhanced table readability and control size; device/contrast testing still open. Four new Node tests preserve all 356 IDs, 98 draft template mappings, 31 requirements, 15 open checks; no false direct verification/quick approval/management sign-off.
- No user-created controlled policies, historic AuditReports, shift notes or other live records altered. Need audit historical false assurance records, approval/retention controls and reconcile carefully before production use.

### Still OPEN (not certified)
- Existing Shift Note Reminders workflow description and code currently use daily 7pm Brisbane reminders days 1–5, manager escalation day 6, legacy ShiftNote matching; this does not meet owner's 15 minutes/24 hours/48 hours, 24-hour chosen management escalation, direct exact note link and car safety requirement. Workflow entitlement observed false. Manual selected note email is not configurable automatic escalation. Do not activate revised scheduling until exact service-evidence associations, approved configuration, tenant/user selection, persisted delivery idempotency, duplicate protection, missing-vs-awaiting-review states and safe dry-run/synthetic delivery verified. Existing legacy reminder policy not changed in this pass.
- Authenticated browser preview remained at sign-in; secure sign-in attempt timed out. Live individual feature/permission/device acceptance, actual writes, notification delivery, end-to-end financial/clinical checks, real role/tenant isolation, and all previously listed gates not completed. Source repair did not certify regulatory compliance or publication readiness.
- Continue next passes on HR/Skill Development, intake and document vault, compliance registers and incidents/risks/checklists, operations/finance/payroll/invoicing, dashboards/analytics, portals, governance/approval and integrations. Enter expected and observed results for each action in the canonical 72-module register. Prior role-route mismatches, scheduler, historical false assurance reconciliation, security and production release gates remain unresolved. Do not mark any item fully verified merely because the automated suite is green.

## 20 December 2026 — HR, Skill Development, intake, document-vault evidence continuation

Continuation baseline 85ca7b57; repair checkpoint 6b27de7a05fd3bfdff1f4818, source c777d9eacce7ba4cec9f8d5d3a6ecb2c58a2c0ae. Original application/main retained. The full run passed 252 Node + 313 Deno = **565 automated tests, zero failures**, lint, both configured typechecks, build and git diff whitespace check. First full lint ran with default Node memory and exhausted the heap; rerun with NODE_OPTIONS=--max-old-space-size=4096 passed. Deno --no-check and JS checkJs=false limits continue. Five new Node and two Deno regression cases. Unrelated concurrent BrandLogoLockup/AppLayout changes observed in shared source; neither edited nor reverted in this pass. No live tenant records, notifications, certificate issuance, legacy migration or publication performed.

### Repaired source paths and acceptance evidence
- HR Shoreline recognition: fictional workforce readiness and fabricated dispatched cheers previously presented as operational. Preserved interactive practice as opt-in collapsed demo with explicit example identities, zero initial cheers, local preview labels, no actual workforce compliance, reward or notification claim; global localStorage only example reward setting. Actual recognition workflow and evidence remain separate. No new production gamification engine.
- Legacy intake consolidation: bounded, tenant-scoped complete reads with explicit retry / failure and identity-keyed lifecycle. No name-only deduction, silent failed lookup, bogus 100% consolidated/zero orphan claim, bulkCreate with wrong schema field or inherited approval. Read-only candidate counts based on unique nine-digit NDIS identifier in both registers, participant stream only; potential match not verified migration. Duplicate/unmatched cases require individual review. Automatic migration intentionally removed until durable source ID, consent, provenance, safe reconciliation and idempotent server approval are established. No legacy records modified.
- Intake document upload now requires confirmed private upload and primary document receipt. Uploading a skill document, logging a buddy shift or referee check is not training completion. Removed automatic TrainingCompletion creation from those three source flows plus personal staff intake attachment backend; preserve actual intake logs/documents. Existing document routing, readiness flags, multi-write and historical completion reconciliation require further review.
- LMS source: removed learner self-sign-off, select-all practical certification, editable certificate identity, pre-issuance download and direct writes of Completed/Current credentials. Preserve curriculum, knowledge quiz, readable practical criteria and request-review flow. Pending Verification record via existing employeePersonalRecords backend, exact tenant-scoped linked staff profile (legacy Employee unique email only without conflicting linked ID), validated practice score and module identifier/title, existing pending record reused, returned identity/status/module receipt confirmed. User-reported score in notes only; no authoritative score/completion/certificate number, issuer, issue/expiry date or attachment. Old self-certification/file attachment actions fail closed. Direct low-privilege Support Worker/Participant create/update RLS clauses on Certificate and TrainingCompletion removed in source; real deployed RLS and role A/B tests required. Staff roles permitted explicitly; participant remains practice-only. Other approved role mappings and duplicate concurrent request CAS/idempotency not proven. Pending record is not actual supervisor notification, assessment, completion or certification.
- Master Skills studio: removed hardcoded named approver, unverified 100% scores and swallowed certificate creation failure; preserve 17-point guidance/templates, increase readable font and link to existing certificate register for independent review. Qualification, clinical and statutory correctness of all curriculum and guidance remains unverified; do not treat it as clinical instruction or accredited training.
- Certificate register: manager-only source UI review (admin/Provider Administrator/Compliance Manager), scoped business data, pending requests without issued credentials, manual evidence and declaration for nonpending updates, independent reviewer distinct from linked worker, actual issuer/ID/date validation, expiry-consistent status using Brisbane date, zero scores displayed, failure surfaced, confirmed primary save and separate audit warning, removal of bulk current status and destructive delete controls. Note this is a recorded manual review declaration and not independent authentication or a complete authorisation framework. Role scope needs owner review (HR/other managers not enabled for certificate review in this batch). Privileged RLS writes, formal evidence linkage/reviewer qualification, audit chain, duplicate/concurrent writes, status refresh, approval service, and TrainingCompletion promotion after actual verification remain open. Existing historical records preserved, not retrospectively validated.
- Skill Development module expiry compares valid ISO calendar dates in Brisbane; expiry on today's date is expiring today rather than expired at midnight. Full completion and historical records still require evidence checks.
- Vault evidence discovery: removed implied all-regulatory-standard mapping, false Verified/green cards, category-count-based current percentage, arbitrary acknowledgement rate with forced denominator, and false clear-all when query fails. Four candidate topic groups, complete bounded tenant-scoped reads or unavailable/retry, counts of candidate records and detected flags only. No legal standards coverage or acknowledgement-rate assertion. Individual evidence provenance, eligibility, dates, required staff/document/version denominator and exact regulatory mapping still require independent validation.

### Open next repair / acceptance work
- Continue HR workforce records, recruitment, leave/availability, signed paperwork, intake stage gates and document review/expiry checks, complaints, incident/risk, WHS/checklists, payments/payroll/finance, dashboard analytics, approvals/portals/integrations. Check all roles and device sizes in authenticated UAT; verify real write receipts, error/empty states, permissions and tenant boundaries before marking any feature fully verified. Historical false issue/completion records need owner-approved reconciliation, not bulk deletion. Existing shift-note reminder schedule and chosen-manager escalation, notification delivery, financial/legal accuracy, live role security, full accessibility/visual verification and release gates remain OPEN. No marketing or production approval.

## 21 December 2026 — Whole-app continuation: leave, availability, rostering, HR paperwork and checklists

Pre-repair checkpoint 6b27e0f3396ebf8a8d7644cb (64945b7eab688f931838176ca6a835b609942c12). Repair checkpoint 6b27e44bd025d6ec1bdd5232 (1cfe9ee57d172abc1b3240dab4b9b3496aea9e84). Existing ComplianceHR Infinity application/main, business data, design identity and separate ongoing navigation/branding edits retained. No publication, live record mutation, notification delivery or connector activation attempted.

### Source fixes / evidence
- CHRI-WF-01 P0: LeaveRequest and StaffAvailability existing entities now use dedicated explicit tenant-scoped workforceRecords gateway for mutations and self-service reads. Active approved account, employee identity, role and ownership checks; legacy email must resolve uniquely and agree with linked identity; dates and allowed fields validated. Leave starts Pending, reviewer must be independent, review uses authenticated identity and Brisbane date. Roster planning sees redacted leave data. Legacy unlinked records excluded from personal/linked profile views and blocked for automatic decisions or archiving. Leave days are calendar days, not payroll entitlement. Direct client create/update/delete blocked at schema source and explicit tenant locks maintained. HR and staff/roster views use canonical gateway and fail visibly. Leave-alert source excludes personal details and restricts recipient roles. Tests cover forged identity/status, dates, other employees, suspended accounts, independent reviewer, permissions and archive.
- CHRI-WF-02 P1: Availability now requires full shift-window coverage, both calendar dates for overnight work, ignores archived entries and rejects unlinked legacy availability as positive confirmation. Approved leave conflicts and adjacent shifts checked; complete bounded assignment reads and failure states. Standard save, fill and recurring dates recheck prerequisites; filled shift returns to Pending Confirmation and primary writes require receipt. AI suggestion returns to canonical fill review; no claim that partial input is full coverage. Tests cover partial overlap, overnight and archived records. This is not server-side atomic clearance or professional roster/fatigue/skill certification.
- CHRI-HR-01 P0: Paperwork generation is allowlisted draft-only with authoritative tenant staff identity and date/rate input validation. Draft PDF clearly distinguished from executed agreement; no typed fake digital signature or sent/issued claim. Independent authorised HR reviewer may record executed evidence only by existing same-employee vault record and declaration, with date checks and confirmed receipt. Existing historic documents remain unchanged. Actual signed contents, signature validity, approved legal templates, wage/classification suitability and document version hashes still require independent review.
- CHRI-QA-01 P0: Checklist page no longer preapproves new records, fabricates signatures or auto-files claimed verified documents into profiles/vault/safe; items start open, review required and completion is item count, not compliance. Complete scoped reads, current profile selection, private attachment with receipt, safe draft states and retained historical approved records. Reference exports are read-only and labelled unverified with HTML escaping and spreadsheet formula guard; Word/Excel reference exports are compatibility HTML rather than native Office. No direct delete on this page. Evidence approval workflow and other checklist creators/RLS require further review.
- Verified: complete Node tests 256/256 and Deno tests 319/319 (575 total) zero failures; both configured typechecks, Vite build and diff whitespace check exit 0 at tested source dacc4394ed4f337941d94a4163e8f38069a835ee. First full run caught missing explicit schema locks for two newly restricted workforce entities; restored both using canonical lock script and targeted tests passed. Full lint initially hit runner heap limit (exit 134); retry with NODE_OPTIONS=--max-old-space-size=4096 exited 0 at 1cfe9ee57d172abc1b3240dab4b9b3496aea9e84. Separate concurrent QuickAppBar/navigation changes observed after full test run; preserved, not certified by this run. New 4 Node and 6 Deno tests are mocked/static, not authenticated production acceptance.

### Remaining acceptance gates / next repair priorities
- P0: role/tenant authenticated UAT and actual enforcement of deployed RLS, staff identity reconciliation/legacy migration only with owner-approved evidence, historical document/checklist truthful-status reconciliation, queue/scheduler entitlements and actual delivery, transactional/CAS server shift assignment and complete alternate write paths (bulk/week copy and other Shift direct writers). Verify staff role mappings, leave types and entitlements/payroll rather than infer from calendar days. Review EmployeeDocument direct access and exact signature verification.
- P0: other Checklist creators and shared enterpriseGovernanceStandard.js export paths still require inspection for unsupported approval/filing claims, safe export, evidence custody and access controls. Do not certify the operational/WHS checklist catalogue until actual requirement mapping and independent approval tested.
- Continue incidents/complaints/risk, WHS/emergency/MSDS, operational records, finance/payroll/invoicing/quotes, dashboards and analytics, portal access, approvals, governance, evidence controls and integrations. Check all action paths plus responsive layout, readable hierarchy, spacing, contrast, empty/loading/error states and real keyboard/mobile UAT. The previous application-wide open release gates remain open.

## 21 December 2026 — Continued whole-app repair: incidents, investigations, feedback/complaints and safety registers

Pre-repair checkpoint 6b2872b943c2971d7088f38b, source a3541f95df570696e2f54996e2c12e20aa913014. Fresh baseline cb89bdb5811dc47e7c288f398466eb17074f63b2: 256 Node + 319 Deno tests passed, lint (4 GiB heap), both configured typechecks and build exit 0. Final verified repair checkpoint 6b2874d2c6c0734dba005c39, source 0c78d4099a3d0723821c1a254c2039a55c148ec1. Earlier checkpoint 6b2874740f290cf7bc64e269 retains the pre-refresh repairs. Existing app/main, routes, business records and branding retained. Separate AppLayout source change observed and preserved. No production publication, live record mutations, live notification, regulator lodgement or integration call performed during testing.

### Confirmed issues, source repairs and verification
- CHRI-SAF-01 P0: Both incident "one-click" paths created duplicate or partly failed QualityItem/ImprovementAction/Risk rows, guessed risk rating from severity, and in the register path invented five calendar-day statutory due date. Replaced both with shared approved-user explicit one-business scoped safetyEvent prepareFollowUp action. Read current incident by ID, restrict reviewer access, refuse closed/resolved, sequential verified linked corrective-action and improvement receipts with draft lifecycle and minimal linked text. Retry reuses one confirmed matching link; multiple existing links require review. No auto rate, regulatory date or incident status change. Detail page opens existing risk register with verified source incident ID and explicit likelihood/consequence pickers; source linked to manually assessed risk. The source guidance links NDIS Commission reportable incidents (official page checked on 21 Dec 2026), notes timing varies, does not claim regulator lodgement. Independent review and actual risk assessment remain required; existing linked records not modified. Read-then-create is not an atomic or concurrency-safe idempotency guarantee.
- CHRI-SAF-02 P0: Legacy safetyRegisters API accepted arbitrary private file URI plus target IDs, blind full-field and status overwrites via service role, incomplete fixed-limit exports, and automatic notification. No shipped frontend import caller found. Paused unsafe bulk write action (explicit 409), retained XLSX template/export for active approved reviewer with explicit selected business and complete bounded user-scoped read. Export links no longer create arbitrary logo hyperlink. Restore a verified staging/import workflow with tenant file ownership, schema mapping, dry-run/approval per row, idempotency, import size limits and audit receipts before permitting bulk writes. Existing CSV and manual registers retained. API consumers need explicit tenant_id; external undocumented callers not tested. No actual export files inspected.
- CHRI-SAF-03 P0: safetyEvent now refuses missing selected tenant, inactive/unapproved users, unauthorized roles and non-reviewer records not created by caller. PerBusiness scoped client maintained; restrict notification recipients to approved safety reviewers, no personal incident titles or reporter in email/notification. Confirm register receipt, block duplicate link, no automatic repeat email for existing registration; distinguish email call, notification receipt and audit receipt. Failed delivery does not imply primary incident/risk failed; manual follow-up required. Actual email delivery, advanced retry/outbox, recipient organisation assignment, and degraded partial synchronization require live acceptance. Preserve current consent schema (default no auditor access); canonical consent provenance and all direct creation/decision paths still require review.
- CHRI-SAF-04 P0/P1: IncidentForm limits saved fields, uses authoritative visible profile IDs, actual reporter, date reported, requires description, avoids unconfirmed statutory status for non-reviewer, validates completed reportability assessment inputs, confirms primary record before secondary sync. StaffIncidentPortal confirms primary receipt and attempts secondary sync; explicitly advises contacting supervisor for urgent action. IncidentDetail and risks/feedback pages remove direct deletion controls (other deletion endpoints remain open for governed retention review). Incident deadline display interprets zone-free times in Brisbane; no automatic legal-grade computation. Legacy AI triage business-day/holiday logic and other statutory lifecycle components still need verified rule review.
- CHRI-SAF-05 P0/P1: Main/embedded incident, risk and feedback lists use bounded pages, reject repeated/missing pages or IDs, explicit error/retry, ID-based person association (new optional staff_profile_id and participant_id on existing entities where needed), no name-only joins. Legacy records remain in original main registers and require reconciliation. Embedded incidents only use investigations linked to selected incident IDs; global safety widgets suppressed in profile context. Incident and risk subscriptions now invalidate/refetch through authorised reads, with debounce, stale read version guard and manual refresh, rather than inserting untrusted subscription payloads. Source tests only, no live realtime verification. Remove copy-to-profile action that copied sensitive details and joined people by name; source record remains accessible via ID-linked incident view. Risk and Register no longer grant Support Worker direct arbitrary updates; TakeFive support worker update restricted to own created records. All schema tenant locks maintained. Other direct status paths and role mapping need further acceptance.
- CHRI-FB-01 P0/P1: Feedback page no longer silently copies confidential complaint description into general communication diary or attempts impossible direct client Notification.create yet claims management alerted. Primary receipt, stable active approved reviewer ID selection, rating/subject/message checks, optional minimal linked task receipt (no confidential subject/description), explicit notification not confirmed. Viewing no longer implicitly alters official status. Finalising asks for a recorded outcome, confirms status receipt and separate log; prior dates retained as history. Private attachment upload receipt/type/size checks; download confirmation. Removed direct delete control. Increased chart height and labels/failure state. Legacy source PublicComplaint server receipt now requires actual ID/reference and Brisbane date. Other Complaint/Feedback entrypoints, assignment and notification server orchestration, disclosure/retention and real complaint-resolution evidence still require review. Failing status-log writes remain explicit partial outcome, not atomic transaction.
- Verification: 260/260 Node + 324/324 Deno = 584 automated tests, zero failures. Nine new tests covering targeted security roles and denied cases, ownership, complete read pagination, retry reuse/partial and duplicate links, closed incident refusal, Brisbane date boundary, source checks for safe export, safe incident follow-up and feedback handling. Final refresh edits verified lint and primary configured typecheck exit 0, then npm test, npm run test:deno, npm run typecheck:v8000, npm run build, git diff --check a3541f95 all exit 0 at final source above. Mock/static tests; authenticated role/tenant/real records and mobile/desktop visual acceptance unverified.

### Next open work / release gates
- Continue EmergencyResponse, EquipmentManuals / MSDS, chemical and vehicle safety, WHS, Take Five evidence and operational checklist reviews, investigations/tasks and statutory deadline/notification lifecycle, public-facing complaint consent and all alternate write paths. Then finance/SCHADS payroll, invoice/quote, portals, governance/board, analytics and integration end-to-end checks. Retain original registers and reconcile historical unverified records only with authorised evidence.
- Prior release gates remain: backend write allowlists on all legacy direct routes, field and owner/tenant enforcement under actual deployment, actual visual inspection/responsive accessibility, regulatory and clinical/financial rule validation, verified notification delivery, transactional/idempotent actions, hosted auth, data migration, connectors, DR and publication. No claim of complete app or production certification.

## 21 December 2026 — Continued whole-app repair: workplace safety, emergency attendance, Take Five and frontline/finance integrity

Pre-repair checkpoint 6b2878ffaa8bd2e2b269c7f8, source 40d6c6591def75caaef0b4cf5e525692f54bb493. Existing application/main retained. Tested final repaired source 94ba7b1b1b9b76b852cbd0ef109c19d8b7e38651. Fresh baseline 260 Node and 324 Deno passing; final 267 Node + 324 Deno = **591 automated tests passed, zero failures**, lint, both configured typechecks, Vite production build and git diff whitespace check exit 0 (4 GiB Node heap). No actual production publication, live data alteration, reminder delivery, payroll calculation submission, billing, external email or integration activation performed.

### Repaired paths / evidence
- CHRI-EMR-01 P0: WorkforcePresenceSafetyCentre no longer omits Not Accounted For or ambiguous unclosed attendance, uses complete bounded reads, actual user-entered location and Brisbane timestamps, explicit typed acknowledgement and all five affirmative checks, no generated signatures/IDs or fake vault/safe approvals; reset all form fields after confirmed save. No fake durations: compute actual elapsed presence (not payable hours) only when date/time valid and within 24 hours; older/missing dates require reconciliation. Explicit real transfer destination, single break interval limitation (additional breaks belong in timesheet). Reviewer-only organisation-wide display, own-row scoped lower privilege RLS and canonical Employee/Compliance Administrator role additions subject to deployed enforcement. Unclosed records and recorded designations not physical presence, verified identity or readiness. Both alternate visitor-log forms require site/date/times, confirmed receipts, show accessible unclosed records, don't invent acknowledgement, remove retroactive edit/delete UI. Historical rows without actual departure remain unresolved. No migration or record fixes.
- CHRI-EMR-02 P0: Roll call is a new site-specific explicit local session event ID; prior event observations not countable; initial attendee IDs retained even if subsequently closed/transferred, unknown-site records included; all applicable rows rather than first 20. Save re-reads register and preserves individual attendance IDs and observed status in a Partial/Issues Found emergency-drill snapshot; no automatic all-clear, false approved duplicate documents or reminders. Refresh action truly refreshes. Scoped attendance reports implement daily/trailing-seven-day/month-to-date/type/open/after-hours filters and explicit scope value; emergency export uses current session rather than default report. No automatic site configuration, authoritative multi-user event object, live cross-screen locking, independent physical reconciliation, authoritative emergency alert or notification workflow, or confirmation of exports opening. A local roll call is lost if the screen reloads before saving; this is disclosed in UI. Historical sessions and data need manual review. Actual live emergency procedures must remain independent.
- CHRI-EMR-03 P0/P1: SafetyCheck result no longer defaults to Pass, next date must come from verified schedule instead of adding six months to all checks, performer/date mandatory on completed checks, explicit findings and action for issues, private PDF/JPEG/PNG attachment up to 20 MB with confirmed upload, confirmed record receipt, bounded read and visible failure; due-date status is descriptive, not compliance. EmergencyDrill outcome explicit, date/location/participant count validated (zero retained) and partial/issues require notes; default Partial. In both screens remove direct delete UI. Read-only status/metrics show unavailable rather than fabricated success. Verify all actual safety schedules and legal obligations separately.
- CHRI-TAKE5-01 P0: Explicit Draft lifecycle, no guessed low residual risk or preselected likelihood/consequence, same 5×5 risk matrix as Risks, controls/hazards/harm and date/site/worker required, high/critical residual risk must escalate without safe-to-proceed, draft plus safe-to-proceed denied, status and residual risk visible. Primary receipt and secondary audit/notification outcomes separate; draft updates only via this UI, approved record amendment must preserve history. Own record scoped Employee/Support Worker RLS, canonical reviewer mapping. App is not work authorisation or hazard assessment certification. No real notification tested.
- CHRI-OPS-01 P0: Frontline workspace removed automatic fabricated 08:00/8-hour attendance, auto-approved empty evidence, fake verified goal/participant route, false offline sync, generated clinical voice fallback, example live medication/allergy/identifying details and prechecked shift gates. Clear preparation/self-review with actual Rostering, Communications, participant and safety register links; optional copy-draft helper, browser speech recognition with permission prompt and no invented transcript; no confidential dictation encouraged. Explicit checklist site, typed acknowledgement and every answer, No requires comment, actual Checklist record pending review or Action Required, no automatic compliance. No true offline persistence or automatic verified shift completion; these need a canonical ID-linked transactional backend and supported UAT, not fake shortcuts. Source-only.
- CHRI-OPS-02 P0: Enterprise operations/payroll preview no longer creates name-only attendance, fabricated participant goals, approved vault/safe documents, claimed specialist pass or fake completed reminder sweep. Shift cost display explicitly illustrative; actual payroll or invoicing requires current verified authoritative award/rates, worker classification/allowances, billable service/NDIS pricing and approved roster/timesheet evidence. Source register links and actual refresh. Proposed routing, export and checklist text labelled as reference only. No payroll/legal accuracy certification, no automated financial posting or reminder.
- Seven new pure Node tests cover Brisbane date boundary; unclosed attendance and ambiguous statuses; event-specific observation isolation; retained initial roll-call records; actual elapsed duration validation; explicit site/name/signature/checks; risk matrix and unresolved-high residual risk gate. All checks exit zero. Mock/static tests are not authenticated UAT. Existing RLS/schema changes are source changes, not observed deployed permission tests.

### Still open / next passes
- Phase next: Equipment Manuals and MSDS, chemical/vehicle safety and remaining WHS/checklist entrypoints; finance, actual award interpretation, quotes and invoicing, expenses, Xero/payment connectors, reporting and analytics, portals, governance/board, approvals, integrations, and whole-application real end-to-end access. Previously recorded 15-min/24h/48h chosen-manager shift-note reminder requirements remain open; review delivery policy and authorised recipients with actual workflow entitlement. Other direct writers, field-level server approval and owner/tenant controls, safe retention/audit exports, legacy evidence reconciliation, concurrency and transactional idempotency, mobile and desktop visual/keyboard acceptance, hosted auth and production release gates remain open. Do not represent source changes as complete live acceptance; continue register-based review.

### Additional verified pass — Equipment Manuals, SDS and emergency document/resources
- Pre-document repair checkpoint 6b287b3a8730f16562cb7456 (f4255e8edf1a442ac52a72b17f2f6353e4fd51a6). Tested final source 9de971650cbdbefa6387b7de1230bc1b850e4cca. **269 Node + 324 Deno = 593 tests passed, zero failures**; lint, both typechecks, build, whitespace check exit 0. Two new tests for explicit HTTPS/no embedded credentials and bounded PDF selection.
- CHRI-WHS-DOC-01: Equipment manual register uses bounded complete reads with visible retry; literal local filtering replaces arbitrary server regex and truncated results. Add/update/upload controls restricted to existing reviewer roles. Confirm primary create/update and file association receipts; explicit HTTPS reference links and secure signed download; preserve old attachments rather than silently replace/delete (create new version record). Reference record is not verified manufacturer instructions. Review indicators are calendar dates, not functional safety certification.
- CHRI-WHS-DOC-02: Emergency plan library uses complete bounded reads, visible failure, validated private PDF upload with confirmed association; new participant emergency plan selects current accessible participant profile ID rather than arbitrary name; legacy name-only records flagged. Document issue date/version/site/review date manually recorded; no assumed issue date based on upload. Restricted shared resource/document creation by removing direct Support Worker/Participant create roles and adding canonical Compliance Administrator where appropriate, canonical Employee read of equipment and SDS; existing tenant locks retained. No new destructive UI deletion. HTTPS resource links, visible save receipt, links are unverified content. Uploaded document content and authorisation/approval still require review; actual hosted RLS, private file ownership, file-content validation/scanning, signer identity and document lifecycle are untested.
- CHRI-WHS-DOC-03: SDS library no longer labels generic web/vendor search as actual download or unknown hazard class as green/safe. New product source must include manufacturer, exact product, revision date, hazard label and private SDS PDF; stored file/download receipt, optional recorded HTTPS source, source-incomplete legacy indicator and repair UI. No assumption that stored sheet matches actual product or is current. Local literal search/bounded complete read, export failure guard, reference summary PDF explicitly abbreviated, capped long rows, no claim as full safety documentation. Official guidance checked 21 Dec 2026: https://www.safeworkaustralia.gov.au/safety-topic/hazards/chemicals/safety-data-sheets/using-safety-data-sheets ; https://www.safeworkaustralia.gov.au/safety-topic/hazards/chemicals/hazardous-chemical-records-and-signs-workplaces/hazardous-chemicals-register ; https://www.worksafe.qld.gov.au/safety-and-prevention/hazards/hazardous-chemicals/managing-hazchem-risks/labelling-and-safety-data-sheets ; Queensland contact list https://www.getready.qld.gov.au/during/emergency-services and https://www.qld.gov.au/emergency/emergencies-services. No emergency call, legal compliance certification, live upload, download or edit performed. New PDF-only selection rules deliberately preserve existing file types but require conversion for new non-PDF files. Actual manufacturer issue/revision dates and workplace register completeness must be verified by competent staff. Chemical revision history/current-file replacement workflow and offline access still need production implementation; no live release.
- All prior open gates remain. Continue remaining vehicle and safety check paths, finance, portals, dashboards, governance, integrations and authenticated visual/functional acceptance. No claim that every feature is verified.

## 21 December 2026 — Continued whole-app audit and repair: finance, payroll, payment and quote integrity

Pre-repair checkpoint 6b28a9b3c20f5fd3ab0de3fb (13a2f621ea37e98677e125a7e4b1cb17dd5ad86d). Fresh baseline 269 Node + 324 Deno passed. Tested final repaired source c44533e9fedec3953902186a3d1eb05d600035e4. Final **273 Node + 326 Deno = 599 automated tests passed, zero failures**; lint, both configured typechecks, Vite build and whitespace check exit 0. Six new tests cover strict payroll field allowlists, private audit projection, invalid line dates/quantities/duplicate shift references, exact payment matching, reconciliation prerequisites and ambiguous email delivery. Initial regression failures in static tenant lock/function wrapper checks were fixed and retested. Existing source application retained. No production deployment, live record update, external email, record deletion, bank file, claim, payroll or accounting submission performed.

### Repaired paths
- CHRI-FIN-PAY-01 P0: Payroll mutation handler accepts only explicit employee self-service or manager fields; validates numeric type, finite/non-negative values, format, pay cycle, excludes tenant/employee identity/verified state; every change invalidates verified status. Explicit selected tenant before data work; active approved access and dedicated payroll roles, exact linked employee ID for self-service. Manual record creation resolves unique approved user in same tenant against chosen staff profile, checks existing linked and profile records, returns draft receipt. StaffPayrollDetail direct mutating RLS service-only with tenant lock retained. No claim of independent identity proof or award/rate verification. Audit changes record fields, actor/time and redacted values, not old/new sensitive banking/TFN/rates. Logs restricted to service role; UI receives projection, prior entries retained unmodified. Separate warnings if audit event or notification cannot be confirmed after primary update. Historical raw logs may remain stored, need retention/security assessment. No notification actually sent or verified in hosted environment.
- CHRI-FIN-PAY-02 P0: Employee self-service overview selects exact employee-user-linked payroll record, refuses ambiguous multiple matches, sends only needed values and TFN-recorded flag; log metadata filtered by own payroll record, no raw change values or another employee data. Only previously recorded Sent/Paid payslips exposed by handler. Name-only roster-to-employee timesheets withheld with explanation; legacy records need ID-linked migration and real authorisation validation.
- CHRI-FIN-PAY-03 P0: Legacy intake parser no longer guesses account, super, employment type and rate from free text or auto-updates verified records. Approved/converted intake count is review-only; manual linked record creation and authorised-document verification remain. PayRuns and Payslips historical screens distinguish unavailable/empty, remove unvalidated bulk payroll, ABA file, fake Paid/Sent and auto-email actions; service-only direct writes and existing tenant locks; legacy emailPayslip returns explicit blocked reason. Existing histories retained, historical status not independently proven. Full payroll, payslip generation/issuance, STP/ABA, accurate current awards, PAYG, super, multiple pay cycles and transactional verified payroll approval are intentionally **not production-ready**; process using authorised payroll system until rebuilt and independently tested. Estimates elsewhere are not authorised payroll calculations.
- CHRI-FIN-INV-01 P0: Invoice builder no longer name-imports roster hours or hardcoded guide rates, no automatic shift invoiced flag and no filing draft as original; selected participant ID, explicit billing email (no participant-email fallback when plan manager exists), valid dates, actual service date, code, positive quantity, reviewed unit price and service/rate evidence reference on each line; cent-rounded totals; random invoice number; status Draft; receipt and retry/exception feedback. Changing participant clears incompatible lines only after confirmation. AI/guide item prices reset to zero for manual review. Draft preview/PDF marked not for payment. Alternate connectedJourneyGate automatic shift-draft action fails closed with reason instead of falsely linking name-only/mixed participant records as invoiced. Existing legacy invoice/shift links remain and may need reconciliation. No current NDIS pricing catalogue or tax treatment certified; evidence references are entered and must be independently validated.
- CHRI-FIN-INV-02 P0: UI approval starts with no preselected rows; requires complete lines, identity, evidence, dates, amount matching and distinct creator/reviewer; records reviewer ID and timestamp, rechecks fresh version/line/total/recipient, validates update receipt. Direct status picker and unreviewed individual arbitrary-recipient send removed. Batch send excludes legacy approvals without reviewer ID and prior attempts; builds PDF, fresh check, records attempt before send, requires explicit success receipt and status save; uncertain deliveries block blind retry. No external send attempted. Browser-side checks are defense in depth; direct generic entity writes still need server-side create/approval/payment allowlist, authoritative current-record checks, protected status/ownership fields, concurrency control and real integration receipts. App email backend requires selected tenant; frontend supplies active context so owner requests cannot silently send per business. Actual email delivery and attachment privacy/validity not tested.
- CHRI-FIN-BANK-01 P0: Complete bounded statement reads with distinct load failure; date/amount/description validation and possible identical transaction deduplication; exact positive incoming amount in cents for Sent/Overdue invoice only, human payer/reference confirmation, fresh duplicate/record checks, bank evidence first then Paid update with actual statement date; partial failure visible, no direct manual Paid dropdown or destructive unmatch/clear. Same-date identical deposits can be legitimate (review separately); lack of source transaction IDs, locking, atomic writes, split payment/refund/credit and bank feed verification remain. Current UI checks cannot establish actual bank receipt or eliminate race conditions; not production reconciliation sign-off.
- CHRI-FIN-EXP-01 P0: Main issued invoice export is internal review only, no fabricated service dates, fallback lines/GST or upload claims. Alternate benchmark PRODA and Xero/MYOB exports no longer generate fictitious registration/NDIS identifiers, dates, quantities, authorisation/participant approval, tax or account code or sample transactions when no data. Use recorded invoice data and clearly NOT-FOR-IMPORT/UPLOAD filenames. No connector activation or verified portal upload. Quote/invoice preview PDFs no longer assert every NDIS support is GST-free; tax treatment requires review.
- CHRI-FIN-QUOTE-01 P0: Quote forms validate reviewed prices/evidence, code, units, positive quantities and dates; no automatic pricing, arbitrary lifecycle status, mutation of issued records or destructive deletion. Unique numbers and explicit create/update receipt, stale-edit check, draft-only changes (issued copies duplicate as fresh draft), whitelist copy excludes historic delivery/PDF/metadata; no automatic filing to name-matched participant. Send requires deliberate confirmation, draft and fresh version, reviewed lines/totals/valid date, durable attempt and explicit email/status receipts. Historical acceptance remains recorded status, no verification of signatures; authoritative acceptance, independently approved rate/tax/service agreement, backend field protection and idempotent send remain required. Generic invoice/quote direct RLS paths still require hardened service gateway.

### Open release gates and subsequent review
- Full authenticated desktop/mobile visual and accessibility acceptance, live deployed RLS and role-based UAT, template/document accuracy, complete data and external integration verification remain open. Continue vehicle and chemical checklists, remaining WHS, reporting, expenses, procurement, portal isolation, board/governance workflows, reminders (15 min/24 h/48 h and manager selection), data migration, approvals and audit/reconciliation evidence. Prior issues remain in the register; no blanket 'all features complete', compliance certification or production publication. Finance actions paused only where upstream evidence is not safely actionable; replace with verified end-to-end implementation in a dedicated release pass.

## 21 December 2026 — Workspace controls, unpinned viewing, reminder routing and vehicle inspection continuation

User expressly paused broad audit for workflow-plan interruptions and navigation redesign, then confirmed only viewing/pinned sections should be unlocked (not security), and requested continuing the previous whole-app review afterward. Pre-change checkpoint 6b28ae1f8434a1100dfe90b7; previously tested source 975f68ee388d652ef3c3cf20a2d7febf9af50744. Latest tested code 5b737a02eb837d592ac3bdff1abaa8a63a040e73; 277 Node + 334 Deno = **611 automated tests passed, zero failed**, full lint, V8000 typecheck and Vite build pass. Initial default heap lint OOM resolved by 4 GiB heap; latest shared vehicle helper was successfully rechecked after permitting TypeScript extension imports in the no-emit frontend typecheck. Final corrected typecheck, build, targeted lint and whitespace check exit 0. No production publication, live workflow invocation, real notification dispatch, employee/participant record migration, payment, or subscription/plan purchase.

- CHRI-NAV-01: Shared WorkspaceNavigationBars across main protected workspace, Administration, Team Leader and standalone Second Screen. Independent light-blue Workspace Controls & Shortcuts contains role-permitted Favourites, directory/Open my workspace, Dashboard, Notification Centre/Alerts, Help Centre, My Profile, My Account, Frontline Rapid Hub, recent, sign out/theme where applicable, Approval Inbox/Chains, Communication, Feedback & Surveys, Community Council Hub, Users & Permissions, Remote Access, AI Quick Ask, 60s Field Bar, Auditor View, Audit Ready, Copilot, scroll-to-top and module/group/available workspace-display selectors. The distinct navy Quick App Bar contains module links only; explicitly listed shortcut modules moved out. Retains 5 Pillars, 11 Groups and All Modules, adds uncategorised module fallback; former participant-profile removal retained, directory access retained. Role and account/PIN/security boundaries unchanged. All visible action labels have real existing destinations; unavailable roles remain filtered. My Account uses the existing profile details route, not a new account subsystem. Favourites use the existing per-user/business scoped preferences; directory group filtering now uses actual directory labels. Alert unread count is a dedicated recipient/tenant query, and read-time reminders are separately indicated. No authenticated visual pixel/keyboard acceptance or hosted deployment claimed.
- CHRI-NAV-02: Viewing sections, table headers/columns, forms, mobile bottom navigation, standalone toolbars/docks and landing header no longer sticky/pinned; module-list height clipping removed, automatic scroll-driven header collapse removed. Intentional opened modal/security overlays remain. Source scan shows no sticky layout classes in JSX/CSS viewing surfaces. No access-control or security PIN bypass.
- CHRI-FLOW-01: Actual 68-workflow register retrieved on 21 Dec; 53 marked active, five paused for workflows_not_available (Meeting Reminder Alerts, Car Safety Check Alerts, Compliance Push Alerts, Overdue Task Sweep, Shift Reminder Alerts), ten paused after consecutive_failures. Management sees timestamped snapshot, not a live assurance monitor. Read-time personal reminder service uses explicit approved user/tenant, active membership, unique account/profile email, exact assignee/invite email or stable employee/participant profile IDs, bounded scoped reads, separate category failures, 30-day roster lookback/2-day lookahead. Covers tasks, meetings/events, employee renewals, appraisals, audit actions, compliance issue management review, upcoming shifts, vehicle checks and confirmed service-evidence links. Shift-note thresholds 15 minutes, 24 hours, 48 hours from recorded shift end (actual clock-out if valid; scheduled end otherwise, completed shift only). Provider administrator must explicitly select approved management accounts for 24/48-hour escalations; no inferred recipients. New roster save/fill/bulk reassign stores verified identity; ambiguous/missing/inactive profiles require review; previous records and templates remain unmodified except new explicit saves. Read-time checks run approximately once per minute while app visible; no background service/paid-plan circumvention. Failure or unlinked record is disclosed; no fabricated no-alert claim.
- CHRI-FLOW-02: Nine source handlers converted to notification-only sweeps: five plan-paused named above, Shift Note Reminders, Appraisal Reminders, Audit Action Escalation and Compliance Task Expiry Alerts. Require approved provider administrator/system principal with own active business membership, approved active recipient with unique email/active membership, exact record assignment; worker/participant upcoming shifts use exact stable profiles. Verified vehicle check and exact service-note links, configured escalation recipients; dedup recipient+record+phase and unify overlapping task reminders; no outbound emails/hardcoded management address/name fallback. Dry-run returns counts without writes. Existing notification records are actual delivery receipts; prior email/communication-log side effects deliberately removed from these reminder-only paths and old flags left as historical information, not current proof. Notification Centre no longer reports all read after failed/partial write; mark-all confirms count across own tenant/user. Background schedule entitlement remains blocked; no reactivation or live invocation. Seven failure-paused background automations still require investigation/rebuild (Autonomous Agent Pass, Task Lifecycle Alerts, 30 Action Reports, Procurement Automation Sweep, Staff Risk Alert Task Change, Compliance Calendar Sync, Compliance Issue Overdue Reminders). The last two named categories where applicable may surface read-time tasks/aggregate review, not restore automation. Other workflows, active status and actual scheduler identity/receipts remain unverified. Dedup is read-before-create, not a transactional uniqueness guarantee; concurrent execution/production retry and privacy of historic email logs need review.
- CHRI-WHS-VEH-01: Found VehicleSafetyCheck lacked a self-service writer; new own-rostered-shift form in Rostering and Frontline with actual registration, odometer, seven explicit yes/no checks, safe/no choice, defect and isolation action, typed acknowledgment, server Brisbane check time and signed-at, exact profile/user/shift and membership. Opens 2h pre-shift through scheduled/actual active shift window. Failed item cannot be marked safe, latest unsuccessful check invalidates earlier pass, prior legacy rows without verified self-service source do not count as successful evidence. Read-only historical entries preserved; new records append-only through verified function with retry ID. Owner/authorised reviewer permissions retained. Worker receives clear unsafe instruction, roster management view separates verified successes, unresolved checks and unsuccessful inspections without assuming transport occurred. Read-time and scheduled reminders link to form. No vehicle inspection, driver suitability, roadworthiness, transport requirement or NDIS compliance certified by the app. Actual device permissions, hosted schema/RLS, server function availability, worker receipt and failed-check supervisor incident process still need authenticated validation.
- Open next: remaining chemical/risk dashboard and WHS/checklists, full expenses/procurement, reporting, access/portals, governance/board/approvals, integration/authenticated UAT and remaining failed workflows. Continue previously documented unresolved release gates. Do not describe all modules/workflows as fully verified or release-ready.

## 22 December 2026 — continued in-app workflow routing and safety dashboard repair
- Restore point before changes: 6b2a1577e6b9e00357dfe907 (ce2ad2dc11fdf3216e0c0265b068b61c662d71a9). Source verified: 9e99bbce8d41bdfd45bfc83df17e6a7568e6a8dd. Full lint, 278 Node tests, 339 Deno tests, both configured type checks and production build passed; 617 tests total, including six new targeted tests. First full run caught a query syntax issue, corrected and rechecked. No authenticated production actions, paid scheduler operations, external email or deployment attempted.
- CHRI-WF-TASK-02: Task Lifecycle Alerts handler revised to use approved unique registered accounts and active business memberships, explicit exact email assignments, per-recipient linked notification identity, no external email. Tasks dropdown selects account ID (not name), clearing stale email on reassignment; manual option creates app alert and reports unmatched or failed delivery rather than saying email sent. Shared review queue gets generic eligible-manager notices, not arbitrary people or task-title details. Existing workflow pause state unchanged; click-through, hosted RLS, recipient receipt and scheduler actor authorization remain release gates.
- CHRI-WF-RISK-02: Staff Risk Alert Task Change handler now calculates from complete scoped register read, exact unique staff email/task assignments, employee_id and staff_id evidence, valid Brisbane dates, and excludes archived tasks/revoked or archived expiry records. Notifications restricted to approved provider admin accounts, deduplicated per recipient. Frontend staff risk summary/strip use matching linked evidence and no longer present 100 on request failure or imply automatic notification delivery. Linked-record heuristic is not full compliance clearance; ambiguous/missing profiles and legacy unlinked evidence require reconciliation. Verify hosted role visibility and receipt.
- CHRI-WF-ISSUE-02: Compliance Issue Overdue Reminders now checks valid Brisbane deadlines, approved same-business members, and exact account email where available. Legacy name-only assignments are management review, never inferred recipients. Creates only explicitly linked follow-up tasks for verified owners and avoids known legacy duplicates. Per-recipient alerts and escalation logs are deduplicated across sequential retries, with partial failure surfaced, no synthetic status changes. New issue form selects responsible account; admin Assign owner dialog can correct existing open issues and update their one open linked follow-up; ambiguous duplicates and partial writes require review. Read-time fallback now displays assigned overdue issue reminders for authorized owners independently of scheduler entitlement. Full bounded issue register read prevents false totals on failed fetch. Live legacy data was not changed; legacy unlinked tasks need human reconciliation, and concurrent notification create/read is not atomic.
- CHRI-SAFE-CHEM-02: Risk & Chemicals dashboard caches include current tenant and user; validates counts/aggregate response, handles invalid dates without crashing, displays separate SDS source evidence panel with complete bounded scan, filtered source gaps (manufacturer, recorded hazard class, valid actual revision date, uploaded file reference). Clear direct action to MSDS library, no chemical safety, authenticity, SDS currency or statutory compliance claim from fields. Production browser/mobile/hosted file and RLS validation pending.
- Previous platform snapshot remains 68 workflows with 53 marked active, 5 entitlement-paused, 10 repeated-failure-paused. Three additional failure-paused handlers have source repairs/tests; none reactivated or proven operational on the hosted scheduler. Four remaining failure-paused handlers to examine next: Autonomous Agent Pass, 30 Action Reports, Procurement Automation Sweep, Compliance Calendar Sync. Continue WHS/checklists (including worker sign-on and evidence), expenses/procurement, reporting, governance/approvals, remaining integrations and authenticated role/mobile end-to-end UAT. No whole-app completion or readiness claim.

## 22 December 2026 — duplicate app comparison and retirement
- Retain original ComplianceHR Infinity app 6ac9f91f0d82b1f80ec6a25f (custom domain compliancehrinfinity.com, six registered app users). Main source cf7af36d50f7c8a9d566a56e2b708336d9453091 before archival. Pre-retirement original checkpoint 6b2a24df7a2bdba685a2ef96.
- Duplicate 6af3a1ac719d2ce97cce3010 was cloned 10 November 2026, then had minor UI changes on 11 November and package updates thereafter. Last source df9b1cf5c981906247cba6b7caff45ae25b97588; copy recovery checkpoint 6b2a24e1d2f73d6a06730f20. Main-only branch on duplicate. All 177 duplicate schemas, 109 function files, and 67 workflow files have corresponding files in the original (original has 244, 138 and 68 respectively). Compared all tracked source file SHA-256 manifests, not just timestamps. Original includes both navigation bars, current reminder ownership, safety workflow fixes and 80 test files; duplicate has 6. Older device-frame preview and export-button spacing were copy-specific UI edits, not newer operational features. Preserve source delta, inactive legacy components and changed historical docs at docs/history/retired_copy_2026-12-22_source_archive.txt; do not reintroduce hardcoded named workspaces, embedded authenticated iframe preview or stale layout spacing into the current protected workspace controls. No runtime source/permissions changed by archival.
- Checked each of the 177 duplicate entity collections with ID-only probes; all queries succeeded. Only four collections nonempty: AuditLog 15 old page-view events (11–12 November), ModuleDailyStatus 48 historical snapshots (11–12 November), WorkspaceSecurityPin 2 app-specific security settings (11 November), User 1 account also matched by registered email in original. No unique participant, staff, finance, document, roster, incident, task, or other operational records. No asset library files, custom domains, dependent templates, or active Google Ads campaigns. Copy connectors were disconnected. Do not migrate duplicate-only PINs or app-specific logs/snapshots into the original or treat them as current business data.
- User explicitly requested deletion of duplicate after comparison. Retire only the duplicate through Base44's recoverable trash mechanism; retain main and its existing production domain, records and permissions. No publication or workflow activation during this paused review. Confirm deletion through API and app list; recoverable app trash window is 30 days; restoration may not recreate released connections. Source archive is not a data backup.
- Retirement verified: original consolidation checkpoint 6b2a253a3f6cc8c296d7f78b (777460a9898a8ff6b5406e914ceb46035245b66a). Base44 delete operation completed for duplicate only; refreshed owned-app list now returns just ComplianceHR Infinity 6ac9f91f0d82b1f80ec6a25f, original published URL still resolves to https://compliancehrinfinity.com, duplicate published URL returns 404. Deleted app is in Base44 trash per documented deletion semantics, not permanently erased by this operation. No changes to main runtime source, live records, or publication state.

## 22 December 2026 — Three workspace remotes, settings and navigation publication
- User explicitly paused workflow repair and prioritised a three-remote navigation design, then clarified module filters belong in Quick Apps, workspace views beside AI Quick Ask, tabs/menu in the Workspace Controls remote rather than the logo header. Partial action-report/AI/procurement workflow source saved as named recovery checkpoint "Paused workflow repair draft — not for production" at 09c1d087e41d08875bf15f0f9d35fb5552f12a59; excluded the eight unfinished backend/workflow file changes from the navigation release by restoring their previously tested versions. Do not restore the entire paused snapshot and overwrite newer navigation: selectively integrate its eight files when authorised to resume. No workflow activation or manual runs in this navigation release.
- CHRI-NAV-03: Shared WorkspaceRemote layout for three responsive independent blue remotes: Workspace Controls, Shortcuts / Quick Actions & Views, Quick App Bar · Modules. Consistent contrast-conscious labels, gradient tiles, icons, focus outlines, no sticky or height-clipped sections; dedicated module search of all role-permitted modules plus 5 pillars/11 groups/all and selected group filters inside the module remote. Workspace view selector in shortcut remote. Standalone Administration, Team Leader and Second Screen use shared remotes; same security/PIN boundaries, per-workspace theme and screen-saver callbacks. No fake actions or duplicated replacement engines. First navigation version checkpoint 6b2a29467dbf3419c4affaf6 (913479893e91450ec889ad510d5c498ac3881904) actually published 07:40:06 UTC.
- CHRI-NAV-04: Hamburger menu moved from logo header into Workspace Controls heading; mobile/desktop main menu uses actual existing sidebar dialog, standalone menu opens permitted directory. Added explicit route-derived entries for user guides, business settings/company safe, data control, notifications, executive dashboards, my payroll, risk/chemical dashboard and connected workflows; personal and document-tools dialogs use verified existing deep links. Second-screen selection only for allowed modules; shell's own theme, views/main app controls are in shared remote. Corrected directory/launcher permissions for Workflow Studio (compliance gate) and Assurance Audit Matrix (evidence gate), not role authorization. Admin catalog has 92 permitted entry points of which 61 are module-launcher tiles; counts depend on role. Company Safe keeps existing access checks, privacy and approval rules; no business data/access settings edited. My Account remains existing self-service profile details, not a separate credential management system. Specific module forms, contextual layout and record actions remain within their existing pages rather than globally exposing every edit action.
- Candidate exact source 20a4bb2e9079ec6e648e982fde84f3341f800e2e; deployment checkpoint 6b2a2a7d2d1d0e02a20a2c9b. Fresh lint 0, 280 Node tests/339 Deno tests (619 total, zero failed), both typechecks 0 and production build 0, whitespace check 0. New tests establish route existence, permitted role filtering and placement; these are automated source/logic tests, not signed-in visual user acceptance. No backend/schema/workflow changes relative to previously tested 7d151f5e.
- Base44 production deploy returned exact checkpoint and commit with timestamp 2026-12-22T07:45:27.266578Z (17:45:27 AEST), share URL https://compliancehrinfinity.com; did not override unapproved API warnings; checkout unchanged. Subsequent app status ready matched the deployed commit. Live custom-domain /dashboard smoke check opened login with returnTo=/dashboard, confirming the public site is reachable and sign-in protection retained. Browser lacked signed-in session, so authenticated click-through, pixel layout, mobile/tablet visual acceptance, actual recipient delivery and full role-based hosted RLS tests remain **not tested**. No claim that every module, workflow or operation is complete.
- Next: resume paused full-app audit/repair only on user's instruction. Preserve latest nav checkpoint and fix verified remaining workflow handlers before enabling or publishing them. User acceptance of remote layout can be checked from original app after refresh/sign-in; no production data, user credentials, PINs, payment, or outbound alerts modified by this release.

## 22 December 2026 — unified, header-width navigation remote
- User requested one consistent remote with Workspace Controls, Shortcuts / Quick Actions & Views and Quick Apps retained as separate sections. CHRI-NAV-05: one outer continuous navy-gradient housing with internal section dividers; shared responsive width and margins for the brand header, gradient strip, compact header and navigation. Same independent headings, icons, accessible controls, module filters, role-gated directory, PIN boundaries, menu and all previously implemented functionality kept. No new routes, permissions, data writes, workflow changes, or pinned viewing. Remote height grows naturally with its contents; width aligns with header rather than forcing an equal height.
- Actual pre-change source 1ca017b3 (platform SDK package update included); candidate ab7ee44617b01a6fbf28dc21e3e45b2391b2478a, checkpoint 6b2a34e7cbbc32a4b1bfb008. Fresh lint, 281 Node tests and 339 Deno tests (620 total, all passed), both type checks, production build, and diff whitespace check passed. Change scope relative to starting source: AppLayout, shared navigation wrapper, navigation stylesheet, and regression test only. The platform's existing SDK update from 0.8.70 to 0.8.71 was not made by this task but was included in the verified build.
- Published successfully on Base44 at 2026-12-22T08:29:51.599666Z (18:29:51 AEST), exact deployed commit/checkpoint returned; custom domain https://compliancehrinfinity.com. No unapproved API warning override and no checkout update. Authenticated visual/device and every-role click-through remain not tested; previous sign-in boundary already observed in browser. Continue paused workflow work only when requested.

## 22 December 2026 — narrow workspace / embedded preview fit
- CHRI-NAV-06: User's chat screenshot confirms the Workspace Controls and Shortcuts sections share the continuous blue housing; right edge is not visible in the screenshot (crop versus actual overflow not established). Hardened the header and shared remote against narrow layout overflow: fixed zero-minimum outer grid track, max-width bounds on sections/tiles/filters, flexible heading and slogan, constrained logo, and desktop side navigation now begins at the large breakpoint with menu and bottom navigation retained below it. Existing section categories, permissions and module functions unchanged.
- Targeted navigation tests 8/8; full 282 Node + 339 Deno (621 total), lint, both type checks, production build and whitespace checks all passed. Candidate 3e85a5be56ba80a8bc89b2088693d20410490cf2, checkpoint 6b2a377f147ea85855a295ce. Base44 confirmed exact deployment 2026-12-22T08:40:41.078759Z (18:40:41 AEST) and ready status for the same version at https://compliancehrinfinity.com. No user records, permissions or workflow activation changed; authenticated interactive preview acceptance remains outstanding because the agent cannot directly control the user's chat frame.

## 22 December 2026 — compact and vivid navigation remote
- CHRI-NAV-07: Reduced outer/section padding, grid gaps, minimum desktop tile height from 2.8rem to 2rem, labels from .78rem to .72rem and icon sizes without hiding or clipping text or modules. Header width remains shared; remote height adapts to displayed options, and narrow/coarse-pointer layouts retain 2.75rem targets. Candidate c2e84ad3962c17768e1a4289ae88250c3c4d5548, checkpoint 6b2a38b2319b25b133a040ef, published 2026-12-22T08:45:50.429069Z; 283 Node + 339 Deno passed, lint/typechecks/build/diff passed.
- CHRI-NAV-08: Refined blue remote housing with neon cyan-blue-violet-pink perimeter and 16 distinct, contrast-tested gradients, bright individual button borders, white icon plates and stable module hues across search/group filtering. Administration Workspace, Team Leader Workspace, Daily Briefing and Tasks moved from Quick Apps to role-gated Shortcuts, Quick Actions & Views; all original routes, directory access, and authorisation preserved. Candidate c510790f091110f5b1055bc3c3d8366fd7354c96, checkpoint 6b2a39b6b5d9b537ecbebad7; 285 Node + 339 Deno passed (624 total), lint, both type checks, build and whitespace passed. Exact published version confirmed ready 2026-12-22T08:50:11.224911Z (18:50:11 AEST). Authenticated visual acceptance in the user's embedded view remains awaiting user confirmation. No workflow activation or production records changed.

## 22 December 2026 — workspace selector alignment, proportional tiles and compact header-height remote
- CHRI-NAV-09: Workspace view controls moved into top-right trailing shortcuts heading, secondary-screen selector in same heading; removed cross-component portal; secondary-screen navigation actions remain in grid. All action/module grids share auto-fill column tracks and equally proportioned rows; module filter form remains separate. 286 Node + 339 Deno tests passed, lint/both type checks/build/diff passed. Checkpoint 6b2a3a791e969095492c5fc2, candidate d3d3a97dd6025a670da6d9799ef0ed2a25bac9fd, deployed 2026-12-22T08:53:26.183379Z.
- CHRI-NAV-10: User clarified desktop remote should match the brand header's height and width while All Modules may expand. Real brand header measured using ResizeObserver; matching minimum height (no fixed clipping), further compacted desktop tiles to 1.625rem minimum, .68rem labels, narrower equal tracks, smaller icon/spacing, compact inline module filters. Normal group/search results use one responsive module row with accessible page navigation, correct active-route page and complete permitted directory; All Modules deliberately shows the full filtered list. Narrow/coarse-pointer screens and content that cannot fit may reflow/grow instead of clipping, retaining 2.75rem touch targets. Candidate 755c3adc12a7c613e3a66b63e320a6676428cb20, checkpoint 6b2a56b12f59145e17ced2e4, 288 Node + 339 Deno tests (627 total), lint, both typechecks, build and whitespace passed. Base44 deployment and ready exact version confirmed 2026-12-22T10:53:49.635445Z (20:53:49 AEST). No live user records, permissions or workflows changed; actual embedded visual acceptance still requires user's confirmation.

### 22 December 2026 — fresh enterprise NDIS and aged care stakeholder requirements review
Canonical continuation register: `docs/specifications/Enterprise_NDIS_Aged_Care_Acceptance_Register_2026-12-22.md` (user's entire submitted list, row-level source evidence, acceptance criteria, external dependencies and scope-specific release gates). Source baseline dd28ac2c07017817251cf35638262ed9c4835c77 / restore checkpoint 6b2a584ea8a4260888ce2d52. Lead and two independent ChatGPT reviewers coordinated; current Claude session inaccessible, no new Claude decisions inferred. First P0 repairs: overnight linked-ID roster collision checks and truthful sign-off, complete tenant-scoped historical timesheet/payroll read and no unverified rates or lodgement-ready exports, offline capture privacy quarantine and validated online forms, independent NDIS/SIRS notification evidence, aggregate-only internal audit summary, honest seven-register review aging board. All 649 automated tests passed (310 Node + 339 Deno), lint (4 GiB heap), both configured typechecks, build and diff whitespace check exit 0 on source bd624b54da3ee2a2f92a3275ab3630bcdf115ed5. Remaining P0: universal server-side force field, screening/training/policy gates, verified regulatory deadlines/receipts, correct recipient/delivery and four calendar review cycles, full secure offline, payroll rules/attestation, immutable vault, contracted government connections and data sovereignty. No production record mutation, regulator notification, real payroll, workflow activation or publication. Authenticated UAT and independent domain approvals pending.

## 23 December 2026 — consolidated audit acceptance pack continuation
Existing canonical `docs/specifications/Enterprise_NDIS_Aged_Care_Acceptance_Register_2026-12-22.md` now contains AT04, AT22, SW/PT and IF acceptance families, HRQ independent reviewer packets and tenant matrix framework. Actual 244-schema inventory in `docs/specifications/tenant-isolation-entity-matrix.csv`. Staged roster incomplete participant page/clock validation and handover receipt readback repaired, not activated. Test code f6dbbd6ff6e9528fec75013fc1ab1557335666c7, restore checkpoint 6b2b56613d4e981193c4b33b; 741 automated tests pass (341 Node/400 Deno), lint/typechecks/build/diff exit 0. See register for per-case expected outcomes and open live UAT/reviewer/cutover gates. No live records, email, workflows, or release changed.

## 23 December 2026 — AUT-005 / AUT-006 candidate continuation
Canonical acceptance register updated with staged calendar-month review/receipt planning and read-only tenant-calendar reconciliation safety; 20 new focused tests, total 761 (341 Node / 420 Deno), lint, both configured typechecks, Vite build and whitespace exit 0 at exact source 55836695527cc5baeeb7f4a3fc6183deb23ad5f4; strict Deno check for new helpers passed; restore checkpoint 6b2b57ffe6761b30ff790d44. Hosted metadata confirms inactive failed Calendar Sync, active review jobs and retired incident trigger condition false; preview endpoint available but synthetic signed-in UAT still open. No active handler switches, real notifications, record modifications, workflow status/schedule changes, or publication. See canonical register for open release gates, root causes and next steps.

- 23 Dec 2026 POL-2026-12-23-OPT-A: Kristy's metadata-only platform owner policy supersedes prior owner full-access decision; authoritative brief plus source-only candidate and 244-entity channel matrix in canonical acceptance register. Native admin/service-role isolation remains P0 release blocker. AT22 exact stable-ID roster reconciliation and scoped handover receipt contract staged; no live cutover. Verified source 435ff5634dfbf0a05281e5b737d4af5d2a828922 / checkpoint 6b2b5c8965e0102094aa7b12, 781/781 configured tests (344 Node + 437 Deno), both configured typechecks, lint and build exit 0; standalone Deno dependency issues and preserved original brief CRLF documented. Continue native enforcement and tenant-scoped job migration, hosted synthetic RL-07 negative/positive channel acceptance, independent reviewer and lawyer confirmations. No production changes or release approval.

- 23 Dec 2026 H23: five delegated priorities and exact independent-reviewer handover recorded in canonical acceptance register; technical security/integration/QA reviews, 244-entity/139-function/68-workflow boundary inventory, synthetic native-rule and job-target tests, government evidence dashboard with 0/5 verified, truthful source copy and header contrast. 789/789 tests (352 Node / 437 Deno) at source d538a5c323a92220b896fa1b16dc37eda8969170 / restore 6b2b60bb28783abd31cdea4f, configured checks pass. Native enforcement safety review rejected active scope change; live role migration, synthetic-only signed-in UAT, scheduled trigger and receipt evidence, independent human approvals and production complete remain BLOCKED/OPEN. No publication or production records/settings changed. See H23 for complete five-part disposition, decision log, risk register and next actions.

## 31 December 2026 — H31 priority handover

- [x] Fresh baseline, independent technical specialist source repairs and final full regression: 828/828 (382 Node + 446 Deno), lint/configured type checks/build passed. Source commit `a3770729a6273ef8f471139863e7756a99dfd7c3`; restore point `6b352b9af4eda9c556bf7212`.
- [x] Isolated private hosted native synthetic UAT (4 principals, 80 checks; 76 pass, 4 fail). Lab evidence checkpoint `6b352b067cfcc58891ea82f6`; revoke all synthetic users and verify revocation.
- [x] Record staged security/job contract, role scope and frontend workflow/evidence guard changes and limitations in acceptance register H31.
- [ ] **RELEASE BLOCKER RL-07-NATIVE-PARITY-2026-12-31:** Base44 direct native UPDATE protected/absent record status parity; vendor or independently verified architecture remediation, full direct-channel retest. No production native change or release yet.
- [ ] Verify actual platform owner/editor separation, all entities/API/MCP/file/export isolation and preservation of authorized tenant admins; migrate trusted scoped jobs and enforce durable idempotency.
- [ ] Execute actual app-wide synthetic acceptance, cross-device durable handover and receipts, incident/shift-note/scheduler/provider evidence; confirm external independent human reviews; release and rollback gates. No live scheduling changes, notification sends, publication or sign-off claimed.

Canonical H31 detail: `docs/specifications/Enterprise_NDIS_Aged_Care_Acceptance_Register_2026-12-22.md`.

## 31 December 2026 — Claude summary H31-R2 controlled repair and reconciliation

- [x] Verbatim independent summary retained, linked and reconciled in `docs/specifications/Enterprise_NDIS_Aged_Care_Acceptance_Register_2026-12-22.md` H31-R2.
- [x] Retired fixed-recipient incident alert explicitly inactive with inert definition; main/studio hosted readback, no matching QA/lab alert, zero recorded retired-workflow runs. Current scoped in-app alert content/recipient and dedup guards source tested; external routing, acceptance and forensic gate open.
- [x] Regenerated Option A inventory for 69 source workflows; native status NOT VERIFIED. Internal NDIS manifest source-tested; explicit missing/unverified list and hash, no personal export. Document editor now draft-only and version-specific acknowledgement counts, no fabricated fallback or historic mutation; pending governed approval/archive/revision held.
- [x] Exact source 9f5d29ac583dc86e27a2ba612a4e7d455278f0e7, restore 6b35318393c4ca79de91e680: 837/837 source tests (388 Node + 449 Deno), lint/type checks/build passed. Initial inventory failure repaired; no app publish, real customer record access or outbound sends.
- [ ] RL-07 native UPDATE parity and actual owner/editor separation, production tenant job binding, F01 successor email/forensic, F02 atomic linking/15m-24h-48h actual hosted cadence, F03 end-to-end receipts, IMPL-01 entity screening, IMPL-02 immutable vault and governed release, IMPL-03 auditor-ready evidence, DEC-01–14 decisions, independent regulatory/commercial/accessibility approval remain OPEN/BLOCKED. See H31-R2 for exact findings, limits and owners.

## 31 December 2026 — H31-R3 screening and staged roster safety
- [x] Replace UI name/deadline-only screening with exact linked workforce verification record and complete scoped inputs; deny unverified, contradictory or expired evidence, including overnight shift end; preserve unfilled participant support and valid worked-time corrections. Strengthen bulk reactivation/readback and share decision rule with staged canonical employee roster.
- [x] 842/842 source tests (391 Node + 451 Deno), lint, both type checks, build; standalone shared contract strict Deno check and whitespace final pass. Source ffad5c7332f838c28e77251657411790f702796c, executable checkpoint 6b3536174d39747eaf0e7500; whitespace-only follow-up 4a0b327322fc775036d3eb50cb126c07d95032fc. See canonical H31-R3.
- [ ] IMPL-01 entity-layer no-override remains OPEN: actual native role permissions, legacy linkage/assurance evidence reconciliation, server entry cutover, narrow authorised evidence projection, direct create/update/bulk/API/import/workflow gates and race/retention UAT. Existing native RL-07 release blocker, F01–F03, IMPL-02–03, all outstanding decisions and reviews retained. No publish or live notifications.

## 31 December 2026 — H31-R4 Director/Manager governance and Gemini shared-library handover

- [x] Preserve exact Claude decisions + CR-GEM-05 and CR-GEM-06 source attachments and reconcile seven decisions DEC-SL-01–07 in canonical H31-R4. Record A pricing, B regulatory updates, C template lifecycle separate, linked, no duplicate engines; Gemini owns CR-GEM-01–06, Claude verifies. No live changes or merge in those areas.
- [x] Formalise tenant Director/Manager designations and pure staged approval criteria in both identical role matrices, without granting any application role or native permissions. 851/851 (400 Node / 451 Deno), lint, both configured typechecks and build pass. Executable source `0d8f7c7e1cc89c7290748a7df14e61ebdd66417b`, restore `6b35398673f2ec232ae1a566`; verifiable decision/identity/receipt rules but no production approval authorization.
- [ ] Trusted designation/natural-person/authority bindings, domain-specific material threshold and conflicts, durable append-only receipts and atomic application, actual scoped native authorization and signed-in UAT pending. CR-GEM-05/06 are source-review design briefs, not deployed features. Existing RL-07 and prior repair/independent review gates remain. No external communications, production publication, price or regulatory data import.

- [x] Both reviewer briefs and concurrent complaint-copy edit retained in exact latest tested revision bcbed1748a6a2eb85cac6160b1f1983703b5534b; 851/851 and build/lint/typecheck rerun passed; restore 6b353a5d0efa21182f769425.

## 31 December 2026 — H31-R5 CR-GEM-07 restrictive practice safety review
- [x] Preserve exact CR-GEM-07 and reconcile actual existing restrictive practice register and Incident schema. Official Commission guidance reviewed; six safety/clinical/regulatory design blockers GEM07-S1–S6 and actual current unverified Authorised/reported UI default noted in canonical H31-R5.
- [ ] Gemini/clinical safety lead to repair existing default/reporting truth and revise proposed design: protect factual capture, escalate required state authorisation and emergency/injury uncertainty, no missing-review exclusion or missed statutory reporting, validate applicable Commission portal, BSP/state/consent proof. Codex incident interface remains staged design; do not duplicate register, access real records or publish. DEC-01 and eight decisions, specialist verification, native RL-07 and earlier controls remain open. No runtime change in H31-R5.

## 31 December 2026 — H31-R6 CR-GEM-08 medication safety review
- [x] Preserve actual CR-GEM-08 and reconcile existing generic medication administration, care plan, consent and Incident source; reviewed official Commission/Core, medication safety and state authority references and recorded safety findings GEM08-S1–S8 in canonical H31-R6.
- [ ] Gemini/clinical safety team to revise proposed medication design: no administrative allergy override, no uncredentialed authorization or blocking factual event capture, independent validated chart, no automatic catch-up/rounding or S8 arithmetic, actual awareness-based notification assessment, internal vs verified regulator reporting, separate support levels, consent and chemical restraint links. DEC-01 and medication scope/clinical owner recommendations unconfirmed; documented RN, pharmacist, state-law, NDIS and privacy review required. No clinical runtime activation, direct submission or duplicate register. Prior RL-07 release blockers retained.

## 31 December 2026 — H31-R7 CR-GEM-09 participant goals and shift-note truth
- [x] Retain exact CR-GEM-09 and reconcile actual legacy Goal, GoalProgressNote, ParticipantGoalProgress, Shift, CommunicationEntry and ParticipantReview source; seven corrections GEM09-S1–S7 recorded in canonical H31-R7; authoritative NDIS/NDIA/OAIC source framing reviewed.
- [x] Existing rapid shift form F-02 marker no longer claims a goal update or unverified delivery; require scoped actor/participant and persisted note readback, uncertain retry guard; 854/854 automated tests plus lint/typechecks/build/diff at 1caece42d4f388f2e0373128d345f672dd1b9b87, restore 6b353dcdef0ec8e02e3fac87. No live/browser/native role verification or release.
- [ ] F02-GEM09-URI existing UniversalRecordIntelligenceRoutingSuite still marks progress from keyword matches, missing required goal ID and suppresses per-destination failures; coordinate legacy repair with CR-GEM-10; no duplicate/inferred goal or affected routing evidence. Stable IDs, existing native permissions, cross-device dedup, worker assignment, legacy status reconciliation, actual notes/goals reporting and hosted delivery remain OPEN.
- [ ] Gemini new goal versioning, participant/nominee consent & authorship, multi-goal target/evidence, calendar-month draft/report and human consultation/approval/distribution remain design-only. No automatic report, data migration, external sharing or publication. Owner decisions and participant advocacy, NDIS compliance/privacy specialist review, RL-07 and previous release gates remain unresolved.

## 31 December 2026 — H31-R8 CR-GEM-10 shift note workflow and legacy routing containment
- [x] Preserve exact CR-GEM-10, reconcile ShiftNote/CommunicationEntry, service evidence, vehicle safety, offline/speech and reminder sources; record eight design corrections GEM10-S1–S8 and specialist review requirements in canonical H31-R8.
- [x] F02-GEM09-URI existing unsafe universal routing contained: blank local review-only, no direct record reads/writes, keyword-to-event creation, false approvals, guessed consent, fake attachment, aggregate routing success or unverified export; authorised destination links retained. No real data writes; automatic integrations remain withheld, not completed. Four focused unit/static/DOM checks pass. Existing rapid and full note workflows preserved. No live role or visual/device UAT.
- [x] Other writer restricted MCP source config before H31-R8; mismatch in static boundary inventory repaired from actual config with explicit-empty wording; no relaxation or new config edits. 407 Node + 451 Deno = 858/858 and lint/typechecks/build/diff pass at 60971cc0c50a5a5abd1bf6e570ca07dff91973f4, recovery 6b3540a5cd7e9c09a88dea5f. First full run 1 inventory drift failure, corrected. Native RL-07 remains unresolved.
- [ ] Gemini new voice/structured notes, exception-only review queue, encrypted offline recovery, immutable addendum, participant access, verified fleet safety and 15m/24h/48h reminders remain design/implementation and hosted verification work. Confirm owner decisions, clinical/WHS/privacy/employment/NDIS/participant advocate review, stable identity and link reconciliation, actual-event capture regardless of missing evidence, secure notification and per-destination receipt. No schedule restart, ambient audio, live records, external sharing or publication. Do not globally close F-02/F-03.

## 31 December 2026 — RL-07 native platform blocker retest

- [x] Two technical specialist reviews; private lab role-only native permission retest 4 PASS / 4 FAIL, both rows unchanged (checkpoint 6b35d2297af27c80ccd41fac). Strict role-only RLS is not a sufficient fix.
- [x] Private vendor escalation packet and supported remediation criteria recorded in canonical H31-RL07. Not submitted; support sign-in required.
- [ ] Native response parity and empty bulk-delete refusal: vendor supported fix or proven separately credentialed data boundary; verify full direct channels and authorized positive results. Retain production no-go and independent release reviews. No live data or authorization change.

- [x] RL-07 vendor escalation sent 31 Dec 2026, 17:11 AEST, to published Base44/Wix security-program contact; verified Outlook sent item. No production/customer data or credentials transmitted.
- [ ] Await vendor response/reference and verify supported native remediation, then replay independent direct-channel acceptance matrix; release hold remains.

## 31 December 2026 — H31-R9 direct Claude reconciliation and messaging receipt safeguard

- [x] Verified direct Claude API; independently reconciled retained reviewer summary and H31 repair evidence using Opus 5.6 (broad response partial), Sonnet 5.6 (complete bounded summary), app engineering specialist and Opus 5.6 targeted review of new repair. No customer data or credentials sent. Canonical crosswalk, 60 candidate local Pack 3 slots and provisional IF-10 recorded in acceptance register; original exact pass-1 rows/slots not present and remain OPEN.
- [x] Fresh baseline 858/858 at b8395627aff75dbba0d74b68fed0fcc6c958d1ef; restore 6b36141bed7b883bce94280d. F02-R2-MSG-01 employee message form verifies exact primary persisted receipt, retains/locks uncertain draft, removes inbox delivery claim, and separates UI refresh from recording. 17 focused tests; 865/865 (414 Node +451 Deno), lint/both typechecks/build/diff pass at 4d8a2c8842fb9312c60dd10f83c09d90dc97a450; restore 6b3615337c4b96f2b4753470.
- [ ] Claude targeted review: source mitigation conditional; next backend test-scope work must prove persistence-before-external-effect or recoverable, durable idempotency across lost response/reload, direct function actor/tenant/recipient authorization, actual provider/recipient evidence. Full authenticated synthetic UAT and all other F/IMPL/DEC/M/P gates remain OPEN; no release.
- [x] Wix/HackerOne automated 17:11:48 AEST intake response observed in Outlook; prompted owner to read privacy terms and use private submission invitation. No portal submission, ticket/reference or platform fix confirmed. Do not copy private invitation to app or outside services; native parity release BLOCKED until independently verified.

## 31 December 2026 — H31-R10 employee communication repairs and inactive dispatch contract

- [x] Fresh 865/865 baseline, restore `6b36183817aa4b7b8e8b1ac4`; two AI specialists and direct redacted Claude Opus 5.6 advisory review.
- [x] Employee notes/logs, team posts and scoped read queries strengthened; independent readback before draft clear, uncertain submission retained/locked, review-only risk/task suggestions, truthful goal/delivery limits. 28 focused Node cases.
- [x] Pure inactive email-copy dispatch policy and 35 focused Deno cases. Source only: no active endpoint, proven atomic adapter, provider dispatch or delivery. Full project regression **928/928** (442 Node +486 Deno), lint, dedicated contract check, both configured app type checks and build pass at `9891cdbafcd43a67a0115330b0fbfa043306723a`; restore `6b3619b05d210282addbebe4`.
- [ ] Stable participant/teammate/goal lineage, authenticated native read/write and direct-channel checks, durable reservation/consumption adapter, persist-before-dispatch, crash/retry/unknown provider outcome, automationFabric queued/failed/conflicting receipt truth, verified external and recipient receipt, full hosted UAT and accessibility/privacy/NDIS human review. Do not enable the candidate or publish.
- [ ] RL-07 owner portal privacy acceptance/invitation submission and vendor engineering response/reference remain outstanding; fresh search showed no later engineering response. Release BLOCKED pending supported fix and independent retest; all other acceptance/marketing/production gates remain open.

## 31 December 2026 — H31-R11/R12 Claude recommendation follow-through

- [x] Package-update baseline `0cf5a01eca174d3c1dc1d4a2b8f79014784a6d86` 928/928; restore `6b3638326e33f646b62af880`. Two technical specialists; automation receipt UI independent readback/status and uncertain draft guard, inactive stable identity reconciliation; 40 focused tests. Source verified **968/968** restore `6b3639afd30e75db1dc847ab`.
- [x] Re-read Claude's retained original consolidated report. Direct Claude Opus advisory conditionally accepts source mitigation, recommends synthetic primary-before-dispatch/outbox and requires native parity, actual adapter/provider/identity/migration/retention/UAT/human evidence. Canonical recommendation crosswalk kept; exact original ~100+ individual pass-1 rows unavailable.
- [x] Inactive outbox candidate requires transactional persistence, independent primary and reservation evidence, atomic consume, independent consumption evidence, rechecked grants and independent outcome receipt. 22/22 new synthetic tests, no duplicate provider attempts in those fixtures. Full **990/990** (461 Node +529 Deno), dedicated contract and both app typechecks, lint/build/diff pass at `02c13207170dd2813fc1e618c6aee0ea757c54c6`; verified restore `6b363a83a8d37ba29c1b8f87`. No active imports, provider sends, production rules/data/schema/schedules or release.
- [ ] Claude closure: native RL-07 supported remediation and independent actual signed-in retest; owner portal terms/invitation action; durable transactional adapter and provider/recipient receipt, authorized retry/replay reconciliation; ID migration/rollback and all direct-channel authorization; remaining F01/F03/IMPL, DEC and UAT/human/integration/marketing gates. No 100% closure; next safe proof requires isolated actual storage/provider capability and vendor response.

## 1 January 2027 — J01-R13/R14 document-control and shared-handover receipt repairs

- [x] Fresh exact baseline 990/990 `5e12e35408d0d452108c1590bb5a7de6246b48c7`, restore `6b368a6ffbc4e1c161dd593f`. Two independent AI specialists; no live data or authorization changes.
- [x] IMPL-02 draft/create/review exact scoped pre/post readback, protected content, retained uncertain drafts and mounted register write lock. F03/R2 handover exact visible tuple/recipient, fresh list, no repeat ACK for exact already acknowledged, synchronous and date/refresh-stable mounted lock. IMPL-03 manifest counts vs underlying evidence clarified. J01-R13 1002/1002, restore `6b368ba75b110017d2f1390c`.
- [x] Claude Opus 5.6 direct redacted advisory (first truncated; complete targeted follow-up) identified visible conflict check. Pre-create no visible duplicate does not prove absence; post-create exact returned ID plus scoped count and complete matching list or uncertain/no replay. Claude confirms specific recommendation addressed at source-summary level, no more client-only change indicated pending native/adapter proof. Final `3962ae0d4c42f6ce4fd5ffb2e281ca0cbbb70cfe`, restore `6b368c2f24c6696b84af7327`, **1003/1003 (474 Node + 529 Deno)**, 36/36 focused, lint/both app typechecks/build/diff checks pass; 13 new Node tests. No native/hosted or human acceptance claim.
- [ ] RL-07 owner private portal terms/invitation and supported native deny parity, independent retest. Actual atomic uniqueness, CAS/lost-update, durable idempotency/transactions/provider and cross-device recovery, receiving-worker acknowledgement, stable linkage/migration, immutable document retention/audit file evidence, all 244 native entity checks, qualified human reviewers and full hosted integration/release/marketing evidence OPEN. No new vendor engineering response; earlier intake only. Preserve historical crosswalk and original missing pass-1 rows; no unverified 100% claim or production release.

## 1 January 2027 — J01-R15/R16 isolated real transactional storage proof

- [x] Fresh 1003/1003 baseline `78e07918305f90f84c9a11ac93d1fc9912c9a954`, restore `6b368d5347ebb08b49fd2aa9`. Two read-only AI specialists confirmed documented native atomic uniqueness/CAS/transaction and idempotency gaps; beta upsert duplicate/partial-write caveats and shared main/branch records preclude unsafe native experiment.
- [x] Test-only SQLite fixture against existing inactive outbox; real scoped unique constraint, atomic multi-row persistence and compare/consume, independent reads, synthetic attempt journal/outcome, temporary on-disk persistence and separate processes with start barrier, forced process exit/rollback/reopen, wrong binding/revocation, duplicate and changed payload tests. No live provider or active import. 21/21 new focused, 1024/1024 full at `41aec3402b5f1d179add21f01027b3a23e817dcc`, restore `6b368e1e0806ba4a46a91730`.
- [x] Direct Claude Opus 5.6 review of redacted summary requested genuine busy/lock timeout and commit failure. Four added actual SQLite tests pass (intent, consumption, outcome commit; independent held lock); complete targeted Claude follow-up confirms local error recommendation addressed at summary level, explicitly retains release hold. Final exact `208226af9d1d13ff6943bb7a3a52cccaac38ec37`, restore `6b368e7db0bd8531ac7bef6c`: **1028/1028 (474 Node + 554 Deno)**, 25/25 focused, dedicated Deno typecheck, both app checks, lint/build/diff pass. Initial two fixture typecheck errors corrected; three test-only files, no db files or active imports.
- [ ] Unknown effect remains reconciliation-required, no automatically replayed attempt; design for verified provider lookup plus independent append-only reviewer evidence only; actual provider, grant, native/approved transactional adapter, document CAS, stable identity migration and real hosted behaviour still need proof. RL-07 vendor engineering/owner intake action, 244-entity hosted matrix, actual privacy/NDIS/clinical/accessibility human review, full integration and activation approval remain OPEN. No live records, schema/rules, active entrypoints, real dispatch or publication; no production or 100% closure.

## 1 January 2027 — J01-R17 controlled-document CAS/history and uncertain provider reconciliation

- [x] Fresh exact `518691405cb4ddca70358f6da40d630654e4d673` 1028/1028 plus checks, restore `6b368fb34d8366a1d1125fe9`, two read-only specialists.
- [x] IMPL-02 isolated real SQLite document transaction fixture, actual scoped uniqueness, exact revision CAS, history and command receipt transaction, append-only triggers, concurrent process create/edit/Review, stale/hidden/foreign, protected metadata, failure/commit/exit/reopen and no replay. 19/19 focused; not native CAS/RLS, immutable external storage or live approval/revision path.
- [x] R2-RECON-01 inactive pure exact scoped unknown-outcome reconciliation; independent authorized reviewer, complete original/history proof, provider account/key/attempt lookup, definitive vs unknown, revisioned append proposal, independent exact post-read and current grant, no resend or delivery. 14/14 focused. Direct redacted Claude Opus 5.6 complete advisory finds both local recommendations addressed at summary level, no further necessary source-only change before next native/adapter proof. Corrected two dedicated type errors; final exact clean `6f031d4cf5184448de17855bc9181cb1723919c1`, restore `6b3690a142620d9e9b6106ae`, **1061/1061 (474 Node + 587 Deno)**, 33 new focused tests, dedicated checks, both app typechecks, lint/build/diff all pass; five new test/candidate files only, no active imports/DB files.
- [ ] Proven actual architecture/native RLS parity, real document CAS/immutable history, atomic reconciliation append including competing reviewers and current authorization, authorized actual provider query/receipt/grants, supported migration/rollback, 244-entity hosted tests and human reviews, owner approval for release remain OPEN. Vendor automated intake only, no reference/fix; owner privacy terms/private invitation action. No live data/rules/schema/schedules/active endpoint/provider/publication change. No 100% closure.

## 1 January 2027 — J01-R18 atomic competing-reviewer reconciliation proof

- [x] Fresh exact baseline `41e840244385f62d80b8459f09bfc73e34d13cbc` 1061/1061 plus checks, restore `6b36920895de19c388ca3dd3`. Two read-only specialists.
- [x] R2-RECON-02 test-only real SQLite adapter over existing persisted outbox, exact scoped grant/assignment/lookup and history replan in transaction, atomic evidence and revision, unique scope/one definitive, append-only triggers, independent post-read. Real processes competing same revision, authority changes/expiry, busy/COMMIT/rollback, exits/no replay and preserved original simulated attempt. 28/28 focused. Direct redacted Claude complete advisory confirms local competing-reviewer recommendation addressed at summary level, no further local design gap indicated, requires separately authenticated hosted proof.
- [x] Exact clean `9c33aa946ca3212886d9d9e753bcf9daa76bab69`, restore `6b36928d2b75c75422c39da3`, **1089/1089 (474 Node + 615 Deno)**, dedicated Deno checks, lint/both app typechecks/build/diff pass; three test-only files, no active imports/DB files. No live data/rules/schema/schedules/connection/provider/activation change.
- [ ] R2-PROVIDER-CAP-01: app Gmail expired send-only; other candidate mail/status connections unavailable; current documented Core.SendEmail lacks proven receipt query/idempotency, sendAppEmail operation response not delivery; verify active caller truth. Need approved isolated hosted transaction/RLS and provider account with status/receipt/idempotency/synthetic sink; real reviewer grants; native parity (vendor automated intake only, owner private portal terms/invitation), all prior acceptance/human/integration/marketing/release gates OPEN. No 100% closure.

## 1 January 2027 — J01-R20 legacy professional email and communication receipt truth

- [x] Fresh exact baseline `af9fe6c06174c9cb24e2a1031447d6508fdb4e66`: 1110/1110, restore `6b36e0b6030c8bf52e012ecb`.
- [x] R2-PROVIDER-CAP-01 LGC-01–03: five legacy professional email/bulk/template/reply/employee-log UI paths use exact scoped primary readback before optional email, newly confirmed register link and independent pre-dispatch recheck. Validate recipient list, mounted duplicate/uncertain hold and receipt-truth labels; automated alert counts unavailable on failure. Administrator-only selection explicitly withheld pending verified route; no new provider or recipient claims.
- [x] 24/24 new focused mocked/static tests; first lint two unused imports fixed, final `7ead5df50d0384ff452815c4b5af9db64c7fd885` **1134/1134 (519 Node +615 Deno)** lint/both typechecks/build/diff all exit 0; restore `6b36e2105a5cdda9f89104d5`. Canonical acceptance register updated with root causes and exact evidence.
- [ ] Gmail remains expired send-only; app Outlook/Graph/Supabase disconnected, no new native vendor engineering response in bounded search. Legacy direct server authorization, verified provider/recipient evidence, actual transaction/CAS/idempotency, attachment access and stable identity, administrator-only routing, all authenticated tenant/role/visual/privacy/NDIS/clinical/accessibility and other release gates OPEN. No live sends/data/schema/rule/active backend or publication changes; no new Claude generation.

## 1 January 2027 — J01-R21 badge and support email receipt mitigation

- [x] R20 code plus documentation baseline restore `6b36e23bd82dfc5e5de93213`.
- [x] LGC-04/LGC-05 four existing interactive name-tag and support forms use scoped mounted email-request observation and reconciliation hold, no false sent/ticket confirmation, failed support count unavailable and privacy guidance. Eight new mocked/static checks, exact `e7b7c5f855bc5e02b882698323ea20600816cae6` **1142/1142**, lint/both typechecks/build/diff pass; source restore `6b36e2d0be939245b6bc9e8e`.
- [ ] Existing support backend still sends before best-effort ticket persistence; badge HTML/recipient and support destination/authority validation, durable receipt/transaction/retry, provider delivery, RL-07/native authorization, hosted UAT and all independent human/release gates remain open. No live provider, records, schema/rules, active backend or publish change. No 100% closure.

## 1 January 2027 — J01-R22 scoped support read and staged notification safety

- [x] Fresh exact baseline `e09b1ddf4ea160c1c68f2b7839b4ccf6631da2b8` 1142/1142; restore `6b36ea16f80e6d09753bc52d`.
- [x] LGC-05-RD: support request listing checks exact tenant, requester email + creator ID, active and approved scope before/after, unique valid IDs, stale render/response, bounded count. 18 mocked/static Node tests. Legacy rows with unverified creator withheld for review rather than reassigned or deleted.
- [x] LGC-04/05-BE inactive candidate: bounded exact support intent, independent persisted full ticket proof, reference-only approved tenant destination, server staff resolution, escaped badge text and safe headers, no caller-provided address/file. 37 focused Deno tests. No active imports; existing dispatch handlers remain unchanged.
- [x] Exact `7a6d2de411f63da642a9107f3ae60df7bcede10e`, **1197/1197 (545 Node +652 Deno)**, 55 new focused tests, lint/both app typechecks/build/committed-range whitespace pass; restore `6b36eab1c799ea2539f7b066`. Canonical register updated.
- [ ] Hosted requester lineage/legacy migration, ticket schema/transaction/outbox and idempotency authorization, verified route/branding/provider, native parity RL-07, independent UAT/human review/release gates remain OPEN. No real records, sends, rule/schema/active backend changes, publication, new Claude generation or 100% closure.

## 1 January 2027 — J01-R23 communication attachment and profile identity scope

- [x] Fresh exact baseline `fbc027b1422a18cb366916c79acda235213d5027` 1197/1197, pre-restore `6b36f20a7f8308cae9fb1d0b`; two independent read-only AI specialist source reviews; Claude connection verified (no new paid generation), vendor query automated intake only.
- [x] LGC-ATT-UI01 shared attachment component seven call paths, exact fresh scoped record/tuple, before/after actor + signing, safe HTTPS, stale scope hold, unverified/direct legacy links withheld; 28 focused tests.
- [x] PROFILE-ID-01 active shared route profile detail exact tenant/id, self-link/email, current account/role cache key, no stale cache during verification; no role expansion; 20 focused tests. Exact `b8722afd0c18d15272cebc3cf925f97b6aceffbc` **1245/1245 (593 Node +652 Deno)**, lint/both typechecks/build/whitespace pass, restore `6b36f2e967952966dcfda510`; canonical acceptance register appended.
- [ ] LGC-ATT-BE01 unlinked/service-sign and URL bypass, studio transcription private-file ownership; PROFILE-ID-02 self-profile read/save, stable participant/employee name-link migration and other directory/export scopes. Native storage authorization and authenticated 244-entity parity, provider receipts, qualified human reviews, release/marketing gates remain OPEN. No live data, email, backend, schema/rule or publication change.

## 1 January 2027 — J01-R24/25 self-profile receipt and Claude-directed private file policy

- [x] R23 source and canonical register checkpoint `6b36f3214604c3dba6d12a8e` exact docs-only `39b039c88b4db1fb1d51791a0bb1ba874981e1fa` after passing 1245/1245.
- [x] PROFILE-ID-02 self load exact stable linked tenant/id/email, no email-only fallback; mounted account/generation guard, allowlisted changed readable fields only; stale/hidden values withheld, independent exact save+log readback, no repeat on uncertainty, downstream bridge/audit unconfirmed. 26 focused Node tests, **1271/1271**, exact `44fa6f5419109d2512db298b291dedbae512cebe` restore `6b36f3b43a86d4a63bad51cb`; lint/both typechecks/build/diff pass. No actual CAS/immutable log/durable mounted-to-reload idempotency or direct backend proof.
- [x] Owner approved one paid Claude generation; direct Opus 5.6 complete bounded redacted advisory: conditional local logic, no immediate demonstrable extra profile/view correction from summary, highest reachable existing service file handlers; verify short expiry, attempted/confirmed distinction. Confirmed source reachability for sendProfessionalEmail and studioTranscribe; no active backend change.
- [x] LGC-ATT-BE01 staged default-deny private-file policy, verified immutable actor/tenant/purpose binding, independent persisted intent, verified recipient/processor/meeting consent, no caller URLs/bytes, eligible plan only with proposed 300s expiry and atomic/current grant requirements. 39 focused Deno cases; exact `8026a332074a37e1c7baf357188d51c77ded335b`, **1310/1310 (619 Node +691 Deno)**, lint/both typechecks/build/committed whitespace pass; restore `6b36f420bab9924b15026727`; only test imports candidate. Canonical register updated.
- [ ] Activate only after supported native immutable upload provenance, exact destination+processor binding and atomic storage/dispatch, grant/consent, URL expiry and current auth proof, durable profile CAS/log/idempotency, direct field permissions, stable participant/employee record migration, all qualified human and hosted native/integration tests; RL-07 vendor response/parity retest and release review outstanding. No actual records, signing, emails, transcription, schema/rules/active backend change or publish; no 100% closure.

## 1 January 2027 — J01-R26 destination snapshot and temporary file UI restrictions

- [x] Fresh baseline `8cfa6421452aef183a7ded692175be609df1161d` 1310/1310, restore `6b36f4a724a3327de12b9720`; two read-only specialist reviews; retained Claude advisory, no fresh paid generation. Vendor query intake only.
- [x] Inactive file policy exact filename, URI/hash, processor/account/version and recipient address+ID canonical persisted fingerprint, 9 new Deno cases. ProfessionalEmail files withheld before upload/dispatch, text-only legacy guard, employee log text-only disclosure, MeetingStudio record/upload/transcription/opening paused while manual transcript and historical data preserved. No active backend change.
- [x] Uncertain self profile draft frozen and unreadable prior log withheld. 11 additional Node checks. Exact `a4d81305eba15298bfafd4d1265d02a03d78fb17` **1330/1330 (630 Node +700 Deno)**, focused/lint/both typechecks/build/committed whitespace pass; restore `6b36f5364b403c3d28c39692`; register appended.
- [ ] Re-enable restricted file paths only after actual native scope/immutable upload and provider processor/recipient grants, durable transaction + independent receipts/direct authorization and release approval. RL-07 vendor fix/retest, legal/clinical/accessibility and full hosted acceptance remain open; no actual records or publication, no 100% closure.

## 1 January 2027 — J01-R27 participant document scope and truthful evidence

- [x] R26 verified source and acceptance register restore `6b36f551222f05263c473241` at docs-only `4ee7ffb393929f7a4351c33f7bdb75874f561fc9`.
- [x] PROFILE-ID-03 existing participant document register: five stable-id source families, exact tenant/actor/profile and row/linked intake case, page bounds, stale generation and fresh exact open recheck; legacy name-only goal notes withheld, not deleted. Structured record viewer only for this route pending original-file provenance.
- [x] DOC-TRUTH-01 controlled record builder/viewer and Word/Excel exports use recorded values, no invented approvals, dates, identities, evidence, filing or registration claims. Account-bound viewer event, explicit unknown states, escaped HTML and formula-like spreadsheet text; storage and signing behavior for other legacy paths not proven.
- [x] 24 new focused mocked/static tests; exact clean `7b0381cd769fc3289282dc65ccfa21e4a13da7c4` **1354/1354 (654 Node +700 Deno)**, lint/both typechecks/build/committed whitespace all pass, source restore `6b36f67e06ccafece9de1d74`.
- [ ] Actual native role/field and storage grants, safe durable goal linkage, independently verified profile/photo and remaining direct original-file paths, atomic transactions, provider receipts, RL-07 vendor-supported parity/hosted 244-entity and independent human release gates remain open. No production data, schema/rules, active backend, external file signing or publication. No 100% closure.

## 1 January 2027 — J01-R28 independent specialist follow-up

- [x] R27 canonical register restore `6b36f6a6b8ce1eab2f503084`, docs-only `10fa9bfee35b6a3a6d4b96b9e532aa0da3bb4847`.
- [x] Both independent source specialists identified stale viewer action authorization; security specialist flagged incomplete export evidence; workflow specialist flagged PDF audit identity. Current mounted structured participant viewer requires exact fresh auth, renewed scoped record check, current viewer generation before print/download; close on scope unmount, deny and clear on uncertainty. Generic viewers recheck actor only, unresolved original-file path untouched. All four exported formats preserve recorded body, expiry and review/approval notes independently of custom fields; CSV related documents and export meaning, corrected PDF record ID association only if valid. No claim of audit receipt.
- [x] 4 added focused tests (28 combined); exact source `464f584c93d651a1b2f96c46d6a1f2d47651623b`, **1358/1358 (658 Node +700 Deno)**, lint/both typechecks/build/committed whitespace pass; source restore `6b36f712dee43b3f7dac7ab4`.
- [ ] Native/vendor parity, direct storage/endpoint authorization, other raw legacy viewing/export paths, durable event receipts and identity migration, qualified human and hosted UAT gates remain open. No production action/publication or final readiness claim.

## 1 January 2027 — J01-R29 legacy viewer, vault and profile photo exposure reduction

- [x] Fresh exact docs baseline `04502205da62d3ae88dd4c95cb8ec82b046d5a91`, 1358/1358, pre-restore `6b370212be15e3bd36630640`; two independent specialist read-only reviews. Retained Claude Opus advisory, no newly authorised paid request. Bounded RL-07 mailbox query: original escalation + intake only, no vendor engineering fix.
- [x] DOC-FILE-02: removed generic viewer direct original-file resolver and URL/iframe/image branches; binary hold separated from scoped record authorization, generic current-actor structured views preserved. Explicit record summary rather than original file and no false original-file download success. Other legacy signer components and direct native authorization remain open.
- [x] PROFILE-ID-04: participant vault no longer queries personal profile by first email match, uses stable personal ID or exact scoped profile identity and existing checked participant document register; original-file opening and direct upload/edit/delete/acknowledgement actions from this view withheld pending safe identity/action authorization. Shared ProfilePhotoControl now static accessible placeholder; no sign/upload/update from control; existing photos preserved. Unsafe consent extraction through old dialog no longer mounted by this vault, endpoint not changed; goal identity remains unresolved.
- [x] STUDIO-READ-02: filed-design metadata only (no eager signing); exact active approved actor/tenant/creator/kind/nonarchived/ID and bounded complete page checks; sanitized written content and fresh exact record read before open/download; hold changed or stale records, no binary references in rendered data. 17 added focused tests; 54 combined targeted Node checks.
- [x] Exact clean `b6df7ec44bbe0071e3dbdf91a1a7b0bffd8aeb4f`, **1375/1375 (675 Node +700 Deno)**, lint/both typechecks/build/committed whitespace pass; source restore `6b3702ba6020e58c49b172ca`.
- [ ] Native RL-07 remediation and supported independent retest; other legacy signer, active consent extraction, goal name-only linkage, trusted storage provenance/ACLs, durable transaction/outbox receipts, broader directory and direct channel authorization, 244-entity hosted acceptance, qualified human reviews and separate release decision remain OPEN. No real data, file effects, rules/schema/active backend or publication changes. File/record mutation holds are temporary source controls, not resolution of native authorization or 100% completion.

## 1 January 2027 — J01-R30 participant vault route isolation after specialist follow-up

- [x] R29 canonical register restore `6b3702e7c54e6040411c9320` at docs-only `172c5d923277c28b945b6c38cbed9011bdc6181a`. Security specialist follow-up found no new critical binary bypass; workflow specialist identified root participant report/legacy query/subscription and mismatched staff-profile route gaps.
- [x] PROFILE-ID-04/VAULT-ROUTE: raw Participant role always resolves only exact stable personal participant link, rejects staff-kind or employee route/mismatched participant ID, no legacy profile fetch. Separate mounted participant vault prevents shared business/staff legacy queries, listeners, report generation and company safe controls. Legacy workspace keyed current actor/tenant/role/email, fresh actor check before legacy query. Scoped management participant path uses the checked record component; no role expansion. 2 added synthetic/static checks, 19/19 file/route focused tests.
- [x] Exact clean source `3ecfb75030f36524a898a2d79f396e1fd06de8d7`, **1377/1377 (677 Node +700 Deno)**, lint/both typechecks/build/committed whitespace pass; source restore `6b370346a060d2a0e90e13e0`.
- [ ] All prior native, stable-goal/record and provider authorization, other legacy manager aggregate/report paths, full hosted role/244 entity tests and qualified human review remain OPEN. No actual records, external effects, active backend/schema/rules, publication or new billed Claude request; no release or 100% closure.

## 1 January 2027 — J01-R31 stable goal lineage and truthful consolidation

- [x] Fresh exact R30 docs baseline `0836d00c963bab33fdad4fb2d9999702c2616c56`, 1377/1377; pre-restore `6b3704e41badba77a750dd44`. Two independent AI app-specialist initial and follow-up source audits; retained Claude Opus review, no new separately billed generation.
- [x] PROFILE-ID-05 / GOAL-LINEAGE-01: safe bounded tenant legacy review, recorded exact-participant progress only with current actor/profile and specific row grants, no inferred participant goal association, no raw file or progress writes in held goal views. Preserve personal staff goals and ordinary shift/employee notes, with no new goal progress marker. Participant-specific legacy name-only diaries and unverified incident profile association withheld; records retained. Roster label retention requires unchanged historical label and exact stable participant ID at UI save boundary; new/copied linked labels withheld, explicit clear rather than silent reassignment. Employee note readback denies unexpected goal markers; rapid note context and profile summaries explicitly unverified.
- [x] INACTIVE candidate employeeGoalCommunicationLinkage now requires separate independent version-specific GoalProgressNote attestation with exact reviewed parent goal and participant; no source-note or write authority. Legacy register consolidation mutation removed (all four pairs marked not verified); no failed or partial work counted as complete. Follow-up specialist consent and reassignment edge cases corrected and tested.
- [x] Exact clean source `053398bb11a3a0bbadef1f108821cd7c11472c18`, restore `6b3706685fd133cde357775d`, **1402/1402 (696 Node +706 Deno)** zero failed/skipped. 25 additional regression tests since R30; focused mock/static/DOM tests, npm test, test:deno, lint, both app typechecks, build, committed-range diff all pass. Initial regression run caught two outdated tests; updated checks exercise the conservative safety behaviour and were rerun successfully.
- [ ] Remaining OPEN: existing direct employeeGoals/employeeCommunications handlers and native permissions; stable lineage for care records, explicit assignment/consent, file ACL and immutable provenance, reviewed migration and actual atomicity/idempotency; withheld functionality needs safe supported implementation and hosted UAT. Existing StaffGoals cache/native aggregate and enterprise intelligence telemetry (bounded legacy counts and heuristic compliance percentage floors) separately flagged for further safe source review, not certified. Native RL-07 vendor response/retest and hosted 244-entity tests, provider receipts, qualified human reviews and production/marketing release gates remain open. No production data, live signing/sending, execution of migration, schema/rules, active backend or publication change.

## 1 January 2027 — J01-R32 enterprise intelligence evidence truth

- [x] R31 accepted docs-only baseline `9802d566fc61843d1876b369028a166c1ec0f4aa`, restore `6b37068db8a6422db50cb01d`.
- [x] TELEMETRY-01: removed fabricated baseline/floor compliance percentages, unsupported zero measures, invented “reconciled”/readiness and placeholder library-version claims. Preserved five workspace areas and nine assistant categories with navigation; eight register count sources only for approved management actor, permitted module, explicit tenant and current before/after actor/generation. Zero vs unavailable distinct; no goal or consent evidence count inferred; no readiness or completeness claim.
- [x] AI-TRUTH-01: legacy scripted assistant output was identical canned text after a best-effort audit request, with no actual AI/evidence/consent processing; old action plan/CAPA and eight-rule operation could create partially or falsely claim execution; static evidence pack claimed archived/collected records. Removed these unsupported effectful entrypoints from this panel; navigation remains, live AI analysis, bulk automation, evidence pack export and cross-register search paused until backed by verified authorization, actual processing and receipts. Existing records and other module workflows retained.
- [x] Exact source `6fd228eb03fa9a6ebd811860c3133cb5738fd99e`, restore `6b370734ff293267c8a560fe`, **1407/1407 (701 Node +706 Deno)**, five focused source/mock tests, lint/both app typechecks/build/committed whitespace all pass. No new paid Claude generation, production data, sends, active backend, schema/rules, schedules or publication.
- [ ] SDK count scope still native-dependent and not business completeness or hosted role verification. Actual AI processing, evidence mapping, standards review, per-record scoped search, durable rule/approval/receipt implementation, independent privacy/NDIS/clinical/accessibility and all native RL-07/244 entity, provider/transaction, hosted UAT and release gates remain OPEN; do not claim complete product.

### R32 independent specialist follow-up (supersedes scalar count implementation above)

- [x] Workflow specialist confirmed links resolve and no fabricated claims; corrected canonical `rostering` grant and task navigation wording. Security specialist found scalar count cache/retry may recompute mutable tenant context under original key. Replaced scalar counts with bounded first-page ID/tenant-only observations, exact unique IDs and tenant match, up to 50 rows; empty, invalid, foreign or over-limit page unavailable, partial positive sample never presented as total, may be cached, not proof of access/completeness. Before/after actor/generation retained. No global proxy modification.
- [x] Final exact source `659f22ce27077ac7782a8efab416d9e06fced48d`, source restore `6b3707a733eb8ec7a79aadf5`, **1409/1409 (703 Node +706 Deno)**, 7 focused cases and complete lint/both typechecks/build/committed whitespace pass. No new separately billed Claude, native/live or production effects. Direct cache/native authorization and full application acceptance remain OPEN as above.

## 1 January 2027 — J01-R33 browser session scope and verified staff goals

- [x] Fresh exact R32 docs baseline `bbc3bbfaf39c44390395f50798e266d29f963078`, 1409/1409, pre-restore `6b370b8771bd99851cda3598`. Both independent app specialists reviewed reachable source. Direct Claude connector Models API verified; retained prior Opus advisory only, no new separately billed generation.
- [x] SDK-SCOPE-01: browser-only session epoch/frozen actor, tenant, role, approved status and linked IDs, exact current scope before/after each guarded SDK request, no temporal cache or automatic retry. Explicit tenant list/filter/count/aggregate query, row tenant and get ID checks, bulk ID preflight, no unscoped query mutation fallback. Canonical frontend/backend role matrices unchanged. R33A source `db8709e59305e72bd570984c448a68702333d9c7`, restore `6b370c48032944727fd3dd0e`, 1418/1418. Follow-up fixes positional list limits, malformed distinct values/pages, nested identity fields and unsupported bulk update operators. Scalar and realtime native authorization not proved; unlisted methods/subscriptions still separately open.
- [x] STAFF-GOAL-01: replace email-grouped aggregate/cache with verified stable employee ID + exact tenant/email/profile and active actor. Selected profile route constrained; management chooses checked employee pages, self needs explicit personal link. Bounded checked goal pages and fresh checked-page CSV, explicit draft/save/readback, observed stale version checks, no owner reassignment, no automatic slider writes, fabricated approvals, or direct deletion. Goal edits for inactive/changed identity and uncertain writes held; existing data preserved. No CAS, native grant, enduring idempotency or full export/bulk view proof.
- [x] Exact clean source `76b08539e640860a1c940a020e1e55fccc88b753`, source restore `6b370d3ac07034527b4f8fba`; **1429/1429 (723 Node +706 Deno)**, 20 focused regression tests since R32, full lint (4096 MB), both typechecks, build and committed-range diff exit 0. No live customer records or provider effects, active backend/schema/rules/schedule or publication changed.
- [ ] RL-07 vendor-supported engineering fix/parity; direct hosted authorization for 244 entities, native scalar/subscription and file provenance/ACL, immutable reviewed identity migration, durable atomic transactions/provider receipts, independent qualified privacy/NDIS/clinical/accessibility, browser/role UAT, production/marketing release remain OPEN. Native/direct handlers not protected by browser-only controls; withheld workflows require supported implementation and hosted checks. No 100% closure.

### R33C final independent specialist follow-up

- [x] Both specialists independently reviewed R33B source; corrected own-only linked Compliance Administrator access, manager unlinked sentinel without widening self access, mixed verified directory pages with incomplete entries explicitly unavailable (foreign rows still reject entire page), repeated cursor guard. Uncertain staff-goal save now holds new/edit for the mounted workspace, close triggers a checked refresh and persistent caution; no mount-to-reload/cross-device durable duplicate prevention. No new direct hosted permission claim.
- [x] Final clean exact tested revision `29209d9933856355cc8fae6447a2e1a34c498d23` source restore `6b370dab9a3c613d1b5a9c7c`, **1431/1431 (725 Node +706 Deno)**, 22 focused Node cases, lint, both typechecks, build and committed-range whitespace exit 0. Final two specialist source audits complete; no new separately billed Claude generation. All prior open native/vendor, migration/transaction/accessibility/human and release gates remain open. No live data or publication.

## 1 January 2027 — J01-R34 scoped realtime refresh and notification/chat receipts

- [x] Fresh baseline `c3f6a9a6556fcba53cc99533c6053f4619db4cf5` 1431/1431; pre-restore `6b37503554c374e4a0e7a018`. Independent app specialist initial and follow-up source reviews completed. Claude Models API verified; owner selected saved Opus recommendations only, no new billed generation.
- [x] SDK-REALTIME-01: business subscription callback now synchronous type-only checked refresh signal; exact approved actor/tenant/epoch and record identity, reject untagged/foreign/malformed/oversize events and wrong personal recipient, stale or disposed subscriber. NOTIF-SCOPE-01: redundant layout listener/read removed, visible count epoch scoped; personal page checked records and fresh actor + exact preflight/readback for mark-read. Mark-all only reports SDK result, no native completeness claim. CHAT-SCOPE-01: checked tenant/kind bounded chat reload instead of raw event insertion, fresh actor before posting, exact independent message readback, mounted uncertain-write hold and truthful error/recovery.
- [x] R34A `651905b981b5c378a3118866822ab8423503be18` checkpoint `6b3770b21a5036563f66f803` 1439/1439. Specialist follow-up tightened malformed nested tenant/recipient and clear uncertain-save recovery, added action-time auth checks. Final clean `c00af7ddfb6484ba642a974638641ed190d77bce`, source restore `6b3771136c99791b8ebdaf41`, **1440/1440 (734 Node +706 Deno)**, 9 added focused cases, 21/21 focused scope checks, all lint/both typechecks/build/committed whitespace exit 0. No production record effects, native schema/rules, active backend, schedules or publication.
- [ ] Hosted/native app-wide entity realtime authorization remains OPEN (client filtering is after transport); some unscoped/oversize/delete events are withheld, changed views have focus refresh; native scalar/field/row grants, unlisted SDK methods (upsert/import), durable receipts/atomicity, 244 entity hosted tests, RL-07 vendor remediation, trusted private file/identity migration, qualified human reviews and true browser role UAT still required. Do not publish unverified security changes or certify readiness.

## 1 January 2027 — J01-R35 complete paging, shared news and recovery integrity

- [x] Fresh exact baseline `26b3a6e7de171aa160bfa4a35d04b2ff1362e1a0`, 1440/1440, pre-restore `6b37724974d925ea5807a007`; independent specialist initial and follow-up source reviews, saved Claude recommendations only.
- [x] SDK-SCOPE-02: unknown/unreviewed browser upsert/import methods fail closed before SDK, no raw browser callers remain. PAGE-INTEGRITY-01: cursor response requires explicit has_more/consistent end, unique stable IDs and bounded pages; one captured epoch across full query, no partial success; ComplianceReadiness no longer uses mismatched positional skip loop. Native full snapshot/role grants not proved.
- [x] NEWS-INTEGRITY-01: remove browser shared library write and manual model fetch, saved library reload only; scope/generation and count checks, escaped search, official HTTPS hostname syntax, truthful saved summary/date, unavailable and empty distinct; remove fabricated SilverScreen news/weather fallbacks. Scheduled live ingestion and article truth not independently verified.
- [x] RECOVERY-INTEGRITY-01: dormant test-only backup candidate now content+metadata SHA-256, exact tenant, known entity and stable parent/record checks, count/version and snapshot validation, no store calls or restore. No provenance/signature, actual RTO/RPO, native transaction/receipt or live restore claim; prior manifest version withheld.
- [x] R35A `2a1c953aa1cb8e578cca51dd8766e822179c99a4`, restore `6b3772fa77cf80071d87c69e`, 1447/1447. Final R35B `468c329795613dccdca8f75ca3d77fb763b7cb2d`, source restore `6b3773912a6d4112791e3fb0`, **1454/1454 (748 Node +706 Deno)**, 14 newly added tests, targeted 49/49, lint (4096MB), both typechecks, build and committed-range whitespace pass. No new paid Claude, actual records/effects, active backend/schema/native rules/schedule or publish.
- [ ] OPEN: native authorization for direct channels and 244 entities, RL-07 supported vendor remedy, native realtime/scalars/file ownership and immutable lineage, native shared news sync/actual source verification and recovery provenance/receipts, all hosted browser role UAT and independent qualified human reviews, separate production release decision.

## 1 January 2027 — J01-R36 shared library, recorded training coverage and roster timing templates

- [x] Fresh exact R35 docs baseline `4bd937fc88c6ce8afb445a9129fcd644f275115b` 1454/1454; pre-restore `6b37772426bee0dae4ea54a2`. Independent specialist initial/R36A/R36B read-only reviews completed and actionable findings applied. Saved Claude Opus recommendations only; no new separately billed generation.
- [x] SDK-SHARED-01: classified shared library genuinely untagged unique ID reads; shared copy bounded own tenant/shared master reads, foreign/conflict/duplicate reject; owner-only native library single writes; local-copy exact own scope preflight; master and bulk writes withheld. Minimum projection/positional/options/cursor compatibility. Native scalar/field/transport trust not proven.
- [x] TRAIN-COVERAGE-01: exact active staff and module IDs plus tenant, actual dates/expiry, Brisbane calendar, conservative pending/revoked/unknown/tied holds, no name/title/creation-date fallbacks, legacy unlinked count, recorded-only neutral coverage, source role intersection and before/after actor + generation. No certificate issuer authenticity, assignment qualification, complete native data or legal compliance claim.
- [x] ROSTER-PATTERN-01: checked complete week and template cursor pages, exact actor/scope/generation and timing validation. Timing-only local draft save copies relative day, actual start/end and break only; no personal details automatically copied; exact separate readback, same-scope uncertainty hold and no automatic retry. Shared masters labelled read-only. Bulk intake import, pattern-to-roster application and deletion withheld pending stable identities/atomic receipts. Existing data not migrated. Free text and historical template provenance not verified; no durable duplicate guarantee.
- [x] R36A `9cfa5eacb049ca1ce7897462bc43d340239fd9f8` restore `6b3778079f455c74ccdc188d` 1471/1471; R36B `1efc56e74b3f71c596b7a2fd12622d7509b1d80c` 1479/1479. Final clean tested `b76391e31c388774eb374d8aeaaf6719675af6d3`, source restore `6b3779606cf59086ef19289c`, **1480/1480 (774 Node + 706 Deno)**, 26 new focused cases since R35, final focused 26/26; lint (4096MB), both typechecks, build, committed whitespace pass. No live data/effects, native schema/rules, active backend/schedules, new billed Claude or publication.
- [ ] OPEN: Training.jsx title-status and employeePersonalRecords/staffFileCompleteness legacy links/status; TrainingTemplates positional false-empty and exact assignment links/coverage; shared master ReviewFormTemplates/HR/TrainingPackageEditor affordances, SafetyGuidance edit role, cache and provenance. Safe timing template complete live behavior, local browser timezone init, receipt/reconciliation and privacy of historical/free-text content. Native authorization/complete snapshots, RL-07 vendor remedy, 244 entity authenticated direct/field/storage/realtime/scalar tests, trusted immutable files/identity review, atomic provider/transaction receipts, hosted browser/role UAT and independent privacy/NDIS/clinical/accessibility reviewers. Release remains held; no 100% closure.

## 2 January 2027 — J02-R37 business identity, safety guidance and training local drafts

- [x] Fresh exact baseline `722d03487ff706d3953f85790ea39f0a05325773`, Base44 SDK update ^0.8.77 to ^0.8.78, 1480/1480 + lint/both typechecks/build; pre-restore `6b381072e3b568e1d4f2ac4c`. Independent specialist baseline and candidate training/branding review completed, final independent safety/cards review restricted by sandbox contention; implementer source checks and synthetic tests. Saved Claude recommendations only, no new separately billed review.
- [x] BRAND-SCOPE-01: volatile exact actor/tenant/role/epoch cache, checked singleton projected reads, stale A-B-A denial, safe logo source shape/size/type, separate recorded vs platform display logo, exact active provider preflight/receipt/readback, scope-bound identity events and UI; CompanySafe business defaults corrected, credential/TFN/bank/signature fields withheld in this editor, explicit projected editable fields, exact stale preflight and readback. Existing records untouched; no native file ownership/credential migration/export or transaction proof.
- [x] TRAIN-TEMPLATE-01: checked cursor list and role/scope, shared masters and historical reviews read-only, authorised local draft copy resets review/author, stale preflight and readback, uncertain-save hold; title-only staff assignment, AI suggestion invocation and self-approval temporarily withheld pending stable links/verified receipts/reviewer authority. No task/certificate creation, no guessed migration.
- [x] SAFETY-GUIDANCE-01: epoch-scoped complete reads, duplicate key/invalid/missing result handling, separate saved unverified guidance vs built-in references, global UI editing withheld. Identified risk add uses explicit initial rating, built-in text only, approved role/scope, separate readback and uncertainty hold, safety event receipt/delivery separate. Clinical correctness and native permissions unverified.
- [x] Exact R37A `9da24b60b5f0f272c15141691b88dcf3f1d81931` restore `6b38123b9c7a218722a2a868` 1491/1491. Final exact clean `87a0960b5b93306eeb45f36e41ec1d2c9bbffa26`, source restore `6b3812c2065c3862cceef3cb`, **1492/1492 (786 Node + 706 Deno)**, 12 new cases all pass, lint (4096MB), both typechecks, build and committed whitespace pass. No live data/effects, active backend/schema/native rules/schedules, new billed Claude or publication.
- [ ] OPEN: Training.jsx exact learner/module progress, personal records/staffFileCompleteness; HR/ReviewFormTemplates shared-master edit and local copy, HR staff projection/merge tokens/PDF scope and provenance; branding other consumer scope, exact provider setup, secure credential migration/financial/private files, clinical/safety review and durable receipts. Native direct 244 entity, RL-07 vendor remedy, native field/storage/realtime/scalar, trusted immutable identity/file, atomic provider/transaction, hosted role/browser UAT, qualified privacy/NDIS/clinical/accessibility specialists and release decision. No 100% completion.
