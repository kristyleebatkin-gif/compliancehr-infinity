import { perBusiness,createScopedClientFromRequest } from '../../shared/tenantScope.ts';
import { scopedAlertContext } from '../../shared/scopedAlertContext.ts';
import { planProcurementReviews } from '../../shared/procurementReview.ts';
import {canAccessNav} from '../../shared/roleMatrix.ts';

export default perBusiness(async function(req:Request){
  try{
    const base=createScopedClientFromRequest(req),ctx=await scopedAlertContext(base,['admin','Provider Administrator']);
    if(!ctx)return Response.json({error:'Approved business administrator required.'},{status:403});
    const body=await req.json().catch(()=>({}));
    if(body.tenant_id&&body.tenant_id!==ctx.tenant)return Response.json({error:'Business mismatch.'},{status:403});
    const [orders,receipts,lines]=await Promise.all([ctx.scan('PurchaseOrder'),ctx.scan('Receipt'),ctx.scan('BankStatementLine')]);
    const reviews=planProcurementReviews(orders,receipts,lines);
    const recipients=ctx.approved.filter(a=>['admin','Provider Administrator','Finance & Accounts Officer','Administration'].includes(a.role)&&canAccessNav(a.role,'procurement'));
    if(body.dry_run===true)return Response.json({ok:true,dry_run:true,candidates:reviews.length,eligible_alerts:reviews.length*recipients.length,financial_writes:0});
    let notifications=0,existing=0,failed=0;
    for(const review of reviews)for(const a of recipients){
      const po=review.order;
      try{
        const alert=await ctx.notify({type:'Review Reminder',severity:'Info',recipient:a.email,recipient_id:a.id,linked_entity_type:'PurchaseOrder',linked_entity_id:po.id,action_url:'/procurement?review='+encodeURIComponent(po.id)+'&kind='+review.kind+'&candidate='+encodeURIComponent(review.candidate),message:'Purchase order '+String(po.po_number||'record')+' · possible '+review.kind+' match. Review evidence and confirm in Procurement. No financial action taken.'});
        if(alert)notifications++;else existing++;
      }catch{failed++;}
    }
    return Response.json({ok:failed===0,candidates:reviews.length,notifications_created:notifications,existing,failed,financial_writes:0,mode:'Human review required'},{status:failed?503:200});
  }catch{return Response.json({error:'Procurement review could not be verified.'},{status:503});}
});
