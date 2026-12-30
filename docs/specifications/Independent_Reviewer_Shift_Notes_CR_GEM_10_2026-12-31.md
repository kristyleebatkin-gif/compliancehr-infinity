Next review and change request. Topic: **shift notes — the full workflow**. Voice capture, structured extraction, car check integration, completion tracking, offline resilience, review-before-submit. The operational backbone that carries goal evidence, restrictive practice records, medication records, and the risk/incident/change extractor Kristy explicitly wants.

---

## Independent review — Shift notes workflow

### What's on file

- **Kristy's standing wants (memory):** workers submit shift notes by speaking (voice-to-text); shift-note extractor sorts content (risks, incidents, changes) to the right department; Sherelle sees where each worker is, what they're doing, clock-in/out times, whether shift notes are done; Sherelle currently spends much of her day checking shift notes have been completed; car checks + shift notes are both captured per shift; Dec 23 decision had reminders restarted.
- **Dec 23 workflow shape — SW-C-03 shift notes:** goal-linked, voice-capture, offline-capable; Dec 4 Finding 2 compliance.
- **Dec 23 workflow shape — SW-C-04 safety and car checks:** pre-shift car check gates clock-in; defect flags vehicle for whole org.
- **Dec 4 Finding 2:** shift note save must not claim downstream outcomes before they're confirmed.
- **R1 Dec 22 tranche (Codex):** server-side roster identity binding at each state transition including shift-note recording.
- **CR-GEM-07 (RP), CR-GEM-08 (medication), CR-GEM-09 (goals):** shift note is the host for these workflows' recording surfaces.

### Independent-reviewer finding — this is the operational hub

Nearly every evidence chain in the platform routes through the shift note at some point. It is the source of truth for: what the worker did, what the participant experienced, what changed in the participant's circumstances, what risks emerged, what incidents occurred, what restrictive practices were used, what medications were administered, what progress against goals was observed, how long the shift ran for payroll and invoicing, and what WHS / car check conditions applied. A weak shift note design weakens every downstream workflow.

Kristy's request to automate Sherelle's "did everyone complete their notes" checking is high value — in a 3-staff business where Sherelle spends much of her day on this, automation that reliably surfaces only the exceptions is tangible time back.

### Design gaps

- **No ShiftNote entity defined** with the full structured + unstructured shape needed.
- **No structured extraction schema** — Kristy wants risks, incidents, changes sorted to the right department; this means structured capture at note time, not AI post-hoc.
- **No voice-capture handling** — consent, participant audio presence, in-home privacy, ambient conditions, accuracy fallback.
- **No completion-criteria definition** — what makes a shift note "done"?
- **No review workflow** for Compliance Manager to clear the queue efficiently.
- **No car check entity or pre-shift gate**.
- **No in-shift risk / incident trigger detection** that surfaces for human categorisation.
- **No cross-reference model to the downstream workflows** that consume shift notes.
- **No offline draft recovery** detail (Finding 3 pattern applies here).
- **No save-honesty detail** (Finding 2 pattern applies here).
- **No participant visibility design** — a participant may want to read their own shift notes.

### Design decisions needed from Kristy

