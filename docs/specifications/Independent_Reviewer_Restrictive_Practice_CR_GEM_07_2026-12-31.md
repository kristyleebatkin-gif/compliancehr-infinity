Next review and change request. Topic: **restrictive practice flow and Behaviour Support Plan cross-check (SW-C-06)**. Safety-critical, clinically-adjacent but implementable without full clinical scope (DEC-01 Option B frame — structured BSP references without clinical content generation).

---

## Independent review — Restrictive practice flow

### What's on file

- **Dec 23 workflow shape — SW-C-06:** worker records restrictive practice in shift note; system cross-checks against the participant's current authorised Behaviour Support Plan; unauthorised use is auto-routed as an unauthorised-use reportable incident.
- **Dec 23 workflow shape — SW-C-01:** worker sees relevant participant info (including BSP summary with authorised restrictive practices and parameters) on shift open.
- **14 Nov decision:** no override of roster block for expired/missing screening — same discipline applies to behaviour-support credentials for restrictive practice recording.

### Regulatory anchor

- **NDIS (Restrictive Practices and Behaviour Support) Rules 2018** — define five categories: seclusion, chemical restraint, mechanical restraint, physical restraint, environmental restraint.
- Each use must be authorised in a Behaviour Support Plan prepared by a **NDIS-registered Specialist Behaviour Support Practitioner**.
- **Unauthorised use** is a reportable incident to the NDIS Quality and Safeguards Commission.
- **Monthly reporting** of authorised restrictive practice use to the Commission required for all NDIS-registered providers delivering supports to participants with a BSP.
- **State/territory authorisation** regimes layer on top — Queensland (relevant for Choices NQ) has its own authorisation requirements under the Guardianship and Administration Act 2000 and the Disability Services Act 2006; other jurisdictions have equivalents.
- **Specialist Behaviour Support providers** (if the tenant holds that registration group) have additional obligations around plan quality, consultation, and reporting.

### Independent-reviewer finding — the cross-check is non-trivial

Checking "was this practice authorised" is harder than it looks:
- A BSP authorises specific practices with specific parameters (what triggers, what duration, what intensity, what de-escalation first, what review afterwards).
- A worker recording "I held X's arm to stop them running into traffic" needs classification: was this physical restraint? Was it duty-of-care emergency action? Was it in the BSP? If physical restraint but emergency, different reporting path applies.
- Classification requires judgement — raw text recording can't be auto-classified reliably. System needs structured recording with worker-selected category + text description + parameters.
- State authorisation adds a layer: even a BSP-authorised practice may require state-level authorisation to actually use.

### Design gaps in current state

- **No BSP entity defined** for how the authorised restrictive practices are structured and queryable by the cross-check.
- **No restrictive practice recording schema** — structured vs free-text, which categories, what parameters.
- **No cross-check algorithm** specified — exact match, parameter range match, category match only?
- **No jurisdiction-aware state authorisation layer** — QLD vs other states.
- **No emergency / duty-of-care exception** — use not in BSP but in response to immediate safety risk is a recognised category under the Rules.
- **No monthly reporting generator** for Commission submissions.
- **No worker-credential gate** — recording restrictive practice is itself a workforce competency; not every worker is trained/authorised to use every type.
- **No post-use review workflow** — the Rules require post-incident review of each restrictive practice use.
- **No participant-communication path** — participant / nominee is entitled to be informed about restrictive practice use affecting them.
- **No linkage to behaviour support consent** — participant / nominee may have consented to specific practices in the BSP agreement.

### Design decisions needed from Kristy

