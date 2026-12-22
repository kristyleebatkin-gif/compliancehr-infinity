import {perBusiness,createScopedClientFromRequest} from '../../shared/tenantScope.ts';
import {scopedAlertContext} from '../../shared/scopedAlertContext.ts';
import {canAccessNav} from '../../shared/roleMatrix.ts';
export default perBusiness(async function(req){
  try{
    const base=createScopedClientFromRequest(req),c=await scopedAlertContext(base,['admin','Provider Administrator']);
    if(!c)return Response.json({error:'Approved business administrator required.'},{status:403});
    const body=await req.json();
    if(!body.po_id||!['create','update'].includes(body.event)||body.tenant_id&&body.tenant_id!==c.tenant)return Response.json({error:'Invalid purchase order event.'},{status:400});
    const [po]=await c.scan('PurchaseOrder',{id:body.po_id});
    if(!po)return Response.json({error:'Purchase order not found.'},{status:404});
    const recipients=c.approved.filter(a=>['admin','Provider Administrator','Finance & Accounts Officer','Administration'].includes(a.role)&&canAccessNav(a.role,'procurement'));
    if(body.dry_run===true)return Response.json({ok:true,dry_run:true,eligible:recipients.length});
    let notified=0,existing=0,failed=0;
    for(const a of recipients)try{
      if(await c.notify({type:'General',severity:'Info',recipient:a.email,recipient_id:a.id,linked_entity_type:'PurchaseOrder',linked_entity_id:po.id,action_url:'/procurement?review='+encodeURIComponent(po.id)+'&notice='+encodeURIComponent(po.updated_date||po.created_date||po.status),message:'Purchase order '+String(po.po_number||'record')+' · recorded status '+String(po.status||'Unknown')+'. Review the register if action is needed.'}))notified++;else existing++;
    }catch{failed++;}
    return Response.json({ok:failed===0,notified,existing,failed,delivery:'In-app only'},{status:failed?503:200});
  }catch{return Response.json({error:'Purchase order alert could not be verified.'},{status:503});}
});
