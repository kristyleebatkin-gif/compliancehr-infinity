// Compact groups/search results occupy a single responsive row; All Modules deliberately expands.
export function modulePage(items, columns, requestedPage, expanded) {
  const size=Number.isFinite(Number(columns))?Math.max(1,Math.floor(Number(columns))):1;
  if(expanded)return {items,total:items.length,page:0,pageCount:1,first:items.length?1:0,last:items.length};
  const pageCount=Math.max(1,Math.ceil(items.length/size));
  const page=Math.min(pageCount-1,Math.max(0,Number.isFinite(Number(requestedPage))?Math.floor(Number(requestedPage)):0));
  const start=page*size;
  const visible=items.slice(start,start+size);
  return {items:visible,total:items.length,page,pageCount,first:visible.length?start+1:0,last:start+visible.length};
}