1. **Clinical scope commitment (DEC-01)** — Option B (structured references only; BSP is uploaded by Specialist Behaviour Support Practitioner external to platform) assumed in CR-GEM-07 below. If Option A chosen, BSP cross-check is out-of-scope entirely. If Option C, the design needs to extend to in-app BSP authoring with Specialist governance.
2. **State authorisation surfacing.** For QLD (and other states as providers onboard), the system needs a parallel authorisation state check — is the practice state-authorised in addition to BSP-authorised. *Recommendation: yes; jurisdiction-specific authorisation entity tied to participant + practice type.*
3. **Emergency / duty-of-care exception.** Supported as a recognised category with its own documentation requirement. *Recommendation: yes; auto-routes to a specific reportable-incident subtype.*
4. **Worker credential gate.** Each restrictive practice category requires specific worker training to be used. *Recommendation: policy-as-code primitive — worker holds "trained for [category]" credential, verified currency, else recording is blocked (not just flagged).*
5. **Recording granularity.** Minimum structured fields: category (enum), practice specifics (parameters), trigger (what behaviour prompted it), duration, de-escalation attempted first, outcome, post-use review date. *Recommendation: all mandatory; free-text description supplements structured fields, not replaces.*
6. **Monthly reporting cadence and format** — NDIS Commission's monthly reporting portal / template format. *Recommendation: Services Australia / NDIA integration specialist confirms current submission mechanism; interim path is export to the Commission's accepted format for manual submission.*
7. **Participant/nominee notification.** Each restrictive practice use notifiable to the participant and/or nominee per their communication preferences and the BSP agreement. *Recommendation: automatic notification unless participant/nominee has specifically opted-out in the BSP agreement.*
8. **Post-use review window.** The Rules require review; how long after use is the review window? *Recommendation: within 24 hours for serious uses; within 7 days routine; tenant Manager configurable.*

### Independent verdict

**approve-for-source-review on design intent (structured recording + cross-check against BSP + auto-routing of unauthorised use + emergency exception + monthly reporting); defer on specifics pending DEC-01 confirmation and state-authorisation decision.** Specialist sign-off: NDIS compliance consultant (Packet 2) on practice categorisation, reporting format, monthly return structure; Specialist Behaviour Support Practitioner (new specialist, not yet in the specialists list — flag) on BSP structure and cross-check granularity.

---

## Change Request for Gemini — CR-GEM-07 — Restrictive practice flow (DEC-01 Option B frame)

Kristy, copy from here for Gemini. Seventh change request. Standing constraints apply.

---

# Change Request for Gemini — CR-GEM-07

**From:** Kristy Dalton (owner), via Claude (independent reviewer)
**For:** Gemini
**Date:** 31 Dec 2026
**Priority:** P1 (safety-critical; regulatory obligation under NDIS Restrictive Practices Rules)

## Context

Seventh change request. Codex continues to own past/in-flight. You own new work. Standing constraints apply.

Pre-reads: Independent Review Summary for Codex; CR-GEM-01 through CR-GEM-06; today's decisions-acknowledged note including Director/Manager tier; the Sub-model B review and CR-GEM-06; the restrictive practice review above.

**Assumed decision (DEC-01 Option B):** Platform holds structured clinical references (BSPs uploaded by Specialist Behaviour Support Practitioners, medication summary pointers, care-plan pointers) but does not generate or interpret clinical content. If DEC-01 lands differently, this brief will be revised.

## Scope boundary

**In scope:** BSP entity as structured reference; restrictive practice recording with mandatory structured fields; cross-check against authorised BSP; auto-routing of unauthorised use to reportable-incident pipeline; emergency / duty-of-care exception path; worker credential gate; participant notification; post-use review workflow; monthly NDIS Commission reporting export.

