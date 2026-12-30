Summary consolidated for ChatGPT/Codex to verify. Written to be scanned against the canonical register inside the app — flag anything that doesn't match what you (Codex) hold as current.

---

# Independent review summary — ComplianceHR Infinity

**Compiled by:** Claude (independent reviewer)
**Period covered:** 4 Dec 2026 – 31 Dec 2026
**For verification by:** ChatGPT/Codex (lead implementer, canonical register owner)
**Delivered to Codex by:** Kristy Dalton (owner)
**Scope of review:** design-level only; synthetic data only; no record access, no app changes, no external comms, no publishing from Claude's side throughout.

## 1. Decisions on file (as recorded in Claude's memory and the register)

| Date | Decision | Supersedes |
|---|---|---|
| 14 Nov 2026 | Multi-business setup: owner full access to all providers' records; shared library (price guide, updates, master templates); existing records tagged Choices NQ; audit findings tracked in issue register | — |
| 14 Nov 2026 | Dashboard PIN locks 30 min after 5 wrong attempts | — |
| 14 Nov 2026 | Provider documents print own name/logo; ComplianceHR Infinity footer only | — |
| 14 Nov 2026 | Leroy Whelan removed; Kristy = owner (admin role); Sherelle + Jamie = Provider Administrators | — |
| 14 Nov 2026 | Team Leader (Jamie): read + update incidents, no delete; no override of roster block for expired/missing screening; 3-day + urgent escalations to Kristy + Compliance Manager | — |
| 17 Nov 2026 | Task escalation: "managers" = Sherelle + Jamie; escalation timing counts business days; Sherelle + Jamie are Compliance Manager recipients | — |
| 23 Dec 2026 | Approved header change, new screens live, reminders restart | — |
| 23 Dec 2026 | Platform-owner access narrowed to Option A (metadata only); no break-glass path in current design | 14 Nov full-access line (on owner identity only) |
| 23 Dec 2026 | Review structure: two-party (Codex + Claude) with domain specialists; Chatbot App out | Dec 2026 three-AI line |

**Codex to verify:** does the register hold every one of these with correct dates and supersession pointers?

## 2. Source-level findings (from Codex) and current status

| ID | Finding | Status | Claude's smallest-reversible-change recommendation |
|---|---|---|---|
| F-01 | Fixed-recipient High/Critical incident email workflow — cross-tenant disclosure risk; whether enabled in hosted env unknown | variant landed for public walkthrough enquiry (routed server-side to owner-confirmed active org using existing CRM New-stage records); main incident fix pending | Disable deprecated workflow at config; route High/Critical via existing scoped route; strip description from email body; forensic sweep if ever enabled against real data (privacy-lawyer path) |
| F-02 | Shift note save claims downstream goal progress / email delivery before confirmed | pending Codex implementation | Separate save confirmation from downstream claims; per-effect state indicators; idempotency on retry |
| F-03 | Team Leader handover device-local, no receiving-worker acknowledgement | pending Codex implementation | Server-persist on creation; explicit acknowledgement with escalation; receipt evidence as separate lifecycle |

**Codex to confirm:** has F-01 main fix landed on the unpublished revision? What's the per-environment config-check status for the deprecated workflow? Has the historical forensic sweep been scoped?

## 3. Implementation briefs ready to build (Codex can start)

| Brief | Target | Status |
|---|---|---|
| IMPL-OPT-A (Option A) | ComplianceHR owner access narrowed to metadata only; S1 + S2 entity content unreadable on every channel (UI, API, MCP, export, audit-payload) | Handed to Codex 23 Dec; implementation pending |
| IMPL-01 | Worker screening check no roster override; entity-layer enforcement; all channels; no override, no exception | Handed 31 Dec |
| IMPL-02 | Document version lock-on-review + review-due reminders; immutable prior versions; 7-year retention; policy-as-code review authority | Handed 31 Dec |
| IMPL-03 | Audit log printable + registers on top; auditor-ready pack per Practice Standards module; checksum manifest; missing-items list rather than silent omission | Handed 31 Dec; auditor format confirmation needed post-build |

