import { base44 } from '@/api/base44Client';
export default {
  requestReview: async (values) => (await base44.functions.invoke('employeePersonalRecords', { action: 'requestTrainingReview', values })).data?.record,
};
