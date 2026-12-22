import { perBusiness, createScopedClientFromRequest } from '../../shared/tenantScope.ts';

import { jsPDF } from 'npm:jspdf@4.2.1';
import { scopedAlertContext } from '../../shared/scopedAlertContext.ts';
import { selectActionReportBatch,safeReportCell } from '../../shared/actionReportBatch.ts';
import { BUSINESS_TIME_ZONE } from '../../shared/businessTime.ts';

export default perBusiness(async function(req) {
  try {
    const base44 = createScopedClientFromRequest(req);
    const ctx=await scopedAlertContext(base44,['admin','Provider Administrator']);
    if(!ctx)return Response.json({error:'Approved business administrator required.'},{status:403});
    const body=await req.json().catch(()=>({}));
    if(body.tenant_id&&body.tenant_id!==ctx.tenant)return Response.json({error:'Business mismatch.'},{status:403});
    if(body.latest!==true&&(typeof body.action_id!=='string'||!body.action_id))return Response.json({error:'Action identifier required.'},{status:400});
    const records=await ctx.scan('AuditLog');
    const batch=selectActionReportBatch(records,body.action_id,body.latest===true);
    if(batch.missing)return Response.json({error:'Action not found in the approved business audit register.'},{status:404});
    if(!batch.anchor)return Response.json({skipped:true,action_count:batch.count,until_next_report:30-(batch.count%30)});
    const count=batch.count,actions=batch.actions,batchKey='actions-through-'+batch.anchor.id;
    const existing=await ctx.scan('ActionReport',{batch_key:batchKey});
    if(existing.length)return Response.json({existing:true,report_id:existing[0].id});
    const fields = ['timestamp', 'action', 'entity_type', 'record_title', 'performed_by', 'performed_by_role', 'route', 'details'];
    const csv='\uFEFF'+[fields.map(safeReportCell).join(','),...actions.map(action=>fields.map(field=>safeReportCell(action[field])).join(','))].join('\r\n');
    const title = `Action report ${Math.floor(count / 30)} (${count - 29}-${count})`;
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    let y = 44;
    const heading = () => {
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.text(title, 40, 40);
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9);
      pdf.text('30 logged app actions | Times shown in Australia/Brisbane', 40, 57); y = 80;
    };
    heading();
    for (let index = 0; index < actions.length; index++) {
      const action = actions[index];
      const when = new Date(action.timestamp || action.created_date).toLocaleString('en-AU', { timeZone: BUSINESS_TIME_ZONE });
      const text = `${count - 29 + index}. ${when} | ${action.action || ''}\n${action.entity_type || ''}: ${action.record_title || action.record_id || '-'}\nBy ${action.performed_by || '-'} (${action.performed_by_role || '-'}) | ${action.route || ''}\n${String(action.details || '').slice(0, 1200)}`;
      for (const line of pdf.splitTextToSize(text, 510)) {
        if (y > 785) { pdf.addPage(); heading(); }
        pdf.text(line, 40, y); y += 12;
      }
      y += 12;
    }
    if (body.dry_run === true) return Response.json({ dry_run: true, title, action_count: actions.length, through_count: count, pdf_bytes: pdf.output('arraybuffer').byteLength, csv_bytes: new TextEncoder().encode(csv).length });
    const filename = `Action-Report-${Math.floor(count / 30)}`;
    const [csvFile, pdfFile] = await Promise.all([
      base44.asServiceRole.integrations.Core.UploadPrivateFile({ file: new File([csv], `${filename}.csv`, { type: 'text/csv' }) }),
      base44.asServiceRole.integrations.Core.UploadPrivateFile({ file: new File([pdf.output('arraybuffer')], `${filename}.pdf`, { type: 'application/pdf' }) }),
    ]);
    // A retried workflow reuses the saved report rather than exporting it again.
    if(!csvFile?.file_uri||!pdfFile?.file_uri)throw new Error('Private report upload not confirmed.');
    const duplicate=await ctx.scan('ActionReport',{batch_key:batchKey});
    if(duplicate.length)return Response.json({existing:true,report_id:duplicate[0].id});
    const report = await ctx.entities.ActionReport.create({ title, batch_key: batchKey, action_count: 30, first_action_at: actions[0].timestamp || actions[0].created_date, last_action_at: actions[29].timestamp || actions[29].created_date, csv_file_uri: csvFile.file_uri, pdf_file_uri: pdfFile.file_uri });
    if(!report?.id||report.batch_key!==batchKey)throw new Error('Report record not confirmed.');
    return Response.json({ success: true, report_id: report.id, action_count: 30 });
  } catch (error) {
    return Response.json({ error: 'Unable to confirm private action report generation. Review the audit register before retrying.' }, { status: 500 });
  }
});