**Out of scope for this brief:**
- Authoring or editing of BSP content within the platform (that's clinical content generation, out of DEC-01 Option B).
- Medication administration records (separate brief).
- Full incident entity (Codex's lane, F-03 and related).
- State authorisation integration APIs (interim: structured recording of state authorisation reference; actual integration a later brief).
- NDIS Commission submission API (interim: export to accepted format; integration later per PRODA/PACE evidence tracker).

## Entity design

### BehaviourSupportPlan (BSP)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | enforced at entity layer |
| `participant_id` | ref | |
| `plan_type` | enum | `interim`, `comprehensive` (per NDIS Rules definitions) |
| `authored_by_practitioner_name` | string | the Specialist Behaviour Support Practitioner |
| `authored_by_practitioner_registration` | string | NDIS registration number of the practitioner |
| `authored_date` | date | |
| `effective_from` | date | |
| `effective_to` | date, nullable | when expires or superseded |
| `review_due` | date | per Rules; configurable by Specialist, defaults to 12 months |
| `status` | enum | `draft`, `active`, `expired`, `superseded`, `retired` |
| `supersedes` | ref (BSP), nullable | lineage |
| `source_document` | ref (document) | the actual BSP PDF/document uploaded by the Specialist |
| `authorised_restrictive_practices` | refs (AuthorisedRestrictivePractice) | the structured authorisations |
| `participant_consent_ref` | ref (document), nullable | the participant / nominee consent to the BSP |
| `state_authorisation_refs` | refs (StateAuthorisation), nullable | if state-level authorisation exists |
| `uploaded_by` | ref (user) | Manager role (uploading on behalf of external Specialist) |
| `uploaded_at` | timestamp | |
| `audit_log` | append-only | |

### AuthorisedRestrictivePractice

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `bsp_id` | ref (BSP) | |
| `category` | enum | `seclusion`, `chemical_restraint`, `mechanical_restraint`, `physical_restraint`, `environmental_restraint` |
| `subcategory` | string | e.g., "PRN medication (specific agent)", "bed rail at night", "two-staff escort" |
| `authorised_parameters` | json | structured parameters — e.g., `{max_duration_minutes: 15, max_frequency_per_shift: 2, specific_triggers: ["physical aggression towards self or others"], de_escalation_required_first: ["verbal prompt", "distraction", "remove stimulus"]}` |
| `required_worker_training` | multi-select | which training credentials a worker must hold to use this practice |
| `post_use_review_within_hours` | integer | e.g., 24 or 168 |
| `notification_to_participant_required` | boolean | default true; false only if BSP explicitly opts out |
| `notes` | long text | the Specialist's narrative from the BSP |

### StateAuthorisation

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `participant_id` | ref | |
| `jurisdiction` | enum | `qld`, `nsw`, `vic`, etc. |
| `practice_category` | enum | same as restrictive practice categories |
| `authorising_body` | string | e.g., "Queensland Civil and Administrative Tribunal" |
| `authorisation_reference` | string | tribunal order reference number |
| `effective_from` | date | |
| `effective_to` | date, nullable | |
| `source_document` | ref (document) | the authorisation itself |
| `status` | enum | `active`, `expired`, `revoked` |

### RestrictivePracticeUse

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `participant_id` | ref | |
| `shift_id` | ref, nullable | the shift during which use occurred (nullable only for retrospective recording) |
| `worker_id` | ref | the worker who used the practice |
| `use_at` | timestamp | |
| `category` | enum | restrictive practice category |
| `specifics` | json | what was actually done, in parameters mirroring `authorised_parameters` structure |
| `trigger_behaviour` | text | what the participant was doing/experiencing |
| `de_escalation_attempted` | multi-select | checkboxes of techniques tried first |
| `duration_minutes` | integer | |
| `outcome` | text | how it concluded |
| `authorisation_status` | enum | `bsp_authorised`, `bsp_not_authorised`, `bsp_not_in_place`, `emergency_duty_of_care` |
| `authorisation_check_detail` | json | what the cross-check evaluated and found |
| `state_authorisation_status` | enum | `state_authorised`, `state_authorisation_missing`, `state_authorisation_expired`, `state_not_required_for_this_category` |
| `incident_id` | ref, nullable | if auto-routed to reportable incident |
| `participant_notified_at` | timestamp, nullable | |
| `participant_notification_method` | enum, nullable | |
| `post_use_review_due_by` | timestamp | derived from AuthorisedRestrictivePractice or default window |
| `post_use_review_id` | ref, nullable | the review record when completed |
| `monthly_report_included_in` | ref (CommissionReport), nullable | which monthly report submitted this use |
| `audit_log` | append-only | |

### PostUseReview

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `restrictive_practice_use_id` | ref | |
| `reviewer_id` | ref (user) | Team Leader or Compliance Manager |
| `reviewed_at` | timestamp | |
| `review_summary` | text | |
| `preventive_actions` | text | what will be done to reduce future need |
| `participant_consulted` | boolean | with method |
| `escalation_needed` | boolean | if review identifies systemic concern |
| `linked_issue_id` | ref, nullable | if review raises an issue in CR-GEM-02 register |

### CommissionReport (monthly)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `reporting_month` | date | first day of the month reported |
| `generated_at` | timestamp | |
| `uses_included` | refs (RestrictivePracticeUse) | |
| `export_format` | enum | `commission_portal_csv`, `commission_portal_api` (when integration lands) |
| `export_file` | ref (document) | generated file |
| `submitted_at` | timestamp, nullable | when manually submitted (interim) |
| `submitted_by` | ref (user) | Compliance Manager |
| `submission_reference` | string, nullable | Commission's receipt reference |

## Workflow

### BSP intake (Manager uploads)

1. Specialist Behaviour Support Practitioner provides a BSP (external to platform).
2. Tenant Compliance Manager uploads the BSP document and creates the BSP entity.
3. Manager structures the `AuthorisedRestrictivePractice` entries from the plan — one per authorised practice with its parameters, worker training requirements, notification preferences, review windows.
4. If jurisdiction requires state authorisation (QLD, others), Manager attaches the StateAuthorisation references.
5. If the participant / nominee has signed a consent to the BSP, attach that.
6. Status transitions to `active` with effective dates.
7. Supersession of prior BSP (if any) tracked via `supersedes`.

### Worker-side — recording restrictive practice use

1. Worker is on shift with participant. Workers see on shift open (per SW-C-01) the BSP summary including authorised practices.
2. If a restrictive practice is used, worker opens "record restrictive practice use" form.
3. Form fields are structured: category (enum), specifics, trigger behaviour, de-escalation attempted, duration, outcome.
4. Worker submits.

### Worker credential gate (hard block)

- When worker opens the recording form, the worker's training credentials are checked against `required_worker_training` for the category being recorded.
- If worker lacks current training for the category, recording is blocked with "you are not authorised to use this practice. If you have used it in an emergency, record it under duty-of-care exception path and contact your Team Leader immediately."
- Duty-of-care exception path remains available (it accepts the use regardless of credential state for immediate-safety situations).

### Cross-check against BSP

On submit:

1. System queries current active BSP for the participant.
2. If **no BSP in place**: `authorisation_status` = `bsp_not_in_place`. Auto-route to reportable-incident pipeline (unauthorised use — no BSP).
3. If BSP in place, lookup `AuthorisedRestrictivePractice` matching the category:
   - No matching authorised practice → `bsp_not_authorised`. Auto-route to reportable.
   - Matching practice but parameters out of range (e.g., duration exceeded, frequency exceeded) → `bsp_not_authorised`. Auto-route to reportable.
   - Matching practice, parameters within authorised range → `bsp_authorised`. Proceed.
4. Independent of BSP check, state authorisation check:
   - If jurisdiction + category requires state authorisation (QLD rules etc.):
     - No StateAuthorisation on file for this participant + category → `state_authorisation_missing`. Flag for Manager review (not auto-reported — state authorisation issues are different from unauthorised use per NDIS Rules; Manager determines).
     - Expired or revoked → `state_authorisation_expired`. Flag for Manager review.
     - Valid → `state_authorised`. Proceed.
5. Participant notification scheduled if `notification_to_participant_required` on the authorised practice.
6. Post-use review window calculated (`post_use_review_due_by` set).
7. If this use is included in the current month, mark eligible for inclusion in the next CommissionReport.

### Emergency / duty-of-care exception

Worker explicitly selects "emergency / duty-of-care exception" at recording time.

- Bypasses the credential gate (safety first).
- Bypasses the BSP cross-check for unauthorised-routing purposes (does not auto-route as "unauthorised use" since this is a different category per NDIS Rules).
- Still auto-routes to reportable-incident pipeline as "use outside of BSP — emergency duty of care" subtype.
- Mandatory Team Leader notification within minutes.
- Mandatory Director notification within hours.
- Mandatory post-use review within 24 hours regardless of normal windows.

### Post-use review workflow

1. At `post_use_review_due_by`, Team Leader (or Compliance Manager) is prompted to conduct review.
2. Review captures: summary, preventive actions, participant consultation, escalation if systemic.
3. If review identifies pattern or systemic concern, option to raise an issue in the CR-GEM-02 issue register with `source=incident_review`.
4. Overdue review escalates per standard 24h/3-day chain.
5. Review completion required before monthly report can include the use.

### Monthly reporting

1. On the 1st of each month, system drafts a CommissionReport for the prior month covering all `RestrictivePracticeUse` records that: belong to this tenant, happened in that month, have completed post-use review.
2. Compliance Manager reviews the draft.
3. Director + Manager dual approval required (reporting to Commission is high-severity under the Director/Manager tier).
4. On approval, export generated in Commission-accepted format.
5. Compliance Manager manually submits via Commission portal (interim); once PACE/PRODA integration lands, submission becomes direct.
6. Submission reference captured when Commission returns one.
7. Audit log records draft, approval, submission, receipt.

### Participant notification

1. Where `notification_to_participant_required` on the authorised practice, participant (and/or nominee per their preferences) is notified of each use.
2. Notification content: category, approximate time, brief outcome. Not detailed clinical content.
3. Timing: within 24 hours routine; same-day for emergency / duty-of-care exceptions.
4. Notification method per participant's communication preferences (email, SMS, system-mediated message, or in-person next-shift conversation logged).

## Permission model

| Role | Scope |
| --- | --- |
| ComplianceHR owner identity | Aggregate counts per tenant (how many uses this month, how many reports submitted); cannot read content (Option A) |
| Tenant Director | Receives emergency/duty-of-care notifications; co-approves monthly reports; approves retirement of a BSP |
| Tenant Manager | Uploads BSPs, structures authorised practices; investigates unauthorised use incidents; co-approves monthly reports; manages state authorisations |
| Tenant Team Leader | Receives notifications of unauthorised use + duty-of-care; conducts post-use reviews |
| Support Worker | Records restrictive practice use on shift; sees BSP summary on shift open (per SW-C-01); credential gate applies |
| Participant | Receives notifications of use affecting them per their preferences; can see their own BSP summary and use history |
| Nominee | As participant, scoped per nominee access (CR-GEM-03 and the nominee consent model) |

## Audit log requirements

All events logged: bsp.uploaded, bsp.activated, bsp.superseded, bsp.retired, authorised_practice.created, state_authorisation.attached, restrictive_practice.use_recorded, restrictive_practice.cross_check_evaluated, restrictive_practice.credential_gate_blocked, restrictive_practice.emergency_exception_invoked, restrictive_practice.routed_to_incident, participant.notified_of_use, post_use_review.due, post_use_review.completed, post_use_review.escalated, commission_report.drafted, commission_report.approved, commission_report.submitted, commission_report.receipt_recorded.

Each with actor, timestamp, channel, tenant, approver chain where dual approval applies.

## Positive acceptance tests

1. Manager uploads a BSP with structured authorised practices; status active.
2. Worker on shift sees BSP summary at shift open; attempts to record a practice authorised in the BSP with parameters in range; `authorisation_status` = `bsp_authorised`; no auto-routing to incident.
3. Worker records practice NOT authorised in BSP; auto-routes to reportable-incident pipeline as unauthorised use.
4. Worker records practice authorised in category but duration exceeds authorised parameter; `bsp_not_authorised` with parameter detail; auto-routes.
5. Worker attempts to record practice without required training; blocked with clear error; duty-of-care exception path available.
6. Worker invokes duty-of-care exception; recording accepted; incident auto-created with correct subtype; Team Leader notified within minutes; Director within hours; post-use review required within 24 hours.
7. State authorisation missing for QLD participant; flagged for Manager review (separate from NDIS-unauthorised handling).
8. Post-use review completed within window; use eligible for monthly report inclusion.
9. Monthly report drafted on 1st of next month; Director + Manager dual-approve; export generated in Commission format.
10. Participant notified of use per their preferences within window.

## Negative acceptance tests

1. Cross-tenant: Org B's Manager attempts to see Org A's BSP, authorised practices, use records, or reports → denied on all channels.
2. ComplianceHR owner identity attempts to read any BSP content, use content, or report content → denied per Option A.
3. Worker records use with no BSP in place but system does not auto-route to incident → fails.
4. Monthly report submitted without Director + Manager dual approval → denied.
5. Worker without required training records use outside the emergency exception path → blocked.
6. Post-use review marked complete without actual review content → denied.
7. Attempt to delete a RestrictivePracticeUse record → denied; records are append-only.
8. Attempt to retroactively modify a BSP's authorised practices after uses have been recorded against it → denied; supersede with new BSP instead.
9. Monthly report attempts to include a use with incomplete post-use review → denied; prompts to complete review first.
10. Manager attempts to sole-approve a monthly report → denied; dual required.
11. Attempt to use a retired BSP for a current use check → denied; must have current active BSP.

## Rollout notes

- Deploy with Choices NQ's existing BSPs (if any current participants have them) uploaded and structured by Compliance Manager at go-live.
- First monthly report cycle is the first live end-to-end test; stage carefully, with Kristy reviewing before submission.
- Workers need pre-rollout training on the structured recording form and the emergency-exception path.

## Human-review flags

- NDIS compliance consultant (Packet 2) on practice categorisation, cross-check granularity, Commission reporting format, unauthorised-use handling.
- **New specialist flagged:** Specialist Behaviour Support Practitioner (or NDIS-registered Specialist Behaviour Support provider) on BSP structure, authorised practice parameters, cross-check granularity, state authorisation integration. Add to the human-review packet list.
- Privacy lawyer (Packet 1) on participant notification mechanics, consent integration, nominee access scope.
- Services Australia / NDIA integration specialist on PACE/Commission submission pathway (future integration).
- State-law specialist (QLD initial, extend per tenant jurisdiction) on state authorisation requirements under state guardianship/disability services legislation.

## Dependencies and coordination

- **Depends on DEC-01 Option B** — if DEC-01 lands elsewhere, revise.
- **Coordinates with Codex's incident pipeline** (F-03-related) — routed incidents land in Codex's incident entity; interface contract needed.
- **Coordinates with CR-GEM-02 issue register** — post-use review may raise issues.
- **Coordinates with CR-GEM-06 regulatory updates** — restrictive practice rule changes from NDIS Commission arrive via CR-GEM-06 and may trigger BSP structure revisions or reporting changes.
- **Coordinates with worker training records** (not yet a brief of its own) — credential gate depends on current training records for workers.

## Branch and handover protocol

Standard — branch, acceptance tests, diff to Kristy, Claude verifies, no merge without pass.

### End of change request.

---

## Next review area

With restrictive practice flow specified, next new area: **medication management** (participant workflow P-Q-04 care planning + worker-facing surfaces on shift open per SW-C-01). Clinical-adjacent like restrictive practice; depends on DEC-01 Option B frame. Scope will be structured medication reference (what, when, how, by whom) + administration recording + missed-dose handling + medication incident classification, without in-app prescribing or clinical content generation. I'll have it ready for the next turn.