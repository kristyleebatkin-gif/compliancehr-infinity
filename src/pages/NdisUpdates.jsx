import React, { useCallback, useEffect, useState, useRef } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { approvedClientScope, sameClientScope } from '@/lib/clientScopedEntities';
import { format } from 'date-fns';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import ModuleShell from '@/components/module/ModuleShell';
import NdisNewsToolbar from '@/components/ndis/NdisNewsToolbar';
import NdisNewsDashboard from '@/components/ndis/NdisNewsDashboard';
import '@/components/ndis/ndisWorkspace.css';
import { useToast } from '@/components/ui/use-toast';
import NdisUpdateList from '@/components/ndis/NdisUpdateList';
import PriceGuidePanel from '@/components/ndis/PriceGuidePanel';
import ModuleAlertsButton from '@/components/ModuleAlertsButton';
import { fetchAllRecords } from '@/lib/csvExport';
import { Newspaper, ExternalLink, Mail } from 'lucide-react';

const TYPE_FILTERS = ['News', 'Update', 'Consultation'];

const SECTOR_FILTERS = ['NDIS', 'Aged Care'];

const buildQuery = (tab, typeFilter, search, sector = 'all') => {
  const conds = [];
  // Items saved before aged care was added have no sector and are NDIS.
  if (sector === 'Aged Care') conds.push({ sector: 'Aged Care' });
  else if (sector === 'NDIS') conds.push({ sector: { $ne: 'Aged Care' } });
  if (tab === 'newsletters') conds.push({ news_type: 'Newsletter' });
  else if (typeFilter !== 'all') conds.push({ news_type: typeFilter });
  const term = search.trim().slice(0,200).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (term) conds.push({ $or: [
    { title: { $regex: term, $options: 'i' } },
    { summary: { $regex: term, $options: 'i' } },
    { category: { $regex: term, $options: 'i' } },
  ] });
  if (conds.length === 0) return {};
  if (conds.length === 1) return conds[0];
  return { $and: conds };
};

const UNKNOWN_STATS={total:'—',recent:'—',byType:{News:'—',Update:'—',Newsletter:'—',Consultation:'—'}};
const validCount=value=>Number.isSafeInteger(value)&&value>=0;

export default function NdisUpdates(){
  const {user,can}=useRole();
  const scope=approvedClientScope(getClientTenantContext(),user);
  if(!scope||!can('ndis-news'))return <div role="alert" className="p-4">Sector update library unavailable until account access is verified.</div>;
  return <ScopedNdisUpdates key={scope.key} scope={scope}/>;
}

