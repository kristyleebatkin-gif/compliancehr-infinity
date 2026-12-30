import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as app from '../src/lib/roles.js';

const source = await readFile(new URL('../base44/shared/roleMatrix.ts',import.meta.url),'utf8');
const server = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const modules = [app,server];
const version = app.GOVERNANCE_APPROVER_POLICY_VERSION;
const M = app.GOVERNANCE_APPROVER_TIERS.MANAGER;
const D = app.GOVERNANCE_APPROVER_TIERS.DIRECTOR;
const now = '2026-12-31T09:00:00.000Z';
const decision = (overrides={}) => ({
  tenant_id:'tenant-a',decision_id:'decision-a',initiator_person_id:'initiator',
  snapshot_sha256:'a'.repeat(64),action_key:'reviewed_routine_change',classification_revision:'policy-rev-1',
  classification_verified:true,status:'pending',threshold:'routine',policy_version:version,...overrides,
});
function approval(d, designation=M, index=0, principalOverrides={},receiptOverrides={}) {
  const principal = {
    tenant_id:d.tenant_id,scope:'tenant',account_status:'Active',access_approved:true,membership_status:'Active',
    designation_status:'Active',identity_verified:true,authority_verified:true,verified_at:now,
    user_id:`user-${index}`,person_id:`person-${index}`,membership_id:`membership-${index}`,
    authority_id:`authority-${index}`,authority_revision:'auth-rev-1',designation,...principalOverrides
  };
  const receipt = {
    source_verified:true,status:'approved',receipt_id:`receipt-${index}`,tenant_id:d.tenant_id,
    decision_id:d.decision_id,snapshot_sha256:d.snapshot_sha256,policy_version:d.policy_version,
    classification_revision:d.classification_revision,action_key:d.action_key,threshold:d.threshold,
    user_id:principal.user_id,person_id:principal.person_id,membership_id:principal.membership_id,
    authority_id:principal.authority_id,authority_revision:principal.authority_revision,designation:principal.designation,
    slot:index===0?'primary':'co_approver',approved_at:now,...receiptOverrides
  };
  return {principal,receipt};
}
const check=(d,ev,expect,reason) => {
  for(const m of modules){
    const r=m.assessGovernanceApprovalCriteria(d,ev,now);
    assert.equal(r.state,expect);
    if(reason)assert.equal(r.reason,reason);
    if(expect!=='blocked')assert.equal(r.production_authorization,false);
  }
};

