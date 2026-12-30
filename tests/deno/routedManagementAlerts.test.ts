import { assertEquals } from 'jsr:@std/assert';
import { notifyRoutedManagement, routedAlertMessage } from '../../base44/shared/routedManagementAlerts.ts';

const allowed = { id: 'a', full_name: 'Synthetic manager', tenant_id: 'org-a', role: 'Provider Administrator', account_status: 'Active', access_approved: true };
function fixture(users, existing = []) {
  const creates = [], queries = [];
  const service = { entities: {
    User: { list: async () => users },
    Notification: {
      filter: async (query) => { queries.push(query); return { items: existing }; },
      create: async (payload) => { creates.push(payload); return payload; },
    },
  } };
  return { service, creates, queries };
}
Deno.test('incident routing is minimal, exact-tenant, approved and excludes metadata-only identities', async () => {
  const f = fixture([allowed,
    {...allowed,id:'foreign',tenant_id:'org-b'},
    {...allowed,id:'unlinked',tenant_id:null},
    {...allowed,id:'conflict',data:{tenant_id:'org-b'}},
    {...allowed,id:'suspended',account_status:'Suspended'},
    {...allowed,id:'pending',access_approved:false},
    {...allowed,id:'owner',platform_access_scope:'metadata_owner'},
    {...allowed,id:'employee',role:'Employee'},
  ]);
  assertEquals(await notifyRoutedManagement(f.service,'Incident','rec-1','Incident Escalation','Sensitive synthetic title and person','org-a'),1);
  assertEquals(f.creates.length,1);
  assertEquals(f.creates[0].message,'Incident recorded. Open the authorised incident register to review.');
  assertEquals(f.creates[0].tenant_id,'org-a');
  assertEquals(f.creates[0].recipient_id,'a');
  assertEquals(f.creates[0].action_url,'/incidents/rec-1');
  assertEquals(f.queries[0],{recipient_id:'a',linked_entity_type:'Incident',linked_entity_id:'rec-1',type:'Incident Escalation',tenant_id:'org-a'});
});
Deno.test('existing linked notification blocks duplicate despite old message text; missing tenant never queries', async () => {
  const f=fixture([allowed],[{id:'existing',message:'previous message'}]);
  assertEquals(await notifyRoutedManagement(f.service,'Incident','rec-1','Incident Escalation','new message','org-a'),0);
  assertEquals(f.creates.length,0);
  const g=fixture([allowed]);
  assertEquals(await notifyRoutedManagement(g.service,'Incident','rec-1','Incident Escalation','sensitive',null),0);
  assertEquals(g.queries.length,0);
  assertEquals(routedAlertMessage('DataBreach','sensitive'),'Data breach recorded. Open the authorised register to review.');
});