function ScopedNdisUpdates({scope}) {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(UNKNOWN_STATS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('updates');
  const [sector, setSector] = useState('all');
  const request=useRef(0),alive=useRef(true),refreshLock=useRef(false);
  const current=useCallback(()=>alive.current&&sameClientScope(scope,getClientTenantContext()),[scope.key]);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;request.current++;};},[]);

  const load = useCallback(async () => {
    if(!current())return false;
    const generation=++request.current;
    setLoading(true);setLoadError(false);setItems([]);setStats(UNKNOWN_STATS);
    try {
      const cutoff = format(new Date(Date.now() - 30 * 86400000), 'yyyy-MM-dd');
      const [agg,total,recent,rows]=await Promise.all([
        base44.entities.NdisUpdate.aggregate({groupBy:'news_type'}),
        base44.entities.NdisUpdate.count({}),
        base44.entities.NdisUpdate.count({published_date:{$gte:cutoff,$lte:format(new Date(),'yyyy-MM-dd')}}),
        fetchAllRecords(base44.entities.NdisUpdate,buildQuery(tab,typeFilter,search,sector),'-published_date'),
      ]);
      if(!Array.isArray(agg?.rows)||!validCount(total)||!validCount(recent)||recent>total)throw new Error('Library statistics could not be verified.');
      const byType=Object.create(null);
      for(const row of agg.rows){
        if(typeof row?.news_type!=='string'||!validCount(row.count)||Object.hasOwn(byType,row.news_type))throw new Error('Invalid library group.');
        byType[row.news_type]=row.count;
      }
      if(Object.values(byType).reduce((sum,value)=>sum+value,0)!==total)throw new Error('Library counts changed during loading.');
      if(!current()||generation!==request.current)return false;
      setStats({total,recent,byType});setItems(rows);return true;
    } catch {
      if(current()&&generation===request.current)setLoadError(true);
      return false;
    } finally {
      if(current()&&generation===request.current)setLoading(false);
    }
  }, [current,typeFilter,tab,search,sector]);

  useEffect(() => { load();return()=>{request.current++;}; }, [load]);

  // The library is shared. Do not invoke a model or write global rows from
  // a tenant browser; scheduled ingestion remains a separate server workflow.
  const refresh = async () => {
    if(refreshLock.current||!current())return;
    refreshLock.current=true;setRefreshing(true);
    try{
      const loaded=await load();
      if(loaded&&current())toast({title:'Stored update library reloaded',description:'This does not fetch or verify new articles.'});
    }finally{refreshLock.current=false;if(current())setRefreshing(false);}
  };

  return (
    <div className="ndis-workspace space-y-4">
      <ModuleShell moduleKey="ndis-news" title="NDIS & Aged Care Updates" subtitle="Stored sector news and summaries, consultations, newsletters and the NDIS price guide." icon={Newspaper} />
      <div className="module-action-bar flex flex-wrap items-center gap-1 rounded-xl border border-primary/20 bg-card p-2 shadow-sm">
        <ModuleAlertsButton />
      </div>
      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <NdisNewsToolbar refresh={refresh} refreshing={refreshing} search={search} onSearch={setSearch} />
        <p className="px-1 text-xs text-muted-foreground">Stored summaries may be AI-generated; verify each article and its applicability with the regulator. Reload checks the saved library only; manual source synchronization is paused pending verification.</p>
        {loadError && <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">NDIS updates could not be confirmed; statistics and lists are unavailable.<button className="rounded-md border px-3 py-1 text-xs font-semibold" onClick={load}>Retry</button></div>}
      <NdisNewsDashboard stats={stats} />
        <TabsContent value="updates">
          <div className="module-filter-bar mb-2 flex flex-wrap items-center">
            <p className="text-sm font-semibold">Sector</p>
            <Select value={sector} onValueChange={setSector}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">NDIS &amp; Aged Care</SelectItem>
                {SECTOR_FILTERS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-sm font-semibold">Filter by type</p>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {TYPE_FILTERS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>

          </div>
          <NdisUpdateList items={loadError ? [] : items} loading={loading} />
        </TabsContent>
        <TabsContent value="newsletters">
          <div className="mb-3 grid gap-3 md:grid-cols-2">
            <Card className="ndis-panel ndis-accent-evidence">
              <CardContent className="p-4">
                <div className="flex items-center gap-2.5"><div className="rounded-lg bg-brand/10 p-2"><Mail className="h-4 w-4 text-brand" /></div><p className="font-semibold">NDIS Commission newsletters</p></div>
                <p className="mt-2 text-xs text-muted-foreground">Quarterly provider newsletters, alerts and bulletins from the NDIS Quality and Safeguards Commission.</p>
                <a href="https://www.ndiscommission.gov.au/newsletters" target="_blank" rel="noreferrer" className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold text-brand hover:bg-brand/5"><ExternalLink className="h-3 w-3" />Open newsletter page</a>
              </CardContent>
            </Card>
            <Card className="ndis-panel ndis-accent-primary">
              <CardContent className="p-4">
                <div className="flex items-center gap-2.5"><div className="rounded-lg bg-brand/10 p-2"><Mail className="h-4 w-4 text-brand" /></div><p className="font-semibold">NDIA provider eNews &amp; bulletins</p></div>
                <p className="mt-2 text-xs text-muted-foreground">Provider bulletins and eNews from the National Disability Insurance Agency, including pricing announcements.</p>
                <a href="https://www.ndis.gov.au/news" target="_blank" rel="noreferrer" className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold text-brand hover:bg-brand/5"><ExternalLink className="h-3 w-3" />Open news page</a>
              </CardContent>
            </Card>
          </div>
          <NdisUpdateList items={loadError ? [] : items} loading={loading} emptyText="No stored newsletters match this view." />
        </TabsContent>
        <TabsContent value="price-guide">
          <PriceGuidePanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}