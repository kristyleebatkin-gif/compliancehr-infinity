import { base44, getClientTenantContext } from '@/api/base44Client';
import { approvedClientScope } from '@/lib/clientScopedEntities';
import { createScopedBrandingCache, requireBrandingScope, checkedBrandingPage, supportedBrandingLogo } from '@/lib/brandingScope';

// Browser cache only: exact actor/tenant/epoch, never read legacy persisted entries.
const STORAGE_PREFIX = 'compliancehr_company_branding';
const cache=createScopedBrandingCache(getClientTenantContext);
const check=scope=>requireBrandingScope(getClientTenantContext,scope);
const scopeNow=()=>approvedClientScope(getClientTenantContext());

export function clearCompanyBrandingCache() {
  cache.clear();
  try {
    Object.keys(localStorage)
      .filter((key) => key === STORAGE_PREFIX || key.startsWith(`${STORAGE_PREFIX}:`))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage may be unavailable (private mode); nothing to clear.
  }
}
export const COMPLIANCE_HR_FOOTER = 'ComplianceHR Infinity | Complete Control. Greater Confidence. Brighter Success.';
export const OFFICIAL_LOGO_WITH_SLOGAN_URL = 'https://media.base44.com/images/public/6ac9f91f0d82b1f80ec6a25f/4f9e398f4_generated_image.png';
export const COMPANY_LOGO_URL = OFFICIAL_LOGO_WITH_SLOGAN_URL;
export const COMPANY_NAME = 'ComplianceHR Infinity';
export const COMPANY_SLOGAN = 'Complete Control. Greater Confidence. Brighter Success.';
const DEFAULTS = {
  companyName: 'ComplianceHR Infinity',
  slogan: 'Complete Control. Greater Confidence. Brighter Success.',
  logoUrl: OFFICIAL_LOGO_WITH_SLOGAN_URL,
  logoDataUrl: '',
  recordedLogoUrl: '',
  logoStatus:'not-recorded',
  // Contact details always come from the business's own Business Details record;
  // no business's address, ABN, phone or email is built into the app.
  addressLine: '',
  abn: '',
  phone: '',
  email: '',
  brandingStatus: 'unavailable',
};

const composeAddress = (business) => [
  business?.address_line,
  [business?.suburb, business?.state, business?.postcode].filter(Boolean).join(' '),
].filter(Boolean).join(', ');

// Each business prints its own name (decision 14 Nov 2026: Choices North Queensland's documents show
// Choices North Queensland; ComplianceHR Infinity appears only in the footer as the platform).
const businessToBranding = (business) => ({
  companyName: String(business?.business_name || business?.trading_name || '').trim(),
  addressLine: composeAddress(business) || '',
  abn: business?.abn || '',
  phone: business?.phone || '',
  email: business?.email || '',
});

async function logoUrlToDataUrl(url,scope) {
  if (!url) return '';
  check(scope);
  if(!supportedBrandingLogo(url))throw new Error('Business logo source not supported.');
  const parsed=new URL(url);
  const blob = await fetch(parsed.href,{redirect:'error'}).then((response) => {
    if (!response.ok) throw new Error('The company logo could not be loaded.');
    return response.blob();
  });
  check(scope);
  if(!['image/png','image/jpeg','image/webp','image/gif'].includes(blob.type)||blob.size>5*1024*1024)throw new Error('Business logo format or size unavailable.');
  const value=await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  check(scope);return value;
}

export function getCompanyBranding() {
  const scope=scopeNow();
  const stored=cache.get(scope);
  return {...DEFAULTS,...(stored||{})};
}

export function hasConfiguredCompanyBranding() {
  const value=getCompanyBranding();
  return value.brandingStatus==='observed'&&Boolean(value.companyName);
}

// Every asynchronous caller must supply the scope captured before its work.
export function cacheCompanyBranding(branding,scope) {
  check(scope);
  return cache.set(scope,{...DEFAULTS,...cache.get(scope),...branding});
}

const providerFields=['id','tenant_id','provider_name','document_branding_active','document_slogan','logo_url'];
const businessFields=['id','tenant_id','business_name','trading_name','address_line','suburb','state','postcode','abn','phone','email'];
const observedActor=async scope=>{
  check(scope);
  const actor=await base44.auth.me();
  if(approvedClientScope(getClientTenantContext(),actor)?.key!==scope.key)throw new Error('Account scope changed.');
  check(scope);return actor;
};

