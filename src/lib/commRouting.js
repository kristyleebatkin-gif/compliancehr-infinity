import { base44 } from '@/api/base44Client';
import { actorScope, requireSameActor } from './workflowUiReceipts';
import { readScopedRecord, confirmScopedCreate, createLinkedRecordOnce } from './shiftNoteReviewActions';

const today = () => new Date().toISOString().slice(0, 10);
async function routingContext(record, context = {}) {
  const scope = context.scope || actorScope(await base44.auth.me());
  const verifyScope = context.verifyScope || (() => requireSameActor(base44, scope));
  const expected = Object.fromEntries(['entry_kind','person_name','body','subject'].filter(key => record?.[key] !== undefined).map(key => [key,record[key]]));
  const source = await readScopedRecord(base44.entities.CommunicationEntry,record?.id,scope,verifyScope,expected);
  return { scope, verifyScope, source };
}
// The register entry is evidence only when its persisted source link is read back.
export async function logCommunicationRegister(record, context = {}) {
  try {
    const {scope,verifyScope,source}=await routingContext(record,context);
    const values = {
      register_type: 'Communication Register',
      entry_title: source.subject || source.entry_kind || 'Communication entry',
      entry_id: source.id,
      description: [source.entry_kind, source.note_type, source.person_name].filter(Boolean).join(' - '),
      linked_entity_type: 'CommunicationEntry',
      linked_entity_id: source.id,
      status: 'Recorded',
      recorded_date: source.entry_date || today(),
      owner: source.sender_name || '',
    };
    const outcome=await createLinkedRecordOnce({dao:base44.entities.Register,values,scope,verifyScope,
      query:{register_type:values.register_type,linked_entity_type:values.linked_entity_type,linked_entity_id:values.linked_entity_id}});
    return {confirmed:true,created:outcome.created};
  } catch { return { confirmed: false }; }
}

// Each route is separately verified. A partial route never makes the original note unsaved.
export async function routeDiaryEntry(record, context = {}) {
  const failures = [];
  let source,scope,verifyScope;
  try { ({source,scope,verifyScope}=await routingContext(record,context)); }
  catch { return {failures:['Related records withheld because the source communication could not be independently confirmed']}; }
  const register = await logCommunicationRegister(source,{scope,verifyScope});
  if (!register.confirmed) failures.push('Communication register recording could not be confirmed');
  else if (!register.created) failures.push('Communication register linked record already exists; review rather than duplicate');
  const linkedCreate = async (entity,values,query) => {
    const outcome=await createLinkedRecordOnce({dao:base44.entities[entity],values,query,scope,verifyScope});
    if (!outcome.created) failures.push('Related ' + entity + ' record already exists; review it rather than creating another');
    return outcome.record;
  };
  const registerCreate = values => linkedCreate('Register',values,{register_type:values.register_type,linked_entity_type:values.linked_entity_type,linked_entity_id:values.linked_entity_id});
  const noteType = source.note_type || '';
  const subject = source.subject || noteType;
  const body = source.body || '';
  const date = source.entry_date || today();
  const person = source.person_name || '';
  try {
    if (noteType === 'Employee Incident') {
      await linkedCreate('Incident', {
        title: subject, severity: 'Medium', date_occurred: date, reported_by: source.sender_name || '',
        participant_name: person, description: body, source_entity_type: 'Communication Diary',
        source_entity_id: source.id, source_form_title: 'Employee Incident (Communication Centre)',
      }, {source_entity_type:'Communication Diary',source_entity_id:source.id});
    } else if (noteType === 'Feedback Form') {
      // Current Feedback schema has no source-note ID. If any prior routing may
      // have happened, do not create an unlinked second record.
      if (!register.confirmed || !register.created) throw new Error('Prior feedback route needs manual reconciliation.');
      await confirmScopedCreate({dao:base44.entities.Feedback,scope,verifyScope,values:{
        type:'Feedback',subject,message:body,submitted_by:source.sender_name || '',received_via:'Communication Centre',received_date:date,
      }});
      await registerCreate({
        register_type:'Feedback Register',entry_title:subject,entry_id:source.id,linked_entity_type:'CommunicationEntry',
        linked_entity_id:source.id,status:'Received',recorded_date:date,owner:source.sender_name || '',
      });
      failures.push('Feedback record confirmed; durable source linkage requires manual review');
    } else if (noteType === 'Issue or Concern Report') {
      await linkedCreate('Risk', {
        title: subject.startsWith('Issue or Concern Report') ? subject : `Issue or Concern: ${subject}`,
        report_type:'Risk',description:body,category:'Operational',rating:'Medium',status:'Identified',
        owner:source.sender_name || '',identified_date:date,source_entity_type:'Issue or Concern Report',
        source_entity_id:source.id,source_form_title:'Issue or Concern Report (Communication Centre)',
      }, {source_entity_type:'Issue or Concern Report',source_entity_id:source.id});
      await registerCreate({
        register_type:'Issue Concern Register',entry_title:subject,entry_id:source.id,linked_entity_type:'CommunicationEntry',
        linked_entity_id:source.id,status:'Identified',recorded_date:date,owner:source.sender_name || '',
      });
    } else if (noteType === 'Change Request') {
      // Legacy change-request tasks may lack a source link. An existing prior
      // communication route therefore needs reconciliation, not another task.
      if (!register.confirmed || !register.created) throw new Error('Prior change-request route needs manual reconciliation.');
      const responsible = (source.staff_involved || [])[0] || source.sender_name || '';
      let responsibleEmails=[];
      if (responsible) {
        await verifyScope();
        const page=await base44.entities.StaffProfile.filter({full_name:responsible,tenant_id:scope.tenantId},{limit:2,fields:['id','full_name','email','tenant_id']});
        await verifyScope();
        if (!Array.isArray(page?.items) || page.has_more || page.items.length!==1 || page.items[0].tenant_id!==scope.tenantId ||
          page.items[0].full_name!==responsible || !page.items[0].email) throw new Error('Ambiguous responsible staff member.');
        responsibleEmails=[page.items[0].email];
      }
      await linkedCreate('TodoTask',{
        title:subject,module:'Communications',task_date:date,due_date:'',responsible:responsible?[responsible]:[],
        responsible_emails:responsibleEmails,important_info:body,shared_by:source.sender_name||'',
        linked_entity_type:'CommunicationEntry',linked_entity_id:source.id,
      }, {module:'Communications',linked_entity_type:'CommunicationEntry',linked_entity_id:source.id});
    }
  } catch {
    failures.push('Related ' + noteType + ' record could not be confirmed; review the appropriate register before retrying');
  }
  return {failures,registerCreated:register.created===true,registerConfirmed:register.confirmed===true};
}
