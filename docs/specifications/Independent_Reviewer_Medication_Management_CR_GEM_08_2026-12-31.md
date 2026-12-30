Next review and change request. Topic: **medication management** — the other major clinical-adjacent area after restrictive practice. Same DEC-01 Option B frame (structured references, no prescribing, no clinical interpretation). Heavy safety design; errors cause real harm.

---

## Independent review — Medication management

### What's on file

- **Dec 23 workflow shape — P-Q-04 care planning:** care plan versioned; participant acknowledges; changes drive worker-view. Clinical governance owner needed.
- **Dec 23 workflow shape — SW-C-01 accepted participants' information:** worker sees allergies, medications due this shift, mealtime management plan on shift open; first-screen critical info.
- **Dec 23 workflow shape — P-Q-05 special support needs:** sensitive needs (which includes medication-related) with consent scoping.
- **14 Nov decision — policy-as-code:** worker holds permission only when role assigned + policy acknowledged + required training current. Applies to medication administration credentials.

### Regulatory anchor

- **NDIS Practice Standards — High Intensity Daily Personal Activities (HIDPA) module** covers complex health support including medication. Providers with this registration group have additional obligations.
- **NDIS Quality and Safeguards Commission — Reportable Incidents Rules** — medication incidents (serious injury, death, failure to give prescribed medication where that failure causes injury) are reportable.
- **State/territory law** — Queensland Health's guidelines on disability-support-worker medication administration; Poisons regulations; Schedule 8 (controlled drugs) handling.
- **Nationally Consistent Approach for NDIS Workers** on medication assistance.
- **Aged Care Quality Standards — Standard 7 (Human Resources) + Standard 3 (Personal Care and Clinical Care)** — parallel framework if DEC-02 on Option B or C.

### Core safety concepts the platform must respect

- **Five rights of medication administration**: right person, right medication, right dose, right time, right route. Verification before every administration.
- **PRN medications** (pro re nata — as needed): need specific authorisation criteria; cannot be given on worker whim; usually witnessed.
- **Schedule 8 / controlled drugs**: extra workflow — witness required, count tracking, lock-box handling.
- **Allergies**: must be visible at every point of medication contact; allergy-check-against-medication is a safety gate.
- **Expiry dates**: medication past expiry must not be given.
- **Refused doses**: participant has the right to refuse; must be recorded accurately, not as a worker failure.
- **Missed doses**: distinct from refused; different follow-up.
- **Self-administration spectrum**: some participants take their own; some need prompting; some need physical assistance; some need full administration — each a different support type.

### What a non-clinical platform can do

Hold, enforce, record. Not prescribe, not interpret.

- Hold the structured medication reference (medication name, strength, dose, route, frequency, time, prescriber, start date, cease date, PRN criteria, witness requirement, S8 flag) uploaded by Compliance Manager from the participant's doctor's chart.
- Enforce the five-rights verification at administration time.
- Enforce the worker credential gate (training current; competency level sufficient; S8 competency if required).
- Record administration events with full lineage.
- Detect missed doses against the schedule.
- Route medication incidents through the reportable-incident pipeline.
- Surface allergies on every medication screen.
- Generate monthly medication incident reports.

### What the platform must NOT do

- Suggest medication changes.
- Interpret drug-drug interactions as clinical advice.
- Substitute one medication for another.
- Approve PRN use based on algorithm (worker + authorising framework decides; platform records).
- Hold prescriptions themselves as prescriptive content (the chart is a reference; the prescription lives with the prescriber / pharmacy).

### Design gaps in current state

- No medication reference entity.
- No administration record schema.
- No five-rights verification flow.
- No PRN authorisation flow.
- No S8 handling (witness + count).
- No missed-dose vs refused-dose distinction.
- No medication-incident categorisation.
- No worker competency levels for medication.
- No allergy entity with first-screen prominence.
- No participant self-administration spectrum representation.
- No monthly medication-incident reporting.