test('governance designations are formal metadata, not existing application permissions',()=>{
  for(const m of modules){
    assert.equal(m.GOVERNANCE_APPROVER_MODEL.release_state,'staged');
    assert.equal(m.GOVERNANCE_APPROVER_MODEL.minimum_directors_per_tenant,1);
    assert.equal(m.GOVERNANCE_APPROVER_MODEL.minimum_managers_per_tenant,1);
    assert.equal(m.GOVERNANCE_APPROVER_MODEL.platform_owner_tenant_authority,false);
    assert.equal(m.ALL_ROLES.includes(D),false);
    assert.equal(m.ALL_ROLES.includes(M),false);
    assert.equal(m.hasApprovedAccess({role:D,account_status:'Active',access_approved:true}),false);
  }
});
test('routine decision requires exactly one verified Manager; absent approval remains pending',()=>{
  const d=decision();
  check(d,[],'awaiting_approvals');
  check(d,[approval(d)],'staged_criteria_satisfied');
  check(d,[approval(d,D)],'blocked','required_designations_not_satisfied');
});
test('critical decisions permit two distinct Managers or Manager and Director in either order',()=>{
  const d=decision({threshold:'critical'});
  for(const [a,b] of [[M,M],[M,D],[D,M]])check(d,[approval(d,a,0),approval(d,b,1)],'staged_criteria_satisfied');
  check(d,[approval(d,M)],'awaiting_approvals');
  check(d,[approval(d,D,0),approval(d,D,1)],'blocked','required_designations_not_satisfied');
});
test('board/high-severity and critical safety domains require Director primary and independent Manager co-approval',()=>{
  const d=decision({threshold:'director_required'});
  check(d,[approval(d,D),approval(d,M,1)],'staged_criteria_satisfied');
  check(d,[approval(d,M),approval(d,M,1)],'blocked','required_designations_not_satisfied');
  for(const action_key of ['complaint_anonymity_exception','critical_safety_configuration','critical_mass_record_operation','platform_owner_access_scope_change','registration_group_change']){
    const raw=decision({action_key,threshold:'routine'});
    check(raw,[approval(raw,M)],'blocked','receipt_not_bound_to_current_decision');
    const effective={...raw,threshold:'director_required'};
    check(raw,[approval(effective,D),approval(effective,M,1)],'staged_criteria_satisfied');
  }
});
test('same person with different account, same account, reused authority or receipt cannot dual-approve',()=>{
  const d=decision({threshold:'critical'});
  for(const fields of [{person_id:'person-0'},{user_id:'user-0'},{authority_id:'authority-0'}])
    check(d,[approval(d),approval(d,M,1,fields)],'blocked','distinct_natural_persons_required');
  check(d,[approval(d),approval(d,M,1,{}, {receipt_id:'receipt-0'})],'blocked','distinct_natural_persons_required');
  check(d,[approval(d,D),approval(d,M,1,{person_id:'initiator'})],'blocked','initiator_cannot_co_approve');
});
test('wrong tenant, metadata principal, expired/suspended or unverified authority fail closed',()=>{
  const d=decision();
  for(const fields of [
    {tenant_id:'tenant-b'},{scope:'platform'},{platform_access_scope:'metadata_owner'},
    {account_status:'Suspended'},{access_approved:false},{membership_status:'Ended'},
    {designation_status:'Revoked'},{identity_verified:false},{authority_verified:false},{verified_at:'2026-12-30T09:00:00.000Z'},
    {designation:'admin'},{person_id:''}
  ]) check(d,[approval(d,M,0,fields)],'blocked','approver_authority_not_verified');
  check(d,[{principal:{role:'Provider Administrator'},receipt:{}}],'blocked','approver_authority_not_verified');
});
test('stale, mismatched, unverified, future or replayed approval receipt cannot count',()=>{
  const d=decision();
  for(const fields of [
    {snapshot_sha256:'b'.repeat(64)},{decision_id:'other'},{policy_version:'old'},{tenant_id:'tenant-b'},
    {classification_revision:'old'},{authority_revision:'old'},{source_verified:false},{status:'pending'},
    {action_key:'other'},{threshold:'critical'},{membership_id:'other'},{approved_at:'2027-01-01T00:00:00.000Z'}
  ]) check(d,[approval(d,M,0,{},fields)],'blocked','receipt_not_bound_to_current_decision');
});
test('independence of issue owner/verifier and Director plus Manager critical closure preserved',()=>{
  const d=decision({action_key:'major_nonconformance_close',threshold:'director_required',
    remediator_person_id:'owner',verifier_person_id:'verifier'});
  check(d,[approval(d,D),approval(d,M,1)],'staged_criteria_satisfied');
  check({...d,verifier_person_id:'owner'},[],'blocked','independent_issue_verifier_required');
  check(d,[approval(d,D,0,{person_id:'owner'}),approval(d,M,1)],'blocked','remediator_cannot_approve_closure');
});
test('unclassified decision and conflicted Gemini domain policy stay blocked',()=>{
  for(const fields of [{classification_verified:false},{threshold:'unknown'},{tenant_id:'shared'},
    {status:'approved'},{snapshot_sha256:'unknown'},{initiator_person_id:''}])
    check(decision(fields),[],'blocked','decision_scope_or_classification_unverified');
  for(const action_key of ['material_price_guide_change','active_template_fork_retirement'])
    check(decision({action_key}),[],'blocked','domain_policy_requires_review');
});
