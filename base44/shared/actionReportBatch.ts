// Stable non-overlapping batches from a complete, same-business audit register.
export function selectActionReportBatch(records:any[],actionId?:string,latest=false){
  const rows=[...records].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  if(rows.some((r,i)=>!r.id||(i>0&&r.id===rows[i-1].id)))throw new Error('Invalid audit register.');
  const count=latest?Math.floor(rows.length/30)*30:rows.findIndex(r=>r.id===actionId)+1;
  if(!latest&&count===0)return {missing:true,count:0,actions:[],anchor:null};
  if(!count||count%30!==0)return {missing:false,count,actions:[],anchor:null};
  return {missing:false,count,actions:rows.slice(count-30,count),anchor:rows[count-1]};
}
export function safeReportCell(value:unknown){
  let text=String(value??'').slice(0,1200);
  if(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text))text="'"+text;
  return '"'+text.replace(/"/g,'""')+'"';
}