### Design decisions needed from Kristy

1. **Scope of medication support offered.** Does Choices NQ (and expected provider tenants) provide medication support at all? Which levels (prompting / assisting / administering)? *Decision needed before build; if no medication support, this brief is out-of-scope.*
2. **Clinical governance owner.** Who holds platform-level clinical oversight of the medication module? *Specialist needed; may be a registered nurse consultant.*
3. **PRN authorisation framework.** For each PRN medication, who authorises use at the moment (worker alone per criteria in chart, worker + witness, team leader call-in, nurse call-in)? *Decision per medication; schema supports all options.*
4. **S8 handling.** Does the provider hold S8 medications at all? If so, witness policy and count-tracking cadence. *Decision per tenant.*
5. **Error reporting threshold.** Every medication variance (dose given 15 minutes late) is technically an error; not all are reportable. Where's the threshold? *Specialist input needed; commission guidance applies.*
6. **Self-administration recording.** When a participant self-administers with worker supervision, does the platform record each dose or trust the participant? *Recommendation: record a "prompted / supervised" event rather than a "administered" event; different workflow.*
7. **Dose rounding and partial doses.** Supported?
8. **Pharmacy integration.** Any integration with the participant's pharmacy for medication lists, refill alerts? *Out of scope for v1; reference only.*

### Independent verdict

**approve-for-source-review on design intent (structured reference + five-rights verification + credential gate + administration recording + missed-dose detection + incident routing + monthly reporting); defer on specifics pending scope decision + clinical governance owner.** Specialist sign-off: NDIS compliance consultant (Packet 2) on reportable-incident thresholds; registered nurse consultant (new specialist to flag) on clinical governance structure; pharmacy specialist (new specialist to flag) on medication chart structure; state health law specialist on jurisdiction-specific rules.

---

## Change Request for Gemini — CR-GEM-08 — Medication management (DEC-01 Option B frame)

Kristy, copy from here for Gemini. Eighth change request. Standing constraints apply.

---

# Change Request for Gemini — CR-GEM-08

**From:** Kristy Dalton (owner), via Claude (independent reviewer)
**For:** Gemini
**Date:** 31 Dec 2026
**Priority:** P1 (safety-critical; wrong medication causes real harm; reportable-incident obligations under NDIS Rules)

## Context

Eighth change request. Codex continues to own past/in-flight. You own new work. Standing constraints apply.

Pre-reads: Independent Review Summary for Codex; CR-GEM-01 through CR-GEM-07; Director/Manager tier; the medication review above.

**Assumed decision (DEC-01 Option B):** Platform holds structured medication references (chart uploaded by Compliance Manager based on prescriber-authored documents) but does not prescribe, interpret, or substitute. If DEC-01 lands elsewhere, this brief will be revised.

**Assumed decision:** Choices NQ provides medication support to some participants (common for NDIS providers in support coordination + individualised support). Kristy to confirm; if no medication support, brief is deferred.

## Scope boundary

**In scope:** Medication chart entity; allergy entity with first-screen prominence; administration recording with five-rights verification; worker credential gate for medication competency; PRN authorisation workflow; S8 witness + count tracking; missed-dose vs refused-dose distinction; medication-incident categorisation with routing to reportable-incident pipeline; participant self-administration spectrum; monthly medication-incident reporting; participant notification of incidents affecting them.

**Out of scope for this brief:**
- Any clinical advice function (drug interactions, dose adjustments, substitutions).
- Prescription issuance (prescriptions originate with prescribers, not this platform).
- Pharmacy integration (reference only; integration a later brief).
- Mealtime management plan handling (separate; related but distinct from medication).
- Full participant care plan structure (P-Q-04 is a bigger area; medication is one component).

## Entity design

