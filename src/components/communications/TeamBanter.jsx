import React, { useEffect, useRef, useState, useCallback } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { useRole } from '@/lib/useRole';
import { approvedClientScope, sameClientScope, checkedScopedRows } from '@/lib/clientScopedEntities';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, MessagesSquare, Send } from 'lucide-react';

const KIND = 'Team Banter';

export default function TeamBanter() {
  const {user}=useRole();
  const scope=approvedClientScope(getClientTenantContext(),user);
  if(!scope)return <p role="alert" className="p-2 text-sm">Team chat unavailable until account access is verified.</p>;
  return <ScopedTeamBanter key={scope.key} scope={scope}/>;
}

function ScopedTeamBanter({scope}) {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError,setLoadError]=useState(false);
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [uncertain,setUncertain]=useState(false);
  const bottomRef = useRef(null);
  const alive=useRef(true),request=useRef(0),writing=useRef(false);
  const current=useCallback(()=>alive.current&&sameClientScope(scope,getClientTenantContext()),[scope.key]);

  const load=useCallback(async()=>{
    const generation=++request.current;
    if(!current())return;
    try{
      const page=await base44.entities.CommunicationEntry.filter({tenant_id:scope.tenant,entry_kind:KIND},{sort:'-created_date',limit:25});
      const rows=checkedScopedRows(page,scope,25,row=>row.entry_kind===KIND);
      if(current()&&generation===request.current){setItems(rows);setLoadError(false);}
    }catch{
      if(current()&&generation===request.current){setItems([]);setLoadError(true);}
    }finally{if(current()&&generation===request.current)setLoading(false);}
  },[current,scope.key]);
  useEffect(()=>{
    alive.current=true;
    load();
    const unsubscribe=base44.entities.CommunicationEntry.subscribe(()=>load());
    const focus=()=>load();
    window.addEventListener('focus',focus);
    return ()=>{alive.current=false;request.current++;unsubscribe();window.removeEventListener('focus',focus);};
  },[load]);

  const post = async () => {
    const body = text.trim(),draft=text;
    if (!body||writing.current||uncertain||!current()) return;
    writing.current=true;setPosting(true);
    let attempted=false;
    try {
      const fresh=await base44.auth.me();
      if(!current()||approvedClientScope(getClientTenantContext(),fresh)?.key!==scope.key||
        typeof fresh.email!=='string'||!fresh.email)throw new Error('Account scope changed.');
      const now = new Date();
      attempted=true;
      const receipt=await base44.entities.CommunicationEntry.create({
        tenant_id:scope.tenant,
        entry_kind: KIND,
        person_type: 'General',
        subject: body.slice(0, 80),
        body,
        entry_date: now.toISOString().slice(0, 10),
        entry_time: now.toLocaleTimeString('en-AU', { timeZone: 'Australia/Brisbane', hour12: false }).slice(0, 5),
        sender_name: fresh.full_name || 'Team member',
        sender_email: fresh.email,
        module: 'Communication Centre',
      });
      if(!current()||typeof receipt?.id!=='string'||!receipt.id)throw new Error('Message receipt unavailable.');
      const row=await base44.entities.CommunicationEntry.get(receipt.id);
      checkedScopedRows([row],scope,1,r=>r.id===receipt.id&&r.entry_kind===KIND&&r.body===body&&r.sender_email===fresh.email);
      if(!current())return;
      setText(previous=>previous===draft?'':previous);
      await load();
    } catch {
      if(current()){
        if(attempted)setUncertain(true);
        toast({title:attempted?'Message save not confirmed':'Message not posted',description:attempted?'Posting is paused here. Check the chat before reopening this view.':'Verify your account and try again.',variant:'destructive'});
      }
    } finally {
      writing.current=false;if(current())setPosting(false);
    }
  };

  return (
    <section className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#0072FF]/60 bg-[#081018] p-2.5 text-white shadow-md">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
        <div className="flex items-center gap-1.5">
          <span className="flex h-5 w-5 items-center justify-center rounded bg-[#0072FF] text-white">
            <MessagesSquare className="h-3 w-3 text-white" />
          </span>
          <h3 className="text-xs font-extrabold text-white">Team Banter</h3>
        </div>
        <span className="rounded bg-[#162235] border border-white/15 px-1.5 py-0.5 text-[11px] font-bold text-white">
          Team Chat
        </span>
      </div>

      <div className="mt-2 space-y-1.5">
        {loading ? (
          <div className="flex justify-center py-2"><Loader2 className="h-3.5 w-3.5 animate-spin text-[#0072FF]" /></div>
        ) : loadError ? (
          <p role="alert" className="text-xs text-amber-200">Chat could not be verified. <button className="underline" onClick={load}>Retry</button></p>
        ) : items.length === 0 ? (
          <p className="rounded-lg border border-white/10 bg-[#162235] px-2.5 py-1.5 text-[11px] text-slate-300">
            No banter yet — post a friendly message to the team below.
          </p>
        ) : (
          <div className="max-h-24 space-y-1 overflow-y-auto pr-1">
            {[...items].reverse().map((e) => (
              <div
                key={e.id}
                className="rounded-lg border border-white/15 bg-[#162235] px-2 py-1 text-[11px] text-white"
              >
                <span className="font-extrabold text-[#39E6FF]">{e.sender_name || 'Team'}: </span>
                <span className="text-white">{e.body}</span>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}

        {uncertain&&<p role="alert" className="text-xs text-amber-200">Previous message save is unconfirmed. Posting is paused in this view; review the chat before reopening it. Do not resend without checking.</p>}
        <div className="flex items-center gap-1.5 pt-1">
          <input aria-label="Say something to the team"
            type="text"
            placeholder="Say something to the team…"
            value={text}
            disabled={posting||uncertain}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); post(); } }}
            className="h-6 min-w-0 flex-1 rounded border border-white/20 bg-[#162235] px-2 text-[11px] text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={post}
            disabled={posting || uncertain || !text.trim()}
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded bg-[#FF2E9A] px-2.5 text-[11px] font-extrabold text-white disabled:opacity-50"
          >
            {posting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
            Post
          </button>
        </div>
      </div>
    </section>
  );
}