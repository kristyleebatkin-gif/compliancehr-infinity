import React, { useEffect, useState, useRef } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { loadCompanyBranding, saveCompanyBranding } from '@/lib/companyBranding';
import { useRole } from '@/lib/useRole';
import { approvedClientScope, sameClientScope } from '@/lib/clientScopedEntities';
import { checkedBrandingPage } from '@/lib/brandingScope';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import ExecutiveWallScene, { SQUISHED_GRADIENT } from '@/components/safe/ExecutiveWallScene';
import { UploadCloud, Save, Loader2, PenSquare } from 'lucide-react';

const DEFAULT_LOGO = 'https://media.base44.com/images/public/6ac9f91f0d82b1f80ec6a25f/3196f8f22_generated_image.png';

export const SOFTWARE_INFO = {
  name: 'ComplianceHR Infinity',
  taglineLine1: 'Your Comprehensive ALL-IN-ONE',
  taglineLine2: 'Business Documentation Platform',
  sloganLine1: 'Complete Control. Greater Confidence.',
  sloganLine2: 'Brighter Success',
  slogan: 'Complete Control. Greater Confidence. Brighter Success',
  description: 'All-in-one, Smart, Comprehensive, Business Super, Documentation Platform',
  developer: {
    name: 'Kristy Lee Whelan',
    location: 'North QLD',
    phone: '0402 165 668',
    email: 'kristyleebatkin@live.com.au',
  },
  business: {
    business_name: '', short_name: '', trading_name: '', abn: '', ndis_provider_number: '', address_line: '', contact_person: '', phone: '', email: '',
  },
};

