import { perBusiness } from '../../shared/tenantScope.ts';

// Do not send name-matched or estimated legacy payslips as authoritative payroll documents.
export default perBusiness(function() {
  return Promise.resolve(Response.json({ error: 'Payslip issuance requires a verified payroll record and independent approval. Use your authorised payroll system.' }, { status: 409 }));
});
