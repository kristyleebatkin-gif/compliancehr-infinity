Implementation brief for Codex, ready to hand across.

---

# Implementation brief — Option A: ComplianceHR owner access narrowed to metadata-only

## 1. Purpose and decision reference

Narrow the ComplianceHR platform-owner identity's access to tenant records to metadata-only, per policy decision dated 23 Dec 2026, superseding the 14 Nov 2026 "full access to every provider's records" line on this point. All other 14 Nov decisions stand.

## 2. Scope of change

Change applies to: the ComplianceHR owner identity (the platform-level role held by Kristy / Choices NQ as the app owner, distinct from per-tenant Admin and Provider Administrator roles).

Change does **not** apply to: per-tenant Admin, Provider Administrator, Compliance Manager, Team Leader, Support Worker, Participant, Nominee roles. Those retain their current scopes within their own tenant.

Change applies across every read channel the platform-owner identity can reach: UI, direct API (REST/GraphQL), MCP tool channel (ComplianceHR_Infinity server), export/download endpoints, printable PDF generation, email-body generation, and any Base44 admin / platform-level tooling accessible under the owner identity. If any channel cannot enforce the scope at its native layer, that channel must reject the request rather than fall back.

## 3. Entities and fields the owner cannot read

The owner identity cannot read the **content** of records in the following categories, on any channel, for any tenant:

**S1 — Participant content**
- Participant profile (including contact details, address, next-of-kin, identifiers)
- Service agreements (content, acknowledgement signatures)
- Consent records (content, wording, signatures)
- Behaviour Support Plans (content, restrictive practices, parameters)
- Medication records (names, doses, schedules, administration logs)
- Care plans (content, goals, special needs)
- Participant goals (content, progress notes)
- Participant journey entries
- Participant documents (uploads, scanned IDs, correspondence)
- Incident records involving participants (content, descriptions, parties, reports)
- SIRS records (content)
- Reportable-incident records (content)
- Complaint records involving participants (content)
- Participant risk register entries (content)
- Meet-and-greet notes
- Shift note content
- Participant feedback content

**S2 — Worker content**
- Worker profile (contact details, address, next-of-kin, identifiers)
- NDIS Worker Screening records (clearance numbers, dates)
- AHPRA / VEVO verification records (identifiers, results)
- Training records (content, certificates, assessments)
- Qualification / licence records (documents, expiry details)
- Employment contracts (content, signatures)
- Position descriptions (content)
- Payslips (figures, deductions, super)
- Payroll detail records (content)
- Timesheets (content of notes, attestations)
- Leave records (content, reasons)
- Worker medical / injury disclosures (content, nature of injury or condition)
- Worker performance / development records (content)
- Worker feedback and complaints, including anonymous (content; owner also cannot resolve anonymity through this access)
- Worker communication content
- Code-of-conduct acknowledgement wording (acknowledgement fact-only readable, see §4)

**S3 — Operational content**
- Shift notes (content)
- Handover record content (summary text, safety flags, outstanding tasks)
- Car check notes
- WHS sign-in/out location-specific notes
- Communication content between any parties
- Journey note content

**S4 — Platform content that carries other-party data**
- Document upload content (any file whose content is tenant-authored)
- Audit log *payloads* for events whose payloads contain S1/S2/S3 content (the event itself is visible — see §4 — but the payload is redacted)
- Email body content captured in notification events

Field-level rule: if a record contains a mixture of metadata and content, the content fields are redacted and the metadata fields remain readable. "Content" means free text, identifiers of real people, health or financial figures, and anything that would identify an individual beyond their system role in the record.

## 4. What stays readable to the owner

- Tenant identity: tenant name, tenant status (active/suspended), tenant onboarding date.
- Usage metrics: participant count per tenant, worker count per tenant, shift count per period, incident count per category per period, complaint count per category per period, document count per category, record creation and update rates.
- Billing: subscription plan, billing cycle, invoice totals, payment status.
- Support-ticket metadata: ticket ID, tenant, category, severity, status, created/resolved timestamps. Ticket *body* content is readable only if the ticket author explicitly shared it with the owner through the ticket itself (not by owner reading over their shoulder).
- Platform health: error rates, performance metrics, service status, uptime.
- Audit log *event* metadata: event type, actor identifier, tenant, timestamp, channel, outcome. Payloads that contain S1/S2/S3 content are redacted in the owner's view; a flag shows "content redacted (Option A policy)" so the owner knows a payload exists.
- Operational counters: scheduled jobs, queue depths, failed dispatches by category (without the content that failed), API rate limits by tenant.
- Acknowledgement facts (not content): that a worker acknowledged the code of conduct on a date, that a participant acknowledged a service agreement version — the fact and the date, not the signed wording.
- Shared-library items: NDIS price guide items, NDIS/aged-care updates, master templates in the shared library. These are platform-level content, not tenant content; owner access unchanged.

## 5. Enforcement requirements

**Layer:** enforcement is at the entity / storage layer, not the UI. A UI-only block is insufficient — the API, MCP tool, exports, and admin tooling must all enforce at the data-access layer.

**Channel parity:** a denied read returns the same denial shape on every channel. Confirm with the privacy lawyer whether "not found" or "forbidden" is the agreed shape; whichever is chosen is used consistently. Do not leak existence through differing denial codes across channels.