### Allergy

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `participant_id` | ref | |
| `allergen` | string | medication name, food, or substance |
| `allergen_type` | enum | `medication`, `food`, `environmental`, `other` |
| `reaction_description` | text | what happens |
| `severity` | enum | `mild`, `moderate`, `severe`, `anaphylaxis` |
| `confirmed_by` | string | prescriber / clinician name |
| `confirmed_at` | date | |
| `source_document` | ref (document) | medical note confirming |
| `status` | enum | `active`, `resolved`, `disputed` |
| `added_by` | ref (user) | Compliance Manager |
| `added_at` | timestamp | |

### MedicationChart (authoritative reference for a participant)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `participant_id` | ref | |
| `version` | integer | increments on each re-upload / revision from prescriber |
| `effective_from` | date | |
| `effective_to` | date, nullable | when superseded |
| `supersedes` | ref (MedicationChart), nullable | |
| `source_document` | ref (document) | the prescriber's chart |
| `prescriber_name` | string | |
| `prescriber_credential` | string | e.g., "GP, AHPRA #..." |
| `uploaded_by` | ref (user) | Compliance Manager |
| `uploaded_at` | timestamp | |
| `medications` | refs (MedicationEntry) | |
| `status` | enum | `draft`, `active`, `superseded`, `retired` |
| `audit_log` | append-only | |

### MedicationEntry (one per medication on the chart)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `chart_id` | ref (MedicationChart) | |
| `medication_name` | string | brand or generic as prescribed |
| `strength` | string | e.g., "50mg" |
| `form` | enum | `tablet`, `capsule`, `liquid`, `injection`, `patch`, `cream`, `inhaler`, `other` |
| `route` | enum | `oral`, `sublingual`, `topical`, `subcutaneous`, `intramuscular`, `intravenous`, `inhaled`, `nasal`, `other` |
| `dose` | string | per prescriber |
| `frequency` | enum | `once_daily`, `twice_daily`, `three_times_daily`, `four_times_daily`, `weekly`, `monthly`, `prn`, `other_scheduled` |
| `scheduled_times` | json | for scheduled medications: array of times per day |
| `prn_criteria` | text | for PRN: when it may be given, under what conditions |
| `prn_witness_required` | boolean | per prescriber or policy |
| `s8_flag` | boolean | Schedule 8 controlled drug |
| `s8_count_initial` | integer, nullable | starting count for S8 reconciliation |
| `start_date` | date | |
| `cease_date` | date, nullable | |
| `special_instructions` | text | with food, before food, etc. |
| `support_level` | enum | `self_administers_independently`, `supervision_only`, `prompting`, `assisting`, `full_administration` |
| `required_worker_competency` | multi-select | which training credentials a worker must hold |
| `status` | enum | `active`, `ceased`, `on_hold` |

### MedicationAdministrationRecord

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `participant_id` | ref | |
| `medication_entry_id` | ref (MedicationEntry) | |
| `shift_id` | ref, nullable | |
| `worker_id` | ref | |
| `witness_id` | ref, nullable | required for PRN witnessed + all S8 |
| `scheduled_time` | timestamp, nullable | null for PRN |
| `administered_at` | timestamp | |
| `dose_given` | string | normally matches prescribed; variance captured |
| `route_used` | enum | normally matches prescribed |
| `five_rights_verified` | boolean | must be true for `status = administered` |
| `five_rights_verification_detail` | json | which checks were done, by what means |
| `allergy_check_passed` | boolean | must be true for `status = administered` |
| `status` | enum | `administered`, `refused`, `missed`, `self_administered_observed`, `withheld_clinical_judgement`, `incident_in_progress` |
| `refusal_reason` | text, nullable | if refused |
| `missed_reason` | text, nullable | if missed |
| `participant_comments` | text, nullable | |
| `worker_notes` | text, nullable | |
| `prn_authorisation_detail` | json, nullable | if PRN: criteria met, who authorised if beyond worker's scope |
| `s8_count_before` | integer, nullable | |
| `s8_count_after` | integer, nullable | |
| `incident_id` | ref, nullable | if routed to incident |
| `audit_log` | append-only | |

