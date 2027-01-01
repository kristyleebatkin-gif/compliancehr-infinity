import React,{useEffect,useRef,useState} from 'react';
import { base44 } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { actorScope } from '@/lib/workflowUiReceipts';
import { legacyGoalScope,readLegacyGoalReview,participantProgressContext,readParticipantProgress,GOAL_LINK_HOLD } from '@/lib/goalLineageHold';
import { Target } from 'lucide-react';
import ModuleShell from '@/components/module/ModuleShell';
import { Tabs,TabsContent,TabsList,TabsTrigger } from '@/components/ui/tabs';
import StaffGoals from '@/components/goals/StaffGoals';
import EmployeeGoals from '@/components/employee/EmployeeGoals';

function CheckedGoalRows({scope,participant=false}){
 const current=useRef(scope);current.current=scope;
 const generation=useRef(0);
 const [result,setResult]=useState(null),[error,setError]=useState('');
 useEffect(()=>{
  const token=++generation.current;const visible=()=>token===generation.current?current.current:null;
  setResult(null);setError('');
  const read=participant?readParticipantProgress:readLegacyGoalReview;
  read(base44,scope,visible).then(rows=>{if(visible())setResult(rows);}).catch(()=>{if(visible())setError('Goal records could not be confirmed. Reopen the workspace to retry.');});
  return()=>{generation.current++;};
 },[]);
 if(error)return <p role="alert" className="text-sm text-destructive">{error}</p>;
 if(!result)return <p role="status" className="text-sm">Checking recorded goal entries…</p>;
 return <section className="space-y-2 rounded-xl border border-border bg-card p-3">
  <h2 className="text-sm font-semibold">{participant?'Recorded participant progress entries':'Legacy goal register — identity review only'}</h2>
  <p className="text-xs text-muted-foreground">{participant?'These entries have an exact stored participant ID and checked access; source provenance and achieved outcomes are not independently verified.':'Stored historical labels are not proof of participant identity. This register is not grouped by participant and no goal changes, related notes or automatic migration are available.'}</p>
  {!result.items.length&&<p className="text-sm text-muted-foreground">No matching records in the checked page.</p>}
  {result.items.map(row=><article key={row.id} className="rounded-lg border p-3"><p className="text-sm font-semibold">{row.goal}</p><p className="text-xs text-muted-foreground">{participant?'Recorded date: '+row.date:'Recorded name label: '+row.participant_name+' · Recorded status: '+row.status}</p><p className="text-xs text-muted-foreground">Recorded progress: {row.progress==null?'Not recorded':row.progress+'%'}</p>{participant&&row.notes&&<p className="text-sm whitespace-pre-wrap break-words">{row.notes}</p>}</article>)}
  {result.partial&&<p role="status" className="text-xs text-muted-foreground">Only the first 50 records were checked. This is not a complete register.</p>}
 </section>;
}
export default function GoalProgress({profile,profileKind,embedded=false}={}){
 const {user}=useRole();
 const actor=actorScope(user);
 if(!actor)return <p role="alert" className="p-3 text-sm">An active approved workspace is required to open goals.</p>;
 if(user.role==='Participant'&&profileKind==='staff')return <p role="alert">Participant accounts cannot open staff goals.</p>;
 if(user.role==='Employee'&&profileKind!=='participant')return <EmployeeGoals key={JSON.stringify([actor,user.email])} embedded={embedded}/>;
 const participant=user.role==='Participant'||profileKind==='participant';
 const scope=participant?participantProgressContext(user,profile):legacyGoalScope(user);
 const legacyAllowed=!participant&&!profile&&!!scope;
 return <div className="goals-workspace mx-auto w-full min-w-0 max-w-6xl space-y-3">
  {!embedded&&<ModuleShell icon={Target} title="Goal Progress" subtitle="Recorded progress and identity review" moduleKey="goals"/>}
  <p role="status" className="rounded-xl border border-border bg-card p-3 text-sm">{GOAL_LINK_HOLD} New participant goal entries, goal changes and goal-note attachments are paused.</p>
  {participant?(scope?<CheckedGoalRows key={JSON.stringify(scope)} scope={scope} participant/>:<p role="alert" className="text-sm">A stable linked participant and active workspace are required to review progress entries.</p>):<Tabs defaultValue={legacyAllowed?'participant':'staff'}>
    <TabsList><TabsTrigger value="staff">Staff goals</TabsTrigger><TabsTrigger value="participant">Participant goal review</TabsTrigger></TabsList>
    <TabsContent value="staff"><StaffGoals key={JSON.stringify([actor,user.email,profile?.id])} profile={profileKind==='staff'?profile:undefined}/></TabsContent>
    <TabsContent value="participant">{legacyAllowed?<CheckedGoalRows key={JSON.stringify(scope)} scope={scope}/>:<p className="text-sm text-muted-foreground">Participant-specific legacy goal access is withheld. No names are used to infer a match.</p>}</TabsContent>
  </Tabs>}
 </div>;
}
