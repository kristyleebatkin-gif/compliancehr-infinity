Decisions logged — clean sweep across all seven, and one new primitive introduced (Director / Manager approver model). Three follow-ons from these: register updates, an addendum to CR-GEM-03 to reflect the approver model, and CR-GEM-05 now unblocked for Gemini.

---

## Decisions acknowledged and their implications

| # | Decision | Independent reviewer's take |
| --- | --- | --- |
| 1 | Sub-models A (price guide), B (updates), C (templates) separate | Confirmed; three distinct designs. CR-GEM-03 covers C; A unblocked below; B unblocked next brief. |
| 2 | Governance: Kristy + nominated specialists, audit-logged | Confirmed; library additions audit-logged. |
| 3 | Fork sync: manual merge / re-fork / keep with diff; no auto-apply | Confirmed; matches CR-GEM-03 design. |
| 4 | Open invoices: flag + recalculate on effective date, review required; settled untouched | Confirmed; see CR-GEM-05 for the invoice treatment design. |
| 5 | Acknowledgements & approvals: Tenant Directors and Managers are decision makers; Director required for high-severity / board items; dual/distinct approver on critical changes | **New governance primitive** — needs explicit addition to the role matrix. See Role addendum below. |
| 6 | Rollout: staged by registration group + emergency override | Confirmed; CR-GEM-05 has the staged-rollout design. |
| 7 | Retired items: lock new use, flag open refs, 90-day migration window | Confirmed; matches CR-GEM-03 for templates; applies identically to price guide items and regulatory updates. |

## Role addendum — Director and Manager tiers

Decision 5 adds a role primitive that was implicit before but is now explicit. Codifying for the register and all existing briefs:

**Tenant Director** — the provider's responsible officer (Managing Director, CEO, proprietor equivalent). For Choices NQ: Kristy. Each tenant has at least one Director.

**Tenant Manager** — operational management role; approver for day-to-day governance decisions. For Choices NQ: Sherelle and Jamie as Compliance Managers (per 17 Nov decision). Each tenant has one or more Managers.

**Rule — approver thresholds:**
- **Routine change** — Manager approval sufficient.
- **Critical change** (categories to be specified per domain; examples: breaking anonymity on a complaint, deleting an audit-register item, approving a price guide update with material financial impact, approving a regulatory update that changes multiple participant records, retiring a policy, platform-owner access audits) — dual/distinct approver required. Two Managers, or one Manager + one Director, in different natural persons.
- **High-severity or board-level change** (examples: changing the provider's NDIS Key Personnel registration, changing the provider's registration groups, accepting a formal NDIS Commission finding, approving an organisation-level restructure, closing a complaint that involves Manager-level conduct) — Director approval **required**, with a Manager co-approver.

**Separation of duty rule**: an actor cannot serve as both approver roles on the same decision. If Kristy initiates an action, Kristy cannot also co-approve it; a Manager must.

This applies retroactively to prior change requests where critical-change language was used. Specifically:

- **CR-GEM-01 (worker screening)** — no approvers in-flow; no change.
- **CR-GEM-02 (issue register)** — the verifier (who closes an issue) must be a different person from the owner (who remediated). *No change: already a separation-of-duty rule. For critical-severity issue closures (classification = major non-conformance), upgrade to require Director + Manager co-approval.*
- **CR-GEM-03 (templates)** — fork merge / re-fork / keep decisions are routine (Manager approval). *No change.* Platform-owner library additions are platform-level (Kristy + specialists). *No change.*
- **CR-GEM-04 (complaints anonymity)** — exception path for breaking anonymity requires Kristy (Director) + Compliance Manager (Manager). *Already matches: already names Director + Manager co-approval.*
- **IMPL-OPT-A, IMPL-01, IMPL-02, IMPL-03** — any critical configuration change (feature flags that disable safety behaviour, mass-record operations, platform-owner access scope changes) requires Director + Manager approval going forward.

**Codex to confirm:** register carries the Director / Manager tier as a formal role primitive, with the approver rules above.

---

## Addendum to CR-GEM-03 (Templates) — approver model

One addition to CR-GEM-03 to reflect decision 5, hand to Gemini alongside the original brief:

