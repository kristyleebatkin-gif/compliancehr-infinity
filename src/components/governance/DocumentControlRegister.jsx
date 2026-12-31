import React, { useEffect, useRef, useState } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import DocumentControlForm from '@/components/governance/DocumentControlForm';
import { DOCUMENT_NUMBERING_RULES } from '@/lib/documentNumberingRules';
import { DOCUMENT_STATUSES } from '@/lib/governanceFramework';
import { fetchAllRecords } from '@/lib/csvExport';
import { Loader2, Pencil, Plus } from 'lucide-react';
import { readDashboardCollection } from '@/lib/dashboardRecords';
import { useRole } from '@/lib/useRole';
import { canEditDocumentDraft, countVersionAcknowledgements, documentControlScope, sameDocumentScope, confirmDocumentDraft, DocumentWriteUncertain } from '@/lib/documentControlSafety';

export default function DocumentControlRegister() {
  const {user,can}=useRole();
  const scope=can('governance')?documentControlScope(user):null;
  if(!scope)return <p role="alert" className="text-sm">Approved tenant governance access is required.</p>;
  return <ScopedDocumentControlRegister key={JSON.stringify(scope)} scope={scope}/>;
}
function ScopedDocumentControlRegister({scope}) {
  const [items, setItems] = useState(null);
  const [status, setStatus] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [ackRows, setAckRows] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [loadError,setLoadError] = useState('');

  const [notice,setNotice]=useState('');
  const [writeBlocked,setWriteBlocked]=useState(false);
  const blocked=useRef(false), reviewPending=useRef(false), loading=useRef(false), loadSequence=useRef(0);
  const lockWrites=()=>{blocked.current=true;setWriteBlocked(true);};
  const load = async () => {
    const seq=++loadSequence.current;loading.current=true;setItems(null);setLoadError('');
    try {
    const me = await base44.auth.me();
    const own = me?.tenant_id || me?.data?.tenant_id;
    if (!sameDocumentScope(scope,documentControlScope(me)) || !own || me.account_status !== 'Active' || me.access_approved !== true ||
      (me.tenant_id && me.data?.tenant_id && me.tenant_id !== me.data.tenant_id) ||
      me.platform_access_scope === 'metadata_owner' || me.data?.platform_access_scope === 'metadata_owner') {
      throw new Error('Verified business access is required.');
    }
    const query = { tenant_id:own, ...(status === 'all' ? {} : { status }) };
    const rows=await fetchAllRecords(base44.entities.DocumentControl,query,'-updated_date');
    if (rows.some(row=>row.tenant_id!==own)) throw new Error('Document register scope not confirmed.');
    let acknowledged=null;
    try {
      const count=await base44.entities.PolicyAcknowledgement.count({tenant_id:own});
      const read=await readDashboardCollection(options=>base44.entities.PolicyAcknowledgement.filter({tenant_id:own},{...options,sort:'id',fields:['id','tenant_id','policy_id','policy_version','staff_user_id','acknowledged_date']}),{pageSize:100,maxPages:20});
      if (!read.error && Number.isSafeInteger(count) && count===read.items.length && read.items.every(row=>row.tenant_id===own)) acknowledged=read.items;
    } catch { /* A denied or partial read is unknown, never zero. */ }
    const confirmedActor=await base44.auth.me();
    if(!sameDocumentScope(scope,documentControlScope(confirmedActor)))throw new Error('Business access changed.');
    const latest=getClientTenantContext();
    if(latest.tenantId!==own || latest.user?.id!==me.id) throw new Error('Business access changed.');
    if(seq!==loadSequence.current)return false;
    setTenant(own);setAckRows(acknowledged);setItems(rows);return true;
    } catch {
      if(seq===loadSequence.current){setItems([]);setAckRows(null);setLoadError('The controlled document register could not be confirmed. Refresh and retry.');}
      return false;
    } finally {if(seq===loadSequence.current)loading.current=false;}
  };

  useEffect(() => {
    load();
    return ()=>{loadSequence.current+=1;};
  }, [status]);

  const unavailable=()=>!scope.canManage||!tenant||!items||Boolean(loadError)||loading.current||blocked.current||reviewPending.current||formOpen;
  const openNew = () => { if(unavailable())return;setEditing(null); setFormOpen(true); };
  const openEdit = (item) => { if(unavailable()||!canEditDocumentDraft(item)||!items.some(row=>row.id===item.id))return; setEditing(item); setFormOpen(true); };
  const onSaved=async()=>{setNotice('The exact saved draft was independently read back.');await load();};
  const submitReview = async (item) => {
    if(unavailable()||!canEditDocumentDraft(item)||!items.some(row=>row.id===item.id))return;
    reviewPending.current=true;setBusyId(item.id);setNotice('');
    try {
      await confirmDocumentDraft(base44,scope,item,null,{review:true});
      setNotice('The exact document version was independently confirmed in Review.');
      await load();
    } catch(error) {
      if(error instanceof DocumentWriteUncertain) {lockWrites();setNotice(error.message);}
      else setNotice('Review was not submitted. Refresh the register and check the version and access.');
    } finally {reviewPending.current=false;setBusyId(null);}
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#0A2B6D] bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#5A00D6]">Document Control Register</p>
          <Button size="sm" variant="outline" onClick={load} disabled={Boolean(busyId)||formOpen||items===null}>Refresh</Button>
          <Select disabled={Boolean(busyId)||formOpen} value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-8 w-[170px] text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {DOCUMENT_STATUSES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Button size="sm" onClick={openNew} disabled={unavailable()}><Plus className="h-4 w-4" />New controlled document</Button>
      </div>

      <p className="rounded-xl border-2 border-[#0A2B6D] bg-[#F5F0FF] px-3 py-2 text-[11px] font-semibold text-[#0A2B6D]">
        New documents are created in Draft. Scoped document-ID checks detect visible conflicts, not guaranteed uniqueness. The editor locks versions on submission for review. Approval, archive and revision transitions are held until the governed release path is verified; the approved version stays unchanged.
      </p>

      {notice && <p role="status" className="text-sm">{notice}</p>}
      {writeBlocked && <p role="alert" className="text-sm text-destructive">A write is uncertain. New edits and review submissions remain locked in this open register, even after refresh. Independently reconcile the record before reopening to make changes.</p>}
      {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
      <details className="rounded-xl border border-border p-3">
        <summary className="cursor-pointer text-sm font-semibold">Document numbering and version control rules</summary>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">{DOCUMENT_NUMBERING_RULES.map((rule) => <li key={rule}>{rule}</li>)}</ul>
      </details>

      {items === null ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : items.length === 0 && !loadError ? (
        <div className="rounded-2xl border-2 border-dashed border-[#C084FC] bg-[#F5F0FF] p-8 text-center">
          <p className="text-sm font-bold text-[#0A2B6D]">No controlled documents recorded yet</p>
          <p className="mx-auto mt-1 max-w-xl text-xs font-medium text-[#0A2B6D]">
            Record each policy, procedure and form with its document ID, owner, version and review date so approval
            history and superseded versions stay auditable.
          </p>
          <Button size="sm" className="mt-3" onClick={openNew} disabled={unavailable()}><Plus className="h-4 w-4" />Add the first document</Button>
        </div>
      ) : (
        <div className="grid gap-2 lg:grid-cols-2">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl border-2 border-[#0A2B6D] bg-white p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#5A00D6]">
                    {item.document_id} · {item.document_category}
                  </p>
                  <p className="text-sm font-extrabold text-[#0A2B6D]">{item.title}</p>
                  <p className="text-[11px] font-semibold text-[#0A2B6D]">
                    {item.version} · {item.status}
                    {item.business_unit ? ` · ${item.business_unit}` : ''}
                  </p>
                </div>
                <Button size="sm" variant="outline" disabled={unavailable()||!canEditDocumentDraft(item)} onClick={() => openEdit(item)}><Pencil className="h-3.5 w-3.5" />{canEditDocumentDraft(item) ? 'Edit draft' : 'Version locked'}</Button>
              </div>

              <p className="mt-1.5 text-[11px] font-medium text-[#0A2B6D]">
                Owner: {item.owner || 'unassigned'} · Approved by: {item.approved_by || 'not approved'}
                {item.approval_date ? ` (${item.approval_date})` : ''}
              </p>
              <p className="text-[11px] font-medium text-[#0A2B6D]">
                Review: {item.review_date || 'not scheduled'}
                {item.superseded_version ? ` · Superseded by ${item.superseded_version}` : ''}
              </p>

              <p className="mt-2 text-xs font-semibold text-muted-foreground">
                Version-specific recorded acknowledgements: {countVersionAcknowledgements(item,ackRows,tenant) ?? 'Not verified'}.
                Workforce coverage is not verified; no percentage is estimated.
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {item.status==='Draft' && <Button size="sm" variant="secondary" disabled={unavailable()||Boolean(busyId)} onClick={()=>submitReview(item)}>{busyId===item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin"/> : null}Submit for review</Button>}
                {item.status==='Review' && <Button size="sm" disabled>Approval — governed release pending</Button>}
                {item.status==='Approved' && <Button size="sm" variant="outline" disabled>New version / archive — governed release pending</Button>}
              </div>
            </div>
          ))}
        </div>
      )}

      <DocumentControlForm
        open={formOpen}
        onOpenChange={setFormOpen}
        record={editing}
        scope={scope}
        onSaved={onSaved}
        onUncertain={lockWrites}
      />
    </div>
  );
}