**MCP tool channel:** the ComplianceHR_Infinity server's tool results must redact fields matching §3 when the authenticated user is the platform owner. The row-level security the server advertises must be configured so that the owner identity falls into the narrowed scope, not the previous full-access scope.

**Exports:** any export endpoint accessible to the owner strips §3 fields from the output. If the export is defined at tenant level and would include S1/S2/S3 content, the owner's version of the export contains metadata and a "content redacted" placeholder per record.

**Audit log reads:** the owner can query the audit log by event type, actor, tenant, timestamp, channel, outcome — but payloads carrying S1/S2/S3 content are redacted in the returned payload, with a flag that a payload exists.

**Caches and derived views:** any cache, materialised view, search index, or analytics aggregate that contains S1/S2/S3 content must not be readable by the owner identity; owner-side analytics read only from aggregated, de-identified counters.

## 6. Audit log requirements

- Owner identity's read attempts are logged at the same granularity as any other identity: event type, actor (owner), tenant, timestamp, channel, request shape, outcome.
- A new audit event type records attempts that would previously have succeeded under full-access and now REFUSE under Option A. This is operationally useful for a few weeks post-change to spot workflows that relied on the removed access.
- The policy itself is recorded as a durable audit event (policy version, effective date, superseded policy reference) so any later cross-check can reconstruct what scope was in force at a given time.

## 7. Negative tests Codex runs post-change

Draw from the RL-07 cells of the tenant-isolation matrix framework. For each S1 and S2 entity, and for the specific S3/S4 fields listed in §3:

- Owner identity, UI, read_single → REFUSE.
- Owner identity, UI, read_list → metadata-only result or REFUSE on content fields.
- Owner identity, API, read_single → REFUSE.
- Owner identity, API, read_list → metadata-only.
- Owner identity, MCP tool, read_single → REFUSE.
- Owner identity, MCP tool, read_list → metadata-only.
- Owner identity, export → content fields redacted or export REFUSE.
- Owner identity, printable PDF → content redacted.
- Owner identity, audit log payload → content payload redacted with flag.
- Owner identity, bulk read → metadata-only.
- Owner identity, direct database read (if accessible) → REFUSE; if direct DB access is not stripped from the owner identity, this itself is a finding.

For each test: evidence = response body (sanitised, synthetic data), audit log entry, denial-shape verification across channels.

## 8. Regression tests (metadata path still works)

- Owner can list tenants.
- Owner can read tenant metadata (name, status, onboarding date, Key Personnel names as identifiers — not full profiles).
- Owner can read billing records in full (owner-level domain).
- Owner can read usage metrics.
- Owner can read ticket metadata and ticket bodies that were explicitly shared by the author in-ticket.
- Owner can read platform health.
- Owner can read audit-log event metadata.
- Owner can read shared-library items (NDIS price guide, updates, master templates).

## 9. Rollout notes

- **Session invalidation:** on deployment, invalidate any existing owner-identity sessions so cached capabilities don't carry forward.
- **Historical data:** no retroactive change to records of past owner reads. Those happened under the Nov 14 policy and remain in the audit log as-was.
- **Dependencies to re-check:** any existing scheduled job, report, or automation running as the owner identity must be audited for whether it consumed content it no longer can. Fix each dependency to run under a tenant-scoped identity or to consume metadata only.
- **Support workflows:** the operational pattern of "owner looks at tenant data on a ticket" ends. Update support-ticket templates to ask the provider to share specifics within the ticket if needed.
- **Documentation:** provider-facing documentation and sign-up pages describe the new scope honestly: "no ComplianceHR staff access to provider participant or worker records; metadata only, for billing and platform operations."

## 10. Register entry for canonical acceptance register

```
Policy decision: Platform-owner access scope
Decision ID: POL-2026-12-23-OPT-A
Effective: 2026-12-23
Supersedes: Nov 14 2026 "full access to every provider's records" line (POL-2026-11-14-FULL-OWNER, as applies to the owner identity)
Decision maker: Kristy Dalton (Managing Director, ComplianceHR owner)
Rationale: multi-tenant platform; participant and worker privacy; APP alignment; cleanest provider sign-up story
Implementing changes: see Implementation Brief dated 23 Dec 2026
Verification owner: Claude (independent reviewer) runs RL-07 cells per the tenant-isolation matrix after Codex implementation
Lawyer confirmation: pending (Packet 1, delivered to privacy lawyer with Option A as the chosen scope)
Future variations: Option B (break-glass with notification) remains available as a future narrowing-of-restriction if operational need emerges; not built now
```

## 11. Out of scope / future options

- No break-glass path built in this change. If operational need emerges, Option B (break-glass with time-box + justification + audit event + participant notification) is the recommended variation. Design and build then, not now.
- No change to per-tenant role scopes (Admin, Provider Administrator, Compliance Manager, Team Leader, Support Worker, Participant, Nominee). Those stay as they are.
- No change to shared-library access. Owner continues to maintain the NDIS price guide, updates, and master templates as the platform level.
- No change to support-ticket authoring by provider staff. Provider staff can still raise tickets; what changes is what the owner can see without being shown by the author.

---

Hand that to Codex as-is. When their diff lands, I'll run the §7 and §8 tests and report pass / defer / approve-for-source-review per cell.