import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';

const ENTITY_NAMES = new Set(['Incident', 'Investigation', 'Risk', 'TakeFive', 'SafetyDocument']);
import { approvedSafetyActor, safetyRecord, safetyPages, SAFETY_REVIEW_ROLES, prepareIncidentFollowUp } from '../../shared/safetyReview.ts';

function registerType(entityType, record) {
  if (entityType === 'Incident') return 'Incident Register';
  if (entityType === 'Investigation') return 'Investigation Register';
  if (entityType === 'TakeFive') return 'Take Five Register';
  if (entityType === 'Risk') {
    if (record.report_type === 'Hazard') return 'Hazard Register';
    if (record.report_type === 'Near Miss') return 'Near Miss Register';
    return 'Risk Register';
  }
  const documentType = String(record.document_type || '');
  if (documentType === 'Incident Report') return 'Incident Register';
  if (documentType === 'Investigation Report') return 'Investigation Register';
  if (documentType === 'Near Miss Report') return 'Near Miss Register';
  if (documentType === 'Hazard Report' || documentType === 'Daily Vehicle Check') return 'Hazard Register';
  if (documentType === 'Take Five Assessment') return 'Take Five Register';
  return 'Risk Register';
}

function recordSummary(entityType, record) {
  const title = String(record.title || record.task || record.document_type || entityType);
  const entryId = String(record.incident_id || record.investigation_id || record.risk_id || record.assessment_id || record.id || '');
  const description = String(record.description || record.findings || record.hazards_identified || record.notes || '');
  const status = String(record.status || record.rating || record.risk_rating || 'Recorded');
  const recordedDate = String(record.date_occurred || record.start_date || record.identified_date || record.assessment_date || record.uploaded_date || new Date().toISOString().slice(0, 10));
  const owner = String(record.reported_by || record.investigator || record.owner || record.worker_name || record.uploaded_by || '');
  return { title, entryId, description, status, recordedDate, owner };
}

export default perBusiness(async function(req) {
  try {
    const base44 = createScopedClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    if (!approvedSafetyActor(user, base44.businessId, body.tenant_id, body.action === 'prepareFollowUp')) return Response.json({ error: 'Approved access and the selected business are required.' }, { status: 403 });
    if (body.action === 'prepareFollowUp') return Response.json(await prepareIncidentFollowUp(base44.asServiceRole.entities, user, String(body.record_id || '')));
    const entityType = String(body.entity_type || '');
    const recordId = String(body.record_id || '');
    if (!ENTITY_NAMES.has(entityType) || !recordId) {
      return Response.json({ error: 'A supported entity_type and record_id are required.' }, { status: 400 });
    }

    // Never lift record access for another reporter or for a read-only role.
    const record = await safetyRecord(base44.asServiceRole.entities, entityType, recordId, user);
    if (entityType === 'Incident') {
      const participantId = String(record.participant_id || '');
      const staffId = String(record.staff_id || '');
      let participantConsent = 'Audit declined';
      let staffConsent = 'Audit declined';
      if (participantId) {
        try {
          const participant = await base44.asServiceRole.entities.ParticipantProfile.get(participantId);
          participantConsent = participant.audit_consent || 'Audit declined';
        } catch {
          participantConsent = 'Audit declined';
        }
      }
      if (staffId) {
        try {
          const staff = await base44.asServiceRole.entities.StaffProfile.get(staffId);
          staffConsent = staff.audit_consent || 'Audit declined';
        } catch {
          staffConsent = 'Audit declined';
        }
      }
      await base44.asServiceRole.entities.Incident.update(recordId, {
        participant_audit_consent: participantConsent,
        staff_audit_consent: staffConsent,
      });
      record.participant_audit_consent = participantConsent;
      record.staff_audit_consent = staffConsent;
    }
    const summary = recordSummary(entityType, record);
    const payload = {
      register_type: registerType(entityType, record),
      entry_title: summary.title,
      entry_id: summary.entryId || recordId,
      description: summary.description,
      linked_entity_type: entityType,
      linked_entity_id: recordId,
      status: summary.status,
      recorded_date: summary.recordedDate,
      owner: summary.owner,
    };
    const matches = await safetyPages(base44.asServiceRole.entities.Register, {
      linked_entity_type: entityType, linked_entity_id: recordId,
    });
    if (matches.length > 1) throw new Error('Duplicate register links require review.');
    const existing = matches[0];
    const saved = existing ? await base44.asServiceRole.entities.Register.update(existing.id, payload) : await base44.asServiceRole.entities.Register.create(payload);
    if (!saved?.id) throw new Error('Register synchronization not confirmed.');
    const result = { success: true, register_id: saved.id, notified: 0, emailed: 0, email_failures: [], notification_failures: 0, audit_confirmed: false };
    // An existing registration is not a new alert. Never replay a bulk email on a refresh.
    if (!existing && body.notify !== false) {
      try {
        const users = await safetyPages(base44.asServiceRole.entities.User, { role: { $in: SAFETY_REVIEW_ROLES }, account_status: 'Active', access_approved: true });
        const sent = new Set();
        for (const administrator of users.filter(candidate => SAFETY_REVIEW_ROLES.includes(candidate.role) && candidate.account_status === 'Active' && candidate.access_approved === true && candidate.email && candidate.id)) {
          const message = 'A safety record requires review. Sign in to the restricted safety register.';
          try {
            const notification = await base44.asServiceRole.entities.Notification.create({
              type: entityType === 'Incident' ? 'Incident Escalation' : 'General',
              recipient: administrator.email, recipient_id: administrator.id, organisation_id: administrator.organisation_id || administrator.data?.organisation_id,
              message, read: false, linked_entity_type: entityType, linked_entity_id: recordId,
            });
            if (!notification?.id) throw new Error('Notification not confirmed.');
            result.notified++;
          } catch { result.notification_failures++; }
          if (sent.has(administrator.email.toLowerCase())) continue;
          sent.add(administrator.email.toLowerCase());
          try {
            await base44.asServiceRole.integrations.Core.SendEmail({ to: administrator.email, subject: '[ComplianceHR] Safety record for review', body: message, from_name: 'ComplianceHR' });
            result.emailed++;
          } catch { result.email_failures.push('Email not confirmed'); }
        }
      } catch { result.notification_failures++; }
    }
    try {
      const audit = await base44.asServiceRole.entities.AuditLog.create({
        action: existing ? 'Update' : 'Create', entity_type: entityType, record_id: recordId,
        record_title: entityType + ' register entry', performed_by: user.full_name || user.email || user.id,
        details: 'Register synchronized. Notification records: ' + result.notified + '; email calls returned: ' + result.emailed + '.',
      });
      result.audit_confirmed = !!audit?.id;
    } catch { /* primary register receipt is retained */ }
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Safety event could not be processed' }, { status: 500 });
  }
});