export async function loadCompanyBranding() {
  const scope=scopeNow();
  if(!scope||scope.tenant==='shared')return {...DEFAULTS,providerId:''};
  let provider,business;
  try {
    await observedActor(scope);
    const [providerPage,businessPage]=await Promise.all([
      base44.entities.Provider.filter({tenant_id:scope.tenant,document_branding_active:true},{sort:'-created_date',limit:2,fields:providerFields}),
      base44.entities.BusinessDetails.filter({tenant_id:scope.tenant},{sort:'-created_date',limit:2,fields:businessFields}),
    ]);
    check(scope);
    provider=checkedBrandingPage(providerPage,scope,p=>p.document_branding_active===true);
    business=checkedBrandingPage(businessPage,scope);
    await observedActor(scope);
  } catch {
    check(scope);
    cache.set(scope,DEFAULTS);return {...DEFAULTS,providerId:''};
  }
  if(!provider&&!business){cache.set(scope,DEFAULTS);return {...DEFAULTS,providerId:''};}
  const businessBranding=businessToBranding(business);
  const recordedLogoUrl=supportedBrandingLogo(provider?.logo_url)?provider.logo_url:'';
  const logoUrl=recordedLogoUrl||DEFAULTS.logoUrl;
  let logoDataUrl='';
  // No logo cached under a different source URL; stale responses cannot update cache.
  const previous=cache.get(scope);
  if(previous?.logoUrl===logoUrl&&previous.logoDataUrl)logoDataUrl=previous.logoDataUrl;
  else if(supportedBrandingLogo(provider?.logo_url)){
    try { logoDataUrl=await logoUrlToDataUrl(logoUrl,scope); }
    catch { check(scope); }
  }
  await observedActor(scope);
  const companyName=businessBranding.companyName||String(provider?.provider_name||'').trim();
  const value={
    ...businessBranding,companyName:companyName||DEFAULTS.companyName,
    slogan:provider?String(provider.document_slogan??'').trim():DEFAULTS.slogan,
    logoUrl,logoDataUrl,recordedLogoUrl,logoStatus:provider?.logo_url?(supportedBrandingLogo(provider.logo_url)?'source-observed':'unavailable'):'not-recorded',brandingStatus:companyName?'observed':'unavailable',
  };
  return {...cacheCompanyBranding(value,scope),providerId:provider?.id||''};
}

export async function saveCompanyBranding({providerId,companyName,slogan,logoUrl},expectedScope) {
  const scope=check(expectedScope);
  const actor=await observedActor(scope);
  if(!['admin','Provider Administrator'].includes(actor.role))throw new Error('Authorised provider administrator required.');
  if(typeof providerId!=='string'||!providerId.trim())throw new Error('An exact active provider branding record is required; reconcile or set up the provider first.');
  if(typeof companyName!=='string'||!companyName.trim())throw new Error('Business name is required.');
  if(logoUrl&&!supportedBrandingLogo(logoUrl))throw new Error('Business logo source not supported.');
  const payload={provider_name:companyName.trim(),logo_url:logoUrl||''};
  // Re-observe the exact active provider. No implicit selection of inactive records.
  const existing=await loadCompanyBranding();
  check(scope);
  if(existing.brandingStatus!=='observed'||existing.providerId!==providerId||existing.logoStatus==='unavailable')throw new Error('Current provider branding could not be confirmed.');
  const response=await base44.functions.invoke('updateCompanyBranding',{
    tenant_id:scope.tenant,provider_id:providerId||'',company_name:payload.provider_name,
    company_slogan:slogan?.trim()||'',logo_url:payload.logo_url,
  });
  check(scope);
  if(response.data?.success!==true||response.data.tenant_id!==scope.tenant||typeof response.data.provider_id!=='string'||!response.data.provider_id||
    (providerId&&providerId!==response.data.provider_id))throw new Error('Branding write receipt could not be confirmed. Reconcile before retrying.');
  const saved=await loadCompanyBranding();
  check(scope);
  if(saved.brandingStatus!=='observed'||saved.providerId!==response.data.provider_id||saved.companyName!==payload.provider_name||
    saved.slogan!==String(slogan??'').trim()||saved.recordedLogoUrl!==payload.logo_url)throw new Error('Branding readback could not be confirmed. Reconcile before retrying.');
  window.dispatchEvent(new CustomEvent('company-identity-saved',{detail:{companyName:saved.companyName,scopeKey:scope.key}}));
  return {...saved,active:true};
}