1. **Voice-capture scope.** Worker-speech-only (worker narrates), or ambient capture (worker's device records everything in the home)? *Recommendation: worker-speech-only with explicit record button; never ambient capture; participant must know when recording is active; participant audio incidentally captured is treated as sensitive and retention limited.*
2. **Extraction mechanism.** Structured capture (worker categorises at note time via checkboxes/fields) or post-hoc sorting (free-text analysed to classify)? *Recommendation: structured capture primary; post-hoc extraction as a safety net surfacing anything the worker didn't categorise for Compliance Manager review.*
3. **Participant visibility.** Can a participant see their own shift notes? *Recommendation: yes by default (participant-centred); with a per-note sensitivity flag the worker can raise for review before participant sees (e.g., first-time disclosure of concerning information); Compliance Manager clears sensitivity flags within 24 hours.*
4. **Completion criteria.** What marks a note "done"? *Recommendation: all mandatory structured fields completed + at least one narrative paragraph + no pending restrictive-practice recording + no pending medication administration + goal-evidence snapshots recorded for all shift-targeted goals.*
5. **Review workflow.** Does Compliance Manager review every note, or sample, or exception-only? *Recommendation: exception-only — notes with extraction findings, flagged content, missed completion criteria, or participant feedback surface for review; the rest are periodically audit-sampled (e.g., 10% random monthly) for quality assurance.*
6. **Car check cadence.** Every shift that uses a vehicle, or daily first-shift, or once per driver per day? *Recommendation: first vehicle-using shift of each day per driver per vehicle; subsequent shifts in the same vehicle same day don't repeat; a vehicle change triggers a new check.*
7. **Defect-flagged-vehicle policy.** "Flagged for whole org" — hard block on further use, or soft advisory? *Recommendation: hard block until Compliance Manager acknowledges, assesses, and either clears or places vehicle out of service.*
8. **Historical note editing.** Can a worker edit a submitted shift note after submission? *Recommendation: no; corrections via addendum that references the original; original remains as submitted for audit integrity.*

### Independent verdict

**approve-for-source-review on design intent**; CR-GEM-10 below. Specialist sign-off: WHS consultant on car check design; privacy lawyer (Packet 1) on voice-capture consent and participant audio handling; NDIS compliance consultant (Packet 2) on completion criteria matching NDIS Practice Standards evidence expectations.

---

## Change Request for Gemini — CR-GEM-10 — Shift notes workflow

Kristy, copy from here for Gemini. Tenth change request. Standing constraints apply.

---

# Change Request for Gemini — CR-GEM-10

**From:** Kristy Dalton (owner), via Claude (independent reviewer)
**For:** Gemini
**Date:** 31 Dec 2026
**Priority:** P1 (operational backbone; downstream evidence chains depend on this; current manual process consumes significant Sherelle time)

## Context

Tenth change request. Codex continues to own past/in-flight. You own new work. Standing constraints apply.

Pre-reads: Independent Review Summary for Codex; CR-GEM-01 through CR-GEM-09; Director/Manager tier; the shift notes review above.

## Scope boundary

**In scope:** ShiftNote entity with structured + narrative fields; voice capture of narrative with consent + privacy handling; structured extraction to risks / incidents / changes / goals / medications / RP; completion-criteria enforcement; exception-only review queue for Compliance Manager; car check entity with pre-shift gate and defect-flag handling; participant visibility with sensitivity flag; offline capture with draft recovery (Finding 3 pattern); save-honesty on downstream claims (Finding 2 pattern); submission immutability with addendum path.

**Out of scope for this brief:**
- Voice provider selection (local speech-to-text vs cloud; one for a later technical brief — assume provider abstraction for now).
- Participant audio handling if ambient capture is chosen (explicit non-scope — worker-speech-only recommended; ambient capture excluded).
- AI-driven sentiment or clinical interpretation of note content (non-scope; extraction is pattern-match, not interpretation).
- Shift note templates (shift notes are per-shift; templates in CR-GEM-03 are a different concept).
- Payroll / invoicing use of shift evidence (downstream brief).

## Entity design

### ShiftNote

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `shift_id` | ref (Codex's shift entity) | |
| `participant_id` | ref | |
| `worker_id` | ref | identity bound server-side per R1 tranche |
| `arrival_at` | timestamp | from clock-in |
| `departure_at` | timestamp | from clock-out |
| `location` | string | from shift context; may be participant home, community, facility |
| `structured_activities` | multi-select | checkboxes of standard activity categories (personal care, meal prep, community access, transport, etc.) |
| `narrative_summary` | text | worker's own words; voice-captured or typed |
| `participant_mood_wellbeing` | enum | `well`, `unsettled`, `better_than_usual`, `worse_than_usual`, `no_change_observed` |
| `participant_mood_notes` | text | why, observations |
| `change_from_baseline_flag` | boolean | worker flags a noteworthy change in the participant's condition, routine, needs |
| `change_details` | text | if flagged, what changed |
| `risk_observed_flag` | boolean | worker observed a new or escalating risk |
| `risk_details` | text | if flagged, what risk |
| `incident_occurred_flag` | boolean | something occurred that is or may be incident-reportable |
| `incident_details` | text | if flagged, what occurred |
| `restrictive_practice_used_flag` | boolean | links to CR-GEM-07 recording |
| `medication_administered_flag` | boolean | links to CR-GEM-08 records |
| `goal_snapshots` | refs (GoalProgressSnapshot from CR-GEM-09) | |
| `vehicle_used` | ref (Vehicle), nullable | |
| `car_check_id` | ref (CarCheck), nullable | required if `vehicle_used` not null |
| `handover_id` | ref (per Codex's handover work), nullable | if shift ended with handover |
| `voice_recording_used` | boolean | audit flag |
| `voice_transcription_detail` | json, nullable | provider, confidence, raw-text-before-worker-review |
| `worker_reviewed_transcription` | boolean | worker confirmed transcription before submit |
| `completion_status` | enum | `draft`, `submitted`, `under_review`, `cleared`, `addendum_added` |
| `completion_flags` | json | which completion criteria failed |
| `sensitivity_flag` | boolean | worker flagged as sensitive — withhold from participant view until Compliance Manager clears |
| `sensitivity_flag_reason` | text, nullable | |
| `sensitivity_cleared_by` | ref (user), nullable | |
| `sensitivity_cleared_at` | timestamp, nullable | |
| `submitted_at` | timestamp | |
| `submission_idempotency_key` | string | prevent double-submit duplicates |
| `audit_log` | append-only | |

### ShiftNoteAddendum

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `parent_note_id` | ref (ShiftNote) | |
| `added_by` | ref (user) | worker or Team Leader |
| `added_at` | timestamp | |
| `reason` | enum | `correction`, `additional_information`, `clarification`, `late_observation` |
| `content` | text | the addendum; may include voice capture |
| `audit_log` | append-only | |

### CarCheck

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `vehicle_id` | ref (Vehicle) | |
| `worker_id` | ref | the driver performing the check |
| `checked_at` | timestamp | |
| `odometer_reading` | integer | |
| `fuel_level` | enum | `full`, `three_quarters`, `half`, `quarter`, `low`, `empty_warning` |
| `tyre_condition` | enum | `good`, `uneven_wear`, `low_pressure`, `damaged` |
| `lights_operational` | boolean | |
| `brakes_feel_normal` | boolean | |
| `first_aid_kit_present` | boolean | |
| `fire_extinguisher_check_date` | date, nullable | |
| `exterior_damage_observed` | boolean | |
| `exterior_damage_details` | text, nullable | |
| `interior_condition` | enum | `clean`, `needs_cleaning`, `biohazard_concern` |
| `defects_noted` | text | summary field for anything concerning |
| `defect_severity` | enum | `none`, `advisory`, `defer_use`, `out_of_service` |
| `photos` | refs (images), optional | |
| `status` | enum | `completed_vehicle_cleared`, `completed_vehicle_flagged`, `vehicle_out_of_service` |
| `cleared_by` | ref (user), nullable | Compliance Manager clears flagged vehicles back into service |
| `cleared_at` | timestamp, nullable | |
| `audit_log` | append-only | |

### Vehicle (if not already in app)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `rego` | string | |
| `make_model_year` | string | |
| `status` | enum | `in_service`, `flagged_pending_review`, `out_of_service`, `retired` |
| `current_flag_car_check_id` | ref (CarCheck), nullable | which flag put it in current state |
| `scheduled_service_due` | date, nullable | |

## Workflow

### Pre-shift: car check gate

1. Worker signs in for a shift that uses a vehicle.
2. If no completed car check for this vehicle by this driver today (per decision 6 — first vehicle-using shift of the day for this driver-vehicle pair), worker is prompted to complete a car check.
3. Clock-in blocked until car check is completed OR worker explicitly declares "walking only / no vehicle use this shift" (if the shift type allows).
4. If car check completes with `defect_severity` ≥ `defer_use`, vehicle status transitions to `flagged_pending_review`; worker is blocked from using that vehicle; any other worker attempting to use that vehicle is blocked until Compliance Manager clears.
5. If `out_of_service`, hard block + unmissable alert to Compliance Manager.

### During shift: ongoing capture

- Worker may begin draft shift note at any time during the shift.
- Voice recording activated by explicit worker tap (never ambient). Visual indicator shows recording active. Participant is explicitly told at start of shift when voice capture may be used.
- Voice-captured segments transcribed; worker reviews transcription before submission (hard requirement: `worker_reviewed_transcription` must be true to submit).
- Participant audio incidentally captured (bystander voice): the recording is used for transcription only; raw audio is not retained beyond transcription + worker review; transcription of non-worker-speech is flagged for worker to redact or confirm appropriate.
- Draft autosaves. Loss of connectivity → draft stored locally per Finding 3 pattern with explicit "queued, not yet submitted" UI.

### Structured capture

- Worker fills structured fields as they go: activities checkboxes, participant mood enum, flags for change / risk / incident / RP / medication.
- Each flag that is true requires its detail field populated before submit.
- Each flag drives downstream routing on submit:
  - `restrictive_practice_used_flag` → triggers CR-GEM-07 recording flow.
  - `medication_administered_flag` → links to CR-GEM-08 records already made.
  - `goal_snapshots` → CR-GEM-09 snapshot flow for each targeted goal.
  - `incident_occurred_flag` → routes to Codex's incident pipeline.
  - `risk_observed_flag` → routes to risk register (separate entity; cross-reference).
  - `change_from_baseline_flag` → surfaces on Compliance Manager dashboard for care plan review consideration.

### Completion criteria check

Before submission the system evaluates:
- All structured fields with mandatory-true flags have detail.
- Narrative summary has at least minimum length (e.g., one meaningful paragraph).
- Voice-captured transcription reviewed where used.
- Restrictive practice recording completed if flagged.
- Medication administrations recorded if flagged.
- Goal snapshots recorded for all shift-targeted goals (or marked "not able to action this shift" with reason).
- Car check referenced if vehicle used.
- Handover record referenced if shift ends with handover.

If any fails: submission blocked with named missing criteria. Worker cannot force submit incomplete.

### Save-honesty (Finding 2 compliance)

- On successful submit, UI confirms only: "shift note submitted."
- Downstream effects (goal records updating, incident pipeline receiving, risk register adding entry, email notifications) each show as pending indicators next to the submitted note.
- Each indicator transitions per its own confirmation event. Failure of any downstream effect is visible as "failed — retry" — the submitted note itself remains durable.

### Idempotency

- Each submit attempt carries `submission_idempotency_key`.
- Repeated submit with same key — single record created.
- Offline-queued submit uploaded on reconnect — single record, correct timing captured (local-submitted-at + server-received-at both logged per Finding 3).

### Compliance Manager review queue (exception-only)

Sherelle's queue surfaces (not every note):
- Notes with any flag true (change, risk, incident, RP, medication).
- Notes with sensitivity flag raised by worker (needs clearing before participant sees).
- Notes with completion flags that passed submission but Compliance Manager configured for mandatory review (e.g., any shift with incident).
- Notes where extraction post-hoc analysis found keywords or patterns the worker didn't flag (safety net).
- Random audit sample (configurable %, default 10%, drawn monthly).
- Notes with participant feedback attached.

Queue is organised: urgency (incidents first, then RP, then mandated reviews, then audit samples). Clearing a note is a quick action; review notes attached for audit.

### Post-hoc extraction (safety net)

Simple keyword and pattern detection on narrative text — surfacing possible risks, incidents, changes the worker didn't flag. Example triggers: injury-related keywords; behavioural-escalation keywords; missed-support keywords. 

**Explicitly not AI interpretation:** this is pattern detection. If the narrative mentions "fall" or "bruise" and the worker didn't flag incident, the post-hoc extractor surfaces the note for Compliance Manager review, who makes the judgement. The extractor never auto-creates incidents; it only queues for human review.

### Participant visibility

- Default: participant can see their own shift notes.
- Sensitivity flag raised by worker → withheld from participant view pending Compliance Manager clear (within 24-hour window default).
- Participant can comment on a shift note; comment attaches and surfaces to Compliance Manager + worker.

### Addendum path

- No edit of submitted notes (immutable per decision 8).
- Addendum entity carries correction / clarification / additional information.
- Parent note displays with addendum visible chronologically.
- Both retained for audit.

## Permission model

| Role | Scope |
| --- | --- |
| ComplianceHR owner identity | Aggregate counts (how many shift notes per tenant per period, completion rates) — no content per Option A |
| Tenant Director | Oversight visibility; approves vehicle out-of-service > N days |
| Tenant Manager (Compliance Manager — Sherelle) | Review queue; clear sensitivity flags; approve addendums where policy requires; manage vehicle flagged state |
| Tenant Team Leader (Jamie) | Review queue for shifts in their area; can add addendum to clarify team context |
| Support Worker | Create / edit draft / submit own shift notes; view own submitted notes; view participants-they-work-with context |
| Participant | View own shift notes (where sensitivity cleared); comment |
| Nominee | Per nominee scope |

## Audit log requirements

All events logged: car_check.completed, car_check.flagged, vehicle.status_transitioned, vehicle.cleared, shift_note.draft_created, shift_note.voice_recording_started, shift_note.voice_transcription_captured, shift_note.worker_reviewed_transcription, shift_note.completion_check_failed, shift_note.submitted, shift_note.downstream_routing_triggered, shift_note.downstream_effect_failed, shift_note.sensitivity_flagged, shift_note.sensitivity_cleared, shift_note.participant_viewed, shift_note.participant_commented, addendum.created, review_queue.cleared.

Each with actor, timestamp, channel, tenant, participant, shift.

## Positive acceptance tests

1. Worker clocks in for vehicle shift; car check required; completes check as cleared; vehicle status unchanged; clock-in proceeds.
2. Worker completes car check with defect at `defer_use`; vehicle flagged; worker blocked; Compliance Manager alerted; clears vehicle or places out-of-service.
3. Worker voice-captures shift note narrative; transcription offered; worker reviews and edits; submits — all completion criteria satisfied.
4. Worker flags `incident_occurred_flag`; detail required; on submit, routes to Codex's incident pipeline; participant notified per their preferences.
5. Worker flags `restrictive_practice_used_flag`; CR-GEM-07 recording flow triggers; cross-check against BSP runs; records appropriately.
6. Shift note with no flags and passing completion submits silently; does not appear in Sherelle's exception queue; random audit sample may pick it up later.
7. Post-hoc extractor finds "fell" in narrative where worker didn't flag incident; surfaces to review queue; Compliance Manager makes judgement call.
8. Participant views own shift note; adds comment; worker + Compliance Manager notified.
9. Worker submits offline; queued with explicit UI state; reconnects; single record created with both local and server timestamps.
10. Worker needs to correct submitted note; adds addendum; both visible chronologically; no edit to original.

## Negative acceptance tests

1. Cross-tenant: Org B's user attempts to see Org A's shift note or car check → denied.
2. ComplianceHR owner identity attempts to read any shift note or car check content → denied per Option A.
3. Worker attempts to submit shift note with incident flag but no detail → blocked.
4. Worker attempts to submit shift note with voice transcription not reviewed → blocked.
5. Worker attempts to use vehicle with `flagged_pending_review` status → blocked.
6. Compliance Manager clears vehicle without inspection action → denied; clearance requires decision capture.
7. Worker attempts to edit a submitted shift note → denied; addendum path only.
8. Shift note save UI claims downstream outcomes (goal updated, incident routed) before those downstream effects confirm → fails Finding 2.
9. Double-submit with same idempotency key → one record only.
10. Device restart mid-offline-draft → draft recovered on reconnect per Finding 3; no silent loss.
11. Voice capture ambient-on-by-default → fails; explicit tap required.
12. Participant attempts to view a note with active sensitivity flag → denied with "pending review" message; no content leak.
13. Attempt to delete an addendum → denied; addendums retained.

## Rollout notes

- Deploy with Choices NQ's 3 staff; pre-rollout training on voice capture etiquette (announce to participant, visible indicator), structured flag use, and the exception-queue workflow.
- First week: Compliance Manager monitors extraction post-hoc against worker flagging rate; adjusts keyword patterns if false-positive rate too high.
- Historical shift notes (pre-platform) not migrated into this entity; stored in document system if retained.

## Human-review flags

- Privacy lawyer (Packet 1) on voice capture consent, participant audio handling, sensitivity flag mechanics, participant visibility defaults.
- WHS consultant on car check design, defect severity enums, vehicle out-of-service handling.
- NDIS compliance consultant (Packet 2) on completion criteria matching Practice Standards evidence expectations; shift note as auditor-visible evidence.
- Employment lawyer on worker voice capture (worker's own voice is their data too) and the addendum path (no retro-edit) in the context of Fair Work.

## Dependencies and coordination

- **Depends on Codex's shift entity + roster identity (R1 tranche)** — shift note binds to shift; worker identity server-authoritative.
- **Coordinates with Codex's incident pipeline (F-03 / handover work)** — incident flag routes there.
- **Coordinates with CR-GEM-07 (RP)** — RP flag triggers that flow.
- **Coordinates with CR-GEM-08 (medication)** — medication flag links to records.
- **Coordinates with CR-GEM-09 (goals)** — goal snapshots are part of shift note submission.
- **Coordinates with Dec 4 Findings F-02 (save-honesty) and F-03 (offline/handover)** — this brief implements both patterns in the shift-note context.
- **Precedes a future brief** on risk register entity (separate scope; cross-reference only).
- **Precedes a future brief** on vehicle maintenance tracking beyond daily checks.

## Branch and handover protocol

Standard — branch, acceptance tests, diff to Kristy, Claude verifies, no merge without pass.

### End of change request.

---

## Next review area

With shift notes specified, the daily operational flow (car check → shift → shift note with goal / RP / medication records → downstream routing) is covered end-to-end at design level for Gemini. Next: **incidents, complaints and risks as separate but related registers** — overlapping with Codex's F-03 incident work but focused on the risk register and the register-as-system view across all three. Kristy has mentioned issue register (CR-GEM-02 done), complaints (CR-GEM-04 done), medication incidents (CR-GEM-08 done), restrictive practice incidents (CR-GEM-07 done) — this brief ties the connective tissue. I'll have it ready for the next turn.