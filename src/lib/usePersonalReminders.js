import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';

export function usePersonalReminders() {
  const {user,can}=useRole();
  const tenant=user?.tenant_id||user?.data?.tenant_id;
  return useQuery({
    queryKey:['personal-reminders',tenant,user?.id],
    enabled:!!tenant&&!!user?.id&&user.account_status==='Active'&&user.access_approved===true&&can('notifications'),
    queryFn:async()=>{
      const response=await base44.functions.invoke('personalReminderOverview',{action:'list',tenant_id:tenant});
      const data=response?.data??response;
      if(data?.ok!==true||!Array.isArray(data.reminders)||!Array.isArray(data.unavailable)) throw new Error(data?.error||'Personal reminders unavailable');
      return data;
    },
    staleTime:45000,refetchInterval:60000,refetchIntervalInBackground:false,refetchOnWindowFocus:true,retry:false,
  });
}

export function useUnreadNotificationCount(){
  const {user,can}=useRole();
  const tenant=user?.tenant_id||user?.data?.tenant_id;
  return useQuery({
    queryKey:['notification-unread-count',tenant,user?.id],
    enabled:!!tenant&&!!user?.id&&can('notifications'),
    queryFn:async()=>{
      const result=await base44.entities.Notification.count({recipient_id:user.id,tenant_id:tenant,read:false});
      const count=typeof result==='number'?result:result?.count;
      if(!Number.isInteger(count)||count<0)throw new Error('Unread count unavailable');
      return count;
    },staleTime:30000,refetchInterval:45000,refetchIntervalInBackground:false,refetchOnWindowFocus:true,retry:false,
  });
}
