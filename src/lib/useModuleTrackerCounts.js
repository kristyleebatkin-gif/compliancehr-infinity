import { useQuery } from '@tanstack/react-query';
import { MODULE_TRACKERS, loadTrackerCounts } from '@/lib/moduleTrackers';
import { trackerActor, trackerDate } from '@/lib/moduleTrackerEvidence';
import { useAuth } from '@/lib/AuthContext';

export function useModuleTrackerCounts(path,user) {
  const { isAuthenticated } = useAuth();
  const scope = isAuthenticated ? trackerActor(user) : null;
  const day = trackerDate();
  return useQuery({
    queryKey:['module-tracker-evidence',scope?.tenant,scope?.userId,scope?.role,path,day],
    enabled:Boolean(scope && MODULE_TRACKERS[path]),
    queryFn:()=>loadTrackerCounts(path,{scope}),
    staleTime:45000,gcTime:60000,refetchInterval:60000,refetchIntervalInBackground:false,retry:false,
  });
}
