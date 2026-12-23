# Handover to Codex — 23 Dec 2026 (rewrite with integration-evidence tracker)

**From:** Claude (independent reviewer)
**For action by:** Codex (lead implementer), with named human-reviewer sign-offs where flagged.
**Scope:** five parallel work items that don't require preview-environment access or source evidence to start. Each is self-contained; each has clear ownership and clear gating for what comes before implementation.
**Standing constraints:** synthetic data only across every item; preserve existing identifiers and architecture; no reproduction of third-party interfaces; nothing marked "complete" without the named sign-off.

---

## Part 1 — Consent text drafts (for privacy-lawyer review)

**Status:** draft, not legal advice. These drafts exist so the privacy lawyer in Packet 1 reacts to concrete wording rather than a blank page. The lawyer's edits are authoritative; Codex implements what the lawyer blesses, not what is below.

**Common frame across all contexts.** Each consent text follows the same five-part shape:

1. **What we collect.** Named fields.
2. **Why we collect it.** Specific purpose, not boilerplate.
3. **Who sees it.** Named roles / parties, including explicit statement of what access the ComplianceHR owner identity does NOT have (per Option A).
4. **How long we keep it.** Retention period with a trigger for deletion.
5. **How to withdraw / access / correct.** Concrete path, not "contact us."

Each consent is paired with a tick-box confirmation statement that captures a specific, informed agreement — never a bundled "I agree to everything."

### 1.1 Public walkthrough enquiry

**Collection notice (displayed above form):**
"This form collects your name, contact details, the organisation you work for and the enquiry you'd like to discuss, so we can get back to you about ComplianceHR Infinity. Your submission goes to our sales contact at Choices North Queensland. We don't share it with other providers using the platform, and ComplianceHR support staff see metadata about the enquiry — not its content — unless you later share specifics with us. We keep the record for 12 months unless you ask us to delete it earlier. You can see what we hold about you, ask us to correct it, or ask us to delete it by emailing [address]."

**Please-note nudge beside the message field:**
"Please don't include personal details about a specific participant, worker or client in your message. If your enquiry is about a particular situation, we'll handle that once we're in touch."

**Checkbox wording (unticked by default):**
"I agree to ComplianceHR Infinity collecting and holding these details so you can contact me about my enquiry."

**Stored with the record:** consent text version identifier, timestamp, submitter's IP (hashed per policy), browser user agent.

### 1.2 Participant service agreement

**Collection and consent framing (part of the service agreement document):**
"This service agreement records the supports [provider name] will deliver to you and the information you agree we can hold and share to deliver them safely. We collect your personal details, your NDIS plan information, your health information where it affects your supports, your communication preferences, your emergency contacts, your consent choices, and records of each shift and interaction. This information is used to plan and deliver your supports, meet our NDIS compliance obligations, and respond if something goes wrong.

Who sees your records: your support team at [provider name], your nominated nominee or support person if you have one and only with your permission, and the NDIS Commission or other regulators where law requires. ComplianceHR Infinity, the platform [provider name] uses, keeps your records secure in Australian data centres; ComplianceHR support staff see platform metadata (how many records, how often used) but do not have access to the content of your records.

We keep your records for seven years after our service with you ends, as required by law. After that we securely delete them. You can see what we hold at any time, ask us to correct anything that's wrong, add notes of your own, or ask for a copy by [concrete path]."

**Granular consent sections, each with its own tick-box:**

- "I agree to [provider name] collecting and holding this information to deliver my supports." (required to receive service)
- "I agree to [provider name] sharing my information with my support workers so they can deliver my supports." (required)
- "I agree to [provider name] sharing my information with my nominee or support person [name]." (optional)
- "I agree to [provider name] contacting me by [preferred channel]." (choices)
- "I understand that incidents involving me may be reported to the NDIS Commission as required by law." (acknowledgement, not consent)
- "I agree to my photo being taken and used in my record to help workers identify me." (optional)
- "I agree to my feedback and complaints being used to improve supports; I understand I can also make complaints anonymously or to the NDIS Commission directly." (optional + acknowledgement)

**Stored with the agreement:** version identifier, each checkbox state, signature or e-signature evidence, witness where applicable, effective date, review-due date.

