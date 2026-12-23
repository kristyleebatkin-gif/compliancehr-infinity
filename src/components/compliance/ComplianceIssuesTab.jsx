import { confirmDelete } from '@/lib/confirmDelete';
import React, { useState, useEffect, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { statusTone } from '@/lib/statusStyles';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import EmptyState from '@/components/EmptyState';
import StatCard from '@/components/StatCard';
import IssueLogDialog from '@/components/compliance/IssueLogDialog';
import IssueResolveDialog from '@/components/compliance/IssueResolveDialog';
import { downloadComplianceIssuesReport } from '@/lib/complianceIssuesPdf';
import { nextIssueId } from '@/lib/complianceIssues.js';
import { downloadCsv, fetchAllRecords } from '@/lib/csvExport';
import BulkEditBar from '@/components/documents/BulkEditBar';
import { Checkbox } from '@/components/ui/checkbox';
import IssueCategoryChart from '@/components/compliance/IssueCategoryChart';
import IssueReportDialog from '@/components/compliance/IssueReportDialog';
import { Plus, Download, ClipboardCheck, History, Trash2, ListChecks, FileSpreadsheet, FileText } from 'lucide-react';
import { format } from 'date-fns';
import {useRole} from '@/lib/useRole';
import {useToast} from '@/components/ui/use-toast';
import {readSafetyRegister} from '@/lib/safetyRegisterRead';

const CSV_COLUMNS = [
  { key: 'issue_id', label: 'Issue ID' },
  { key: 'title', label: 'Title' },
  { key: 'category', label: 'Category' },
  { key: 'source', label: 'Source' },
  { key: 'priority', label: 'Priority' },
  { key: 'status', label: 'Status' },
  { key: 'date_logged', label: 'Date Logged' },
  { key: 'logged_by', label: 'Logged By' },
  { key: 'assigned_to', label: 'Assigned To' },
  { key: 'target_date', label: 'Target Date' },
  { key: 'resolution_action', label: 'Resolution Action' },
  { key: 'resolved_by', label: 'Resolved By' },
  { key: 'resolved_date', label: 'Resolved On' },
  { key: 'verified_by', label: 'Verified By' },
];

export default function ComplianceIssuesTab() {
  const {user}=useRole();
  const {toast}=useToast();
  const [assignment,setAssignment]=useState(null);
  const [ownerId,setOwnerId]=useState('');
  const [owners,setOwners]=useState([]);
  const [ownerLoading,setOwnerLoading]=useState(false);
  const [ownerError,setOwnerError]=useState('');
  const [loadError,setLoadError]=useState(false);
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [logOpen, setLogOpen] = useState(false);
  const [resolveIssue, setResolveIssue] = useState(null);
  const [historyIssue, setHistoryIssue] = useState(null);
  const [quickResolve, setQuickResolve] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [applying, setApplying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setIssues(await readSafetyRegister(base44.entities.ComplianceIssue,{},'-created_date'));
      setLoadError(false);
    } catch {setIssues([]);setLoadError(true);} finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openAssignment=async issue=>{
    setAssignment(issue);setOwnerLoading(true);setOwners([]);setOwnerId('');setOwnerError('');
    try{
      const {data}=await base44.functions.invoke('complianceIssueReminders',{action:'list_owners'});
      if(!data?.ok||!Array.isArray(data.owners))throw new Error('Responsible accounts unavailable.');
      setOwners(data.owners);
      const existing=data.owners.find(a=>a.email===issue.assigned_to);
      setOwnerId(existing?.id||'');
    }catch(error){setOwnerError(error.response?.data?.error||error.message);}
    finally{setOwnerLoading(false);}
  };
  const saveAssignment=async()=>{
    if(!assignment)return;
    setOwnerLoading(true);setOwnerError('');
    try{
      const {data}=await base44.functions.invoke('complianceIssueReminders',{action:'assign_issue',issue_id:assignment.id,owner_id:ownerId,expected_owner:String(assignment.assigned_to||'')});
      if(!data?.ok)throw new Error(data?.error||'Assignment not confirmed');
      toast({title:'Issue assignment updated',description:'Overdue reminders use the confirmed account.'});
      setAssignment(null);await load();
    }catch(error){setOwnerError(error.response?.data?.error||error.message);}
    finally{setOwnerLoading(false);}
  };

  const counts = {
    total: issues.length,
    open: issues.filter((i) => i.status === 'Open').length,
    progress: issues.filter((i) => i.status === 'In Progress').length,
    resolved: issues.filter((i) => ['Resolved', 'Closed'].includes(i.status)).length,
  };

  const filtered = statusFilter === 'all' ? issues : issues.filter((i) => i.status === statusFilter);

  const markInProgress = async (issue) => {
    await base44.entities.ComplianceIssue.update(issue.id, {
      status: 'In Progress',
      status_log: [issue.status_log, `${new Date().toISOString().slice(0, 10)} — ${issue.status} → In Progress`].filter(Boolean).join('\n'),
    });
    await load();
  };

  const toggleRow = (id) => setSelectedIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const allShownSelected = filtered.length > 0 && filtered.every((i) => selectedIds.includes(i.id));
  const toggleAll = () => setSelectedIds(allShownSelected ? [] : filtered.map((i) => i.id));

  const bulkApply = async ({ status }) => {
    if (!selectedIds.length) return;
    setApplying(true);
    try {
      const rows = issues.filter((i) => selectedIds.includes(i.id)).map((issue) => ({
        id: issue.id,
        status,
        status_log: [issue.status_log, `${new Date().toISOString().slice(0, 10)} — ${issue.status} → ${status} (bulk)`].filter(Boolean).join('\n'),
        ...(status === 'Resolved' || status === 'Closed' ? { resolved_date: new Date().toISOString() } : {}),
      }));
      await base44.entities.ComplianceIssue.bulkUpdate(rows);
      setSelectedIds([]);
      await load();
    } finally {
      setApplying(false);
    }
  };

  const exportCsv = async () => {
    const rows = await fetchAllRecords(base44.entities.ComplianceIssue);
    downloadCsv('compliance-issues-register.csv', CSV_COLUMNS, rows);
  };

  if (loading) {
    return <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" /></div>;
  }

  if(loadError)return <Card><CardContent className="space-y-3 p-5" role="alert"><p>Compliance issue records unavailable. Counts and reports cannot be confirmed.</p><Button variant="outline" onClick={load}>Retry</Button></CardContent></Card>;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total issues" value={counts.total} tone="violet" icon={ListChecks} />
        <StatCard label="Open" value={counts.open} tone="amber" icon={ListChecks} />
        <StatCard label="In progress" value={counts.progress} tone="blue" icon={ListChecks} />
        <StatCard label="Resolved" value={counts.resolved} tone="emerald" icon={ClipboardCheck} />
      </div>

      <IssueCategoryChart />

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setLogOpen(true)}><Plus className="mr-2 h-4 w-4" /> Log compliance issue</Button>
        <Button variant="outline" onClick={() => setReportOpen(true)}><FileText className="mr-2 h-4 w-4" /> Report with filters</Button>
        <Button variant="outline" onClick={() => downloadComplianceIssuesReport(issues)}><Download className="mr-2 h-4 w-4" /> Download report (PDF)</Button>
        <Button variant="outline" onClick={exportCsv}><FileSpreadsheet className="mr-2 h-4 w-4" /> Export CSV</Button>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {['Open', 'In Progress', 'Resolved', 'Closed'].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={ListChecks} modulePath="/compliance" title="No compliance issues yet" message="Log the first compliance issue so it can be documented, resolved and reported." action={<Button onClick={() => setLogOpen(true)}><Plus className="mr-2 h-4 w-4" /> Log issue</Button>} />
      ) : (
        <Card>
          {selectedIds.length > 0 && (
            <div className="border-b border-border/50 p-3">
              <BulkEditBar
                count={selectedIds.length}
                applying={applying}
                onApply={bulkApply}
                onClear={() => setSelectedIds([])}
                options={[
                  { value: 'In Progress', label: 'Mark In Progress' },
                  { value: 'Resolved', label: 'Approve (mark Resolved)' },
                  { value: 'Closed', label: 'Close' },
                  { value: 'Open', label: 'Reopen' },
                ]}
              />
            </div>
          )}
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-4 py-3 w-10"><Checkbox checked={allShownSelected} onCheckedChange={toggleAll} aria-label="Select all shown" /></th>
                    <th className="px-4 py-3">Issue</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Resolved by</th>
                    <th className="px-4 py-3">Resolved on</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((issue) => (
                    <tr key={issue.id} className={`border-b border-border/50 hover:bg-muted/30 ${selectedIds.includes(issue.id) ? 'bg-primary/5' : ''}`}>
                      <td className="px-4 py-3 w-10"><Checkbox checked={selectedIds.includes(issue.id)} onCheckedChange={() => toggleRow(issue.id)} aria-label={`Select ${issue.title}`} /></td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{issue.title}</p>
                        <p className="text-xs text-muted-foreground">{issue.issue_id ? `${issue.issue_id} · ` : ''}Logged {issue.date_logged ? format(new Date(issue.date_logged), 'd MMM yyyy') : ''}{issue.assigned_to ? ` · Assigned to ${issue.assigned_to}` : ''}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{issue.category}</td>
                      <td className="px-4 py-3"><Badge variant="outline">{issue.priority || 'Medium'}</Badge></td>
                      <td className="px-4 py-3"><Badge className={statusTone(issue.status)}>{issue.status}</Badge></td>
                      <td className="px-4 py-3 text-muted-foreground">{issue.resolved_by || '—'}</td>
                      <td className="px-4 py-3 text-muted-foreground">{issue.resolved_date ? format(new Date(issue.resolved_date), 'd MMM yyyy') : '—'}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1">
                          {issue.status === 'Open' && <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => markInProgress(issue)}>Start</Button>}
                          {!['Resolved', 'Closed'].includes(issue.status) && (
                            <>
                              {['admin','Provider Administrator'].includes(user?.role)&&<Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={()=>openAssignment(issue)}>Assign owner</Button>}
                              <Button size="sm" className="h-7 px-2 text-xs" onClick={() => { setQuickResolve(true); setResolveIssue(issue); }}>Quick resolve</Button>
                              <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => { setQuickResolve(false); setResolveIssue(issue); }}>Record action</Button>
                            </>
                          )}
                          <Button aria-label="View issue history" variant="ghost" size="icon" className="h-7 w-7" onClick={() => setHistoryIssue(issue)}><History className="h-4 w-4" /></Button>
                          <Button aria-label="Delete compliance issue" variant="ghost" size="icon" className="h-7 w-7" onClick={async () => { if (!(await confirmDelete('this compliance issue'))) return; await base44.entities.ComplianceIssue.delete(issue.id); await load(); }}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={!!assignment} onOpenChange={open=>{if(!open&&!ownerLoading)setAssignment(null);}}>
        <DialogContent><DialogHeader><DialogTitle>Assign issue owner</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">{assignment?.title}</p>
          <p className="text-xs">Current recorded assignment: {assignment?.assigned_to||'Unassigned'}</p>
          <label className="grid gap-2 text-sm font-semibold">Approved responsible account<select value={ownerId} disabled={ownerLoading||!!ownerError} onChange={e=>setOwnerId(e.target.value)} className="min-h-10 rounded-md border border-input bg-background px-3"><option value="">Unassigned — management review</option>{owners.map(a=><option key={a.id} value={a.id}>{a.name} ({a.email})</option>)}</select></label>
          {ownerError&&<p role="alert" className="text-sm text-destructive">{ownerError}</p>}
          <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={ownerLoading} onClick={()=>setAssignment(null)}>Cancel</Button>{ownerError?<Button disabled={ownerLoading} onClick={()=>openAssignment(assignment)}>Reload accounts</Button>:<Button disabled={ownerLoading} onClick={saveAssignment}>{ownerLoading?'Checking…':'Save assignment'}</Button>}</div>
        </DialogContent>
      </Dialog>
      <IssueLogDialog open={logOpen} onOpenChange={setLogOpen} nextId={nextIssueId(issues)} onSaved={load} />
      <IssueResolveDialog issue={resolveIssue} open={!!resolveIssue} quick={quickResolve} onOpenChange={(o) => { if (!o) setResolveIssue(null); }} onSaved={load} />
      <IssueReportDialog open={reportOpen} onOpenChange={setReportOpen} issues={issues} />
      <Dialog open={!!historyIssue} onOpenChange={(o) => { if (!o) setHistoryIssue(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Action history — {historyIssue?.title}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {(historyIssue?.actions_log || '').split('\n').filter(Boolean).map((entry, idx) => (
              <div key={idx} className="flex gap-2 text-sm"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" /><p>{entry}</p></div>
            ))}
            {!historyIssue?.actions_log && <p className="text-sm text-muted-foreground">No actions recorded yet.</p>}
            {historyIssue?.resolution_action && (
              <div className="rounded-lg bg-muted p-3 text-sm">
                <p className="font-semibold">Resolution</p>
                <p>{historyIssue.resolution_action}</p>
                <p className="mt-1 text-xs text-muted-foreground">{historyIssue.resolved_by || '—'}{historyIssue.resolved_date ? ` · ${format(new Date(historyIssue.resolved_date), 'd MMM yyyy')}` : ''}{historyIssue.verified_by ? ` · Verified by ${historyIssue.verified_by}` : ''}</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}