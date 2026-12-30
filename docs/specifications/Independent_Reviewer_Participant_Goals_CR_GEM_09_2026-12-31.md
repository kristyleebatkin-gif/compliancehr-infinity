Next review and change request. Topic: **participant goals and goal-linked shift notes** (SW-C-07 + P-Q-06 + Kristy's standing automation — goals entered at rostering, linked to shift notes, auto-generated 3-monthly progress reports). Non-clinical. Multi-touch across roster, shift note, participant view, report generator.

---

## Independent review — Participant goals and goal-linked shift notes

### What's on file

- **Kristy's standing want (memory):** *"wants rostering as smart as ShiftCare (clash alerts, booked staff not selectable, highly customisable); wants participant goals entered at rostering, linked to shift notes, so goal progress reports build automatically instead of a manual three-monthly report."*
- **Dec 23 workflow shape — SW-C-07 Goals:** worker records progress against named goal; goal record updates after confirmation only (per Dec 4 Finding 2).
- **Dec 23 workflow shape — P-Q-06 Goals:** participant sees own goals; can add or revise a goal; revisions versioned.
- **Dec 23 workflow shape — SW-C-01:** worker sees goals targeted this shift on shift open.
- **Dec 23 workflow shape — P-R-01:** 3-monthly participant file reviews; exception-only surfacing of overdue.
- **Dec 4 Finding 2:** shift note save must not claim goal progress updated before the goal record actually reflects it.

### Regulatory framing

- **NDIS Practice Standards — Provision of Supports module:** participant-centred supports linked to participant goals; progress against goals documented and reviewed.
- **NDIS Plan Review process:** participants' NDIS plans are reviewed periodically; evidence of goal progress informs the next plan.
- **NDIS Participant Service Charter:** participants have the right to pursue their goals and have their choices respected; progress reporting serves accountability.

### Independent-reviewer finding — this is the automation that pays for itself

Kristy's manual 3-monthly goal progress report is a significant time investment for Sherelle. Automating the draft generation from accumulated shift-note evidence is high-value AND low-regulatory-risk (nobody is harmed by the draft being automated; the humans finalise it). It is also the piece that makes the worker's shift-note capture meaningful beyond "we were there."

The workflow spine: participant goal → roster assignment targets the goal → worker sees targeted goal at shift open → worker records structured evidence against the goal in shift note → evidence accumulates on the goal record → 3-monthly report drafted from accumulated evidence → human finalises with participant input.

### Design gaps in current state

- **No ParticipantGoal entity** defined with the fields needed (category, SMART structure, status, priority, target date, review date, lineage).
- **No shift-level goal targeting** at the roster assignment layer — current shift entity does not carry "which goals is this shift for."
- **No structured goal-evidence capture** in shift notes — free-text alone makes auto-draft generation shallow.
- **No GoalProgressSnapshot entity** that would capture a point-in-time observation against a goal from a shift note.
- **No report-draft generator** that takes snapshots across a period and composes a draft.
- **No participant goal self-authoring** flow — P-Q-06 says participant can add/revise but mechanics not designed.
- **No participant consultation step** in the report finalisation — reports are finalised with the participant, not just about them.
- **No linkage to 3-monthly file review cadence** from P-R-01.

### Design decisions needed from Kristy

1. **Goal source.** Goals originate in the participant's NDIS plan and/or are added in-platform by the participant / nominee / Compliance Manager with participant agreement. *Recommendation: both; explicit origin field.*
2. **Goal structure requirements.** Strict SMART or looser? *Recommendation: SMART-lite — require goal statement + measurable indicator (even if qualitative) + review date; everything else optional.*
3. **Who can create a goal.** Participant, nominee (per scope), Compliance Manager. *Recommendation: all three with provenance tracked; participant can always see and comment on their own goals regardless of who created.*
4. **Report finalisation authority.** Draft is auto-generated; who finalises? *Recommendation: Compliance Manager drafts into final with participant input; Director co-approves for report-to-NDIS-plan purposes.*
5. **Report distribution.** Who gets the final report? *Recommendation: participant always; nominee per scope; NDIS Commission on request; LAC/Support Coordinator per participant consent; stored in participant file.*
6. **Goal retirement vs completion vs abandonment.** When a goal is reached, how is it marked? What about abandoned goals? *Recommendation: lifecycle states (active, achieved, deferred, abandoned, superseded); each terminal state captured with reason.*
7. **Historical goals.** Participants onboarding with pre-existing goals from prior providers or self-managed periods. *Recommendation: back-loaded with "pre-platform" source tag; still queryable in reports.*
8. **Multi-worker shifts and goal attribution.** Who gets credited for progress when two workers are on a shift? *Recommendation: both workers can contribute evidence; attribution is informational not evaluative.*

### Independent verdict

**approve-for-source-review on design intent**; CR-GEM-09 below specifies implementation. Specialist sign-off: NDIS compliance consultant (Packet 2) on report format acceptability; participant advocacy perspective (new voice to flag — participant-authored or lived-experience consultant) on how goal authorship and reports respect participant voice. Report finalisation is work with the participant, not about them, and the design must reflect that.

---

## Change Request for Gemini — CR-GEM-09 — Participant goals and goal-linked shift notes

Kristy, copy from here for Gemini. Ninth change request. Standing constraints apply.

---

# Change Request for Gemini — CR-GEM-09

**From:** Kristy Dalton (owner), via Claude (independent reviewer)
**For:** Gemini
**Date:** 31 Dec 2026
**Priority:** P2 (high operational value — automates significant manual work; moderate safety sensitivity — participant voice in reports is non-negotiable)

## Context

Ninth change request. Codex continues to own past/in-flight. You own new work. Standing constraints apply.

Pre-reads: Independent Review Summary for Codex; CR-GEM-01 through CR-GEM-08; Director/Manager tier; the goals review above.

## Scope boundary

**In scope:** ParticipantGoal entity; goal creation by participant / nominee / Compliance Manager with provenance; goal targeting at roster assignment; worker-facing goal surface at shift open and in shift-note recording; structured goal-evidence capture (GoalProgressSnapshot); accumulation on goal record with Dec 4 Finding 2 compliance; 3-monthly report draft generator; participant consultation step in finalisation; Director + Manager co-approval of finalised reports; distribution to configured recipients.

**Out of scope for this brief:**
- NDIS plan integration (importing goals from a participant's plan) — reference only; integration a later brief (depends on PACE integration).
- Clinical goals (e.g., behaviour goals in a BSP) — overlap with CR-GEM-07; this brief covers general supports goals.
- Automated goal "grading" or AI interpretation of progress — explicit non-scope; auto-draft composes evidence, humans interpret.
- Goal-based invoicing — out of scope; invoicing is a separate brief.

## Entity design

### ParticipantGoal

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `participant_id` | ref | |
| `statement` | text | the goal in participant's own words where possible |
| `category` | enum | `independence`, `community`, `health_wellbeing`, `employment_education`, `relationships`, `communication`, `daily_living`, `recreation`, `other` |
| `measurable_indicator` | text | how progress will be seen (may be qualitative) |
| `priority` | enum | `high`, `medium`, `low` |
| `start_date` | date | |
| `target_date` | date, nullable | when hoped to be achieved |
| `review_date` | date | when the goal will be reviewed; defaults to 90 days from start |
| `origin` | enum | `ndis_plan`, `participant_added`, `nominee_added`, `manager_added_with_participant_agreement`, `pre_platform_historical` |
| `authored_by` | ref (user), nullable | if in-platform |
| `source_document` | ref (document), nullable | if from NDIS plan or prior provider |
| `status` | enum | `draft`, `active`, `achieved`, `deferred`, `abandoned`, `superseded` |
| `supersedes` | ref (ParticipantGoal), nullable | lineage for revisions |
| `terminal_reason` | text, nullable | why achieved / deferred / abandoned |
| `participant_consent_to_share` | multi-select | who the participant has agreed to share goal + progress with: `support_workers`, `team_leader`, `nominee`, `support_coordinator`, `ndis_commission_on_request` |
| `audit_log` | append-only | |

### RosterAssignmentGoalTargeting

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `shift_id` | ref | links to Codex's roster/shift entity |
| `goal_ids` | refs (ParticipantGoal) | multi; which goals this shift will target |
| `targeted_by` | ref (user) | who set targeting (Compliance Manager, Team Leader, or participant through their own interface) |
| `targeted_at` | timestamp | |
| `change_log` | append-only | changes to the targeting before the shift |

### GoalProgressSnapshot

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `goal_id` | ref (ParticipantGoal) | |
| `shift_id` | ref | the shift this snapshot came from |
| `shift_note_id` | ref | the shift note that recorded this snapshot |
| `worker_id` | ref | |
| `recorded_at` | timestamp | |
| `activities` | text | what activities related to the goal |
| `progress_observation` | text | qualitative observation |
| `progress_measure_value` | string, nullable | quantitative where goal is measurable; participant's own measure where meaningful |
| `barriers` | text | what got in the way |
| `participant_experience` | text | how it felt for the participant; their words if captured |
| `confidence` | enum | `clear_progress`, `maintaining`, `some_setback`, `unclear`, `participant_declined_activity` |
| `participant_present_and_engaged` | boolean | |
| `audit_log` | append-only | |

### GoalProgressReport

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `tenant_id` | ref | |
| `participant_id` | ref | |
| `reporting_period_start` | date | |
| `reporting_period_end` | date | typically 3 months |
| `generated_at` | timestamp | auto-draft generation time |
| `status` | enum | `draft`, `in_participant_consultation`, `revised`, `finalised`, `distributed`, `superseded` |
| `goal_sections` | refs (GoalReportSection) | one per goal with evidence in the period |
| `drafted_by_system` | boolean | indicates auto-draft, not human-authored |
| `consulted_with_participant_at` | timestamp, nullable | |
| `participant_input_captured` | text, nullable | participant's own voice in the report |
| `nominee_consulted` | boolean, nullable | where nominee access exists |
| `finalised_by` | ref (user), nullable | Compliance Manager |
| `co_approved_by` | ref (user), nullable | Director |
| `finalised_at` | timestamp, nullable | |
| `distributed_to` | multi-select | per participant consent: `participant`, `nominee`, `support_coordinator`, `ndis_commission_on_request` |
| `distribution_log` | refs | per recipient per date |
| `audit_log` | append-only | |

### GoalReportSection (one per goal per report)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | identifier | |
| `report_id` | ref (GoalProgressReport) | |
| `goal_id` | ref (ParticipantGoal) | |
| `goal_statement_at_time` | text | preserved in case goal revises later |
| `snapshots_included` | refs (GoalProgressSnapshot) | all snapshots in the period |
| `draft_summary` | text | auto-composed from snapshots |
| `human_revision` | text, nullable | Compliance Manager's revised narrative |
| `participant_voice_quote` | text, nullable | participant's own words captured in consultation |
| `confidence_assessment` | enum | aggregated from snapshot confidences + human judgement |
| `next_period_focus` | text, nullable | what to work on next |

## Workflow

### Goal creation

**Participant adds their own goal** (P-Q-06):
1. Participant opens their goals view; clicks "add a goal."
2. Guided form: statement (free text, their words), category, measurable indicator (help text: "how will we know you're getting closer?"), target date, priority.
3. Consent choices for who sees: default = support workers + team leader + Compliance Manager; participant can narrow.
4. Status: `draft`.
5. Compliance Manager notified of new participant-authored goal; can action: acknowledge (moves to `active`), suggest revision to participant (with notes), or discuss with participant.

**Nominee adds a goal** (P-P-05 nominee access permitting):
- Same flow; `origin = nominee_added`; participant notified; participant has 14 days to accept, revise, or decline; default on inaction = decline (goal stays draft).

**Compliance Manager adds a goal with participant agreement:**
- Participant consultation first; goal added with `origin = manager_added_with_participant_agreement`; participant consent to the content captured at creation.

**Importing from NDIS plan:**
- Where participant provides their plan: Compliance Manager transcribes goals with `origin = ndis_plan`; participant confirms accurate transcription.

### Goal targeting at rostering

1. When a Compliance Manager or Team Leader creates or edits a shift for a participant, the rostering UI surfaces that participant's active goals.
2. Target one or more goals for the shift: "this shift will work on goals X, Y."
3. For routine shifts (daily support), a persistent targeting may apply (e.g., "always targeting these two goals" at a schedule level).
4. Participant can see upcoming shifts with targeted goals and can request change (through their contact-management flow P-R-03).
5. Targeting is a plan, not a commitment — the worker may find on the day that other needs take precedence; that's recorded in the snapshot (`participant_declined_activity` is one valid confidence value).

### Worker at shift open (SW-C-01 integration)

- Worker sees: targeted goals for this shift, each with its statement, measurable indicator, and last few snapshots for context.
- Worker understands what they're working toward without having to dig.

### Worker records shift note with goal evidence (SW-C-07 + Dec 4 Finding 2)

1. Worker completes the shift's general shift note content.
2. For each targeted goal, worker completes a GoalProgressSnapshot:
   - Activities done related to the goal.
   - Progress observation.
   - Measurable value if applicable.
   - Barriers.
   - Participant experience (worker records participant's words where possible).
   - Confidence enum.
   - Participant present and engaged.
3. Worker saves shift note.
4. **Dec 4 Finding 2 compliance:** save UI confirms only "shift note saved"; goal updates shown as pending; goal record updates when the snapshot persists; failure surfaces as per Finding 2 pattern.

### Participant visibility of goals and progress

- Participant can see their goals, each with accumulated snapshots (filterable by period).
- Participant can comment on a snapshot ("I felt the barrier was more about my mood than what the worker says").
- Participant can see upcoming shifts and what goals they target.
- Participant can request goal revision at any time; system creates a new version (supersedes).

### 3-monthly report auto-draft

1. Linked to P-R-01 (3-monthly file review cadence).
2. 7 days before the 3-month review-due date, the system drafts a GoalProgressReport covering the prior 3 months.
3. For each goal with snapshots in the period, a GoalReportSection is drafted: narrative composed from snapshots, pulling activity descriptions, observations, measurable values, barriers, and participant experience quotes.
4. Draft composition rules (not AI interpretation — mechanical composition):
   - Narrative structure: what we worked on, what happened, where progress was clearest, where it wasn't, what participant said.
   - Direct quotes from snapshots marked as quotes.
   - No inferred clinical interpretation.
   - Confidence assessment aggregated from snapshot confidences.
5. Status: `draft`. Compliance Manager notified.

### Participant consultation step (non-negotiable)

1. Compliance Manager schedules consultation with participant (and nominee if scoped) to review the draft.
2. Status: `in_participant_consultation`.
3. Consultation captures participant's own voice — their account of the period, their view of each goal's progress, any goals they want to revise or retire, new goals for the next period.
4. `participant_input_captured` populated with participant's words.
5. `participant_voice_quote` added to relevant GoalReportSections.
6. Compliance Manager revises `human_revision` where needed to reflect participant input accurately.
7. Status: `revised`.

### Finalisation and distribution

1. Compliance Manager finalises the revised report.
2. Director co-approves (reports informing NDIS plan reviews are board-level governance per the Director/Manager tier).
3. Status: `finalised`.
4. Report distributed per `distributed_to` list respecting participant consent: participant always; nominee per scope; support coordinator if participant consented; stored in participant file; retained 7 years.
5. Status: `distributed`.
6. Audit log records every distribution with recipient and timestamp.

### Goal lifecycle events

- Participant achieves goal → status `achieved`; terminal reason captured; next-steps goal often created.
- Goal deferred (circumstances changed) → `deferred` with reason.
- Goal abandoned (no longer wanted) → `abandoned` with reason (participant's words).
- Goal revised substantially → new version created (supersedes); prior version terminal.
- All terminal states retain full history for audit and future reference.

## Permission model

| Role | Scope |
| --- | --- |
| ComplianceHR owner identity | Aggregate counts only — how many goals, how many reports generated per tenant (Option A) |
| Tenant Director | Co-approves finalised reports; receives notification of report-ready events |
| Tenant Manager | Creates goals with participant agreement; targets goals to shifts; finalises reports; conducts participant consultation |
| Tenant Team Leader | Can also target goals to shifts; views participant progress |
| Support Worker | Views targeted goals at shift open; records snapshots in shift notes for participants they work with; cannot view participants they don't work with |
| Participant | Full access to own goals, snapshots, reports; adds/revises own goals; comments on snapshots; participates in consultation |
| Nominee | Per nominee scope (CR-GEM-03 and the nominee access model); default = view only; can add goals if participant grants; participant always has final say |

## Audit log requirements

All events logged: goal.created, goal.acknowledged, goal.revised, goal.superseded, goal.achieved, goal.deferred, goal.abandoned, goal.consent_updated, roster_targeting.created, roster_targeting.updated, snapshot.recorded, snapshot.commented_by_participant, report.drafted, report.consultation_scheduled, report.participant_input_captured, report.revised, report.finalised, report.co_approved, report.distributed.

Each with actor, timestamp, channel, tenant, participant, approver chain where applicable.

## Positive acceptance tests

1. Participant adds a goal; status draft; Compliance Manager notified; Manager acknowledges → active.
2. Compliance Manager targets a goal to a specific shift; worker sees it at shift open.
3. Worker records shift note with GoalProgressSnapshot against targeted goal; save confirms shift note saved; snapshot persists; goal record updates (Finding 2 compliant).
4. Participant comments on a snapshot; comment attaches to snapshot; worker's team leader notified of substantive participant feedback.
5. 7 days before 3-month review-due, system drafts GoalProgressReport; Compliance Manager notified.
6. Compliance Manager schedules participant consultation; participant input captured; narrative revised.
7. Director co-approves finalised report; distributed per participant consent list; audit log complete.
8. Goal achieved → terminal state; participant creates follow-on goal.
9. Participant revises goal statement → new version supersedes; snapshots on prior version retained but queryable separately.

## Negative acceptance tests

1. Cross-tenant: Org B's user attempts to see Org A's participant goals or reports → denied on all channels.
2. ComplianceHR owner identity attempts to read any goal content, snapshot content, or report content → denied per Option A.
3. Worker attempts to record snapshot for a participant they don't work with → denied.
4. Shift note save claims "goal progress updated" before goal record reflects the snapshot → fails (Dec 4 Finding 2 compliance).
5. Report finalised without participant consultation step → denied; consultation is mandatory in the lifecycle.
6. Report finalised without Director co-approval → denied.
7. Report distributed to a recipient not in the participant's consent list → denied.
8. Participant comment on snapshot silently dismissed → fails; comment must attach to snapshot and be visible.
9. Attempt to delete a snapshot after it has been included in a finalised report → denied; snapshots are append-only.
10. Attempt to retroactively modify a goal's `goal_statement_at_time` in a GoalReportSection → denied; snapshot-time statement is preserved immutably.
11. Nominee attempts to decline a participant-added goal → denied; participants have final say on their own goals.
12. AI/system attempts to write clinical interpretation into draft narrative (e.g., "participant is depressed") → not permitted at composition layer; narrative composes from snapshot text, not from interpretation.

## Rollout notes

- Deploy with Choices NQ's current participants' goals back-loaded by Compliance Manager with `origin = pre_platform_historical` or `ndis_plan` as appropriate. Participant confirms accuracy of each goal.
- First auto-draft report generation happens 3 months after go-live (per the cadence); interim period uses existing manual reports.
- Workers need pre-rollout brief on the structured snapshot fields (not just free-text) and participant-voice-capture practice.

## Human-review flags

- NDIS compliance consultant (Packet 2) on report format acceptability for NDIS plan review purposes.
- **New specialist flagged:** Participant advocacy / lived-experience perspective on how the design centres participant voice (goal authoring, consultation, final report). Add to the human-review packet list.
- Privacy lawyer (Packet 1) on consent-to-share mechanics for distribution.

## Dependencies and coordination

- **Independent of Codex's current past/in-flight work** except shift-entity interface (where worker sees targeted goals at shift open — SW-C-01 interface).
- **Coordinates with Codex's shift note** (F-02 Finding 2 compliance — save UI must not overclaim goal progress).
- **Coordinates with CR-GEM-02 issue register** — a pattern of lack-of-progress across multiple goals may raise an issue.
- **Coordinates with CR-GEM-03 templates** — the GoalProgressReport uses a template; the report format itself is a master template with tenant-fork mechanics.
- **Coordinates with CR-GEM-06 regulatory updates** — changes to NDIS plan review requirements arrive through Sub-model B and may change report format expectations.
- **Precedes a future brief** on NDIS plan integration (depends on PACE).

## Branch and handover protocol

Standard — branch, acceptance tests, diff to Kristy, Claude verifies, no merge without pass.

### End of change request.

---

## Next review area

With goals and goal-linked shift notes specified, next new area: **shift notes themselves beyond goal evidence** — the full shift-note workflow including voice capture, extractor to sort content to departments (Kristy's stated want), car check integration, risk/incident detection patterns, offline capture, and worker review-before-submit. This is the daily backbone of operational evidence. Not clinical; operationally dense; with significant Dec 4 Finding 2 overlap. I'll have the review and CR-GEM-10 ready for the next turn.