// Review snapshot, not a connector-status API. Unknown external contracts are not
// treated as absent. Update only from dated documentary evidence in the register.
const common={status:'blocked',commercialOwner:'Not evidenced',technicalOwner:'Codex',contractReference:null,commercialTerms:null,securityAssessment:'not evidenced',testAccessDate:null,productionApprovalDate:null,attestationSchedule:null,attestationValidUntil:null,operationalReceipt:null,marketingApproval:null,verifiedOn:'2026-12-23',verifiedBy:'Technical integration review (source + connector catalog)'};
export const GOVERNMENT_INTEGRATION_EVIDENCE=Object.freeze([
 {...common,id:'VEVO',name:'VEVO',purpose:'Worker work-rights checks',accessModel:'Authorised organisation access',evidence:'No app connection or approved access evidence identified.',dependency:'DHA organisation authority, worker permission, permitted technical and commercial pathway.',source:'https://immi.homeaffairs.gov.au/visa-conditions-subsite/Pages/vevo-for-organisations.aspx',reviewer:'Immigration lawyer / DHA relationship holder'},
 {...common,id:'AHPRA',name:'Ahpra',purpose:'Health practitioner registration',accessModel:'Public register or approved PIE data exchange',evidence:'No approved PIE agreement or app adapter evidenced. Public lookup is separate; API onward-sharing terms require explicit permission.',dependency:'Approved PIE/service integrator agreement, permitted lookup, security review.',source:'https://www.ahpra.gov.au/Registration/Employer-Services/External-data-exchange-services/Practitioner-information-exchange.aspx',reviewer:'Health-law specialist / Ahpra'},
 {...common,id:'NDIS_SCREENING',name:'NDIS Worker Screening',purpose:'Worker clearance verification',accessModel:'Authorised linked-worker portal workflow',evidence:'Internal clearance records and expiry reminders only; no live agency verification.',dependency:'Employer and worker links; permitted integration pathway and confidentiality arrangements.',source:'https://www.ndiscommission.gov.au/workforce/worker-screening/worker-screening-registered-providers',reviewer:'NDIS compliance specialist / Commission'},
 {...common,id:'PRODA',name:'PRODA',purpose:'Authorised provider service access',accessModel:'Services Australia organisation/B2B authorisation',evidence:'Internal invoice review CSV explicitly not for upload; portal links, no approved integration or claim receipt.',dependency:'Organisation and authorised B2B device, relevant service approval and security assessment.',source:'https://www.servicesaustralia.gov.au/managing-b2b-devices-proda?context=33786',reviewer:'Services Australia integration specialist'},
 {...common,id:'PACE',name:'PACE / NDIA',purpose:'Authorised participant plan and provider workflows',accessModel:'NDIA approved direct or indirect digital partner pathway',evidence:'No approved NDIA API adapter, production approval or test tenant access evidenced.',dependency:'NDIA approved integration, technical pack, test access, production approval and attestation.',source:'https://www.ndis.gov.au/providers/working-provider/using-provider-portals/how-connect-our-systems',reviewer:'NDIA integration specialist'},
]);
const validDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const evidence=v=>typeof v==='string'&&v.trim().length>0&&!['unknown','not evidenced','none','pending'].includes(v.trim().toLowerCase());
export function evaluateIntegrationEvidence(row,today){
 const contract=evidence(row.contractReference);
 const testAccess=validDay(today)&&validDay(row.testAccessDate)&&row.testAccessDate<=today;
 const productionApproval=validDay(today)&&validDay(row.productionApprovalDate)&&row.productionApprovalDate<=today;
 const attested=validDay(today)&&validDay(row.attestationValidUntil)&&row.attestationValidUntil>=today&&evidence(row.attestationSchedule);
 const operational=contract&&testAccess&&productionApproval&&row.status==='fully-operational'&&evidence(row.operationalReceipt)&&/^completed-\d{4}-\d{2}-\d{2}$/.test(row.securityAssessment)&&validDay(row.securityAssessment.slice(10))&&row.securityAssessment.slice(10)<=today;
 // Marketing is denied unless an explicit recorded approval with supporting evidence exists.
 const permitted=operational&&attested&&evidence(row.marketingApproval);
 return {contract,testAccess,productionApproval,operational,attested,permitted,marketing:permitted?'approved evidence on file':'none'};
}
export function integrationEvidenceTotals(rows,today){
 const evaluated=rows.map(row=>evaluateIntegrationEvidence(row,today));
 return {total:rows.length,contracts:evaluated.filter(r=>r.contract).length,testAccess:evaluated.filter(r=>r.testAccess).length,operational:evaluated.filter(r=>r.operational).length,currentAttestation:evaluated.filter(r=>r.attested).length,marketing:evaluated.filter(r=>r.permitted).length};
}
