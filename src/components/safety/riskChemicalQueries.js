import { BUSINESS_TIME_ZONE } from '../../lib/businessTime.js';
export const openRiskQuery = { status: { $in: ['Identified', 'Assessed', 'Treating', 'Monitored'] } };
export const filteredRiskQuery = (rating) => ({ ...openRiskQuery, ...(rating ? { rating } : {}) });
export const filteredChemicalQuery = (hazardClass) => hazardClass === '__no_class__'
  ? { $or: [{ hazard_class: { $exists: false } }, { hazard_class: null }, { hazard_class: '' }] }
  : hazardClass ? { hazard_class: hazardClass } : {};
export const safetyDashboardToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const validDashboardDate = (date) => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date+'T00:00:00Z')) && new Date(date+'T00:00:00Z').toISOString().slice(0,10) === date;
export const safetyDashboardDate = (date) => {
  if (!validDashboardDate(date)) return 'Date not confirmed';
  return new Intl.DateTimeFormat('en-AU', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(date+'T00:00:00Z'));
};
export const chemicalEvidenceGaps = (chemical, today) => {
  const gaps=[];
  if(!String(chemical.manufacturer||'').trim()) gaps.push('Manufacturer');
  if(!String(chemical.hazard_class||'').trim()) gaps.push('Hazard class');
  if(!validDashboardDate(chemical.sds_revision_date)||chemical.sds_revision_date>today) gaps.push('Actual revision date');
  if(!String(chemical.sds_file_uri||'').trim()) gaps.push('Uploaded source SDS');
  return gaps;
};