export default function SoftwareAndSafeBanner({compact=false}){
  const {user}=useRole();
  const scope=approvedClientScope(getClientTenantContext(),user);
  if(!scope||scope.tenant==='shared')return <p role="status" className="text-sm">Business identity unavailable.</p>;
  return <ScopedSoftwareAndSafeBanner key={scope.key} scope={scope} compact={compact} canEdit={['admin','Provider Administrator'].includes(user?.role)}/>;
}
function ScopedSoftwareAndSafeBanner({scope,compact,canEdit}){
  const { toast } = useToast();
  const [branding, setBranding] = useState({
    companyName: SOFTWARE_INFO.business.business_name,
    slogan: SOFTWARE_INFO.slogan,
    logoUrl: DEFAULT_LOGO,
    providerId: '',
  });
  const [business, setBusiness] = useState(SOFTWARE_INFO.business);
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [available,setAvailable]=useState(false);
  const [editableRecord,setEditableRecord]=useState(false);
  const [held,setHeld]=useState(false);
  const lock=useRef(false);
  const current=()=>sameClientScope(scope,getClientTenantContext());

  const load = async () => {
    try {
      const [b, page] = await Promise.all([
        loadCompanyBranding(),
        base44.entities.BusinessDetails.filter({tenant_id:scope.tenant},{sort:'-created_date',limit:2,fields:['id','tenant_id','business_name','trading_name','abn','ndis_provider_number','address_line','contact_person','phone','email']}),
      ]);
      if(!current())return;
      const rec=checkedBrandingPage(page,scope);
      setAvailable(b.brandingStatus==='observed');
      setEditableRecord(b.brandingStatus==='observed'&&!!b.providerId&&b.logoStatus!=='unavailable');
      setBranding({
        companyName: rec?.business_name || b?.companyName || SOFTWARE_INFO.business.business_name,
        slogan: b?.slogan || SOFTWARE_INFO.slogan,
        logoUrl: b?.recordedLogoUrl || '',
        providerId: b?.providerId || '',
      });
      if (rec&&b.brandingStatus==='observed') {
        setBusiness({
          business_name: rec.business_name || SOFTWARE_INFO.business.business_name,
          short_name: SOFTWARE_INFO.business.short_name,
          trading_name: rec.trading_name || SOFTWARE_INFO.business.trading_name,
          abn: rec.abn || SOFTWARE_INFO.business.abn,
          ndis_provider_number: rec.ndis_provider_number || SOFTWARE_INFO.business.ndis_provider_number,
          address_line: rec.address_line || SOFTWARE_INFO.business.address_line,
          contact_person: rec.contact_person || SOFTWARE_INFO.business.contact_person,
          phone: rec.phone || SOFTWARE_INFO.business.phone,
          email: rec.email || SOFTWARE_INFO.business.email,
        });
      }else setBusiness(SOFTWARE_INFO.business);
    } catch {
      if(current()){setAvailable(false);setEditableRecord(false);setBusiness(SOFTWARE_INFO.business);setBranding({companyName:'',slogan:'',logoUrl:DEFAULT_LOGO,providerId:''});}
    }
  };

  useEffect(() => {
    load();
    const refresh = event => {if(current()&&event.detail?.scopeKey===scope.key)load();};
    window.addEventListener('company-identity-saved', refresh);
    return () => window.removeEventListener('company-identity-saved', refresh);
  }, []);

  const handleUploadLogo = async (file) => {
    if (!file||!current()||!canEdit||!editableRecord||held||lock.current)return;
    const actor=await base44.auth.me().catch(()=>null);
    if(!current()||approvedClientScope(getClientTenantContext(),actor)?.key!==scope.key)return;
    setUploadingLogo(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      if(!current())return;
      setBranding((prev) => ({ ...prev, logoUrl: file_url }));
      toast({ title: 'Logo upload returned a URL — save and verify before use' });
    } catch (err) {
      toast({ title: 'Logo upload failed', description: err.message, variant: 'destructive' });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveIdentity = async () => {
    if(!current()||!canEdit||!editableRecord||held||lock.current||uploadingLogo)return;
    lock.current=true;setSavingIdentity(true);
    try {
      const saved = await saveCompanyBranding({
        providerId: branding.providerId,
        companyName: branding.companyName,
        slogan: branding.slogan,
        logoUrl: branding.logoUrl,
      },scope);
      if(!current())return;
      setBranding((prev) => ({
        ...prev,
        companyName: saved.companyName,
        slogan: saved.slogan,
        logoUrl: saved.recordedLogoUrl || '',
        providerId: saved.providerId || prev.providerId,
      }));
      setEditingIdentity(false);
      toast({ title: 'Business identity readback matched' });
    } catch (err) {
      if(current()){setHeld(true);toast({title:'Branding save not confirmed',description:'Reconcile before reopening this editor.',variant:'destructive'});}
    } finally {
      lock.current=false;if(current())setSavingIdentity(false);
    }
  };

  if(!current())return <p role="alert">Account scope changed.</p>;
  return (
    <section className="space-y-3">
      {canEdit&&available&&!editableRecord&&<p role="status" className="text-xs text-muted-foreground">An exact active provider branding record is required before editing the frame.</p>}
      {!available&&<p role="status" className="text-xs text-muted-foreground">Business identity not confirmed. Showing platform branding only.</p>}
      {/* Top-Left Frame (Logo, Name, Slogan + Chair Back Front Left) & Twice-Size Top-Right Colour Area */}
      <ExecutiveWallScene
        logoUrl={branding.logoUrl || DEFAULT_LOGO}
        companyName={branding.companyName || 'ComplianceHR Infinity'}
        sloganLine1={SOFTWARE_INFO.sloganLine1}
        sloganLine2={SOFTWARE_INFO.sloganLine2}
        business={business}
        developer={SOFTWARE_INFO.developer}
        softwareName={SOFTWARE_INFO.name}
      />

      {/* Squashed Quick Bar to Edit & Save Logo, Name & Slogan */}
      {!compact && canEdit && editableRecord && !held && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#A855F7]/50 bg-[#081018] px-3 py-1.5 text-white shadow-sm">
          <span className="text-[11px] font-extrabold text-white">
            Software: ComplianceHR Infinity · Complete Control. Greater Confidence. Brighter Success.
          </span>
          <button
            type="button"
            onClick={() => setEditingIdentity((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-extrabold text-white shadow-sm"
            style={{ background: SQUISHED_GRADIENT }}
          >
            <PenSquare className="h-3 w-3" />
            {editingIdentity ? 'Close Editor' : 'Edit Frame'}
          </button>
        </div>
      )}

      {editingIdentity && canEdit && editableRecord && !held && (
        <div
          className="rounded-xl border-2 border-violet-300 p-4"
          style={{
            background: 'linear-gradient(120deg, rgba(37,99,235,0.12) 0%, rgba(124,58,237,0.12) 50%, rgba(236,72,153,0.12) 100%)',
          }}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-1">
              <Label className="text-xs font-extrabold text-violet-900">Business Name</Label>
              <Input aria-label="Business Name"
                value={branding.companyName}
                onChange={(e) => setBranding((prev) => ({ ...prev, companyName: e.target.value }))}
                className="bg-white font-bold h-8 text-xs"
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-xs font-extrabold text-violet-900">Slogan</Label>
              <Input aria-label="Slogan"
                value={branding.slogan}
                onChange={(e) => setBranding((prev) => ({ ...prev, slogan: e.target.value }))}
                className="bg-white font-bold h-8 text-xs"
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-xs font-extrabold text-violet-900">Logo URL or Upload</Label>
              <div className="flex items-center gap-1.5">
                <Input aria-label="https://"
                  value={branding.logoUrl}
                  readOnly
                  placeholder="https://..."
                  className="bg-white font-bold h-8 text-xs"
                />
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-violet-400 bg-white px-2.5 py-1.5 text-xs font-extrabold text-violet-800 shadow-sm hover:bg-violet-50">
                  {uploadingLogo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UploadCloud className="h-3.5 w-3.5 text-pink-600" />}
                  Upload
                  <input type="file" className="hidden" disabled={savingIdentity||uploadingLogo||held} accept=".png,.jpg,.jpeg,.webp" onChange={(e) => handleUploadLogo(e.target.files?.[0])} />
                </label>
              </div>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Button
              size="sm"
              onClick={handleSaveIdentity}
              disabled={savingIdentity||uploadingLogo||held}
              className="text-white font-extrabold shadow-md"
              style={{ background: SQUISHED_GRADIENT }}
            >
              {savingIdentity ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Logo, Name &amp; Slogan
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}