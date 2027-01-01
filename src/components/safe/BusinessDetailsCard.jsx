import React, { useEffect, useState, useRef } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, Save, Landmark, Building2, ScrollText, KeyRound, PenLine, ShieldAlert, Eye, Minimize2, Maximize2 } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { loadCompanyBranding } from '@/lib/companyBranding';
import { useRole } from '@/lib/useRole';
import { approvedClientScope, sameClientScope } from '@/lib/clientScopedEntities';
import { checkedBrandingPage } from '@/lib/brandingScope';
import { SQUISHED_GRADIENT } from '@/components/safe/ExecutiveWallScene';

const EDIT_FIELDS = ["business_name", "trading_name", "abn", "acn", "ndis_provider_number", "address_line", "postal_address", "suburb", "state", "postcode", "phone", "after_hours_phone", "email", "website", "contact_person", "contact_person_phone", "contact_person_email", "business_structure", "registration_date", "asic_registration", "business_activity", "key_contact", "operating_hours", "preferred_communication", "business_owner", "authorised_contact_name", "authorised_contact", "organisational_structure", "delegation_of_authority", "purpose", "vision", "mission", "values", "contact_role", "signature_farewell", "confidentiality_disclaimer", "payment_terms_days", "payment_terms_note", "default_invoice_notes", "payment_instructions", "payment_methods", "payment_details", "payment_reference", "invoice_disputes", "gst_terms", "cancellation_refunds", "invoice_changes", "payment_confirmation", "outstanding_accounts", "contact_information", "quote_terms", "quote_validity_days"];
const EMPTY=Object.fromEntries(EDIT_FIELDS.map(k=>[k,'']));
const projectRecord=record=>Object.fromEntries(EDIT_FIELDS.map(k=>{
  const value=record?.[k]??'';
  if(typeof value!=='string'&&!(typeof value==='number'&&Number.isFinite(value)&&['payment_terms_days','quote_validity_days'].includes(k)))throw new Error('Invalid projected business details.');
  return [k,value];
}));
const sameRecord=(a,b)=>EDIT_FIELDS.every(k=>a[k]===b[k]);
const ADMIN_ROLES=['admin','Provider Administrator'];

const INVOICE_TERMS = [
  ['payment_methods', 'Payment methods'],
  ['payment_details', 'Payment details'],
  ['payment_reference', 'Payment reference'],
  ['invoice_disputes', 'Invoice disputes'],
  ['gst_terms', 'Goods and services tax (GST)'],
  ['cancellation_refunds', 'Cancellation and refunds'],
  ['invoice_changes', 'Changes to invoices'],
  ['payment_confirmation', 'Payment confirmation'],
  ['outstanding_accounts', 'Outstanding accounts'],
  ['contact_information', 'Contact information'],
];

const Field = ({ label, value, onChange, type = 'text' }) => (
  <div className="grid gap-1"><Label className="text-[11px] font-bold">{label}</Label><Input className="h-8 text-xs" type={type} value={value ?? ''} onChange={onChange} /></div>
);

const Area = ({ label, value, onChange, rows = 2, className = '' }) => (
  <div className={`grid gap-1 sm:col-span-3 ${className}`}><Label className="text-[11px] font-bold">{label}</Label><Textarea className="text-xs" rows={rows} value={value ?? ''} onChange={onChange} /></div>
);

