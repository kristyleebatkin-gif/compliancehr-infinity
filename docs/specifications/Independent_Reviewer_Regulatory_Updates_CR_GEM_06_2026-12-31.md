Next review and change request. Topic: **Sub-model B — regulatory updates (NDIS Commission, NDIA, ACQSC, state/territory, Fair Work indirect, platform-owner updates)**. Decisions from 31 Dec acknowledged and applied below.

---

## Independent review — Regulatory updates architecture

### What's on file

- **14 Nov 2026 decision:** NDIS/aged care updates are part of the shared library; a business editing a template gets its own copy.
- **19 Nov 2026 decision:** updates show an impact preview before approval; approval applies changes from their effective date; already sent or claimed invoices stay unchanged; all changes logged for audits.
- **Kristy's stated want:** updates come through "automatically into the daughter's profile, summarised"; "to-do lists linked to compliance updates, so a big update can be broken into jobs she delegates to staff"; morning brief "to include one compliance job each day (about 10 minutes) so reviews don't pile up."
- **31 Dec decisions:** Sub-model B separate design; staged rollout by registration group + emergency override; retired items lock new use + 90-day migration; Director/Manager approver tier with dual-approver on critical changes.

### Independent-reviewer finding — updates are text + structured consequences

Unlike the price guide (Sub-model A, structured dataset) and master templates (Sub-model C, editable content that forks), a regulatory update is:
- **Text** — the actual update content (a new rule, a changed rule, a policy clarification, a notice of practice standard revision).
- **Structured consequences** — the mechanical changes the update requires in the tenant's workflows (new document type mandatory, review cycle changed, permission requirement changed, training required, template superseded, price guide item changed, reporting timeframe changed, etc.).

The two pieces are linked but distinct. The text tells humans what changed; the structured consequences tell the system what to do about it.

**Automatic detection of structured consequences from regulatory text is not reliable** — regulatory language is interpretive, and a wrong auto-detection could trigger a compliance error. A human curator (Kristy or a nominated specialist) must analyse each update and tag its structured consequences explicitly before it reaches tenants. This is the critical governance step for Sub-model B.

### Scope of "regulatory updates" for v1

Recommend scope by origin:

- **NDIS Commission** — Practice Standards revisions, Reportable Incidents Rules changes, Code of Conduct updates, worker screening rule changes, provider registration changes, compliance notices.
- **NDIA** — operational guidelines, pathway changes, provider portal changes, plan management changes (not price guide — that's Sub-model A).
- **ACQSC** (if DEC-02 lands on Option B or C) — Aged Care Quality Standards changes, SIRS rule changes, Charter of Aged Care Rights revisions.
- **State regulators** (QLD-specific for Choices NQ; others per tenant) — state health, child safety, disability services department updates where they affect NDIS/aged-care providers.
- **Fair Work** — Award changes (SCHADS specifically) only where they affect compliance obligations (reporting, record-keeping); operational payroll change is Sub-model specific to SCHADS, out of this brief.
- **Platform-owner updates** (Kristy) — compliance interpretations, process guidance, platform policy changes that affect how tenants use the platform.

### Design gaps

- **No regulatory update entity** at platform level.
- **No structured-consequences schema** — needs an enum of impact categories.
- **No curator workflow** — the humans turning text into structured consequences need a workspace.
- **No per-tenant impact preview** — generic preview is useless; "this affects 23 of your participants" matters.
- **No to-do list generation** — Kristy's explicit want; generates tenant-specific tasks on approval.
- **No morning brief integration** — tasks need to feed the "one compliance job per day" morning brief.
- **No linkage to Sub-models A and C** — an update that changes a price guide item or template should trigger the matching workflow, not be handled twice.
- **No external-source trust model** — updates sourced from NDIS Commission are authoritative; updates sourced from "someone at the provider's office heard" need different handling.
- **No retrospective vs prospective distinction** — most updates are prospective (effective from a future date); some are retrospective (interpretive clarifications of existing rules). Different mechanics.
- **No "awareness only" vs "action required" distinction** — some updates require no action, just acknowledgement; others require tenant workflow changes. Preview must distinguish.

### Design decisions already made (applied in CR-GEM-06 below)

All 31 Dec decisions apply without new decision needed:
- Separate Sub-model B from A and C.
- Governance: Kristy + nominated specialists, audit-logged, dual-approver on platform additions.
- Impact preview before tenant approval.
- Effective-date application; settled records untouched.
- Open records (invoices, rosters, documents not yet locked) flagged for review.
- Staged rollout by registration group + emergency override.
- Retired/superseded references flagged; 90-day migration window.
- Director + Manager approval tier applies.

### Independent verdict

**approve-for-source-review on design intent**; CR-GEM-06 below specifies the implementation. Specialist sign-off: NDIS compliance consultant (Packet 2) on structured-consequences taxonomy and curator workflow; privacy lawyer (Packet 1) on Option A alignment (platform curator views are platform content — do not surface tenant records).

---

## Change Request for Gemini — CR-GEM-06 — Sub-model B: Regulatory updates

Kristy, copy from here for Gemini. Sixth change request. Standing constraints apply.

---

# Change Request for Gemini — CR-GEM-06

**From:** Kristy Dalton (owner), via Claude (independent reviewer)
**For:** Gemini
**Date:** 31 Dec 2026
**Priority:** P1 (compliance-critical; must be in place before second provider onboards and before Practice Standards audit cycles)

## Context

Sixth change request. Codex continues to own past/in-flight. You own new work. Standing constraints apply.

Pre-reads: Independent Review Summary for Codex; CR-GEM-01 through CR-GEM-05; today's decisions-acknowledged note including Director/Manager tier; the Sub-model B review above.

## Scope boundary

**In scope:** Regulatory update entity (platform-level), curator workflow for structured consequences, per-tenant impact preview, approval workflow with Director/Manager tier, effective-date application, to-do list generation, morning-brief integration, retired-reference handling, external-source trust labelling.

**Out of scope for this brief:**
- Price guide updates (Sub-model A, CR-GEM-05).
- Master template updates (Sub-model C, CR-GEM-03).
- Automated feed from regulator websites (nice-to-have; a later brief can add RSS / web monitoring).
- Automated text-to-structured-consequence inference (explicitly not in scope; human curator does it).
- The downstream workflows the updates feed into (those are their own briefs — this one triggers them).

## Entity design

### RegulatoryUpdate (platform-level, shared library Sub-model B)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `source` | enum | `ndis_commission`, `ndia`, `acqsc`, `fair_work`, `state_regulator`, `platform_owner`, `other` |
| `source_reference` | string | regulator's own document reference / URL |
| `source_trust` | enum | `authoritative` (direct from regulator publication), `platform_curated` (owner or specialist authored), `unverified` (aggregated or third-party sourced) |
| `title` | string | one-line heading |
| `summary` | text | plain-language ("so the daughter reads only what's important without missing anything") |
| `full_text` | long text or document ref | the update itself |
| `category` | multi-select | `practice_standards`, `reportable_incidents`, `complaints`, `worker_screening`, `code_of_conduct`, `restrictive_practices`, `medication`, `reporting_timeframes`, `registration`, `pricing` (links Sub-model A), `template` (links Sub-model C), `training`, `document_retention`, `state_specific`, `platform_policy`, `other` |
| `effective_date` | date | when consequences take effect |
| `effective_type` | enum | `prospective` (from effective_date forward), `retrospective` (interpretive clarification of existing rules — no backdated record changes, but current records may need review) |
| `applicability` | multi-select | which registration groups / service types this applies to; empty = all |
| `jurisdiction` | enum | `national`, `qld`, `nsw`, `vic`, `wa`, `sa`, `tas`, `act`, `nt` |
| `action_type` | enum | `awareness_only` (acknowledge, no workflow change), `action_required` (tenant must do things), `urgent_action_required` (emergency — short window) |
| `severity` | enum | `low`, `material`, `high_severity` |
| `structured_consequences` | refs (StructuredConsequence) | the mechanical impacts curator tagged |
| `linked_sub_model_a_items` | refs, optional | price guide items affected |
| `linked_sub_model_c_templates` | refs, optional | master templates affected |
| `status` | enum | `draft`, `under_curation`, `pending_platform_approval`, `pending_rollout`, `active`, `superseded`, `retired` |
| `supersedes` | ref (RegulatoryUpdate), nullable | if this update replaces a prior one |
| `added_by` | ref (platform user) | Kristy or nominated specialist |
| `curated_by` | ref (platform user) | who tagged structured consequences |
| `platform_approver_a` | ref (platform user) | dual-approval |
| `platform_approver_b` | ref (platform user) | dual-approval |
| `published_at` | timestamp | |
| `audit_log` | append-only | |

### StructuredConsequence

Each consequence is one of a known set of impact types. Enum:

- `new_document_type_required` — tenant must now hold a document of type X
- `document_type_review_cycle_changed` — review cycle for document type X changes from N months to M
- `document_type_retired` — document type X is no longer required / permitted
- `new_workflow_step_required` — workflow Y gains a new step
- `workflow_field_mandatory_now` — a field on workflow Y is now mandatory (was optional or absent)
- `workflow_field_optional_now` — a field becomes optional
- `permission_requirement_added` — role X now needs qualification/training Y to perform action Z
- `training_mandatory_for_role` — role X must complete training Y
- `reporting_timeframe_changed` — report Y timeframe changes from N to M
- `price_guide_item_change` — links to Sub-model A workflow
- `template_change` — links to Sub-model C workflow
- `retention_period_changed` — record type X retention changes
- `audit_evidence_requirement_changed` — audit pack now includes/excludes evidence Y
- `key_personnel_notification_required` — provider must notify Commission of event Y
- `restrictive_practice_rule_changed` — change to BSP / unauthorised use handling
- `incident_classification_changed` — reportable categories or definitions updated
- `complaint_timeframe_changed` — acknowledgement or resolution timeframe revised
- `plain_text_action` — a free-text instruction the curator couldn't fit into structured types (triggers a generic tenant to-do)

Each StructuredConsequence has:
- `consequence_type` (enum above)
- `parameters` (json; e.g., for `document_type_review_cycle_changed`: `{document_type: "worker_code_of_conduct_acknowledgement", from_months: 24, to_months: 12}`)
- `priority` enum: `immediate`, `before_effective_date`, `within_30_days`, `routine`
- `generates_todo_template` — a to-do task template string with placeholders filled from parameters

### TenantRegulatoryUpdateAcknowledgement

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `regulatory_update_id` | ref (RegulatoryUpdate) | |
| `received_at` | timestamp | when tenant was notified |
| `impact_preview_snapshot` | json | what the tenant saw |
| `acknowledged_by` | ref (user) | Manager role |
| `co_approved_by` | ref (user), nullable | per Director/Manager tier |
| `director_approved` | boolean | true where update is high-severity requiring Director |
| `acknowledged_at` | timestamp | |
| `tenant_decisions` | json | per-consequence decisions (accept, mark not-applicable with reason, defer with reason) |
| `tenant_todos_generated` | refs (TenantTodo) | the to-do items created |
| `applied_at` | timestamp | when the effective-date application ran |
| `application_outcomes` | json | what records were affected, per consequence |

### TenantTodo (ties to existing to-do primitives per Kristy's standing want)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `source` | enum | `regulatory_update`, `manual`, `issue_register`, `shift_note_extraction`, `other` |
| `source_reference` | ref | the RegulatoryUpdate (or issue, etc.) that produced this to-do |
| `title` | string | from the consequence's `generates_todo_template` |
| `description` | text | plain-language, with context |
| `assigned_to` | ref (user) | Manager assigns to Manager, Director, or delegated staff |
| `due_date` | date | derived from consequence priority + effective_date |
| `priority` | enum | mirrors consequence priority |
| `status` | enum | `open`, `in_progress`, `done`, `not_applicable_with_reason`, `deferred` |
| `completed_at` | timestamp, nullable | |
| `escalation_log` | append-only | reminders fired, escalations per the 24h/3-day chain |
| `morning_brief_eligible` | boolean | fits the "one compliance job per day, ~10 min" frame |

## Workflow

### Platform side — adding a regulatory update

1. Kristy or a nominated specialist creates a draft `RegulatoryUpdate` — title, source, source_reference, source_trust, summary, full_text, category, jurisdiction, effective_date, applicability.
2. The draft moves to `under_curation`. A curator (Kristy or specialist) analyses the update text and tags `structured_consequences`. Curator can link to Sub-models A and C where applicable.
3. Draft moves to `pending_platform_approval`. A second nominated approver (dual approval — platform-level governance, per decision 2) reviews and approves.
4. On platform approval, `status` moves to `pending_rollout` with a staged rollout plan (per decision 6; by registration group + jurisdiction).
5. `urgent_action_required` updates bypass staging via emergency override (Kristy + specialist dual-approval for the emergency override itself).

### Tenant side — receiving an update

1. On rollout wave reaching the tenant, Compliance Manager receives a notification. For `high_severity` updates, Director is also notified immediately.
2. Tenant opens the **Impact Preview**.

### Impact Preview (per tenant)

Shows:
- The plain-language summary.
- Category and severity.
- Effective date, urgency.
- **Per-consequence impact** calculated against the tenant's own records:
  - `new_document_type_required` → "You need N document(s) of type X. You currently hold 0. Due by <effective_date>."
  - `document_type_review_cycle_changed` → "Your X document(s) of type Y will now require review every M months instead of N. Next review for each is: [list]."
  - `permission_requirement_added` → "Role X now requires training Y. N workers in your organisation hold role X; of these, M already have training Y and K do not. K workers must complete training by <effective_date>."
  - `reporting_timeframe_changed` → "Reports of type X will be due within M (was N). Next report affected: <date>."
  - ...and so on for each consequence.
- **To-do list generated from consequences** — one TenantTodo per consequence, pre-populated and ready to assign on approval.
- **Links to Sub-models A and C changes** (e.g., "This update also includes a price guide revision — see Sub-model A workflow" and "This update retires template X — see Sub-model C workflow for your fork").

### Approval tier (per decision 5)

- Severity `low` + action_type `awareness_only` → single Manager acknowledgement sufficient.
- Severity `material` → dual Manager approval (two distinct Managers).
- Severity `high_severity` OR category includes `registration` OR `key_personnel_notification_required` consequence present → Director approval required + Manager co-approver.

### On approval

- `TenantRegulatoryUpdateAcknowledgement` created with impact preview snapshot.
- `TenantTodo` items generated from consequences; assigned per tenant Manager's decisions.
- Scheduled application job runs at `effective_date` (midnight tenant local time):
  - Prospective changes applied forward: new document types activated, review cycles updated on existing documents, permission requirements enforced, etc.
  - Retrospective clarifications: no backdated record changes; affected current records flagged for Manager review (not auto-altered).
  - Open records (unsettled invoices, non-locked documents, future shifts) updated per the change; flagged for Manager review before next operational use.
  - Settled records (sent invoices, locked documents, completed shifts) untouched.
  - Application outcomes logged to `application_outcomes`.
- To-do items feed the morning brief per the "one compliance job per day, ~10 min" frame — the system selects the highest-priority to-do matching the morning-brief-eligible criteria for the day.

### Retired references (per decision 7)

- When an update supersedes a prior update, references to the prior update's structured consequences are flagged.
- Documents, workflows, templates still built to the prior update's requirements are flagged as "superseded compliance" with a 90-day migration window.
- On day 91, hard-block prevents use of superseded workflows for new records; existing historical records retain prior shape for audit history.

### Emergency override

- Platform-owner issues an emergency update: bypasses staged rollout; all tenants receive immediately.
- Dual-approval still required at platform level (Kristy + specialist) to invoke the override.
- Tenant Director is immediately notified for emergency updates.

## Permission model

| Role | Scope |
| --- | --- |
| ComplianceHR Owner (Kristy) at platform | Create, curate, approve, retire RegulatoryUpdates; cannot see tenant acknowledgements' content (Option A); sees aggregate acknowledgement counts per tenant |
| Nominated platform specialists | Curate structured consequences; co-approve platform additions; cannot see tenant records |
| Tenant Director | Receive high-severity notifications; required approver for high-severity updates; can override Manager deferral |
| Tenant Manager | Receive all tenant-applicable notifications; review impact preview; approve routine and material updates; assign generated to-dos |
| Tenant FAO (Sherelle) | Receives to-dos related to invoicing/reporting changes; not an approver on RegulatoryUpdate acknowledgement |
| Tenant Team Leader (Jamie) | Receives to-dos related to workforce changes; not an approver on RegulatoryUpdate acknowledgement |
| Support Worker | Receives to-dos related to training changes assigned to them; no direct update view |
| Participant | No direct view; affected changes communicated through their normal records (service agreement variations, etc.) |

## Audit log requirements

All events logged: regulatory_update.drafted, regulatory_update.curated, regulatory_update.platform_dual_approved, regulatory_update.published, regulatory_update.rolled_out_to_group, regulatory_update.emergency_override, tenant_impact_preview.generated, tenant_acknowledgement.recorded, tenant_acknowledgement.director_approved, tenant_acknowledgement.deferred, tenant_todo.generated, tenant_todo.assigned, tenant_todo.completed, tenant_todo.escalated, scheduled_application.ran, application_outcome.recorded, retired_reference.flagged, retired_reference.hard_blocked.

Each with actor, timestamp, channel, tenant (where applicable), approver chain.

## Positive acceptance tests

1. Kristy drafts a RegulatoryUpdate; curator adds structured consequences; dual platform approver signs off; update published.
2. Staged rollout wave reaches Choices NQ; Compliance Manager receives notification.
3. Impact preview correctly calculates per-tenant numbers (e.g., "3 workers need training Y") against synthetic tenant records.
4. Manager approves a routine (low-severity, awareness-only) update; single-approver acceptance succeeds.
5. Manager initiates material approval; second Manager co-approver notified; dual acceptance succeeds.
6. High-severity update triggers Director notification; Director co-approves with Manager.
7. On effective_date, scheduled application runs: open records updated correctly, settled records untouched, tenant-todos generated.
8. Morning brief pulls the next highest-priority to-do matching the one-per-day frame.
9. Superseded update flags still-referencing records; migration window starts.
10. Emergency override bypasses staging; all tenants receive immediately; Directors notified.

## Negative acceptance tests

1. Cross-tenant: Org B's Manager attempts to see Org A's TenantRegulatoryUpdateAcknowledgement → denied on all channels.
2. ComplianceHR owner identity attempts to read a tenant's decisions or application outcomes → denied per Option A; aggregate counts only.
3. Material update approved by single Manager → denied; dual-approver required.
4. Same person acts as both approvers on a material update → denied (separation of duty).
5. High-severity update approved without Director → denied.
6. Emergency override invoked without platform dual approval → denied.
7. Attempt to apply a prospective change retroactively to settled records → denied.
8. Attempt to publish an update without curation (structured_consequences empty) → denied; publication blocked.
9. Attempt to delete a published RegulatoryUpdate → denied; updates are append-only historical record; supersede instead.
10. Tenant Manager attempts to mark a mandatory-action consequence as "not applicable" without a documented reason → denied.
11. Attempt to use a superseded workflow after day 91 of migration window → denied with clear error.
12. Morning brief attempts to pull a to-do from a different tenant → denied.

## Rollout notes

- Deploy with Kristy's current knowledge of recent NDIS/ACQSC updates as the seed library (platform owner populates and curates).
- Choices NQ (as first tenant) is the first to go through impact preview and acknowledgement flow for each seeded update.
- First real update cycle (next NDIS Commission publication) is the first live test; stage carefully.

## Human-review flags

- NDIS compliance consultant (Packet 2) on the structured-consequences taxonomy and curator workflow; confirm the enum covers the shapes of real NDIS updates.
- Aged care quality consultant (if DEC-02 lands on Option B or C) on ACQSC/SIRS equivalents.
- Privacy lawyer (Packet 1) on Option A alignment — platform owner views of tenant records.
- Payroll specialist (via DEC-04) on how Fair Work / SCHADS updates feed through this flow vs the SCHADS payroll engine directly.

## Dependencies and coordination

- **Independent of Codex's past/in-flight work.**
- **Coordinates with CR-GEM-05 (price guide)** — a regulatory update containing `price_guide_item_change` consequences triggers CR-GEM-05's workflow; do not duplicate.
- **Coordinates with CR-GEM-03 (templates)** — a regulatory update containing `template_change` consequences triggers CR-GEM-03's fork-sync workflow.
- **Coordinates with CR-GEM-02 (issue register)** — a to-do not completed within its due window can be raised as an issue (source=`self_identified` with cross-reference to the RegulatoryUpdate).
- **Precedes a future brief on the morning-brief module itself** — this one provides the to-do input; the morning brief's own selection and presentation design is a separate scope.

## Branch and handover protocol

Standard — branch, acceptance tests, diff to Kristy, Claude verifies, no merge without pass.

### End of change request.

---

## Next review area

With Sub-model B specified, the Shared Library trilogy (Sub-models A, B, C) is complete at design level for Gemini. Next new area: **restrictive practice flow and Behaviour Support Plan cross-check** (SW-C-06 from Dec 23 workflow shape). Clinical-adjacent but implementable even in DEC-01 Option B (structured clinical references, no clinical content generation). The cross-check detecting unauthorised restrictive practice and routing it as a reportable incident is one of the safety-critical gates for participant protection. I'll have it ready for the next turn.