import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2 } from 'lucide-react';
import { EMERGENCY_DOC_GROUPS } from '@/lib/emergencyTemplates';

export default function EmergencyDocumentDialog({ open, onOpenChange, initialType, saving, onUpload, participants = [] }) {
  const [type, setType] = useState(initialType);
  const [participant, setParticipant] = useState('');
  const [details,setDetails]=useState({issue_date:'',next_review_date:'',version:'',site_location:''});
  const [file, setFile] = useState(null);
  useEffect(() => { if (open) { setType(initialType); setParticipant(''); setFile(null); setDetails({issue_date:'',next_review_date:'',version:'',site_location:''}); } }, [open, initialType]);
  const submit = async (event) => {
    event.preventDefault();
    if (await onUpload(type, file, type === 'Participant Personal Emergency Plan' ? participant : '', details)) onOpenChange(false);
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>Add emergency document</DialogTitle></DialogHeader>
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5"><Label htmlFor="emergency-document-tile">Choose an existing tile</Label><select id="emergency-document-tile" value={type} onChange={(event) => setType(event.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">{EMERGENCY_DOC_GROUPS.map((group) => <optgroup key={group.name} label={group.name}>{group.types.map((name) => <option key={name} value={name}>{name}</option>)}</optgroup>)}</select></div>
      {type === 'Participant Personal Emergency Plan' && <div className="space-y-1.5"><Label htmlFor="emergency-participant">Participant profile *</Label><select className="w-full rounded-md border bg-background p-2" id="emergency-participant" required value={participant} onChange={event=>setParticipant(event.target.value)}><option value="">Select participant</option>{participants.map(p=><option key={p.id} value={p.id}>{p.full_name} ({p.id.slice(-5)})</option>)}</select></div>}
      <div className="space-y-1.5"><Label htmlFor="emergency-document-file">Document (stored privately)</Label><Input key={`${open}-${initialType}`} id="emergency-document-file" type="file" required accept="application/pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} /></div>
      <div className="grid grid-cols-2 gap-2">{[["issue_date","Actual issue date","date"],["next_review_date","Next review","date"],["version","Version","text"],["site_location","Site","text"]].map(([key,label,type])=><div key={key}><Label>{label}</Label><Input type={type} value={details[key]} onChange={e=>setDetails({...details,[key]:e.target.value})}/></div>)}</div>
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={saving || !file}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}Add doc</Button></div>
    </form>
  </DialogContent></Dialog>;
}