import React, { useState, useEffect, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EMERGENCY_DOC_GROUPS } from '@/lib/emergencyTemplates';
import EmergencyDocumentDialog from '@/components/emergency/EmergencyDocumentDialog';
import EmergencyDocumentTile from '@/components/emergency/EmergencyDocumentTile';
import { useRole } from '@/lib/useRole';
import { readSafetyRegister } from '@/lib/safetyRegisterRead';
import { validSafetyPdf, secureDocumentUrl } from '@/lib/safetyDocumentIntegrity';

export default function EmergencyDocumentsLibrary({ open, onOpenChange, onChanged }) {
  const { toast } = useToast();
  const {user}=useRole();
  const canEdit=['admin','Provider Administrator','Compliance Manager','Compliance Administrator','Administration'].includes(user?.role);
  const [documents,setDocuments]=useState([]);
  const [participants,setParticipants]=useState([]);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState(false);
  const [uploading,setUploading]=useState(false);
  const [selectedType,setSelectedType]=useState('Other');
  const load=useCallback(async()=>{
    setLoading(true);
    try {
      const rows=await readSafetyRegister(base44.entities.EmergencyDocument);
      setDocuments(rows);setLoadError(false);
    } catch {setLoadError(true);setDocuments([]);}
    finally {setLoading(false);}
  },[]);
  useEffect(()=>{load();},[load]);
  useEffect(()=>{if(open&&canEdit) readSafetyRegister(base44.entities.ParticipantProfile,{},'full_name',['full_name']).then(setParticipants).catch(()=>setParticipants([]));},[open,canEdit]);
  const upload=async(type,file,participantId,details)=>{
    if(!canEdit || uploading || !validSafetyPdf(file)) {toast({title:'Authorised reviewer must select a PDF under 20 MB',variant:'destructive'});return false;}
    if(!EMERGENCY_DOC_GROUPS.some(g=>g.types.includes(type))) return false;
    const participant=type==='Participant Personal Emergency Plan' ? participants.find(p=>p.id===participantId):null;
    if(type==='Participant Personal Emergency Plan'&&!participant){toast({title:'Select an authorised participant profile',variant:'destructive'});return false;}
    setUploading(true);
    try {
      const {file_uri}=await base44.integrations.Core.UploadPrivateFile({file});
      if(!file_uri) throw new Error('Upload not confirmed');
      const record=await base44.entities.EmergencyDocument.create({title:file.name,doc_type:type,participant_id:participant?.id,participant_name:participant?.full_name||'',file_uri,file_name:file.name,issue_date:details.issue_date||undefined,version:details.version,site_location:details.site_location,next_review_date:details.next_review_date||undefined,uploaded_by:user?.full_name||user?.email||''});
      if(!record?.id) throw new Error('Document record not confirmed');
      toast({title:'Document filed for review',description:'Upload is not approval, verification, or the original document issue date.'});
      await load(); onChanged?.(); return true;
    } catch(error){toast({title:'Upload not confirmed',description:error.message,variant:'destructive'});return false;}
    finally{setUploading(false);}
  };
  const openDoc=async(doc)=>{
    try{const {signed_url}=await base44.integrations.Core.CreateFileSignedUrl({file_uri:doc.file_uri});if(!secureDocumentUrl(signed_url)) throw new Error('Secure file link unavailable');window.open(signed_url,'_blank','noopener,noreferrer');}
    catch(error){toast({title:'Unable to open document',description:error.message,variant:'destructive'});}
  };
  const add=type=>{if(canEdit){setSelectedType(type);onOpenChange(true);}};
  const knownTypes=EMERGENCY_DOC_GROUPS.flatMap(g=>g.types);
  return <div className="space-y-4">
    <p className="text-sm text-muted-foreground">Select the relevant document type, current version and actual issue date. Uploaded files require separate review; never rely on an unverified plan as emergency clearance.</p>
    {canEdit&&<EmergencyDocumentDialog open={open} onOpenChange={onOpenChange} initialType={selectedType} saving={uploading} onUpload={upload} participants={participants}/>}
    {loadError?<div role="alert" className="rounded-lg border p-3">Emergency document register unavailable. <Button size="sm" variant="outline" onClick={load}>Retry</Button></div>:loading?<div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground"/></div>:EMERGENCY_DOC_GROUPS.map(group=><section key={group.name}><h2 className="mb-2 text-sm font-semibold text-muted-foreground">{group.name}</h2><div className="grid gap-3 md:grid-cols-2">{group.types.map(type=><EmergencyDocumentTile key={type} type={type} documents={documents.filter(doc=>doc.doc_type===type||(type==='Other'&&!knownTypes.includes(doc.doc_type)))} onAdd={canEdit?add:undefined} onOpen={openDoc}/>)}</div></section>)}
  </div>;
}