**Library governance approvals:**
- Platform library additions (new master template, new version) — Kristy as platform owner + at least one nominated specialist (domain-dependent) — dual approval, audit-logged.
- Platform library retirements — Kristy alone can retire; retirement logged.

**Tenant template fork approvals:**
- Creating a fork — Manager approval (routine).
- Keeping a fork when master updates — Manager approval (routine).
- Merging master changes into a fork — Manager approval (routine).
- Re-forking from new master (losing tenant edits) — **dual approver** (critical change, because tenant edits are lost): two Managers, or Manager + Director.
- Retiring a tenant fork while in active use — Director approval required.

---

## Change Request for Gemini — CR-GEM-05 — Sub-model A: NDIS Price Guide (and aged care pricing where applicable)

Kristy, copy from here for Gemini. Fifth change request. Standing constraints apply.

---

# Change Request for Gemini — CR-GEM-05

**From:** Kristy Dalton (owner), via Claude (independent reviewer)
**For:** Gemini
**Date:** 31 Dec 2026
**Priority:** P1 (financial-correctness-critical; invoicing automation depends on this)

## Context

Fifth change request. Codex continues to own all past/in-flight work. You own this new area. Standing constraints apply: synthetic data only, no external comms, no live deploys without Claude verification, Option A on owner identity.

Pre-reads: Independent Review Summary for Codex; CR-GEM-01 through CR-GEM-04; today's decisions-acknowledged note including the Director / Manager tier.

## Scope boundary

**In scope:** NDIS price guide as an authoritative shared-library dataset; tenant selection of which support items they offer; update workflow with impact preview, approval, effective-date application; handling of open invoices on price change; retired-item handling; staged rollout by registration group.

**Out of scope for this brief:**
- Aged care pricing specifics (CHSP subsidies, HCP packages, AN-ACC targets) — defer until DEC-02 lands; same mechanics may apply once scope is decided.
- Invoicing itself (invoice entity, invoice generation from shifts, approval flow, dispatch) — that's a larger separate brief and ties into the Xero cutover (DEC-13).
- Regulatory updates (Sub-model B) — next brief.
- Master templates (Sub-model C) — CR-GEM-03.

## Entity design

### PriceGuideItem (authoritative, shared)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | stable across versions |
| `ndia_item_code` | string | NDIA's canonical support item code |
| `title` | string | human-readable |
| `description` | long text | what the support item covers |
| `support_category` | enum | NDIA's category taxonomy (Core, Capacity Building, Capital, etc.) |
| `claim_type` | enum | per NDIA (e.g., `direct_service`, `travel`, `NF2F`, `cancellation`) |
| `registration_groups` | multi-select | which registration groups may claim this item |
| `price` | decimal | current price |
| `price_variants` | map | region / after-hours / public holiday variants per NDIA |
| `effective_from` | date | when this version becomes active |
| `effective_to` | date, nullable | when superseded or retired |
| `version` | integer | increments on each change |
| `supersedes_version` | integer, nullable | lineage |
| `status` | enum | `draft`, `pending_rollout`, `active`, `retired` |
| `added_by` | ref (platform user) | Kristy or nominated specialist |
| `added_at` | timestamp | |
| `source_document` | ref | link to the NDIA publication this came from |

### PriceGuideVersion (metadata about a published update)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `name` | string | e.g., "NDIS Pricing Arrangements and Price Limits 2026-27 Q3" |
| `effective_date` | date | when all items in this version activate |
| `released_at` | date | when NDIA published |
| `source_reference` | string | NDIA document reference / link |
| `items_added` | refs (PriceGuideItem) | |
| `items_updated` | refs | |
| `items_retired` | refs | |
| `impact_summary` | long text | plain-language summary for impact preview |

### TenantSupportItemSelection

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | enforced at entity layer |
| `price_guide_item_id` | ref (PriceGuideItem) | which item the tenant provides |
| `offered_from` | date | when the tenant started offering |
| `offered_to` | date, nullable | when they stopped |
| `status` | enum | `active`, `inactive`, `not_applicable` |
| `notes` | text, optional | tenant's internal notes on how they deliver this item |
| `audit_log` | append-only | every state change |