export function drawCompanyBranding(doc, x, y, { fontSize = 16, logoSize = 30, maxWidth = 240 } = {}) {
  const branding = getCompanyBranding();
  let textX = x;
  if (branding.logoDataUrl) {
    try {
      const properties = doc.getImageProperties(branding.logoDataUrl);
      const ratio = Math.min(logoSize / properties.width, logoSize / properties.height);
      const width = properties.width * ratio;
      const height = properties.height * ratio;
      const boxY = y - logoSize + 5;
      doc.setFillColor(255);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, boxY, logoSize, logoSize, 3, 3, 'FD');
      doc.addImage(
        branding.logoDataUrl,
        x + (logoSize - width) / 2,
        boxY + (logoSize - height) / 2,
        width,
        height,
      );
      textX += logoSize + 12;
    } catch {
      // Keep the company name visible when an unsupported logo format is cached.
    }
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);
  doc.setTextColor(15, 23, 42);
  const availableWidth = Math.min(maxWidth, doc.internal.pageSize.getWidth() - textX - 40);
  const nameLines = doc.splitTextToSize(branding.companyName, availableWidth);
  doc.text(nameLines, textX, y, { lineHeightFactor: 1.2 });
  let bottomY = y + (nameLines.length - 1) * fontSize * 1.2 + 15;
  const sloganSize = Math.max(7.5, fontSize * 0.5);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(sloganSize); doc.setTextColor(71, 85, 105);
  if (branding.slogan) {
    const sloganLines = doc.splitTextToSize(branding.slogan, availableWidth);
    doc.text(sloganLines, textX, bottomY, { lineHeightFactor: 1.35 });
    bottomY += sloganLines.length * sloganSize * 1.35 + 4;
  }
  if (branding.addressLine) {
    doc.setFontSize(7); doc.setTextColor(100, 116, 139);
    const addressLines = doc.splitTextToSize(branding.addressLine, availableWidth);
    doc.text(addressLines, textX, bottomY, { lineHeightFactor: 1.35 });
    bottomY += addressLines.length * 9.5 + 5;
  }
  for (const [offset, color] of [[0, [37, 99, 235]], [18, [124, 58, 237]], [36, [236, 72, 153]]]) {
    doc.setFillColor(...color); doc.rect(textX + offset, bottomY, 18, 2.5, 'F');
  }
  return { ...branding, textX, bottomY: bottomY + 3 };
}

export function drawBlankBusinessBranding(doc, x, y) {
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(x, y - 27, 74, 34, 3, 3, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('BUSINESS LOGO', x + 37, y - 7, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Business name', x + 88, y - 9);
  doc.setDrawColor(148, 163, 184);
  doc.line(x + 88, y + 3, x + 350, y + 3);
  doc.setFillColor(37, 99, 235);
  doc.rect(x + 88, y + 7, 42, 2, 'F');
}

export function drawDocumentFooter(doc, {
  title = '',
  code = '',
  docType = '',
  confidential = '',
  margin = 40,
} = {}) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const pages = doc.internal.getNumberOfPages();
  const descriptor = [confidential, docType && docType !== title && docType, title, code && `(${code})`].filter(Boolean).join(' | ');
  const branding = getCompanyBranding();
  const footerTextX = branding.logoDataUrl ? margin + 24 : margin;
  // The footer is the platform's own identity, so it always uses the ComplianceHR slogan.
  const slogan = COMPANY_SLOGAN;

  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    // Brand accent rule and a clean divider line to open the footer.
    doc.setFillColor(37, 99, 235);
    doc.rect(margin, pageH - 48, 18, 2.5, 'F');
    doc.setFillColor(124, 58, 237);
    doc.rect(margin + 18, pageH - 48, 18, 2.5, 'F');
    doc.setFillColor(236, 72, 153);
    doc.rect(margin + 36, pageH - 48, 18, 2.5, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageH - 42, pageW - margin, pageH - 42);
    if (branding.logoDataUrl) {
      try {
        const properties = doc.getImageProperties(branding.logoDataUrl);
        const ratio = Math.min(14 / properties.width, 14 / properties.height);
        doc.addImage(
          branding.logoDataUrl,
          margin,
          pageH - 33,
          properties.width * ratio,
          properties.height * ratio,
        );
      } catch {
        // Preserve the text footer if the cached logo format is unsupported.
      }
    }
    // Separate columns keep the brand, document identifier and page number apart.
    const available = pageW - footerTextX - margin;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(30, 41, 59);
    doc.text('ComplianceHR Infinity', footerTextX, pageH - 30);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(100, 116, 139);
    if (descriptor) doc.text(descriptor, pageW - margin, pageH - 30, { align: 'right', maxWidth: Math.max(70, available - 150) });
    doc.setFont('helvetica', 'italic');
    doc.text(slogan, footerTextX, pageH - 17, { maxWidth: available - 75 });
    doc.setFont('helvetica', 'normal');
    doc.text(`Page ${page} of ${pages}`, pageW - margin, pageH - 17, { align: 'right' });
  }
}