**Codex to confirm:** each brief is in the register with Status = ready-for-implementation; owner = Codex; independent verifier = Claude.

## 4. Decision briefs awaiting resolution (specific decisions needed before implementation)

| Brief | Decision owner | Claude's independent recommendation | What it unblocks |
|---|---|---|---|
| RL-07 (Option A) | Kristy | Option B → **Kristy chose Option A** | M3, Packet 1, marketing copy, provider contracts, M6 — unblocked |
| DEC-01 clinical scope in v1 | Kristy + NDIS consultant | Option B (structured clinical references, no clinical content generation) | SW-C-01, SW-C-06, P-Q-04, P-Q-05, Packet 2 shape |
| DEC-02 aged care scope in v1 | Kristy | Option B (home-care aged care in v1; residential post-launch) | Aged care updates workflow; SIRS pipeline; ACQS mapping; Packet 2 consultant selection; marketing scope |
| DEC-03 smart-profile action matrix | Kristy | Option B (read + draft + surface + low-risk self-owned writes; no participant/worker/invoice writes) | Enterprise cognition cluster; prompt injection risk entry; voice-capture privacy design |
| DEC-04 (not drafted) build vs integrate for SCHADS | Kristy + payroll specialist | — | Payroll architecture, specialist engagement |
| DEC-05 (not drafted) participant portal + nominee access in v1 | Kristy | — | P-P-05, P-Q-07, accessibility reviewer scope |
| DEC-06 (not drafted) participant money + property module in v1 | Kristy | — | Practice Standards completeness |
| DEC-07 (not drafted) infection prevention + control module in v1 | Kristy | — | Practice Standards completeness |
| DEC-08 (not drafted) organisational emergency/disaster management module in v1 | Kristy | — | Practice Standards completeness; Townsville cyclone/bushfire relevance |
| DEC-09 (not drafted) worker supervision model | Kristy + NDIS consultant | — | Practice Standards Workforce Management |
| DEC-10 (not drafted) rule-engine design for user-created automations | Kristy + Codex | — | Enterprise cognition cluster |
| DEC-11 (not drafted) IoT integrations for start-my-workday | Kristy | — | Enterprise cognition scope |
| DEC-12 (not drafted) calendar integration scope | Kristy | — | Owner identity scope question |
| DEC-13 (not drafted) Xero cutover plan | Kristy + Codex | — | Invoicing migration |
| DEC-14 (not drafted) email + SMS provider choice | Codex | — | Notification lifecycle (R2 tranche) |

**Codex to confirm:** register carries all 14 as open decision items; Claude's drafts for DEC-01/02/03 are attached.

## 5. Acceptance test packs ready to run (pending preview environment)

| Pack | Covers | Scripts |
|---|---|---|
| F-01 acceptance pack | Fixed-recipient incident email fix | F1-T1 tenant-isolated dispatch; F1-T2 content minimisation; F1-T3 deprecated path fails cleanly; F1-T4 per-env config verification; F1-T5 historical forensic sweep (regulatory) |
| F-02 acceptance pack | Shift note false downstream claims | F2-T1 save bounded to save fact; F2-T2 email failure honest; F2-T3 goal-progress failure honest; F2-T4 double-submit idempotent; F2-T5 audit log event separation |
| F-03 acceptance pack | Device-local handover | F3-T1 server-persistence on creation; F3-T2 acknowledgement server-recorded; F3-T3 no-ack escalation; F3-T4 UI never claims complete without evidence; F3-T5 offline queue; F3-T6 cross-tenant isolation; F3-T7 safety summary content; F3-T8 audit coverage |
| R1 roster identity pack | Dec 22 tranche — server-side roster identity | R1-T1 through R1-T10 (server-authoritative, transition coverage, authorised clock-out on eligibility lapse, denial-shape parity, device-only honesty, legitimate blocks retained) |
| R2 handover receipt pack | Dec 22 tranche — notification lifecycle | R2-T1 through R2-T12 (lifecycle events, accepted-vs-delivered honesty, hard-bounce handling, soft-defer retry, no-receipt no-upgrade, out-of-order reconciliation, cross-tenant isolation, TL fallback, compound-gate on "complete", end-to-end lineage) |
| Dec 23 live-change verification pack | Header + new screens + reminders restart | Visual regression, navigation functional, accessibility, branding, cross-tenant, audit log per change |

