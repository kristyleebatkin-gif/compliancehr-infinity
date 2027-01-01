import React, { useEffect, useState, useRef } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Image } from '@/components/ui/image';
import { Loader2, Save, UploadCloud, Sparkles } from 'lucide-react';
import { loadCompanyBranding, saveCompanyBranding } from '@/lib/companyBranding';
import { useRole } from '@/lib/useRole';
import { approvedClientScope, sameClientScope } from '@/lib/clientScopedEntities';

export default function BusinessIdentityCard({actions=null}){
  const {user}=useRole();
  const scope=approvedClientScope(getClientTenantContext(),user);
  if(!scope||scope.tenant==='shared'||!['admin','Provider Administrator'].includes(user?.role))return <p role="alert" className="text-sm">Authorised provider administration access is required.</p>;
  return <ScopedBusinessIdentityCard key={scope.key} scope={scope} actions={actions}/>;
}
function ScopedBusinessIdentityCard({scope,actions}){
  const { toast } = useToast();
  const [companyName, setCompanyName] = useState('');
  const [slogan, setSlogan] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [providerId, setProviderId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadError,setLoadError]=useState('');
  const [held,setHeld]=useState(false);
  const lock=useRef(false);
  const current=()=>sameClientScope(scope,getClientTenantContext());

  useEffect(() => {
    (async () => {
      try {
        const branding = await loadCompanyBranding();
        if(!current())return;
        if(branding.brandingStatus!=='observed'||!branding.providerId||branding.logoStatus==='unavailable'){setLoadError('Saved business identity could not be confirmed. Reconcile business details before editing.');return;}
        setCompanyName(branding.companyName || '');
        setSlogan(branding.slogan || '');
        setLogoUrl(branding.recordedLogoUrl || '');
        setProviderId(branding.providerId || '');
      } catch { if(current())setLoadError('Business identity unavailable. Reopen after checking the register.'); } finally {
        if(current())setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    const syncName = (event) => { if(current()&&event.detail?.scopeKey===scope.key)setCompanyName(event.detail.companyName); };
    window.addEventListener('company-identity-saved', syncName);
    return () => window.removeEventListener('company-identity-saved', syncName);
  }, []);

  const uploadLogo = async (file) => {
    if (!file||!current()||held||loadError||lock.current) return;
    const actor=await base44.auth.me().catch(()=>null);
    if(!current()||approvedClientScope(getClientTenantContext(),actor)?.key!==scope.key)return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
      if(!current())return;
      setLogoUrl(file_url);
      toast({ title: 'Logo upload returned a URL',description:'Save and verify the business identity before use.' });
    } catch (error) {
      toast({ title: 'Logo upload failed', description: error.message, variant: 'destructive' });
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if(!current()||held||loadError||lock.current||uploading)return;
    lock.current=true;setSaving(true);
    try {
      const branding = await saveCompanyBranding({ providerId, companyName, slogan, logoUrl },scope);
      if(!current())return;
      setCompanyName(branding.companyName);
      setSlogan(branding.slogan);
      setLogoUrl(branding.recordedLogoUrl || '');
      setProviderId(branding.providerId || providerId);
      toast({ title: 'Business identity saved and readback matched' });
    } catch (error) {
      if(current()){setHeld(true);toast({title:'Branding save not confirmed',description:'Reconcile before reopening this editor.',variant:'destructive'});}
    } finally {
      lock.current=false;if(current())setSaving(false);
    }
  };

  if(!current())return <p role="alert">Account scope changed.</p>;
  if(loadError)return <p role="alert" className="text-sm text-destructive">{loadError}</p>;
  if (loading) return <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div
      className="overflow-hidden rounded-2xl border-2 shadow-panel"
      style={{
        borderColor: '#7c3aed66',
        background: 'linear-gradient(145deg, rgba(37,99,235,0.10) 0%, rgba(124,58,237,0.12) 52%, rgba(236,72,153,0.10) 100%)',
      }}
    >
      <div
        className="comm-panel-bar flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-white"
        style={{ background: 'linear-gradient(120deg, #2563eb 0%, #7c3aed 52%, #ec4899 100%)' }}
      >
        <div className="flex items-center gap-2 text-sm font-extrabold">
          <Sparkles className="h-4 w-4" />
          Business Identity — Save Logo, Business Name &amp; Slogan (Blue · Purple · Pink)
        </div>
      </div>

      <div className="p-5 space-y-4">
        <p className="text-xs font-bold text-foreground/80">
          Saved business identity is used by document-branding consumers. Verify each generated document before use.
        </p>
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex aspect-[13/7] w-44 max-w-full shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-violet-400 bg-white p-0.5 shadow-md">
            {logoUrl
              ? <Image src={logoUrl} alt="Business logo" fittingType="fit" className="h-full w-full object-contain" />
              : <span className="text-[11px] font-bold text-muted-foreground">No logo</span>}
          </div>
          <div className="grid flex-1 gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label className="font-extrabold text-violet-950">Business name</Label>
              <Input aria-label="Business name" className="bg-white font-bold" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label className="font-extrabold text-violet-950">Slogan</Label>
              <Input aria-label="Slogan" className="bg-white font-bold" value={slogan} onChange={(e) => setSlogan(e.target.value)} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-1">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 border-violet-400 bg-white px-4 h-10 text-xs font-extrabold text-violet-800 shadow-sm hover:bg-violet-50">
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4 text-pink-600" />}
            Upload logo
            <input type="file" className="hidden" disabled={saving||uploading||held} accept=".png,.jpg,.jpeg,.webp" onChange={(e) => uploadLogo(e.target.files?.[0])} />
          </label>
          <Button
            onClick={save}
            disabled={saving||uploading||held}
            className="h-10 rounded-xl px-5 text-xs font-extrabold text-white shadow-md"
            style={{ background: 'linear-gradient(120deg, #2563eb 0%, #7c3aed 52%, #ec4899 100%)' }}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Logo, Name &amp; Slogan
          </Button>
          {actions}
        </div>
      </div>
    </div>
  );
}