### 1.3 Nominee / support-person access

**Given to the nominee at access setup:**
"[Participant name] has nominated you to see and help manage their ComplianceHR Infinity records. This access gives you the categories of information listed below. The participant can change what you see, or remove your access, at any time.

What you'll see: [participant-selected list from a menu, e.g., shifts, goals, service agreement, messages with workers, incidents].
What you won't see: [the categories not selected, named explicitly].
How long: until [participant name] changes or removes your access.
Your obligations: to use what you see only to help [participant name], not to share it further without their agreement, and to tell us if the participant's situation changes.

We log when you sign in and what you look at, so [participant name] can see how their information is being used."

**Checkbox:**
"I accept these obligations and understand my access can be changed or removed at any time."

**Stored:** nominee identity, participant consent to this access (link to participant consent record), scope selected, acceptance timestamp, version.

### 1.4 Worker reference check

**Given to the candidate before references are contacted:**
"Before we offer you a role, we need to speak with the referees you've nominated. We'll ask them questions about your work with them: your responsibilities, reliability, conduct, and suitability for the role you've applied for. We'll record their answers in your candidate file.

Who sees it: our hiring team, and once you're employed, your manager. If you don't accept an offer or we don't offer you a role, we keep your candidate file for 12 months in case a suitable role comes up, then we securely delete it. You can ask us to delete your candidate file at any time.

We don't use automated analysis of what your referees say to decide whether to offer you a role — our hiring decisions are made by people."

**Checkbox:**
"I agree to [provider name] contacting the referees I've named and recording what they tell you."

**Separate statement (not a checkbox — a disclosure):**
"If you'd like us to tell your referees that automated tools may process their written response for summarisation, ask us before we contact them. We will not use the result to decide against you."

