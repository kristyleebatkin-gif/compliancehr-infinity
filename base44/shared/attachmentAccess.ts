// Before a stored private file is attached to an email, confirm the sender may open that file.
// A file that belongs to a record must be readable by the sender under that record's own access
// rules. A file on no record is the sender's own fresh upload, whose address cannot be guessed.
const FILE_RECORDS = ['AuditChecklistFile', 'AuditEvidenceFile', 'Certificate', 'ComplianceChecklistEntry', 'EmergencyDocument', 'EmployeeDocument', 'FormsLibraryDocument', 'GoalProgressNote', 'IntakeDocument', 'ParticipantDocument', 'Receipt', 'SafetyCheck', 'StudioItem', 'VolunteerDocument'];
const rowsOf = (page: any) => Array.isArray(page) ? page : page?.items;

export async function attachmentAllowed(base44: any, fileUri: string): Promise<boolean> {
  if (typeof fileUri !== 'string' || !fileUri.trim()) return false;
  try {
    const checks = await Promise.all(FILE_RECORDS.map(async (name) => {
      const stored = rowsOf(await base44.asServiceRole.entities[name].filter({ file_uri: fileUri }, { limit: 1, fields: ['id'] }));
      if (!Array.isArray(stored)) return false;
      if (!stored.length) return true;
      const visible = rowsOf(await base44.entities[name].filter({ file_uri: fileUri }, { limit: 1, fields: ['id'] }));
      return Array.isArray(visible) && visible.length > 0;
    }));
    return checks.every(Boolean);
  } catch {
    return false;
  }
}