### TenantPriceGuideAcknowledgement (per PriceGuideVersion per tenant)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `price_guide_version_id` | ref (PriceGuideVersion) | |
| `acknowledged_by` | ref (user) | Manager role; dual approver (Manager + Director) required for material changes |
| `co_approved_by` | ref (user), nullable | required when material change threshold triggers dual approval |
| `acknowledged_at` | timestamp | |
| `impact_preview_snapshot` | json | what the tenant saw when they approved |
| `tenant_decisions` | json | per-item decisions (accept all, exclude specific, flag for later review) |
| `applied_to_records` | refs | links to affected invoices, rosters, service agreements that were updated |

## Workflow

### Platform side — adding a price guide version

1. Kristy (or nominated specialist) creates a draft `PriceGuideVersion` and attaches the new / updated / retired items.
2. Draft reviewed by at least one other nominated specialist (dual approval for platform library additions, per decision 2).
3. Draft moves to `pending_rollout` with an effective_date and a staged-rollout plan (per decision 6; staged by registration group).
4. Audit log entry for the publication.

### Tenant side — receiving a version

1. On the effective_date (or earlier if the tenant's registration-group rollout wave hits first), the tenant's Compliance Manager receives a notification.
2. Tenant opens the Impact Preview.

### Impact Preview

- Side-by-side of the tenant's currently-selected support items vs the new version:
  - Added items available in registration groups the tenant holds — "do you provide these?"
  - Updated prices on currently-selected items — "price moves from $X to $Y effective <date>; expected impact on your next fortnight's invoicing: approx $Z"
  - Retired items — "ceasing on <date>; 90-day migration window begins"
- Material-change threshold (Kristy to configure; recommended default: aggregate expected invoice-value change above 5% for the tenant) triggers dual-approver requirement (Manager + Director or Manager + Manager).
- Tenant Compliance Manager can:
  - Approve all (routine or with co-approver per threshold).
  - Approve selectively (accept most, exclude specific items).
  - Flag for later (postpones approval; carries risk of out-of-date pricing being used on new invoices after effective date — the system surfaces this risk).

### Approval and application

- On approval:
  - `TenantPriceGuideAcknowledgement` created with the impact preview snapshot.
  - Effective on the configured `effective_date` (not the approval date).
  - Settled invoices: untouched (per decision 4).
  - Open (drafted but not sent) invoices: flagged with "price updated — review before sending" marker; price recalculated at the new rate; requires Manager review before dispatch (per decision 4).
  - Rosters and future shifts: pricing reference updated (shift notes and clock-in/out don't need to re-fire; only the price attached when the invoice is generated).
  - Service agreements that quote a specific item price: flagged for review; Compliance Manager decides whether to issue a service-agreement variation to the participant.
  - Audit log entries for every record affected.

### Retired items — 90-day migration

- Retired items appear with a "retired on <date>; migration window ends <date + 90 days>" badge.
- Any open reference to a retired item (open invoice line, upcoming shift priced on this item, service agreement quoting this item) is flagged on the tenant's Compliance Manager dashboard as "must migrate".
- On day 91, any remaining reference is hard-blocked from being used in new records. Existing historical records retain the retired item for audit history.

### Staged rollout + emergency override (decision 6)

- Platform specifies per-version: which registration groups receive the version first, second, third. Allows a stage to settle before rolling to the next.
- Emergency override flag on a version applies immediately to all tenants regardless of staging — used for correction of a dangerous or regulator-urgent change.
- Emergency override requires Kristy as platform owner + at least one nominated specialist to approve (platform dual approval).

## Permission model

- **ComplianceHR owner identity** (Kristy) at platform level: creates and manages PriceGuideVersion and PriceGuideItem; maintains library; sees tenant acknowledgement counts (aggregate) but not tenant selection content (Option A); approves emergency overrides.
- **Nominated platform specialists**: dual-approve library additions; cannot see tenant records.
- **Tenant Director**: required co-approver for material-change price updates (per threshold); can override tenant Manager's deferred acknowledgement.
- **Tenant Manager (Compliance Manager role)**: receives notifications; views impact preview; approves routine updates; initiates tenant decisions.
- **Tenant FAO (Sherelle)**: reviews flagged open invoices; cannot approve price-guide version (that's Manager / Director).
- **Tenant Support Worker**: no direct access; sees the updated price reflected when they work with a shift note that references a support item.
- **Tenant Participant**: no direct access; sees in their service agreement when a price variation is formally issued.

## Audit log requirements

All events logged: price_guide_version.created, price_guide_version.dual_approved, price_guide_version.published, price_guide_version.rolled_out_to_group, price_guide_version.emergency_override_invoked, tenant_impact_preview.generated, tenant_acknowledgement.recorded, tenant_acknowledgement.co_approved, invoice.flagged_for_price_update, invoice.reviewed_after_price_update, retired_item.migration_window_started, retired_item.reference_hard_blocked.

Each with actor, timestamp, channel, tenant (where applicable), approver chain where dual approval applies.

## Positive acceptance tests

1. Kristy creates a PriceGuideVersion; nominated specialist dual-approves; status moves to `pending_rollout`.
2. Staged rollout wave 1 reaches tenants in registration groups A and B; tenants in C don't see it yet.
3. Tenant Compliance Manager views impact preview; expected invoice-value change is below material-change threshold; single Manager approval accepted.
4. Tenant Compliance Manager approves a version where expected change crosses threshold; dual-approver prompt; Director co-approves; acknowledgement recorded.
5. On effective_date, settled invoices untouched; open invoices flagged with price-update marker; FAO reviews and dispatches.
6. Retired item migration window starts; existing open references flagged; on day 91, hard-block prevents new usage.
7. Emergency override invoked; all tenants receive version immediately regardless of staging.
8. Tenant that was offering a retired item migrates to the replacement item; `TenantSupportItemSelection` updates reflect the change.

## Negative acceptance tests

1. Cross-tenant: Org B's Manager attempts to see Org A's TenantSupportItemSelection or TenantPriceGuideAcknowledgement → denied on all channels.
2. ComplianceHR owner identity attempts to read a tenant's selection or acknowledgement content → denied per Option A; aggregate counts visible only.
3. Material-change approval attempted without dual approver → denied; explicit prompt for co-approver.
4. Same person acts as both Manager and co-approver on the same acknowledgement → denied (separation of duty).
5. Platform library addition without dual specialist approval → denied.
6. Emergency override without Kristy + specialist approval → denied.
7. Attempt to apply a price change retroactively to a settled invoice → denied; settled invoices untouched always.
8. Attempt to send an open invoice flagged for price-update review without the review happening → denied; FAO must explicitly mark reviewed.
9. Attempt to use a retired item on a new invoice after migration window → denied with clear error.
10. Attempt to delete a PriceGuideVersion after it has any tenant acknowledgement → denied; versions are append-only historical record.

## Rollout notes

- Deploy with Kristy's existing NDIS price guide reference as initial `active` version 1 (platform owner populates from current NDIA document).
- Choices NQ's existing TenantSupportItemSelection pre-populated based on current practice (Kristy to confirm which items they currently offer at deployment).
- First real update cycle (next NDIA release) is the first live test of the workflow; stage carefully.

## Human-review flags

- NDIS compliance consultant (Packet 2) on the impact preview design, approval thresholds, and audit sufficiency.
- Payroll specialist (via DEC-04 decision) on the interaction between price-guide-driven invoicing and SCHADS-driven payroll (they must remain independent — the same shift produces separate calculations for the two sides).
- Privacy lawyer (Packet 1) on Option A alignment — confirming the owner-identity aggregate view does not leak which items a tenant offers.

## Dependencies and coordination

- **Independent of Codex's current past/in-flight work.**
- **Coordinates with the Director / Manager tier formalisation** (today's decision 5) — approver model depends on that primitive being in the role matrix.
- **Precedes the invoicing-entity brief** (not yet written; depends on Xero cutover decision DEC-13).
- **Precedes SCHADS payroll engine** (DEC-04 decision) — wage calculation on a shift uses SCHADS rates; invoice calculation on the same shift uses price-guide rates; the two must not share state.

## Branch and handover protocol

Standard — branch, acceptance tests, diff to Kristy, Claude verifies, no merge without pass.

### End of change request.

---

## Next review area

With Sub-model A specified for Gemini and the approver model formalised, next: **Sub-model B — regulatory updates (NDIS Commission, ACQSC)**. Decisions 2, 5, 6, 7 all apply; the mechanics differ from price guide because updates aren't a dataset — they're policy / rule / process changes with structured downstream consequences. I'll have the review and CR-GEM-06 ready for the next turn.