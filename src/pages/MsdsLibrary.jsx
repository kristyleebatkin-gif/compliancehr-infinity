import React, { useState, useEffect, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { secureDocumentUrl as safeUrl, validSafetyPdf } from '@/lib/safetyDocumentIntegrity';
import { readSafetyRegister } from '@/lib/safetyRegisterRead';
import { useRole } from '@/lib/useRole';
import { brisbaneStamp } from '@/lib/attendanceIntegrity';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { Search, Download, ExternalLink, Phone, Siren, Plus, Loader2, Printer } from 'lucide-react';
import { downloadCsv } from '@/lib/csvExport';
import { downloadChemicalRegister } from '@/lib/chemicalRegisterPdf';

const CATEGORIES = ['Cleaning & Disinfectants', 'Solvents & Fuels', 'Garden & Pest Control', 'Industrial & Construction', 'Laboratory & Salts', 'Medical & First Aid', 'Gases'];

const BLANK = { name: '', cas_number: '', category: 'Cleaning & Disinfectants', hazard_class: '', first_aid: '', storage_notes: '', sds_url: '', manufacturer:'', sds_revision_date:'' };

const hazardTone = (h = '') => {
  const s = h.toLowerCase();
  if (s.includes('toxic')) return 'bg-danger/10 text-danger';
  if (s.includes('corrosive') || s.includes('caustic')) return 'bg-warning/10 text-warning';
  if (s.includes('flammable')) return 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300';
  if (s.includes('sensitis')) return 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300';
  if (s.includes('oxidis')) return 'bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300';
  if (s.includes('asphyxiant')) return 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  if (!s) return 'bg-muted text-muted-foreground';
  return 'bg-muted text-muted-foreground';
};

export const sdsLink = c => safeUrl(c.sds_url);

const CHEMICAL_CSV_COLUMNS = [
  { key: 'name', label: 'Chemical / Product' }, { key: 'cas_number', label: 'CAS Number' },
  { key: 'category', label: 'Category' }, { key: 'hazard_class', label: 'Hazard Class' },
  { key: 'first_aid', label: 'First Aid' }, { key: 'storage_notes', label: 'Storage' },
  { key: 'manufacturer', label: 'Manufacturer / supplier' }, { key: 'sds_revision_date', label: 'SDS revision date' }, { key: 'sds_url', label: 'Recorded SDS link (unverified)' }, { key: 'sds_file_name', label: 'Stored SDS file' },
];

export default function MsdsLibrary() {
  const { toast } = useToast();
  const {user}=useRole();
  const canEdit=['admin','Provider Administrator','Compliance Manager','Compliance Administrator','Administration'].includes(user?.role);
  const [loadError,setLoadError]=useState(false);
  const [file,setFile]=useState(null);
  const [editing,setEditing]=useState(null);
  const [chemicals, setChemicals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(BLANK);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setChemicals(await readSafetyRegister(base44.entities.Chemical,{},'name'));setLoadError(false);
    } catch {setChemicals([]);setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!canEdit || saving || !form.name.trim() || !form.manufacturer.trim() || !form.sds_revision_date || form.sds_revision_date > brisbaneStamp().date || !form.hazard_class.trim() || (form.sds_url.trim() && !safeUrl(form.sds_url)) || (!file && !editing?.sds_file_uri)) return toast({title:'Complete the product and source details',description:'Enter the product, manufacturer, actual SDS revision date, hazard information and a copy of its current manufacturer SDS PDF.',variant:'destructive'});
    if(file && !validSafetyPdf(file)) return toast({title:'Select a PDF under 20 MB',variant:'destructive'});
    setSaving(true);
    try {
      let attachment={};if(file){const upload=await base44.integrations.Core.UploadPrivateFile({file});if(!upload?.file_uri)throw new Error('Upload not confirmed');attachment={sds_file_uri:upload.file_uri,sds_file_name:file.name};}
      const record=editing ? await base44.entities.Chemical.update(editing.id,{...form,...attachment}) : await base44.entities.Chemical.create({...form,...attachment});
      if(!record?.id || (editing && record.id!==editing.id))throw new Error('Record save not confirmed');
      setOpen(false);
      setForm(BLANK);setFile(null);setEditing(null);
      await load();
      toast({ title: 'Product source record saved',description:'Document contents and product match still require review.' });
    } catch(error){toast({title:'Save not confirmed',description:error.message,variant:'destructive'});
    } finally {
      setSaving(false);
    }
  };

  const exportRegister = () => {
    if (loadError || loading || !chemicals.length) { toast({ title: 'No chemicals to export' }); return; }
    downloadCsv('Chemical-MSDS-Register.csv', CHEMICAL_CSV_COLUMNS, chemicals);
    toast({ title: 'Chemical register exported' });
  };

  const visible=chemicals.filter(c=>(category==='All'||c.category===category)&&[c.name,c.cas_number,c.manufacturer].some(v=>String(v||'').toLowerCase().includes(search.trim().toLowerCase())));
  const openSds=async c=>{try{const {signed_url}=await base44.integrations.Core.CreateFileSignedUrl({file_uri:c.sds_file_uri});if(!safeUrl(signed_url))throw new Error('File unavailable');window.open(signed_url,'_blank','noopener,noreferrer');}catch(error){toast({title:'SDS file unavailable',description:error.message,variant:'destructive'});}};
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl bg-danger p-2.5"><Siren className="h-6 w-6 text-white" /></div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-danger">Chemical emergency or urgent exposure?</p>
            <p className="text-xs text-foreground/70">Call <strong>000</strong> immediately for fires, spills with injury or unconsciousness. For urgent poison or exposure advice call the <strong>Poisons Information Line 13 11 26</strong> (24/7) or <strong>13HEALTH 13 43 25 84</strong>.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="tel:000" className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-4 py-2 text-sm font-bold text-white hover:bg-danger/90"><Phone className="h-4 w-4" />Call 000</a>
            <a href="tel:131126" className="inline-flex items-center gap-1.5 rounded-lg border border-danger/40 bg-white px-4 py-2 text-sm font-bold text-danger hover:bg-danger/10"><Phone className="h-4 w-4" />Poisons 13 11 26</a>
            <a href="tel:13432584" className="inline-flex items-center gap-1.5 rounded-lg border border-danger/40 bg-white px-4 py-2 text-sm font-bold text-danger hover:bg-danger/10"><Phone className="h-4 w-4" />13HEALTH</a>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={!canEdit || loadError || loading} onClick={() => {setEditing(null);setFile(null);setForm(BLANK);setOpen(true);}}><Plus className="mr-2 h-4 w-4" />Add chemical</Button>
        <Button variant="outline" onClick={exportRegister} disabled={loading || loadError || chemicals.length === 0}><Download className="mr-2 h-4 w-4" />Export chemical list</Button>
        <Button variant="outline" onClick={() => downloadChemicalRegister(chemicals)} disabled={loading || loadError || chemicals.length === 0}><Printer className="mr-2 h-4 w-4" />Print reference summary PDF</Button>
        <div className="relative min-w-52 flex-1">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search by chemical name or CAS number" className="pl-8" placeholder="Search by chemical name or CAS number..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All categories</SelectItem>
            {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border p-3 text-sm text-muted-foreground">Use the current manufacturer or supplier safety data sheet for the exact product. A recorded link or summary does not establish that a sheet is current. <a href="https://www.safeworkaustralia.gov.au/safety-topic/hazards/chemicals/safety-data-sheets/using-safety-data-sheets" target="_blank" rel="noreferrer" className="text-primary underline">Safe Work Australia SDS guidance</a>.</div>
      {loadError ? <div role="alert">Chemical register unavailable. <Button size="sm" variant="outline" onClick={load}>Retry</Button></div> : loading ? (
        <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" /></div>
      ) : visible.length === 0 ? (
        <Card><CardContent className="p-10 text-center text-muted-foreground">No chemicals found for this filter.</CardContent></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((c) => (
            <Card key={c.id} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold leading-snug">{c.name}</p>
                    <p className="text-xs text-muted-foreground">CAS: {c.cas_number || '—'}</p>
                  </div>
                  <Badge variant="secondary" className="shrink-0 text-[10px]">{c.category}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{c.manufacturer || 'Manufacturer not recorded'} · {c.sds_revision_date || 'Revision date not recorded'}</p>
                {(!c.sds_file_uri || !c.manufacturer || !c.sds_revision_date) && <Badge className="mt-2 w-fit bg-warning/10 text-warning">Source SDS incomplete — action required</Badge>}
                {c.hazard_class && <Badge className={`mt-2 w-fit text-[10px] ${hazardTone(c.hazard_class)}`}>{c.hazard_class}</Badge>}
                {c.first_aid && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground"><span className="font-semibold text-foreground/70">First aid: </span>{c.first_aid}</p>}
                {c.storage_notes && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground"><span className="font-semibold text-foreground/70">Storage: </span>{c.storage_notes}</p>}
                <div className="mt-auto flex flex-wrap gap-1.5 border-t border-border/60 pt-3">
                  {c.sds_file_uri && <Button size="sm" variant="outline" onClick={()=>openSds(c)}><Download className="h-3 w-3"/>Stored SDS</Button>}
                  {sdsLink(c) && <a href={sdsLink(c)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-md px-2 text-sm font-medium underline text-primary"><ExternalLink className="h-3 w-3"/>Recorded source link</a>}
                  {canEdit && !c.sds_file_uri && <Button size="sm" variant="outline" onClick={()=>{setEditing(c);setFile(null);setForm({...BLANK,...Object.fromEntries(Object.keys(BLANK).map(k=>[k,c[k]||BLANK[k]]))});setOpen(true);}}>Complete source record</Button>}
                  {c.cas_number && c.cas_number !== 'Mixture' && (
                    <a href="tel:131126" className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-semibold text-danger hover:bg-danger/5"><Phone className="h-3 w-3" />Poisons</a>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>{editing?'Complete chemical source record':'Add chemical to register'}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5"><Label>Chemical / product name *</Label><Input aria-label="Chemical / product name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5"><Label>CAS number</Label><Input aria-label="CAS number" value={form.cas_number} onChange={(e) => setForm({ ...form, cas_number: e.target.value })} placeholder="e.g. 67-64-1 or Mixture" /></div>
              <div className="grid gap-1.5"><Label>Category</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-1.5"><Label>Hazard class / GHS</Label><Input aria-label="Hazard class / GHS" value={form.hazard_class} onChange={(e) => setForm({ ...form, hazard_class: e.target.value })} placeholder="e.g. Corrosive, oxidiser" /></div>
            <div className="grid gap-1.5"><Label>First aid measures</Label><Textarea aria-label="First aid measures" rows={3} value={form.first_aid} onChange={(e) => setForm({ ...form, first_aid: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Storage notes</Label><Input aria-label="Storage notes" value={form.storage_notes} onChange={(e) => setForm({ ...form, storage_notes: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Manufacturer or supplier *</Label><Input aria-label="Manufacturer or supplier" value={form.manufacturer} onChange={e=>setForm({...form,manufacturer:e.target.value})}/></div>
            <div className="grid gap-1.5"><Label>Actual SDS revision date *</Label><Input aria-label="Actual SDS revision date" type="date" value={form.sds_revision_date} onChange={e=>setForm({...form,sds_revision_date:e.target.value})}/></div>
            <div className="grid gap-1.5"><Label>Manufacturer SDS PDF *</Label><Input aria-label="Manufacturer SDS PDF" key={open?'open':'closed'} type="file" accept="application/pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/></div>
            <div className="grid gap-1.5"><Label>SDS link (optional)</Label><Input aria-label="SDS link (optional)" value={form.sds_url} onChange={(e) => setForm({ ...form, sds_url: e.target.value })} placeholder="Direct link to the SDS document" /></div>
            <Button onClick={save} disabled={saving || !form.name.trim()}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save chemical'}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}