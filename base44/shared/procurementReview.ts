import {dateValid} from './personalReminders.ts';
const norm=(v:unknown)=>typeof v==='string'?v.trim().toLowerCase().replace(/\s+/g,' '):'';
const cents=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>0&&Number.isSafeInteger(Math.round(v*100))?Math.round(v*100):null;
const exactAmount=(a:unknown,b:unknown)=>cents(a)!==null&&cents(a)===cents(b);
const within=(first:unknown,second:unknown)=>dateValid(first)&&dateValid(second)&&second>=first&&Date.parse(second)-Date.parse(first)<=90*86400000;
const containsReference=(text:unknown,reference:unknown)=>{
  const ref=norm(reference);
  return ref.length>=4&&norm(text).split(/[^a-z0-9-]+/).includes(ref);
};
// Candidates are advisory evidence review only. Neither status, approval, receipt nor
// bank reconciliation may be changed by a heuristic, even if only one candidate exists.
export function planProcurementReviews(orders:any[],receipts:any[],lines:any[]){
  const result:any[]=[];
  const eligible=orders.filter(o=>['Submitted','Approved','Received'].includes(o.status)&&o.id&&cents(o.total)!==null);
  const linkedReceipts=new Set(orders.map(o=>o.receipt_id).filter(Boolean));
  const linkedPayments=new Set(lines.map(l=>l.matched_po_id).filter(Boolean));
  const receiptMatch=(o:any,r:any)=>!o.receipt_id&&r.status==='Unreconciled'&&!linkedReceipts.has(r.id)&&Boolean(norm(o.supplier_name))&&norm(r.merchant)===norm(o.supplier_name)&&exactAmount(r.amount,o.total)&&within(o.order_date,r.date);
  const paymentMatch=(o:any,l:any)=>['Approved','Received'].includes(o.status)&&!linkedPayments.has(o.id)&&l.reconciled===false&&!l.matched_po_id&&!l.matched_invoice_id&&typeof l.amount==='number'&&l.amount<0&&exactAmount(-l.amount,o.total)&&containsReference(l.description,o.po_number)&&within(o.order_date,l.date||l.line_date||l.transaction_date);
  for(const po of eligible){
    const rs=receipts.filter(r=>receiptMatch(po,r));
    if(rs.length===1&&eligible.filter(o=>receiptMatch(o,rs[0])).length===1)result.push({order:po,kind:'receipt',candidate:rs[0].id});
    const ls=lines.filter(l=>paymentMatch(po,l));
    if(ls.length===1&&eligible.filter(o=>paymentMatch(o,ls[0])).length===1)result.push({order:po,kind:'payment',candidate:ls[0].id});
  }
  return result;
}
