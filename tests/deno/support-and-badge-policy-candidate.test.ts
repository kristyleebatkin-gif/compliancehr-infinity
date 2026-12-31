import {assertEquals, assert} from 'jsr:@std/assert';
import {canonicalSupportIntent, supportIntentFingerprint, planSupportNotification, planStaffBadgeEmail} from '../../base44/shared/supportAndBadgePolicyCandidate.ts';
const actor={source:'authenticated-server',id:'actor-1',tenant_id:'tenant-1',active:true,approved:true,support_grant_verified:true,hr_badge_grant_verified:true};
const request={kind:'tech_support',command_key:'command-1',subject:'<private subject>',description:'private technical detail',module:'Roster',priority:'Medium',answers:{Topic:'Private topic','Contact for follow-up':'private@example.invalid',Urgency:'Medium'}};
const route={source:'verified-tenant-support-routing',tenant_id:actor.tenant_id,id:'route-1',active:true,authorized:true,reference_only:true,email:'support@example.invalid'};
const ticket={source:'independent-ticket-read',id:'ticket-1',tenant_id:actor.tenant_id,requester_id:actor.id,command_key:request.command_key,status:'Open',intent:request,fingerprint:await supportIntentFingerprint(request,actor)};
const staff={source:'independent-staff-read',id:'staff-1',tenant_id:actor.tenant_id,active:true,email_grant_verified:true,email:'staff@example.invalid',full_name:'A <B> & "C"',employee_number:"<&'>"};
Deno.test('authorized persisted ticket produces reference only and never delivery claim',async()=>{
 const result=await planSupportNotification(request,{actor,ticket,route});
 assert(result);assertEquals(result.to,route.email);assertEquals(result.ticket_id,ticket.id);
 assertEquals(result.delivered,false);assertEquals(result.requires_atomic_dispatch,true);
 assert(!JSON.stringify(result).includes('private'));assert(!JSON.stringify(result).includes('Private'));
});
for(const [name,patch] of Object.entries({
 'array kind':{kind:['tech_support']},'caller recipient':{to:'evil@example.invalid'},'caller identity':{requester_id:actor.id},'caller tenant':{tenant_id:actor.tenant_id},
 'invalid priority':{priority:'Critical'},'header injection':{subject:'Subject\r\nBcc: evil@example.invalid'},
 'unbounded answers':{answers:{Topic:'x'.repeat(1001)}},'unknown answer':{answers:{Other:'value'}},'nontext answer':{answers:{Topic:{nested:'value'}}},
 'long description':{description:'x'.repeat(4001)},'contradictory urgency':{answers:{Urgency:'Urgent'}},'missing key':{command_key:''},
 'support ticket with technical answers':{kind:'support_ticket'},
})) Deno.test(name+' is rejected before persistence',()=>assertEquals(canonicalSupportIntent({...request,...patch}),null));
for(const [name,patch] of Object.entries({
 'unauthorized actor':{actor:{...actor,support_grant_verified:false}},'suspended actor':{actor:{...actor,active:false}},
 'write echo':{ticket:{...ticket,source:'write-result'}},'foreign ticket':{ticket:{...ticket,tenant_id:'other'}},
 'foreign requester':{ticket:{...ticket,requester_id:'other'}},'wrong key':{ticket:{...ticket,command_key:'other'}},
 'different payload':{ticket:{...ticket,fingerprint:'wrong'}},'stored content mismatch':{ticket:{...ticket,intent:{...request,description:'altered'}}},'missing stored ticket':{ticket:null},
 'foreign route':{route:{...route,tenant_id:'other'}},'unapproved route':{route:{...route,authorized:false}},
 'unsafe route':{route:{...route,reference_only:false}},'multiple destinations':{route:{...route,email:'a@example.invalid,b@example.invalid'}},
})) Deno.test(name+' withholds notification plan',async()=>assertEquals(await planSupportNotification(request,{actor,ticket,route,...patch}),null));
Deno.test('badge content is escaped and headers and attachment filename are derived safely',()=>{
 const plan=planStaffBadgeEmail({staff_id:staff.id},{actor,staff});assert(plan);
 assertEquals(plan.to,staff.email);assertEquals(plan.subject,'Your name tag');assertEquals(plan.filename,'Name Tag - staff-1.pdf');
 assert(plan.html.includes('A &lt;B&gt; &amp; &quot;C&quot;'));assert(plan.html.includes('&lt;&amp;&#39;&gt;'));
 assertEquals(plan.delivered,false);assertEquals(plan.requires_server_generated_pdf,true);
});
for(const [name,cmd,evidence] of [
 ['caller supplied email',{staff_id:staff.id,to:'x@example.invalid'},{actor,staff}],
 ['caller supplied file',{staff_id:staff.id,file_uri:'private'},{actor,staff}],
 ['no hr grant',{staff_id:staff.id},{actor:{...actor,hr_badge_grant_verified:false},staff}],
 ['other tenant',{staff_id:staff.id},{actor,staff:{...staff,tenant_id:'other'}}],
 ['other staff',{staff_id:'other'},{actor,staff}],
 ['inactive staff',{staff_id:staff.id},{actor,staff:{...staff,active:false}}],
 ['unverified staff address',{staff_id:staff.id},{actor,staff:{...staff,email_grant_verified:false}}],
 ['header injection',{staff_id:staff.id},{actor,staff:{...staff,full_name:'A\r\nBcc: evil@example.invalid'}}],
 ['address injection',{staff_id:staff.id},{actor,staff:{...staff,email:'staff@example.invalid\r\nBcc: evil@example.invalid'}}],
] as const) Deno.test(name+' badge plan withheld',()=>assertEquals(planStaffBadgeEmail(cmd,evidence),null));
