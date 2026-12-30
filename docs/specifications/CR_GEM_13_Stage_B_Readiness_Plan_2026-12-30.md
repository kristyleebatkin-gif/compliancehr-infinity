# CR-GEM-13: Stage B readiness plan (SW-B-01, SW-B-02, SW-B-03)

Prepared 30 December 2026 for Kristy Dalton (owner) and Claude (independent verification).

**Status: source review and plan only. Nothing is implemented, activated or tested.** No entity, access rule, workflow, function, setting or record was changed.

## 1. Entry gates

All must be met and recorded before any build step.

| Gate | State at time of writing |
| --- | --- |
| Gate 1 negative checks in the separate synthetic sandbox | Open. Last reported run executed 0 of 4 |
| CR-GEM-12 (Stage A) | Planned only. SW-A-01 to SW-A-08 acceptance criteria not yet mapped |
| CR-GEM-01 (screening) | Required. A shared screening rule exists in source, but the brief is not verified as complete. No standalone CR-GEM-01 document found in `docs/specifications` |
| CR-GEM-07 (restrictive practice) | Required. Not verified as ready |
| CR-GEM-08 (medication) | Required. Not verified as ready |
| Claude independent sign-off | Not recorded |

## 2. Source review findings

Read from source on this branch. Nothing was executed.

| # | Finding | Effect on the plan |
| --- | --- | --- |
| F1 | Shifts are written directly from the browser (`Rostering.jsx`, `FillShiftDialog`, `BulkShiftEditor`, `ShiftPatterns`, `ApprovalsPanel`) and by the `employeeRoster` and `priceGuide` functions. `Shift` rules allow several provider roles to create and update | A screen-level check can be bypassed through the API. The gate must run on the server and direct assignment writes must be closed |
| F2 | `assignmentProblem` / `splitAssignable` check screening, leave, availability and clashes. They do not check training, participant-specific training, meet-and-greet or decline | Reuse the pattern, including leaving a blocked shift unfilled rather than dropping it |
| F3 | `assessRosterEligibility` is an evidence preview. Missing training is "incomplete", and it states it does not authorise eligibility | Stage B needs its own fail-closed rule: missing or unreadable evidence denies |
| F4 | `screeningProblem` records an owner decision: no roster override for absent, expired or unverified screening | Keep. Emergency cover must not bypass it |
| F5 | `TrainingCompletion` has completion and expiry dates but no verification fields. Several roles can edit or delete it. `Certificate` separately holds verification status and files | Do not add a third source of truth |
| F6 | `TrainingTemplate` links roles to module **titles** | Requirements must reference module IDs |
| F7 | No meet-and-greet, participant decline or participant-specific requirement records found. Only a "Meet and greet workers" checklist link. No nominee authority record found | New records needed. Nominee authority is unresolved |
| F8 | Access rules give the platform `admin` role access without a tenant match | Fails negative case N1 and N2 until Gate 1 remediation |
| F9 | Existing related entities checked have empty MCP operations (`Shift`, training, certificate, participant, staff, assurance) | Keep. New entities must be blocked in the same change that creates them |
| F10 | `Certificate` has both `file_url` and `file_uri` | New evidence uses private uploads and `file_uri` only |

## 3. Proposed data design

| Brief entity | Proposal |
| --- | --- |
| TrainingRequirement | New, shared-library pattern, referencing `TrainingModule.id`. Role profiles come from CR-GEM-12 `RoleProfile` |
| TrainingRecord | Extend `TrainingCompletion` (preferred) with requirement ID, source, private evidence reference and verification fields. `Certificate` is linked evidence. Archived or unverified rows never satisfy a gate |
| ParticipantSpecificTrainingRequirement | New, tenant-scoped, versioned. Agreement is a separate record: who agreed, capacity (participant or nominee), channel, time, requirement version |
| ParticipantSpecificTrainingCompletion | New. Keyed by worker and requirement version, with assessor sign-off where required |
| MeetAndGreet | New, one per attempt. Separate worker and participant acknowledgements. Conditions held as structured items |
| ParticipantWorkerDecline | New. The only place the reason is stored, readable by Manager and Director. Do not copy it to MeetAndGreet, audit payloads, notifications or exports |
| AssignmentEligibility | Derived server-side. Never stored as a standing clearance |

