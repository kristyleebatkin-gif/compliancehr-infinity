import { useQuery } from '@tanstack/react-query';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { approvedClientScope, sameClientScope } from '@/lib/clientScopedEntities';
import { fetchAllRecords } from '@/lib/csvExport';
import { checkedSafetyGuidance } from '@/lib/safetyGuidanceObservation';

export default function useSafetyGuidance(module) {
  const {user}=useRole();
  const scope=approvedClientScope(getClientTenantContext(),user);
  const current=()=>sameClientScope(scope,getClientTenantContext());
  const query=useQuery({
    queryKey: ['safety-guidance',scope?.key||null,module],
    enabled: !!scope&&scope.tenant!=='shared'&&['risks','incidents'].includes(module),
    retry:false,
    queryFn: async () => {
      if(!current())throw new Error('Account scope changed.');
      const fresh=await base44.auth.me();
      if(!current()||approvedClientScope(getClientTenantContext(),fresh)?.key!==scope.key)throw new Error('Account scope changed.');
      const rows=await fetchAllRecords(base44.entities.SafetyGuidance,{module},'id',100);
      if(!current())throw new Error('Account scope changed.');
      const confirmed=await base44.auth.me();
      if(!current()||approvedClientScope(getClientTenantContext(),confirmed)?.key!==scope.key)throw new Error('Account scope changed.');
      return checkedSafetyGuidance(rows,module);
    },
  });
  const ready=current()&&query.isSuccess&&!query.isFetching&&!query.isError;
  return {...query,data:ready?query.data:undefined,ready,scope,current};
}
