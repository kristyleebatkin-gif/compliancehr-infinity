// A keyword match is a suggestion, not clinical assessment or authority to sign off.
// These follow-ups are only created after a confirmed participant note is saved.
export async function createShiftNoteReviewActions({ entities, analysis, noteId, noteText, issuesText = '', participantName, staffName = '', entryDate, autoCreateActions = false, autoCreateRisks = false, now = new Date(), newId = () => crypto.randomUUID() }) {
  const result = { risksCreated: 0, actionsCreated: 0, shiftTasksClosed: 0, failures: [] };
  if (!autoCreateActions && !autoCreateRisks) return result;
  if (!noteId || !participantName?.trim() || !noteText?.trim()) {
    result.failures.push('Follow-ups withheld until a participant note is confirmed saved.');
    return result;
  }
  const day = date => date.toLocaleDateString('en-CA', { timeZone: 'Australia/Brisbane' });
  const date = entryDate || day(now);
  const text = [noteText, issuesText].filter(Boolean).join('\n');
  const responsible = staffName?.trim() || '';
  const confirm = async (entity, data, type, label) => {
    try {
      const saved = await entities[entity].create(data);
      if (!saved?.id) throw new Error('No record identifier returned');
      result[type] += 1;
    } catch {
      result.failures.push(label + ': creation not confirmed. Review the register before retrying.');
    }
  };
  if (autoCreateRisks) for (const risk of analysis.detectedRisks) {
    const id = 'RSK-SN-' + newId();
    await confirm('Risk', {
      title: risk.label + ' — ' + participantName, report_type: 'Risk', risk_id: id, document_number: id,
      participant_name: participantName, category: risk.category, rating: risk.rating,
      status: 'Identified', owner: responsible, identified_date: date,
      description: 'Keyword suggestion, unassessed; review context and proposed rating. Signal: ' + risk.keyword + '\n' + text,
      source_entity_type: 'CommunicationEntry', source_entity_id: noteId,
    }, 'risksCreated', risk.label);
  }
  if (autoCreateActions) for (const action of analysis.detectedActions) {
    const due = day(new Date(+now + (action.daysDue || 2) * 86400000));
    await confirm('TodoTask', {
      title: action.title + ' — ' + participantName, task_type: 'Review Reminder', module: 'Shift Notes',
      assigned_to: responsible, task_date: date, due_date: due, priority: action.priority || 'High',
      status: 'Pending', notes: 'Suggested follow-up; review note and confirm responsibility: ' + action.phrase + '\n' + text,
      linked_entity_type: 'CommunicationEntry', linked_entity_id: noteId,
    }, 'actionsCreated', action.title);
  }
  // Do not close any roster task or apply a signature from a free-text note.
  return result;
}