All new records: server-stamped `tenant_id`, both linked IDs checked to belong to that tenant, writes by service role only, no hard delete, corrections appended.

**Dates.** `completed_on` is the date the training happened and must be supported by evidence. `recorded_at` and `verified_at` are stamped by the server. Future or unsupported completion dates are refused. A supported earlier date is not backdating.

**Status.** Derive `expiring_soon` and `expired` from dates at the time of each check, so a delayed scheduled job cannot leave a gate open.

## 4. Eligibility rule

Evaluated for worker, participant and shift. Every item must be positively true:

1. SW-A complete (CR-GEM-12).
2. No active decline for the pair. Checked first and never bypassable.
3. Screening valid through shift end (existing rule).
4. Every applicable mandatory training verified and valid through shift end.
5. Every active participant-specific requirement completed, assessed where required, and valid through shift end.
6. Accepted or conditionally accepted meet-and-greet, or a valid emergency consent.
7. Restrictive practice and medication credentials where the shift needs them.
8. Existing leave, availability and clash checks.

- Failed or partial reads deny.
- Dates use the business timezone (existing code uses Australia/Brisbane), including overnight shifts.
- The response names failed gates. It never includes a decline reason.
- Rerun on every change of worker, participant, date, time or service type, on reactivating a cancelled or missed shift, on worker confirmation and before clock-in.
- Rerun for future shifts when a decline, expiry, revocation, requirement change or condition change occurs.
- Failing future shifts keep the participant's support: remove the worker, leave the shift open and alert a Manager.
- Completed shifts and actual clock times are never rewritten or blocked from being finished.

**Emergency cover.** One shift, one worker, explicit participant or authorised nominee consent with reason and evidence. It satisfies only item 6. It lapses if the worker, participant, date or time changes. A meet-and-greet follow-up is raised and the use appears in the Director's monthly summary.

**Decline.** No provider role can override, edit or remove it. Withdrawal is participant-initiated and appended, and a fresh meet-and-greet is still required.

## 5. Staged implementation

| Stage | Work | Exit check |
| --- | --- | --- |
| 0 | Gates in section 1. Answer section 7. Agree the roster write change with the Codex lane owner | Recorded sign-off |
| 1 | Entities, access rules, MCP blocks, audit events, private evidence | Isolation and owner cases pass on synthetic data |
| 2 | Server eligibility function, report-only, no roster changes | Every gate has a passing and failing case |
| 3 | SW-B-01 and SW-B-02 recording, verification, assessment, renewal prompts (in-app only) | Training cases pass |
| 4 | SW-B-03, decline, withdrawal, emergency consent | Participant cases pass |
| 5 | Route every assignment write through one server service, then close direct writes. Ship client and rules together | Direct API write is refused; existing roster tests still pass |
| 6 | Back-load existing workers under separate approval | Participant confirmation recorded per pair |

**Release caution.** Entity schema and access-rule changes are live for the main branch as soon as they are made, even from this branch. Tightening `Shift` writes before the matching client is published would stop rostering. No schema work belongs on this branch until stage 0 is complete.

Codex lanes IMPL-01/02/03, F-01..F-03 and Dec 22/23 work are not modified by this plan.

## 6. Acceptance cases (synthetic only, none run)

Fixtures: two tenants, participants P1 and P2, workers W1 to W3, one actor per role, no real names or files.

### Positive

