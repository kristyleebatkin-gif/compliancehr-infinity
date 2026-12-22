import { useQuery } from '@tanstack/react-query';
import { MODULE_TRACKERS, loadTrackerCounts } from '@/lib/moduleTrackers';
import { trackerActor, trackerDate, moduleRoute } from '@/lib/moduleTrackerEvidence';
import { useAuth } from '@/lib/AuthContext';
import { useRole } from '@/lib/useRole';
import { MODULE_DIRECTORY } from '@/lib/moduleDirectory';

export function useModuleTrackerCounts(path,user) {
  const { isAuthenticated } = useAuth();
  const scope = isAuthenticated ? trackerActor(user) : null;
  const {can} = useRole();
  const route = moduleRoute(path);
  const allowed = Boolean(scope && route && MODULE_DIRECTORY.some(mod => moduleRoute(mod.path) === route && can(mod.key)));
  const now = Date.now();
  const day = trackerDate(now);
  const query = useQuery({
    queryKey:['module-tracker-evidence',scope?.tenant,scope?.userId,scope?.role,path,day,scope?.organisation],
    enabled:Boolean(allowed && MODULE_TRACKERS[path]),
    queryFn:()=>loadTrackerCounts(path,{scope,now}),
    staleTime:45000,gcTime:60000,refetchInterval:60000,refetchIntervalInBackground:false,refetchOnWindowFocus:true,refetchOnReconnect:true,retry:false,
  });
  return {...query,allowed};
}