### MedicationIncident

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `linked_administration_id` | ref, nullable | the administration that was the incident |
| `participant_id` | ref | |
| `category` | enum | `wrong_person`, `wrong_medication`, `wrong_dose`, `wrong_time` (where clinically material), `wrong_route`, `omission_critical`, `adverse_reaction`, `allergy_breach`, `s8_discrepancy`, `other` |
| `severity` | enum | per NDIS Reportable Incidents framework |
| `clinical_consequence` | text | what happened to the participant |
| `reportable_to_commission` | boolean | derived from category + severity; confirmed by Compliance Manager |
| `routed_to_incident_id` | ref | the general incident entity (Codex's lane) |
| `discovered_by` | ref (user) | |
| `discovered_at` | timestamp | |

## Workflow

### Medication chart intake

1. Participant's prescriber (external to platform) issues a current medication chart.
2. Tenant Compliance Manager uploads the chart document.
3. Manager structures the MedicationEntry rows from the chart content — one per medication, with all fields populated.
4. For PRN entries, criteria explicitly captured.
5. For S8 entries, witness requirement set and initial count established.
6. Allergies entered from the chart (if not already in Allergy entity).
7. Chart status transitions to `active` with effective dates.
8. If this supersedes a prior chart, `supersedes` captures lineage; prior chart transitions to `superseded` (medications previously active that are now absent → their entries' status = `ceased`).

### Allergy prominence (first-screen)

- On every medication-related screen for a participant (shift open, administration record, chart view, incident capture), active allergies display at the top with severity colour-coded.
- No worker can proceed to record an administration without acknowledging the allergy list.
- An allergy-check gate: if the medication being administered matches (or contains) an active allergen, administration is **blocked** with a clear warning. Override requires explicit Team Leader authorisation (audit-logged, escalates to Compliance Manager for review).

### Worker credential gate

Before a worker can record medication administration:

- Worker holds current training credential matching the medication entry's `required_worker_competency`.
- For S8 medications, additional S8 competency required.
- For supervision-level support, lower competency OK; for full administration, higher competency required.
- Lacking credential → blocked (not a warning; a block). Duty-of-care emergency exception path (same shape as CR-GEM-07) exists for life-threatening situations.

### Pre-administration workflow (scheduled medication)

1. Worker opens participant's medication due list for the shift.
2. For each scheduled medication, worker initiates administration.
3. **Allergy check** — visible and acknowledged.
4. **Five rights verification**:
   - Right person — verified via participant name confirmation (visual + consent to proceed where possible).
   - Right medication — worker confirms label matches chart.
   - Right dose — worker confirms dose matches chart.
   - Right time — within tolerance window of scheduled time (tolerance configurable; default ±30 minutes for most meds; tighter for time-critical).
   - Right route — worker confirms route matches chart.
5. Administer (or prompt self-administration).
6. Record outcome: `administered`, `refused`, `missed`, `self_administered_observed`, `withheld_clinical_judgement`.
7. If refused: reason captured; follow-up (notify Team Leader if time-critical).
8. If any of the five rights verification fails: do not administer; route to Medication Incident; notify Team Leader.

### PRN administration workflow

1. Worker observes participant condition matching PRN criteria.
2. Worker opens the PRN medication entry.
3. Allergy check + credential gate as above.
4. **PRN authorisation detail** — worker records the specific criteria met (e.g., "pain rated 6/10 for 30 minutes unresponsive to non-pharmacological intervention").
5. If `prn_witness_required`, witness identity + verification recorded.
6. If beyond worker's scope to authorise, system prompts call to designated authoriser (e.g., team leader, on-call nurse); authorisation detail captured.
7. Five rights verification + administer.
8. Record outcome.

### S8 workflow

- Every S8 administration requires witness.
- S8 count: `s8_count_before` recorded; `s8_count_after` recorded (must equal before - 1 unit, or discrepancy triggers incident).
- Separate S8 register / drawer tracking outside administration flow (not in this brief; cross-reference needed).

### Missed-dose detection and handling

- System knows scheduled medications and their times.
- At scheduled time + tolerance window, if no administration record exists, flag as potential missed dose.
- Worker on shift notified immediately (not after shift end).
- Worker has configurable window (e.g., 30 minutes past scheduled) to record administration (late) or record missed with reason.
- Missed-dose categorisation: `participant_refused` (not a missed dose; refusal), `worker_oversight` (worker didn't give it), `medication_unavailable` (stock issue), `participant_unavailable` (not with the service at that time), `clinical_hold` (clinician instruction not to give), `other`.
- Depending on medication and reason, missed dose may route to incident (e.g., critical medication, omission with clinical consequence → reportable).

### Medication incident routing

- Triggered by: failed five-rights verification, allergy breach, wrong-medication / wrong-dose / wrong-route / wrong-person, critical missed dose, adverse reaction observed, S8 discrepancy.
- MedicationIncident created with category + severity.
- Auto-routes to the general incident pipeline (Codex's lane) with medication subtype.
- Compliance Manager confirms `reportable_to_commission` based on category + severity + clinical consequence.
- If reportable, NDIS Commission timer starts (per their Reportable Incidents Rules).
- Participant notified per their preferences within configurable window.

### Participant self-administration path

- Where `support_level = self_administers_independently`: no worker involvement recorded.
- Where `support_level = supervision_only`: worker records "observed self-administration" event; not an administration record proper; still captures time + any observations.
- Where `support_level = prompting` or `assisting` or `full_administration`: worker-driven administration flow as above; the support level affects what the worker physically does but not what the system records.

### Monthly medication incident reporting

- Mirrors CR-GEM-07 monthly reporting pattern.
- On 1st of each month, draft report for prior month covering medication incidents with status closed (or reported with Commission receipt pending).
- Director + Manager dual approval.
- Export in Commission-accepted format.
- Manual submission interim; API integration later.

## Permission model

| Role | Scope |
| --- | --- |
| ComplianceHR owner identity | Aggregate counts only (number of administrations per tenant, incident rates) — no content per Option A |
| Tenant Director | Co-approves monthly reports; receives serious-medication-incident notifications; approves override of allergy-check gate at escalated level |
| Tenant Manager (Compliance Manager) | Uploads MedicationChart; structures MedicationEntry; manages allergies; investigates incidents; co-approves monthly reports |
| Tenant Team Leader | Authorises PRN beyond worker scope; approves allergy-check gate override with audit; conducts incident reviews |
| Tenant FAO | No direct role unless medication costs are billable (service item handling in separate brief) |
| Support Worker | Records administration; records refused / missed; initiates PRN with criteria; credential gate applies |
| Participant | Views own medication chart; receives notification of incidents affecting them; records own refusal where the UI allows |
| Nominee | As participant, per nominee scope (CR-GEM-03) |

## Audit log requirements

All events logged: allergy.created, allergy.updated, allergy.resolved, medication_chart.uploaded, medication_chart.activated, medication_chart.superseded, medication_entry.created, medication_entry.ceased, medication_administration.initiated, medication_administration.five_rights_verified, medication_administration.allergy_check_passed, medication_administration.allergy_check_blocked, medication_administration.override_authorised, medication_administration.recorded, missed_dose.flagged, missed_dose.resolved, medication_incident.created, medication_incident.routed_to_incident, medication_incident.deemed_reportable, s8_count.recorded, s8_discrepancy.flagged, monthly_report.drafted, monthly_report.approved, monthly_report.submitted.

Each with actor, timestamp, channel, tenant, approver chain where dual applies.

## Positive acceptance tests

1. Manager uploads chart; structures entries; chart active; worker shift view shows due medications.
2. Worker records scheduled administration with five-rights verified; allergy check passed; status administered; recorded.
3. Participant refuses dose; worker records refused with reason; no incident unless critical medication rule triggers.
4. PRN administered after criteria met and witness recorded (where required).
5. S8 administered with witness and count reconciled before/after.
6. Allergy-check gate blocks administration of allergen; override authorisation flow proceeds correctly with audit.
7. Missed dose auto-flagged at scheduled time + tolerance; worker records late administration or missed with reason.
8. Medication incident created; routes to general incident pipeline; participant notified per preferences; monthly report draft includes it.
9. Supersede chart on new prescriber chart; prior chart superseded; ceased medications cease.
10. Monthly report drafted; Director + Manager dual-approve; export generated; submission receipt captured.

## Negative acceptance tests

1. Cross-tenant: Org B's Manager attempts to see Org A's medication chart or administration records → denied all channels.
2. ComplianceHR owner identity attempts to read any medication content → denied per Option A.
3. Worker without medication-administration credential attempts to record administration → blocked; duty-of-care exception path available.
4. Worker attempts to proceed with administration without completing five-rights verification → blocked.
5. Allergy-check gate silently bypassed → fails; override must be explicit with audit.
6. S8 count discrepancy not flagged → fails.
7. Scheduled medication passing tolerance without worker notification → fails.
8. Monthly report submitted without Director + Manager dual approval → denied.
9. Attempt to retroactively modify a MedicationAdministrationRecord after it has been submitted in a monthly report → denied; corrections via new record with reference.
10. Attempt to delete a Medication Chart with active history → denied; supersede instead.
11. Participant attempts to see another participant's medication → denied.
12. Chart upload without version increment → fails; versioning is append-only.

## Rollout notes

- Deploy with Choices NQ's current medication charts for participants currently receiving medication support (if any) uploaded and structured by Compliance Manager at go-live.
- Workers need pre-rollout training on the five-rights flow and the allergy-check gate.
- First PRN event and first S8 event each flagged for Compliance Manager live-observation during initial week.
- First month-end report cycle is the first live end-to-end test.

## Human-review flags

- NDIS compliance consultant (Packet 2) on reportable thresholds and monthly report format.
- **New specialist flagged:** Registered nurse consultant with disability-sector experience on clinical governance structure, PRN authorisation framework, witness requirements, missed-dose handling.
- **New specialist flagged:** Pharmacist on medication chart structure, PRN criteria structure, allergen matching algorithm.
- State health law specialist (QLD initial) on jurisdiction-specific medication rules, S8 handling, worker administration scope under state law.
- Privacy lawyer (Packet 1) on participant notification mechanics and sensitive-info consent flow.

## Dependencies and coordination

- **Depends on DEC-01 Option B** — revise if different.
- **Depends on Kristy confirming** that Choices NQ provides medication support and what levels.
- **Coordinates with CR-GEM-07 restrictive practice** — PRN sedatives (chemical restraint) overlap with both briefs; recording in one may trigger the other's cross-check.
- **Coordinates with Codex's incident pipeline** — medication incidents route to the general incident entity; interface contract needed.
- **Coordinates with CR-GEM-02 issue register** — recurring medication patterns can raise issues.
- **Coordinates with CR-GEM-06 regulatory updates** — medication rule changes arrive through updates.
- **Precedes a future brief on S8 register + lock-box tracking** — not in this brief; separate scope.
- **Precedes a future pharmacy-integration brief** — out of scope.

## Branch and handover protocol

Standard — branch, acceptance tests, diff to Kristy, Claude verifies, no merge without pass.

### End of change request.

---

## Next review area

With medication management specified, the clinical-adjacent pair (restrictive practice + medication) is now covered at design level for Gemini. Next: **participant goals and goal-linked shift notes** (SW-C-07 + P-Q-06 + the automation Kristy explicitly wants — "goals entered at rostering, linked to shift notes, so goal progress reports build automatically instead of a manual three-monthly report"). Multi-touch workflow across roster, shift note, participant view, and report generator. Not clinical; operationally rich. I'll have the review and CR-GEM-09 ready for the next turn.