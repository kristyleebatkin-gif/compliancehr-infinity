import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';

import * as XLSX from 'npm:xlsx@0.18.5';

import { approvedSafetyActor, safetyPages } from '../../shared/safetyReview.ts';
const SHEETS = {
  Incidents: { entity: 'Incident', columns: ['record_id','title','incident_id','date_occurred','time_occurred','date_reported','reported_by','received_by','participant_id','participant_name','staff_id','staff_name','location','category','severity','status','description','immediate_actions','hazards_identified','risk_assessment','control_measures','requires_ndis_report','requires_police'] },
  Investigations: { entity: 'Investigation', columns: ['record_id','title','investigation_id','incident_id','investigator','received_by','start_date','time','target_completion','status','incident_summary','evidence_reviewed','persons_interviewed','root_cause','findings','hazards_identified','risk_assessment','control_measures','recommendations','corrective_actions'] },
  Risks: { entity: 'Risk', columns: ['record_id','title','risk_id','report_type','description','hazards_identified','risk_assessment','control_measures','category','likelihood','consequence','rating','status','owner','mitigation_plan','control_measure_category','elimination_actions','minimise_actions','isolate_actions','staff_training_controls','compliance_controls','identified_date','review_date'] },
  TakeFive: { entity: 'TakeFive', columns: ['record_id','assessment_id','task','worker_name','supervisor','location','assessment_date','assessment_time','hazards_identified','potential_harm','likelihood','consequence','risk_rating','control_measures','residual_risk','safe_to_proceed','status'] },
  SafetyDocuments: { entity: 'SafetyDocument', columns: ['record_id','document_type','title','file_url','uploaded_date','uploaded_by','linked_entity_type','linked_entity_id','status','notes'] },
};

const pageItems = (page) => page?.items || page || [];

function toBase64(bytes) {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

async function appendDocumentIdentity(base44, workbook, title) {
  const providers = pageItems(await base44.asServiceRole.entities.Provider.filter({}, { sort: '-created_date', limit: 500 }));
  const provider = providers.find((item) => item.document_branding_active) || providers[0];
  const companyName = provider?.provider_name || 'ComplianceHR';
  const slogan = provider?.document_slogan || 'ComplianceHR | Governance. Assurance. Better Outcomes.';
  const logoUrl = provider?.logo_url || '';
  workbook.Props = { ...(workbook.Props || {}), Title: title, Subject: slogan, Author: companyName, Company: companyName };
  const identity = XLSX.utils.aoa_to_sheet([
    [companyName],
    [slogan],
    [],
    ['Document', title],
    ['Company logo', logoUrl || 'Not configured'],
    ['Generated', new Date().toISOString()],
  ]);
  identity['!cols'] = [{ wch: 22 }, { wch: 90 }];

  XLSX.utils.book_append_sheet(workbook, identity, 'Document Identity');
}

export default perBusiness(async function(req) {
  try {
    const base44 = createScopedClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json();
    if (!approvedSafetyActor(user, base44.businessId, body.tenant_id, true)) return Response.json({ error: 'Approved safety reviewer and selected business required.' }, { status: 403 });

    if (body.action === 'export' || body.action === 'template') {
      const workbook = XLSX.utils.book_new();
      let count = 0;
      for (const [sheetName, config] of Object.entries(SHEETS)) {
        const records = body.action === 'template'
          ? []
          : await safetyPages(base44.entities[config.entity]);
        count += records.length;
        const rows = records.map((record) => Object.fromEntries(config.columns.map((column) => [column, column === 'record_id' ? record.id : record[column] ?? ''])));
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows.length ? rows : [{}], { header: config.columns }), sheetName);
      }
      await appendDocumentIdentity(
        base44,
        workbook,
        body.action === 'template' ? 'Safety Register Template' : 'Safety Registers',
      );
      const output = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
      return Response.json({
        success: true,
        filename: `${body.action === 'template' ? 'ComplianceHR_Safety_Register_Template' : 'ComplianceHR_Safety_Registers'}_${new Date().toISOString().slice(0, 10)}.xlsx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: toBase64(new Uint8Array(output)),
        count,
      });
    }

    // The legacy import trusts arbitrary uploaded file references, arbitrary target IDs
    // and governed fields. Do not mutate regulated records until a verified staging/
    // reconciliation flow and authorisation for each row exist.
    return Response.json({ error: 'Bulk write import is paused pending file ownership and row-level review. Export and blank templates remain available; record or review entries in their original registers.' }, { status: 409 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Safety register operation failed' }, { status: 500 });
  }
});