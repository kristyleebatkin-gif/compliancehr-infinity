import React, { useState, useEffect, useCallback, useRef } from 'react';
import useSubjectPastels from '@/components/profile/useSubjectPastels';
import { useSearchParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { syncEmployeeRecord } from '@/lib/employeeRecordBridge';
import { format } from 'date-fns';
import PageHeader from '@/components/PageHeader';
import EmptyState from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import PersonalProfileForm from '@/components/profile/PersonalProfileForm';
import OurProfileWorkspace from '@/components/profile/OurProfileWorkspace';
import OurProfileData from '@/components/profile/OurProfileData';
import PersonalProfileHeader from '@/components/profile/PersonalProfileHeader';
import loadPersonalProfile from '@/lib/loadPersonalProfile';
import { useAuth } from '@/lib/AuthContext';
import { personalScope, samePersonalScope, savePersonalProfileFields, verifyPersonalActor } from '@/lib/personalProfileIntegrity';
import { preparePersonalProfileAccess } from '@/lib/personalProfileAccess';
import { loadProfileWithTimeout } from '@/lib/profileLoading';
import ProfileLoadError from '@/components/profile/ProfileLoadError';
import '@/components/profile/myProfilePastels.css';

import StaffHome from '@/pages/StaffHome';
import MyDocuments from '@/pages/MyDocuments';
import NameTags from '@/pages/NameTags';
import MyWorkArea9Panel from '@/components/profile/MyWorkArea9Panel';
import CompleteProfile13SectionNavigator from '@/components/profile/CompleteProfile13SectionNavigator';

import { useQueryClient } from '@tanstack/react-query';
import { logUserAction } from '@/lib/actionLog';
import { UserRound, BriefcaseBusiness, FolderOpen } from 'lucide-react';

const STAFF_FIELDS = [
  ['position', 'Profession / Position Title', 'input', 'Profession, Role & Qualifications'],
  ['position_level', 'Classification / Level', 'input', 'Profession, Role & Qualifications'],
  ['skills', 'Skills & Qualifications', 'textarea', 'Profession, Role & Qualifications'],
  ['phone', 'Phone', 'input', 'Personal Contact & Address'],
  ['address', 'Home Address', 'input', 'Personal Contact & Address'],
  ['emergency_contact', 'Emergency Contact Name', 'input', 'Emergency Contact Information'],
  ['emergency_contact_phone', 'Emergency Contact Phone', 'input', 'Emergency Contact Information'],
  ['car_rego', 'Car Registration (Rego)', 'input', 'Payroll, Banking & Vehicle'],
  ['banking_details', 'Banking Details (BSB, Account, Name)', 'textarea', 'Payroll, Banking & Vehicle'],
  ['superannuation_details', 'Superannuation Details', 'textarea', 'Payroll, Banking & Vehicle'],
  ['about_me', 'About Me', 'textarea', 'About Me & Personal Summary'],
];

const PARTICIPANT_FIELDS = [
  ['support_type', 'Type of Support Provided', 'input', 'NDIS Plan & Support Details'],
  ['ndis_number', 'NDIS Number', 'input', 'NDIS Plan & Support Details'],
  ['plan_manager', 'Plan Manager', 'input', 'NDIS Plan & Support Details'],
  ['support_coordinator', 'Support Coordinator', 'input', 'NDIS Plan & Support Details'],
  ['phone', 'Phone', 'input', 'Participant Contact & Address'],
  ['address', 'Home Address', 'input', 'Participant Contact & Address'],
  ['emergency_contact', 'Emergency Contact Name', 'input', 'Emergency Contact & Advocate'],
  ['emergency_contact_phone', 'Emergency Contact Phone', 'input', 'Emergency Contact & Advocate'],
  ['advocate_representative', 'Advocate / Representative', 'input', 'Emergency Contact & Advocate'],
  ['routine', 'Daily Routine & Support Preferences', 'textarea', 'Preferences, Routine & About Me'],
  ['likes', 'Likes & Interests', 'textarea', 'Preferences, Routine & About Me'],
  ['dislikes', 'Dislikes & Triggers to Avoid', 'textarea', 'Preferences, Routine & About Me'],
  ['about_me', 'About Me', 'textarea', 'Preferences, Routine & About Me'],
];

export default function MyProfile() {
  const { user: account } = useAuth();
  const scope=personalScope(account);
  if(!scope)return <ProfileLoadError error={new Error('An active, approved workspace is required to open your profile.')} />;
  return <MyProfileWorkspace key={JSON.stringify(scope)} account={account} />;
}

function MyProfileWorkspace({account}) {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [me, setMe] = useState(null);
  const [profile, setProfile] = useState(null);
  const [participantProfile, setParticipantProfile] = useState(null);
  const [form, setForm] = useState({});
  const [participantForm, setParticipantForm] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveNotice,setSaveNotice]=useState('');
  const [held,setHeld]=useState(false);
  const saveLock=useRef(false);
  const heldRef=useRef(false);
  const current=useRef(null);
  current.current=personalScope(account);
  const active=useRef(true);
  const generation=useRef(0);
  useEffect(()=>{active.current=true;return()=>{active.current=false;generation.current++;};},[]);
  const pageRef = useRef(null);
  useSubjectPastels(pageRef, loading);

  const tab = searchParams.get('tab') || 'details';
  const setTab = (value) => setSearchParams(value === 'details' ? {} : { tab: value }, { replace: true });

  const load = useCallback(async (force=false) => {
    if(heldRef.current||(saveLock.current&&force!==true))return;
    const captured=current.current, token=++generation.current;
    const valid=()=>active.current&&token===generation.current&&samePersonalScope(captured,current.current);
    setLoading(true);
    setLoadError(null);
    try {
      const { user, prof, pProf } = await loadProfileWithTimeout(() => loadPersonalProfile(account,()=>valid()?current.current:null));
      if(!valid())return;
      setMe(user);
      setProfile(prof);
      setParticipantProfile(pProf);
      const initial = {};
      (user.role === 'Participant' ? PARTICIPANT_FIELDS : STAFF_FIELDS).forEach(([key]) => { initial[key] = prof?.[key] || ''; });
      setForm(initial);
      const pInitial = {};
      PARTICIPANT_FIELDS.forEach(([key]) => { pInitial[key] = pProf?.[key] || ''; });
      setParticipantForm(pInitial);
    } catch (error) {
      if(valid()){
        setMe(null);setProfile(null);setParticipantProfile(null);setForm({});setParticipantForm({});
        setLoadError(error);
      }
    } finally {
      if(valid())setLoading(false);
    }
  }, [account?.id,account?.email,account?.role,account?.tenant_id,account?.data?.tenant_id]);

  useEffect(() => { load(); }, [load]);

  const isParticipant = me?.role === 'Participant';
  const fields = isParticipant ? PARTICIPANT_FIELDS : STAFF_FIELDS;
  const canEditParticipant = isParticipant || ['admin', 'Provider Administrator', 'Administration', 'Team Leader'].includes(me?.role);
  const setField = (key, value) => { setForm((f) => ({ ...f, [key]: value })); setSaved(false); };
  const setParticipantField = (key, value) => { setParticipantForm((f) => ({ ...f, [key]: value })); setSaved(false); };

  const saveProfile = async (entityName, record, formData) => {
    if(saveLock.current||heldRef.current||!record)return;
    const captured=current.current;
    const currentScope=()=>active.current?current.current:null;
    saveLock.current=true;
    setSaving(true);setSaved(false);setSaveNotice('');
    try {
      const labels=entityName==='ParticipantProfile'?PARTICIPANT_FIELDS:STAFF_FIELDS;
      const result=await savePersonalProfileFields({client:base44,scope:captured,currentScope,prepare:preparePersonalProfileAccess,
        entity:entityName,record,draft:formData,makeLog:keys=>`${format(new Date(),'d MMM yyyy HH:mm')} - ${me?.full_name||'Self-service'} (self-service) updated: ${labels.filter(([key])=>keys.includes(key)).map(([,label])=>label).join(', ')}`});
      if(!samePersonalScope(captured,currentScope()))return;
      if(result.kind==='uncertain'){
        heldRef.current=true;setHeld(true);setSaveNotice('The update may already be recorded but could not be independently confirmed. Your draft is retained; review the saved profile before retrying in a new session.');return;
      }
      if(result.kind==='withheld'){
        setSaveNotice('No profile update was attempted. Identity, an editable field, or a current record value could not be confirmed. Review with your administrator.');return;
      }
      if(result.kind==='unchanged'){setSaveNotice('No changed fields to save.');return;}
      // Only a confirmed primary write permits the existing downstream actions.
      let downstream=' Related records and audit receipt require separate verification.';
      try {
        await verifyPersonalActor(base44,captured,currentScope);
        if(entityName==='StaffProfile')await syncEmployeeRecord('StaffProfile',record.id,result.keys);
        await verifyPersonalActor(base44,captured,currentScope);
        await logUserAction('Profile Updated',entityName,{record_id:record.id,record_title:record.full_name,details:'Self-service edit fields: '+result.keys.join(', '),
          person:{profile_type:entityName==='ParticipantProfile'?'participant':'employee',profile_id:record.id}});
      }catch{downstream=' Related-record or audit request outcome is unknown; review before repeating.';}
      if(!samePersonalScope(captured,currentScope()))return;
      setSaved(true);setSaveNotice('Profile fields independently read back.'+downstream);
      await load(true);
      if(samePersonalScope(captured,currentScope()))queryClient.invalidateQueries();
    }finally{
      saveLock.current=false;
      if(samePersonalScope(captured,currentScope()))setSaving(false);
    }
  };

  const save = () => {
    if (!profile) return;
    return saveProfile(isParticipant ? 'ParticipantProfile' : 'StaffProfile', profile, form);
  };

  const saveParticipant = () => {
    if (!participantProfile) return;
    return saveProfile('ParticipantProfile', participantProfile, participantForm);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl p-3 md:p-5">
        <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" /></div>
      </div>
    );
  }

  return (
    <div ref={pageRef} className="my-profile-pastels mx-auto w-full max-w-[1440px] space-y-3">
      <PageHeader
        className="my-profile-heading"
        icon={UserRound}
        title={tab === 'participant-details' ? 'My participant profile' : isParticipant ? 'My participant profile' : 'My employee profile'}
        subtitle={tab === 'participant-details' ? 'Your participant profile, documents and support in one place.' : isParticipant ? 'Your profile, work, documents and support in one place.' : 'Your profile, work, documents and name tag in one place.'}
        showAlerts={false}
      />
      <MyWorkArea9Panel />
      <CompleteProfile13SectionNavigator
        kind={tab === 'participant-details' || isParticipant ? 'participant' : 'staff'}
        profile={tab === 'participant-details' ? participantProfile : profile}
      />
      {!isParticipant && participantProfile && <nav data-dashboard-tabs="" aria-label="My profile views" className="flex flex-wrap gap-2">
        <Button data-dashboard-tab="" data-dashboard-tone="blue" aria-pressed={tab !== 'participant-details'} variant={tab === 'participant-details' ? 'outline' : 'secondary'} onClick={() => setTab('details')}>My Employee Profile &amp; Profession</Button>
        <Button data-dashboard-tab="" data-dashboard-tone="pink" aria-pressed={tab === 'participant-details'} variant={tab === 'participant-details' ? 'secondary' : 'outline'} onClick={() => setTab('participant-details')}>My Participant Profile &amp; NDIS Plan</Button>
      </nav>}
      {loadError ? <ProfileLoadError error={loadError} onRetry={load} /> : !(tab === 'participant-details' ? participantProfile : profile) ? <EmptyState icon={UserRound} title="Profile not set up yet" message={isParticipant ? 'Your support team will set up your profile, then you can view and edit it here.' : 'Ask HR to create your staff profile, then you can view and edit it here.'} /> : (() => {
        const secondary = tab === 'participant-details' && participantProfile;
        const person = secondary || profile;
        const kind = (secondary || isParticipant) ? 'participant' : 'staff';
        const formBlock = (
          <PersonalProfileForm
            kind={kind}
            fields={secondary ? PARTICIPANT_FIELDS : fields}
            form={secondary ? participantForm : form}
            onChange={secondary ? setParticipantField : setField}
            onSave={secondary ? saveParticipant : save}
            saving={saving}
            saved={saved}
            saveBlocked={held}
            notice={saveNotice}
            readOnly={!!secondary && !canEditParticipant}
          />
        );
        return <OurProfileWorkspace key={person.id} profile={person} kind={kind} onUpdated={load} ourView={false} personal
          header={<PersonalProfileHeader profile={person} kind={kind} showIdentity={true} topFormSection={formBlock} onUpdated={load} />}
          details={<OurProfileData personal profile={person} kind={kind} initialTab={tab === 'forms' ? 'forms' : 'details'} detailsContent={formBlock} />}
          moduleOverrides={{ documents: <MyDocuments embedded />, 'name-tag': <NameTags embedded /> }}
          extraModules={[...(kind === 'staff' ? [{ key: 'documents', label: 'My Documents', Icon: FolderOpen, content: null }] : []), { key: 'work', label: 'My Work', Icon: BriefcaseBusiness, content: <StaffHome embedded /> }]}
        />;
      })()}
    </div>
  );
}