Each pack labelled with its corresponding synthetic test environment requirements. Nothing runnable until Codex stands up a preview with a synthetic test identity.

**Codex to confirm:** preview environment ETA; which pack is first in line when it lands.

## 6. Framework artefacts

| Artefact | Purpose | Status |
|---|---|---|
| Readiness roadmap (M1–M7 marketing-ready, P1–P11 production-ready) | Ordered checkpoints with evidence per gate and decision ownership | Complete; in register |
| Tenant-isolation entity matrix framework | Per-entity probes across role × channel × tenant perspective; 12 red-line cells RL-01 through RL-12; Tier-1 explicit probes vs Tier-2 sampling rules | Complete; Codex to populate rows from source |
| Government-integration evidence tracker | Per-integration schema; pre-populated rows for VEVO, AHPRA, NDIS Worker Screening, PRODA, PACE; marketing-claim hard-rule (production-operational required) | Complete; Codex populates actual commercial state |
| Dec 23 workflow shape (SW family A–D, P family P–R, interfaces I-01–I-10) | ~60 script slots across support-worker + participant workflows with mandatory human-review gates | Complete; Codex fills per-slot specifics; scripts written as items resolve |
| Canonical register schema | Item fields, status workflow, linking rules, evidence rules, supersession pattern | Complete; register inside app conforms |
| Three-AI communication plan (now two-AI + specialists) | Routing rules, hand-off formats, cadence, conflict resolution | Updated 23 Dec to two-party; in register |
| Session handover doc | One-pager to resume the review in any new AI conversation | Complete |
| Weekly review playbook | 30-minute cadence for Kristy's solo register review | Complete |
| Risk register (R-01 to R-13) | Standing register of review risks with probability, impact, mitigation, owner | Complete; standing review cadence |

**Codex to confirm:** each artefact is accessible from the register; links / anchors work.

## 7. Human-reviewer packets (ready to send)

| Packet | Reviewer | Status |
|---|---|---|
| 1 | Privacy lawyer (Australian, NDIS experience) | Ready; carries Option A context; carries consent text drafts (walkthrough enquiry, participant service agreement, nominee access, worker reference check, sensitive-info field warnings) for lawyer reaction |
| 2 | NDIS compliance consultant / registered NDIS auditor | Ready; may need parallel aged-care consultant depending on DEC-02 |
| 3 | Independent accessibility reviewer (WCAG 2.2 AA) | Ready |

Additional specialists flagged but not packeted: payroll (SCHADS), WHS, employment lawyer, immigration lawyer (VEVO), health law specialist (AHPRA), Services Australia / NDIA integration specialist, clinical governance owner (if DEC-01 lands on Option B or C).

**Kristy to action:** send packets 1, 2, 3 at your discretion; engage additional specialists per decisions.

## 8. Risk register (standing)

| ID | Risk | Probability | Impact | Owner | Status |
|---|---|---|---|---|---|
| R-01 | Preview environment availability | medium | high | Codex | open |
| R-02 | Human-reviewer availability | medium-high | high | Kristy | open |
| R-03 | Evidence drift (fix without re-verify) | medium | medium | Codex + Claude | open |
| R-04 | Reviewer overlap confusion | medium | medium | Codex (lead) | narrowed to two-party since Dec 23 |
| R-05 | Scope creep from new workflows | high | medium | Kristy + Codex | open |
| R-06 | AI-to-AI context drift | high | medium | Kristy | reduced to two-AI since Dec 23 |
| R-07 | Kristy decision fatigue | medium-high | medium | all | open |
| R-08 | Market pressure to launch | medium | high | Kristy | open |
| R-09 | Base44 platform constraints | medium | varies | Codex | open |
| R-10 | Commercial integration dependencies | certainty | medium per, high aggregate | Kristy + Codex | open |
| R-11 | Regulatory change mid-review | low per, medium aggregate | medium | reviewers | open |
| R-12 | Participant data exposure during testing | low | high if realised | Codex + Claude | open |
| R-13 | Business continuity for Choices NQ during build | certainty | medium | Kristy | open |