(Drafted conservatively to accommodate Packet 1's recommendation to default to removing sentiment analysis. If the lawyer confirms sentiment analysis is out of scope, delete this paragraph.)

### 1.5 Sensitive-info field warnings (inline across modules)

Not full consent texts — inline nudges beside free-text fields that could receive sensitive information. One wording per field type, re-usable:

**Beside a free-text incident description:**
"Record what happened, when, where, and who was there. Describe behaviour and events rather than making medical or legal conclusions. If a restrictive practice was used, select the type below and describe how it was applied."

**Beside a free-text shift note:**
"Record what you did this shift and how it went. Include relevant health observations only where they affect the participant's supports. Avoid speculating about diagnoses or causes — leave clinical judgement to clinicians."

**Beside a free-text complaint:**
"Tell us what happened and how you'd like it resolved. You can lodge this anonymously if you prefer — tick the box below. Anonymous complaints are investigated the same way; we won't link your identity to the complaint."

**Beside a free-text public enquiry message:**
"Describe what you'd like to discuss. Please don't include personal information about a specific participant, worker or client — we'll handle specifics once we're in touch."

**Human-review flag for all of Part 1:** privacy lawyer in Packet 1. Nothing goes live without lawyer sign-off.

---

## Part 2 — SCHADS test shape (for payroll specialist review)

**Status:** test shape, not a built engine. Shape exists so the payroll specialist reacts to test scenarios rather than writing from scratch. Specialist's edits are authoritative; Codex implements the engine that passes the specialist-blessed suite.

### 2.1 Decisions needed from Kristy before engine work starts

1. **Build vs integrate.** The SCHADS Award is complex enough that many providers integrate a specialist payroll processor rather than build. Decision: build inside ComplianceHR Infinity, or integrate with an external processor (Xero Payroll, a dedicated SCHADS processor)? If integrate, the test shape below applies to the integration boundary and the correctness checks against the integrated system's output.
2. **Payroll system of record.** Currently Xero, per earlier memory; Dec 2026 ambition was to bring invoicing into the app. Clarify: payroll (what the worker is paid) and invoicing (what is claimed from NDIS) are separate, as flagged. Decide whether payroll also moves into the app or remains in Xero with the app providing the SCHADS-correct inputs.
3. **SCHADS version pinning.** The Award updates annually plus ad-hoc Fair Work decisions. Decision: what version is the engine aligned to, and what is the upgrade cadence?

### 2.2 Shape principles

- **Every test takes a shift or pay-period scenario and produces an expected gross payroll figure plus named entitlement attribution.**
- **Every test is isolated from invoicing.** The same shift produces two independent outputs: a payroll entitlement (SCHADS) and an invoiceable claim (NDIS price guide). The tests here cover only the payroll side.
- **Every test cites the Award clause the engine applied.** The specialist uses the citation to confirm correctness.
- **Reconciliation.** For each scenario, the engine's output is compared against a parallel calculation by a specialist payroll solution for the same scenario. A discrepancy is a finding.
- **Historical payroll safeguard.** No retroactive recalculation of a settled pay period. The engine can be corrected forward; historical periods stay as settled.

### 2.3 Scenario catalog (shape — specialist adds / removes / adjusts)

**Regular hours and overtime**
- Permanent FT worker completes a standard roster within ordinary hours.
- Permanent FT worker exceeds daily ordinary hours and tips into overtime.
- Permanent FT worker exceeds weekly ordinary hours.
- Casual worker completes a short shift; casual loading applied.
- Permanent PT worker works an additional shift within contracted hours; same ordinary rate.
- Permanent PT worker works beyond contracted hours; additional-hours treatment per Award.

**Shift penalties**
- Afternoon shift — correct penalty.
- Night shift — correct penalty.
- Saturday shift — correct penalty.
- Sunday shift — correct penalty.
- Public holiday shift — correct penalty + public holiday treatment.
- Shift that crosses midnight — correct day attribution and penalty.
- Shift that spans multiple penalty periods (e.g., Sat into Sun) — correct split.

**Broken shifts**
- Two separate engagements on one day with a gap — broken-shift allowance per Award.
- Three separate engagements on one day — broken-shift allowance scaled or higher-tier treatment per Award.
- Attempted misclassification: two engagements with no gap recorded as "broken" — engine detects not broken.

**Sleepovers and 24-hour care**
- Standard sleepover — sleepover allowance + any disturbance treatment.
- Sleepover with disturbance call-out — correct additional payment.
- 24-hour care arrangement — correct treatment for the care arrangement structure.
- Misclassification: awake shift recorded as sleepover — engine detects.

**Minimum engagements**
- Short home-care visit below minimum engagement — engine credits minimum.
- Several short visits same day — minimum engagement treatment per Award.

**Travel between participants**
- Support worker travels between two participants in the same day — travel-time treatment per Award, km allowance if applicable.
- Travel across multiple participants — correct cumulative treatment.
- Participant cancels mid-day; worker travels to next — correct treatment.

**Allowances**
- Uniform / laundry allowance where applicable.
- Meal allowance where overtime extends into meal breaks.
- First aid allowance for a worker holding the required certification.
- Higher-duties allowance when acting in a higher role.

**Classification**
- Worker at Level 2 — rate applied correctly.
- Worker promoted mid-period from Level 2 to Level 3 — effective date respected.
- Worker working outside their classification temporarily — higher-duties path.

**Leave treatment**
- Annual leave day — correct calculation including leave loading.
- Personal leave day with evidence — correct treatment.
- Bereavement leave — correct treatment.
- Long service leave — correct treatment per QLD rules.
- Parental leave — correct treatment.

**Termination and notice**
- Resignation with notice — final pay includes accrued entitlements per Award and NES.
- Termination with notice — correct notice calculation.
- Termination without notice (where Award permits) — correct treatment.
- Casual conversion scenarios where applicable.

**Super guarantee**
- Correct super on ordinary time earnings for every scenario.
- Super on overtime where Award includes.
- Super on allowances where Award / Super Guarantee rules include.

### 2.4 Reconciliation discipline

Per scenario:
- Award clause the engine applied.
- Parallel calculation from the specialist's reference.
- Match / discrepancy and if discrepancy, the specialist's view of which is correct.
- Discrepancies open findings.

### 2.5 Wage vs invoicing separation test

Critical shape test: the same shift produces a payroll entitlement (SCHADS) and an NDIS claim (price guide). The two outputs must be derivable from the shift record independently; neither value is used to calculate the other; and the engine never confuses "what we pay the worker" with "what we claim from NDIS." Test that a change in the NDIS price guide for a given support item does not change the worker's pay for the same shift, and vice versa.

**Human-review flag for all of Part 2:** payroll specialist with SCHADS expertise, Fair Work-aware. Build (or integrate) proceeds only on the specialist-blessed scenario set.

---

## Part 3 — Government-integration evidence tracker

**Status:** template with pre-populated independent-reviewer starting rows. Codex corrects each row against the actual commercial and technical state. Kristy signs the Marketing-claim-permitted column; nothing promotable there without her signoff.

### 3.1 Per-integration row schema

| Field | Allowed values / notes |
|---|---|
| Integration | VEVO / AHPRA register / NDIS Worker Screening / PRODA / PACE / (others as added) |
| Purpose | One line — what the platform uses it for |
| Owner | Commercial relationship holder (person) |
| Technical implementer | Codex / named engineer |
| Status | not-started / contract-in-negotiation / contract-signed / security-assessment-in-progress / test-tenant-access / production-access / fully-operational / blocked |
| Contract reference | Document ID + date (or "none" if public API with no contract) |
| Commercial terms summary | One line, redacted if sensitive |
| Security assessment status | not-required / in-progress / completed-YYYY-MM-DD |
| Test tenant access date | YYYY-MM-DD or "none" |
| Production access approval date | YYYY-MM-DD or "none" |
| Ongoing attestation schedule | none / quarterly / annual / event-triggered |
| Marketing claim permitted | **none** / "in-progress" / "supported" / "approved integration" (promotable only after production-operational with current attestation) |
| Last verified | YYYY-MM-DD, by whom |
| Known limitations | Short free text |
| Dependencies | What else must be in place (worker grant, employer link, ABN, etc.) |
| Notes | Anything to carry forward |

### 3.2 Pre-populated rows (Codex corrects from actual state)

**VEVO (Department of Home Affairs)**
- Purpose: work-rights / visa entitlement verification for workers.
- Access model: organisation-level API with DHA agreement required; not open API.
- Known dependencies: ABN, ACN, signed agreement with DHA, nominated users, usage terms.
- Independent-reviewer assumption: realistic to reach "supported" within weeks if commercial relationship is in progress.
- Marketing-claim gate: cannot describe as "VEVO-integrated" until contract signed and production access confirmed.
- Status (unverified): to be populated by Codex.

**AHPRA register (Australian Health Practitioner Regulation Agency)**
- Purpose: registration verification for workers in regulated health professions.
- Access model: public register lookup (no vendor API contract); scraping explicitly forbidden.
- Known dependencies: health-law specialist to confirm permitted lookup pattern.
- Independent-reviewer assumption: the "API-first" framing in the Dec 22 requirements must be narrowed to "register lookup" — AHPRA does not offer a verification API in the conventional sense.
- Marketing-claim gate: describe as "AHPRA register check" rather than "AHPRA integration".
- Status (unverified): to be populated by Codex.

**NDIS Worker Screening (NDIS Quality and Safeguards Commission)**
- Purpose: clearance verification for workers.
- Access model: NDIS Commission portal / database workflow; not a vanilla REST API; linked employer status required; worker must grant access to their clearance for the employer to see it.
- Known dependencies: Commission-recognised employer status; worker-level consent/grant per clearance; approved integration pathway if any.
- Independent-reviewer assumption: operational verification possible via employer portal; true API integration is specialist territory and needs a Commission contact to confirm pathway.
- Marketing-claim gate: cannot describe as "NDIS Worker Screening-integrated" without the specific Commission pathway evidenced.
- Status (unverified): to be populated by Codex.

**PRODA (Services Australia Provider Digital Access)**
- Purpose: identity gateway for integrations with Medicare, aged care and NDIS back-ends.
- Access model: Services Australia onboarding, device onboarding, security assessment, ongoing attestation.
- Known dependencies: ABN, organisational B2B onboarding, nominated PRODA administrators, Notice of Integration where applicable.
- Independent-reviewer assumption: multi-month onboarding is realistic; this is not a quick toggle.
- Marketing-claim gate: cannot describe as "PRODA-connected" until production credentials issued and attestation in place.
- Status (unverified): to be populated by Codex.

**PACE (NDIA Participant and Provider Contact Experience)**
- Purpose: participant plan data and provider workflows via NDIA.
- Access model: NDIA integration pathway.
- Known dependencies: NDIA provider registration status, integration-partner onboarding.
- Independent-reviewer assumption: multi-month; the NDIA has a specific pathway and its own test tenants.
- Marketing-claim gate: cannot describe as "PACE-integrated" until production pathway confirmed.
- Status (unverified): to be populated by Codex.

### 3.3 Dashboard summary (auto-derived from rows)

- X of 5 integrations with signed contracts.
- X of 5 with test tenant access.
- X of 5 production-operational.
- X of 5 with current attestation.
- X of 5 permitted in marketing copy as "supported" or "approved".

Dashboard is the one Kristy looks at before letting any marketing language use words like "approved interoperability."

### 3.4 Hard rule

A row must be at **production-operational with current attestation** before marketing or provider contracts can promote that integration as supported. "In progress" is permitted language only for an integration with at least a signed contract. Before contract, no marketing mention; the feature can be referenced as planned only when the roadmap is clear.

### 3.5 Change-control on this tracker

- Only Codex updates Status, Contract reference, Security assessment status, Test tenant access date, Production access approval date, Ongoing attestation schedule, Last verified.
- Only Kristy updates Marketing claim permitted.
- Human reviewers (health-law specialist for AHPRA; NDIS compliance consultant for Worker Screening; Services Australia specialist for PRODA / PACE) can add rows under Known limitations.
- Every change to this tracker is a dated audit event in the register.

**Human-review flags across Part 3:** immigration lawyer (VEVO terms), health law specialist (AHPRA use), NDIS compliance consultant (Worker Screening pathway), Services Australia / NDIA integration specialist (PRODA, PACE).

---

## Part 4 — Dec 23 live-change verification pack

**Context.** On 23 Dec 2026 three changes were approved for live publication: the app's header (previously frozen), new screens, and the restart of reminders. These bypass the "no changes to the live app until everything has been triple-checked" standing rule, so a bounded verification pack applies to each.

Codex fills in the specifics (what exactly changed in the header; which screens are new; which reminders restarted and why they were stopped). The verification shape below applies to all three.

### 4.1 Verification shape per change

**Pre-publish evidence to record (retroactively if publish has already happened):**
- Change ID + short description.
- Diff summary (what source changed).
- Who approved publication + date.
- Any tests that passed before publish.
- Known risks / what was accepted.

**Post-publish verification tests:**

**Header change:**
- Visual regression — captured screenshots on iPad A16, 16" MacBook Pro M6, Surface Pro 12, Galaxy Tab S11 Ultra, an Android phone profile, in both dark and light mode.
- Navigation functional — every link / menu action in the header works; primary journeys (Sherelle's dashboard entry, Jamie's dashboard entry, support-worker shift entry) still reach their destinations.
- Accessibility — contrast ratios 4.5:1 for text and 3:1 for UI elements; keyboard tab order logical; screen reader announces header landmarks correctly.
- Branding — per-provider logo and colours update the header correctly across tenants; ComplianceHR Infinity default appears for tenants without custom branding.
- No cross-tenant leak — header on Org-A session shows Org-A branding; on Org-B session shows Org-B branding; no mixing.
- Audit log — the header-change event recorded as a platform-level event with effective date.

**New screens:**
Identify each new screen; for each:
- Visual regression captured on each primary device profile, dark and light.
- Role-matrix access — each role sees what they should, cannot see what they shouldn't.
- Primary user action on the screen works end to end with synthetic data.
- No data corruption in adjacent records.
- Accessibility — keyboard-complete, screen-reader-navigable, contrast met.
- Links out of the screen go where they should.
- Mobile ergonomics — primary actions reachable one-handed on phone profile.
- Audit log — screen-view events logged where policy requires.

**Reminders restart:**
Identify which reminders were stopped and why; for each, document the reason for stoppage and the reason for restart.
- No duplicate reminders — a reminder that fired before the stoppage does not re-fire on restart for the same trigger.
- Correct routing — reminders reach the right recipient per the escalation chain (daily to responsible party, 24h to team leader, 3d to Kristy + Compliance Manager).
- Rate limit — a burst of previously-suppressed reminders does not flood recipients; a backlog handling policy applies.
- Reminders respect the Option A policy — if composed on the platform-owner side, no participant or worker content leaks into the reminder body.
- Audit log — reminder dispatch events recorded with recipient and trigger.

### 4.2 Go / no-go criteria per change

- Go: all verification tests pass, no regression in primary journeys.
- No-go: any failure in accessibility or cross-tenant isolation (hard); any regression in a primary journey (hard); content leak via reminders (hard); visual regression that breaks a primary action.
- If no-go after publish, rollback plan applies (see 4.3).

### 4.3 Rollback plan shape

For each change:
- Can it be rolled back independently of the other two? (Document yes/no.)
- What's the rollback path (feature flag, revert commit, config change)?
- What happens to records created during the window the change was live? (Preserved — rollback never destroys records.)
- Who authorises rollback (Kristy, implicitly; Codex executes).

### 4.4 Retrospective note

This pack applies retroactively if the three changes have already landed in production. Even then, the tests are valuable: they tell you whether what went live actually behaves as intended, and they create the audit trail the register expects for any live change going forward.

**Human-review flag for all of Part 4:** none mandatory for this pack; however, the accessibility reviewer's acceptance criteria from Packet 3, when they land, apply retroactively to anything header- or screen-related.

---

## Part 5 — Risk register for the review

**Status:** standing register. Reviewed at each milestone.

### 5.1 Register entries

**R-01 — Preview-environment availability (schedule risk)**
- Claude cannot run runtime acceptance tests (M1 M2 M3 M4 M7) without a signed-in preview with synthetic test identities. Codex is the only party who can stand this up.
- Probability: medium (unknown; unresolved so far). Impact: high.
- Mitigation: Codex prioritises standing up a preview as a top near-term task. Interim: source-review only continues.
- Owner: Codex. Status: open.

**R-02 — Human-reviewer availability (schedule risk)**
- Privacy lawyer, NDIS compliance consultant, and accessibility reviewer are all long-lead engagements.
- Probability: medium-high. Impact: high — gates M5, M6, and all of P6, P9, P11.
- Mitigation: send the three packets now ready in-register as soon as commercial arrangements allow. Set a 2-week check-in on turnaround.
- Owner: Kristy. Status: open.

**R-03 — Evidence drift (quality risk)**
- A source-level finding gets fixed in a later commit without being re-verified; register shows closed but behaviour has moved.
- Probability: medium. Impact: medium.
- Mitigation: every closure requires re-verification against the acceptance test, not just the fix diff. Register status workflow enforces "evidence required to close."
- Owner: Codex (producer), Claude (verifier). Status: open.

**R-04 — Reviewer overlap confusion (coordination risk)**
- Codex, Chatbot App, and Claude see the same issue and record it differently.
- Probability: medium. Impact: medium.
- Mitigation: one owner, one independent reviewer per item. On item creation, owner and reviewer are mandatory fields.
- Owner: Codex (as lead). Status: open.

**R-05 — Scope creep from new workflows (planning risk)**
- Dec 23 added full support-worker and participant workflow families, more than doubling implementation and test scope. More additions likely.
- Probability: high. Impact: medium.
- Mitigation: new workflow additions go onto the register as net-new items with their own gates; marketing-ready set explicitly bounded; new families go to production-ready or later.
- Owner: Kristy (scope), Codex (planning). Status: open.

**R-06 — AI-to-AI context drift (coordination risk)**
- Codex, Chatbot App, and Claude don't share memory; each sees a different slice.
- Probability: high. Impact: medium (occasionally high).
- Mitigation: canonical register inside the app is the single source of truth; every decision and item goes there. In-chat discussion is working memory; register is settled memory.
- Owner: Kristy (only party talking to all three). Status: open.

**R-07 — Kristy decision fatigue (human-factors risk)**
- Review has generated many decisions, briefs, and acceptance packs for one person to hold.
- Probability: medium-high. Impact: medium.
- Mitigation: roadmap names the decisions only Kristy can make, in priority order; briefs written to minimise cognitive load; defer to a later turn if a decision is ambiguous under fatigue.
- Owner: all three AIs. Status: open.

**R-08 — Market pressure to launch (business risk)**
- Commercial pressure (other providers expected "within the next few months") could push launch before production-ready gates are met.
- Probability: medium. Impact: high.
- Mitigation: marketing-ready (open the door to prospects) and production-ready (onboard live tenants) are distinct bars; honour the distinction.
- Owner: Kristy. Status: open.

**R-09 — Base44 platform constraints (external risk)**
- Base44 may not natively support things the design requires (cryptographic immutability, true offline-first, service-level isolation, specific enforcement at storage layer).
- Probability: medium. Impact: varies.
- Mitigation: Codex names each constraint honestly; design accepts the ceiling or integrates an external service; marketing copy matches what is actually true.
- Owner: Codex. Status: open.

**R-10 — Commercial integration dependencies (external risk)**
- VEVO, AHPRA, NDIS Worker Screening, PRODA, PACE each have their own onboarding processes.
- Probability: certainty. Impact: medium per integration, high in aggregate (production-ready gate P3).
- Mitigation: integration-evidence tracker (Part 3) tracks status per integration; marketing copy gated on evidence per row.
- Owner: Kristy (commercial), Codex (technical). Status: open.

**R-11 — Regulatory change mid-review (external risk)**
- NDIS Practice Standards, Reportable Incidents Rules, SIRS, SCHADS Award, APPs could change before production-ready.
- Probability: low per rule set; medium that at least one changes in the window. Impact: medium — rework.
- Mitigation: human reviewers track changes in their domain and flag; register items name the rule version they were built against.
- Owner: respective human reviewers. Status: open.

**R-12 — Participant data exposure during testing (safety risk)**
- A test accidentally reads or exposes real participant data.
- Probability: low (synthetic-only discipline is strong). Impact: high if realised.
- Mitigation: synthetic-only across every test, enforced; no real-data testing except for historical forensic review (Finding 1 case) with privileged scope.
- Owner: Codex (environment), Claude (test discipline), Chatbot App (independent witness). Status: open.

**R-13 — Business continuity for Choices NQ during the build (operational risk)**
- The business runs on three people, one of whom is you; the review draws on your attention. The business still has to operate.
- Probability: certainty. Impact: medium.
- Mitigation: roadmap's decision prompts are bounded; AI assistants handle as much production work as possible without requiring your attention.
- Owner: Kristy. Status: open.

### 5.2 Review cadence

Risk register reviewed:
- At every milestone transition (M1 → M2, etc.).
- When a new category of risk emerges (e.g., a new integration, a new workflow).
- When a risk's probability or impact changes materially.
- At each weekly check-in if a cadence is adopted.

New risks go in with the same shape. Realised risks are not deleted; marked realised with the mitigation outcome captured.

---

## Standing sequence after this handover

1. **Codex** picks up the Option A implementation brief (handed over earlier), implements, runs the negative + regression tests from that brief, reports.
2. **Codex** stands up a preview environment with synthetic test identities so Claude can begin runtime verification (M1, M2, M3, M4, M7 runtime tests). This is the single biggest schedule unblock.
3. **Codex** populates the government-integration evidence tracker (Part 3) with actual commercial state per row; Kristy signs the Marketing-claim column.
4. **Codex** populates the tenant-isolation matrix framework with actual entity names and probe tests from source.
5. **Codex** fills in the Dec 23 live-change verification pack (Part 4) with specifics of the header, screens, and reminders changes; runs the pack; reports.
6. **Kristy** sends the three human-reviewer packets (privacy lawyer, NDIS compliance consultant, accessibility reviewer), with Option A as the chosen scope included in Packet 1, and the consent drafts (Part 1) included for the lawyer to react to.
7. **Kristy** or **payroll specialist** decides build-vs-integrate for SCHADS; specialist reviews Part 2 scenarios.
8. **Kristy** reviews the risk register (Part 5) and signs off R-08 (marketing-ready vs production-ready distinction) as an operating principle.
9. **Claude** stands by to verify as items land.

---

**End of handover.** All eleven artefacts across this review stretch are in your register, with clear ownership, acceptance criteria, and gates. The review advances when Codex implements, a reviewer returns, or Kristy decides.