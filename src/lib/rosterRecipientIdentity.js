// Bind a newly confirmed name selection to exactly one active profile, within existing tenant permissions.
export async function resolveRosterRecipient(dao,name,tenant){
  if(!name)return '';
  if(!tenant)throw new Error('Business scope was not confirmed. Refresh before assigning.');
  const response=await dao.filter({full_name:name,tenant_id:tenant},{limit:2,fields:['id','tenant_id','full_name','status']});
  const rows=Array.isArray(response)?response:response?.items;
  if(!Array.isArray(rows)||rows.length!==1||response?.has_more||response?.next_cursor||!rows[0].id||rows[0].tenant_id!==tenant||rows[0].full_name!==name||!['Active','On Leave'].includes(rows[0].status))throw new Error('The selected profile could not be uniquely verified. Review the employee or participant register before assigning.');
  return rows[0].id;
}

export async function confirmedRosterRecipients(base44,data,tenant){
  const [staff_profile_id,participant_id]=await Promise.all([
    resolveRosterRecipient(base44.entities.StaffProfile,data.employee_name,tenant),
    resolveRosterRecipient(base44.entities.ParticipantProfile,data.participant_name,tenant),
  ]);
  return {staff_profile_id,participant_id};
}