export default function BusinessDetailsCard() {
  const {user}=useRole();
  const scope=approvedClientScope(getClientTenantContext(),user);
  if(!scope||scope.tenant==='shared'||!ADMIN_ROLES.includes(user?.role))return <p role="alert" className="text-sm">Authorised provider administration access is required to edit business details.</p>;
  return <ScopedBusinessDetailsCard key={scope.key} scope={scope}/>;
}
function ScopedBusinessDetailsCard({scope}) {
  const { toast } = useToast();
  const [form, setForm] = useState(EMPTY);
  const [recordId, setRecordId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError,setLoadError]=useState('');
  const [writeHeld,setWriteHeld]=useState(false);
  const lock=useRef(false);
  const baseline=useRef(null);
  const current=()=>sameClientScope(scope,getClientTenantContext());
  const fresh=async()=>{
    if(!current())throw new Error('Account scope changed.');
    const actor=await base44.auth.me();
    if(!current()||approvedClientScope(getClientTenantContext(),actor)?.key!==scope.key||!ADMIN_ROLES.includes(actor.role))throw new Error('Account scope changed.');
  };
  const readRecord=async()=>{
    const page=await base44.entities.BusinessDetails.filter({tenant_id:scope.tenant},{sort:'-created_date',limit:2,fields:['id','tenant_id','updated_date',...EDIT_FIELDS]});
    if(!current())throw new Error('Account scope changed.');
    return checkedBrandingPage(page,scope);
  };
  const [openMap, setOpenMap] = useState({});
  const toggleSection = (key) => setOpenMap((prev) => ({ ...prev, [key]: !prev[key] }));
  const setAllSections = (val) => {
    const next = {};
    ['vision', 'letterhead', 'signature', 'disclaimer', 'important', 'operational', 'banking', 'logins', 'invoice', 'quote'].forEach((k) => {
      next[k] = val;
    });
    setOpenMap(next);
  };

  useEffect(() => {
    let active=true;
    (async()=>{
      try{
        await fresh();
        const record=await readRecord();
        await fresh();
        if(!active||!current())return;
        baseline.current={id:record?.id||null,updated_date:record?.updated_date??null,fields:projectRecord(record)};
        setRecordId(record?.id||null);setForm(projectRecord(record));
      }catch{
        if(active&&current())setLoadError('Business details could not be confirmed. No edits are available until the register is reconciled and this view reopens.');
      }finally{if(active&&current())setLoading(false);}
    })();
    return()=>{active=false;};
  },[scope.key]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const save=async()=>{
    if(lock.current||writeHeld||loadError||!baseline.current||!current())return;
    if(!form.business_name.trim()){
      toast({title:'Business name is required',variant:'destructive'});return;
    }
    lock.current=true;setSaving(true);
    let attempted=false;
    try{
      await fresh();
      const existing=await readRecord();
      if((existing?.id||null)!==recordId||(existing?.updated_date??null)!==baseline.current.updated_date||!sameRecord(projectRecord(existing),baseline.current.fields))throw new Error('Business details changed. Reopen to reconcile.');
      const normalized={...form,business_name:form.business_name.trim()};
      for(const key of ['payment_terms_days','quote_validity_days']){
        if(normalized[key]===''&&baseline.current.fields[key]!=='')throw new Error('A recorded payment/quote period cannot be cleared here.');
        if(normalized[key]!==''){
          const n=Number(normalized[key]);
          if(!Number.isSafeInteger(n)||n<1||n>365)throw new Error('Enter a valid number of days between 1 and 365.');
          normalized[key]=n;
        }
      }
      const changes=Object.fromEntries(EDIT_FIELDS.filter(k=>normalized[k]!==baseline.current.fields[k]&&(!recordId?normalized[k]!=='':true)).map(k=>[k,normalized[k]]));
      if(!Object.keys(changes).length){toast({title:'No changes to save'});return;}
      await fresh();
      attempted=true;
      const receipt=recordId?await base44.entities.BusinessDetails.update(recordId,changes):await base44.entities.BusinessDetails.create({...changes,tenant_id:scope.tenant});
      if(!current())return;
      const actual=await readRecord();
      if(!actual||actual.id!==receipt?.id||(recordId&&actual.id!==recordId)||Object.entries(changes).some(([k,v])=>(actual[k]??'')!==v))throw new Error('Business details readback differs.');
      await fresh();
      baseline.current={id:actual.id,updated_date:actual.updated_date??null,fields:projectRecord(actual)};
      setRecordId(actual.id);setForm(projectRecord(actual));
      // Reload from source rather than caching unstamped form data.
      try { const branding=await loadCompanyBranding(); if(current()&&branding.brandingStatus==='observed')window.dispatchEvent(new CustomEvent('company-identity-saved',{detail:{companyName:branding.companyName,scopeKey:scope.key}})); }catch{/* branding observation separate */}
      if(current())toast({title:'Business details saved and matched in readback',description:'Document branding reload is a separate observation.'});
    }catch(error){
      if(current()){
        if(attempted)setWriteHeld(true);
        toast({title:attempted?'Save not confirmed':'Save withheld',description:attempted?'Reconcile this register before reopening and retrying.':error.message,variant:'destructive'});
      }
    }finally{lock.current=false;if(current())setSaving(false);}
  };
  if(!current())return <p role="alert">Account scope changed. Reopen business details.</p>;
  if(loading)return <div className="flex justify-center py-4"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground"/></div>;
  if(loadError)return <p role="alert" className="text-sm text-destructive">{loadError}</p>;

  const MODULAR_SUBJECTS = [
    {
      key: 'vision',
      icon: Eye,
      color: '#4f46e5',
      title: '1. Vision & Mission',
      shared: [form.business_name, form.vision || 'Complete Control. Greater Confidence.', form.values || 'Respect · Safety · Inclusion'],
    },
    {
      key: 'letterhead',
      icon: PenLine,
      color: '#db2777',
      title: '2. Business Letterhead',
      shared: [form.business_name, form.contact_person, form.email],
    },
    {
      key: 'signature',
      icon: PenLine,
      color: '#2563eb',
      title: '3. Business Signature',
      shared: [form.contact_person, `NDIS: ${form.ndis_provider_number}`, form.contact_person_phone],
    },
    {
      key: 'disclaimer',
      icon: ShieldAlert,
      color: '#0d9488',
      title: '4. Confidentiality',
      shared: [form.confidentiality_disclaimer || 'Official confidentiality notice active'],
    },
    {
      key: 'important',
      icon: Building2,
      color: '#ea580c',
      title: '5. Important Business Info',
      shared: [`ABN: ${form.abn}`, `NDIS: ${form.ndis_provider_number}`, form.address_line],
    },
    {
      key: 'operational',
      icon: Building2,
      color: '#7c3aed',
      title: '6. Operational Details',
      shared: [`Owner: ${form.business_owner}`, form.operating_hours, form.authorised_contact_name],
    },
    {
      key: 'banking',
      icon: Landmark,
      color: '#16a34a',
      title: '7. Banking & Financial',
      shared: ['Restricted financial fields · not loaded'],
    },
    {
      key: 'logins',
      icon: KeyRound,
      color: '#ca8a04',
      title: '8. Management Logins',
      shared: ['Credential handling withheld — secure vault review required'],
    },
    {
      key: 'invoice',
      icon: ScrollText,
      color: '#0ea5e9',
      title: '9. Invoice & Payment Terms',
      shared: [form.payment_terms_days ? `${form.payment_terms_days} days` : 'Terms not set', form.payment_terms_note],
    },
    {
      key: 'quote',
      icon: ScrollText,
      color: '#c026d3',
      title: '10. Quote Terms',
      shared: [form.quote_validity_days?`Valid ${form.quote_validity_days} days`:'Quote period not set', 'Quote Centre settings'],
    },
  ];

  return (
    <div className="space-y-2.5">
      {/* Compact Header Bar with Squished Purple */}
      <div
        className="comm-panel-bar flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-white shadow-sm"
        style={{ background: SQUISHED_GRADIENT }}
      >
        <span className="text-xs font-extrabold">
          Business Safe Modular Subjects (10 Small Icon Tiles — Shared Details Under Name)
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAllSections(false)}
            className="inline-flex items-center gap-1 rounded-lg bg-white/20 px-2 py-1 text-[11px] font-extrabold text-white hover:bg-white/30"
          >
            <Minimize2 className="h-3 w-3" /> Minimise All
          </button>
          <button
            type="button"
            onClick={() => setAllSections(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-white/20 px-2 py-1 text-[11px] font-extrabold text-white hover:bg-white/30"
          >
            <Maximize2 className="h-3 w-3" /> Expand All
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving||writeHeld}
            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-violet-900 shadow-sm hover:bg-pink-50"
          >
            {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3 text-pink-600" />}
            Save All
          </button>
        </div>
      </div>

      {writeHeld&&<p role="alert" className="text-sm text-destructive">A write could not be confirmed. Further saves are withheld in this view until reconciliation.</p>}
      {/* Minimised Icons & Modular Names — All 10 Displayed */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
        {MODULAR_SUBJECTS.map((item) => {
          const Icon = item.icon;
          const isOpen = !!openMap[item.key];
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => toggleSection(item.key)}
              className="group relative flex min-w-0 items-center gap-1.5 overflow-hidden rounded-lg border px-2 py-1.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
              style={{
                borderColor: isOpen ? item.color : `${item.color}55`,
                background: `linear-gradient(165deg, ${item.color}24 0%, ${item.color}0d 48%, #ffffff 90%)`,
              }}
            >
              <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: item.color }} />
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white shadow-sm"
                style={{ background: item.color }}
              >
                <Icon className="h-3 w-3" />
              </span>
              <span className="min-w-0 flex-1 truncate text-[11px] font-extrabold text-foreground">
                {item.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* Opened Subject Editors Below */}
      {openMap.vision && (
        <div className="rounded-xl border-2 border-indigo-300 bg-white p-3.5 shadow-sm">
          <div className="mb-2 text-xs font-extrabold text-indigo-950">1. Business vision, purpose, values &amp; mission statement</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="Business name" value={form.business_name} onChange={set('business_name')} />
            <Area label="Vision" value={form.vision} onChange={set('vision')} />
            <Area label="Purpose" value={form.purpose} onChange={set('purpose')} />
            <Area label="Mission statement" value={form.mission} onChange={set('mission')} />
            <Area label="Values" value={form.values} onChange={set('values')} />
          </div>
        </div>
      )}

      {openMap.letterhead && (
        <div className="rounded-xl border-2 border-pink-300 bg-white p-3.5 shadow-sm">
          <div className="mb-2 text-xs font-extrabold text-pink-950">2. Business letterhead</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="Business name" value={form.business_name} onChange={set('business_name')} />
            <Field label="Business contact name" value={form.contact_person} onChange={set('contact_person')} />
            <Field label="Contact email" value={form.contact_person_email} onChange={set('contact_person_email')} />
            <Field label="Contact phone" type="tel" value={form.contact_person_phone} onChange={set('contact_person_phone')} />
            <Field label="Business email" value={form.email} onChange={set('email')} />
            <Field label="Contact role" value={form.contact_role} onChange={set('contact_role')} />
          </div>
        </div>
      )}

      {openMap.signature && (
        <div className="rounded-xl border-2 border-blue-300 bg-white p-3.5 shadow-sm">
          <div className="mb-2 text-xs font-extrabold text-blue-950">3. Business signature</div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Area label="Farewell" value={form.signature_farewell} onChange={set('signature_farewell')} rows={2} />
            <Field label="Business contact name" value={form.contact_person} onChange={set('contact_person')} />
            <p className="text-xs text-muted-foreground">Stored signature is not displayed or changed here pending private-file provenance verification.</p>
            <Field label="Business contact role" value={form.contact_role} onChange={set('contact_role')} />
            <Field label="Business contact email" value={form.contact_person_email} onChange={set('contact_person_email')} />
            <Field label="Business contact phone" value={form.contact_person_phone} onChange={set('contact_person_phone')} />
            <Field label="Business name" value={form.business_name} onChange={set('business_name')} />
            <Field label="Business NDIS registered provider number" value={form.ndis_provider_number} onChange={set('ndis_provider_number')} />
          </div>
        </div>
      )}

      {openMap.disclaimer && (
        <div className="rounded-xl border-2 border-teal-300 bg-white p-3.5 shadow-sm">
          <div className="mb-2 text-xs font-extrabold text-teal-950">4. Confidentiality disclaimer</div>
          <Textarea rows={3} value={form.confidentiality_disclaimer} onChange={set('confidentiality_disclaimer')} className="text-xs" />
        </div>
      )}

      {openMap.important && (
        <div className="rounded-xl border-2 border-orange-300 bg-white p-3.5 shadow-sm">
          <div className="mb-2 text-xs font-extrabold text-orange-950">5. Important business information</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="Business name" value={form.business_name} onChange={set('business_name')} />
            <Field label="Trading name" value={form.trading_name} onChange={set('trading_name')} />
            <Field label="Business structure" value={form.business_structure} onChange={set('business_structure')} />
            <Field label="Business ABN" value={form.abn} onChange={set('abn')} />
            <Field label="Business ACN" value={form.acn} onChange={set('acn')} />
            <Field label="Business registration date" type="date" value={form.registration_date} onChange={set('registration_date')} />
            <Field label="ASIC registration" value={form.asic_registration} onChange={set('asic_registration')} />
            <Field label="Business activity" value={form.business_activity} onChange={set('business_activity')} />
            <Field label="Business address" value={form.address_line} onChange={set('address_line')} />
            <Field label="Business phone" value={form.phone} onChange={set('phone')} />
            <Field label="Business email" value={form.email} onChange={set('email')} />
            <Field label="Business website" value={form.website} onChange={set('website')} />
            <Field label="Business key contact name" value={form.contact_person} onChange={set('contact_person')} />
            <Field label="Business contact email" value={form.contact_person_email} onChange={set('contact_person_email')} />
            <Field label="Business key contact phone" value={form.contact_person_phone} onChange={set('contact_person_phone')} />
          </div>
        </div>
      )}

      {openMap.operational && (
        <div className="rounded-xl border-2 border-purple-300 bg-white p-3.5 shadow-sm">
          <div className="mb-2 text-xs font-extrabold text-purple-950">6. Business operational details</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="Business name" value={form.business_name} onChange={set('business_name')} />
            <Field label="Business operating hours" value={form.operating_hours} onChange={set('operating_hours')} />
            <Field label="Preferred communication" value={form.preferred_communication} onChange={set('preferred_communication')} />
            <Field label="Business owner" value={form.business_owner} onChange={set('business_owner')} />
            <Field label="Authorised contact name" value={form.authorised_contact_name} onChange={set('authorised_contact_name')} />
            <Field label="Authorised contact" value={form.authorised_contact} onChange={set('authorised_contact')} />
            <Area label="Organisational structure" value={form.organisational_structure} onChange={set('organisational_structure')} />
            <Area label="Delegation of authority" value={form.delegation_of_authority} onChange={set('delegation_of_authority')} />
          </div>
        </div>
      )}

      {openMap.banking && (
        <div className="rounded-xl border-2 border-green-300 bg-white p-3.5 shadow-sm">
          <div className="mb-2 text-xs font-extrabold text-green-950">7. Banking &amp; financial identity</div>
          <p className="text-xs text-muted-foreground">Bank account fields are not loaded or changed here pending verified field authorization and financial review. Existing records are preserved.</p>
        </div>
      )}

      {openMap.logins && (
        <div className="rounded-xl border-2 border-amber-300 bg-white p-3.5 shadow-sm">
          <div className="mb-2 text-xs font-extrabold text-amber-950">8. Login details (management only)</div>
          <p className="text-xs text-muted-foreground">Login credentials and tax identifiers are not loaded or changed here. Existing records are preserved; secure credential migration and access review are required.</p>
        </div>
      )}

      {openMap.invoice && (
        <div className="rounded-xl border-2 border-sky-300 bg-white p-3.5 shadow-sm">
          <div className="mb-2 text-xs font-extrabold text-sky-950">9. Invoice &amp; payment terms and conditions</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="Payment terms (days)" type="number" value={form.payment_terms_days} onChange={set('payment_terms_days')} />
            <div className="grid gap-1 sm:col-span-2"><Label className="text-[11px] font-bold">Payment terms</Label><Input aria-label="Payment terms" className="h-8 text-xs" value={form.payment_terms_note} onChange={set('payment_terms_note')} /></div>
            {INVOICE_TERMS.map(([key, label]) => (
              <Area key={key} label={label} value={form[key]} onChange={set(key)} />
            ))}
            <Area label="Default invoice notes" value={form.default_invoice_notes} onChange={set('default_invoice_notes')} />
            <Area label="Bill payment instructions" value={form.payment_instructions} onChange={set('payment_instructions')} />
          </div>
        </div>
      )}

      {openMap.quote && (
        <div className="rounded-xl border-2 border-fuchsia-300 bg-white p-3.5 shadow-sm">
          <div className="mb-2 text-xs font-extrabold text-fuchsia-950">10. Quote terms &amp; conditions (Quote Centre)</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="Quote validity (days)" type="number" value={form.quote_validity_days} onChange={set('quote_validity_days')} />
            <div className="grid gap-1 sm:col-span-2"><Label className="text-[11px] font-bold">Quote terms and conditions</Label><Textarea aria-label="Quote terms and conditions" rows={3} className="text-xs" value={form.quote_terms} onChange={set('quote_terms')} /></div>
          </div>
        </div>
      )}
    </div>
  );
}