**Codex to confirm:** risk register in canonical register matches; R-04 and R-06 updated for two-party structure.

## 9. Pass 1 independent review summary (23 Dec, all items visible to Claude)

Covered 12 clusters across ~100+ items: platform/system, multi-tenant/governance, compliance/regulatory, participant-facing, worker-facing, admin/leader dashboards, design/UX, enterprise cognition, integrations, cross-cutting patterns, critical open questions, cannot-review items.

| Verdict type | Approx. count | Meaning |
|---|---|---|
| approve-for-source-review | ~45 | Design intent is sound; implementation detail verification needed |
| defer (named specific evidence ask) | ~40 | Design intent sound but needs specifics before closure |
| design flag | 3 | Leaderboard gamification, AHPRA framing, trauma-informed participant-facing |
| critical-open-question | 14 | Decision needed before implementation |
| cannot-review | 5 | Needs source / enumeration access |

**Codex to confirm:** pass-1 table rows are in the register as individual items; verdicts carry forward.

## 10. Critical open questions (consolidated)

From pass 1, items blocking implementation that need an owner decision:

1. Clinical scope in v1 — DEC-01 drafted
2. Aged care scope in v1 — DEC-02 drafted
3. Smart-profile action matrix — DEC-03 drafted
4. Build vs integrate for SCHADS
5. Participant portal + nominee access in v1
6. Participant money + property module in v1
7. Infection prevention + control module in v1
8. Organisational emergency + disaster management module in v1
9. Worker supervision model
10. Rule-engine design for user-created automations
11. IoT integrations for start-my-workday
12. Calendar integration scope
13. Xero cutover plan
14. Email + SMS provider choice

## 11. What Codex is asked to verify or respond to

Short form, listed by priority:

1. **IMPL-OPT-A diff lands on unpublished revision** — then Claude runs RL-07 probes against Codex's output.
2. **Preview environment stood up with synthetic test identity** — unblocks M1 M2 M3 M4 M7 runtime verification; this is R-01 — single biggest schedule unblock.
3. **Per-environment configuration check for F-01 deprecated workflow** — enabled / not enabled in each hosted environment, in writing per environment.
4. **Six source-level implementation claims clarified** (from Dec 23 independent review) — roster clash/identity improvements; historical payroll + timesheet safeguards; offline safety safeguards; separate NDIS and SIRS notification evidence; internal audit aggregate summary; truthful review ageing board. Claude posted specific questions per claim; each currently sits at defer or conditional approve pending Codex's clarification.
5. **Integration-evidence tracker populated** with actual commercial state per row (VEVO, AHPRA, NDIS Worker Screening, PRODA, PACE).
6. **Tenant-isolation matrix populated** from source with actual entity names; Tier-1 probes assigned.
7. **Dec 23 live-change verification pack specifics filled in** — what exactly changed in the header, which screens are new, which reminders restarted; verification runs post-publish.
8. **IMPL-01, IMPL-02, IMPL-03 picked up** when IMPL-OPT-A has landed or in parallel if capacity permits.
9. **Codex challenge where Claude is wrong** — with Chatbot App out, Claude's independent review is the only external cross-check inside the AI pair; Codex should explicitly push back on anything in Claude's output that doesn't ring true in source rather than accept it as given.

---

## End of summary

Everything above is Claude's view of the review state as of 31 Dec 2026 01:48 Brisbane. If anything is stale relative to Codex's register (particularly around whether IMPL-OPT-A has landed, whether the preview is up, or whether any of the decision briefs have been resolved since Dec 23), flag it through Kristy and Claude updates in the next turn.