| ID | Case | Expected |
| --- | --- | --- |
| P1 | Manager verifies W1's first aid evidence | Record current; uploader and verifier recorded separately |
| P2 | Requirement created with P1's consented agreement; W1 assessed | Completion current with assessor |
| P3 | Both attend; P1 accepts | Meet-and-greet gate passes for W1 and P1 only |
| P4 | All gates green | Assignment saved; evaluation audited |
| P5 | P1 withdraws a decline of W2 | Decline inactive, history kept, fresh meet-and-greet still needed |
| P6 | Renewal verified 30 days before expiry | No gap; old record superseded |
| P7 | P1 consents to emergency cover for one shift | That shift only; exception recorded and follow-up raised |
| P8 | Conditional acceptance with conditions met | Assignment allowed and conditions shown |
| P9 | Earlier completion date with supporting evidence | Accepted; server recording time kept separately |

### Negative

| ID | Case | Expected |
| --- | --- | --- |
| N1 | Tenant B reads or writes Tenant A records, through entity, function, REST and MCP, including by ID and mixed-tenant links | Denied |
| N2 | Platform owner reads any raw record | Denied; aggregate counts only |
| N3 | Missing, unverified or expired mandatory training | Assignment denied |
| N4 | Missing or expired participant-specific training, or missing assessor sign-off | Denied |
| N5 | No accepted meet-and-greet, attendance by one side only, or no response | Denied |
| N6 | Any provider role, including Director and admin, overrides or withdraws a decline | Denied |
| N7 | Declined worker reads the reason through records, audit, notification, export or error message | Not present |
| N8 | Future or unsupported completion date, or client-supplied server timestamp | Refused |
| N9 | Screening expired or expiring before shift end | Denied |
| N10 | Emergency cover without consent, reused on another shift, after shift change, or with an active decline or credential failure | Denied |
| N11 | `participant_agreed` set without consultation evidence | Refused at write, and flagged by audit |
| N12 | Direct entity or API create or update of an assignment, including bulk, pattern, copy-week and fill-shift paths | Refused or gated |
| N13 | Audit event update, delete, bulk delete or restore | Denied |
| N14 | Initiator approves their own back-load or grandfathering | Denied |
| N15 | Evidence read fails or returns partial results | Denied |
| N16 | Missing SW-A, restrictive practice or medication credential where required | Denied |
| N17 | Decline recorded after a future shift was rostered | Worker removed, shift left open, Manager alerted |

Audit events to verify are those listed in the change request, each with actor, server time, channel, tenant and participant where applicable.

## 7. Unresolved design questions

| # | Question | Proposed default |
| --- | --- | --- |
| Q1 | Training sources: internal records, external LMS, or both? | Record both sources; no integration or course delivery now |
| Q2 | Are participant-specific categories fixed or extensible? | Listed categories plus described "other" |
| Q3 | Which meet-and-greet formats are acceptable? | Participant's choice, recorded |
| Q4 | Can a decline be revisited? | Only when the participant initiates |
| Q5 | When is emergency cover allowed? | Unplanned absence, no eligible alternative, explicit consent. This narrows the Dec 23 "participant override" wording |
| Q6 | Who can act as nominee, and how is authority evidenced? | Block nominee actions until defined |
| Q7 | How does a participant without an account, or needing communication support, respond? | Assisted capture with named supporter and evidence, never a provider answering for them |
| Q8 | Which roles map to Director and Manager? Is Compliance Manager the Manager? | Settle in Gate 1 from server-held claims |
| Q9 | How are free-text acceptance conditions enforced? | Structured conditions plus per-shift confirmation; an unmet or unknown condition blocks |
| Q10 | A decline arrives while a shift is in progress | Escalate to Manager; do not auto-remove mid-support |
| Q11 | Do small aggregate counts identify people? | Suppress counts below an agreed minimum |
| Q12 | Can Team Leaders assess competency? | Only with a recorded authorisation, never for themselves |
| Q13 | Mandatory training set and validity periods | Packet 2 NDIS compliance consultant |

Human review also required: participant advocacy or lived experience (meet-and-greet and decline), privacy lawyer (reason confidentiality and retention).

## 8. Verification and merge

Claude verifies this document against source, then later each stage's diff and sandbox results (surface, status code, rule or function diff). Kristy approves. No merge without passing checks.
