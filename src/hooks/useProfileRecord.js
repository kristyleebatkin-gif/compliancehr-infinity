import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { preparePersonalProfileAccess } from '@/lib/personalProfileAccess';
import { loadProfileWithTimeout } from '@/lib/profileLoading';
import { profileRecordContext, profileRecordKey, readScopedProfileRecord, sameProfileContext } from '@/lib/scopedProfileRecord';

export default function useProfileRecord(entityName, id) {
  const { user, role } = useRole();
  const context = profileRecordContext(user,role,entityName,id);
  const current = useRef(null);
  current.current=context;
  const active=useRef(true);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  const enabled=Boolean(context);
  const query = useQuery({
    queryKey: profileRecordKey(context),
    queryFn: () => loadProfileWithTimeout(async () => ({
      context, profile: await readScopedProfileRecord({client:base44,context,
        currentContext:()=>active.current?current.current:null,preparePersonal:preparePersonalProfileAccess})
    })),
    enabled,
    staleTime:0,
    refetchOnMount:'always',
    retry:false,
  });
  const tenantId=context?.scope.tenantId, actorId=context?.scope.id, rawRole=context?.scope.role, email=context?.email;
  useEffect(() => {
    if (!enabled) return undefined;
    const entity = base44.entities[entityName];
    if (!entity?.subscribe) return undefined;
    return entity.subscribe(() => { query.refetch(); });
  }, [entityName,id,enabled,actorId,tenantId,rawRole,email,role,query.refetch]);
  // Do not display a cached response during a fresh request or after scope change.
  const profile = enabled && !query.isFetching && !query.error && sameProfileContext(context,query.data?.context) ? query.data.profile : undefined;
  const missing = !enabled ? new Error(id?'An active, approved workspace is required to open this profile.':'No profile was selected.') : null;
  return {profile,loading:enabled && (query.isLoading || query.isFetching),error:missing || query.error,
    refresh:()=>enabled && query.refetch()};
}
