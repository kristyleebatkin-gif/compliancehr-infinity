import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {remoteTile} from '@/components/WorkspaceRemote';
import { useRole } from '@/lib/useRole';
import {
  Bot, ClipboardCheck, Activity, ShieldCheck, ArrowUp,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import InlineAiQuickAskPopup from '@/components/assistant/InlineAiQuickAskPopup';

export default function EnterpriseFloatingWorkspaceDock({ inline = false }) {
  const { can } = useRole();
  const [aiPopupOpen, setAiPopupOpen] = useState(false);

  const scrollToTop = () => {
    const mainEl = document.getElementById('main-workspace-content');
    if (mainEl) {
      mainEl.scrollTo({ top: 0, behavior: 'smooth' });
    }
    document.querySelectorAll('.tl-scroll').forEach(el=>el.scrollTo({top:0,behavior:'smooth'}));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!inline) {
    return null;
  }

  return <>
    {can('assistant') && <button type="button" onClick={()=>setAiPopupOpen(v=>!v)} aria-expanded={aiPopupOpen} className={remoteTile('magenta')}><Bot aria-hidden="true"/><span>AI Quick Ask</span></button>}
    {can('frontline-hub') && <Link to="/frontline-hub" className={remoteTile('aqua')}><Activity aria-hidden="true"/><span>60s Field Bar</span></Link>}
    {can('auditor-portal') && <Link to="/auditor-portal" className={remoteTile('royal')}><ClipboardCheck aria-hidden="true"/><span>Auditor View</span></Link>}
    {can('compliance') && <Link to="/compliance" className={remoteTile('emerald')}><ShieldCheck aria-hidden="true"/><span>Audit Ready</span></Link>}
    <button type="button" onClick={scrollToTop} className={remoteTile('sapphire')}><ArrowUp aria-hidden="true"/><span>Scroll to top</span></button>
      {can('assistant') && <Dialog open={aiPopupOpen} onOpenChange={setAiPopupOpen}>
        <DialogContent className="sm:max-w-xl"><DialogTitle>AI Quick Ask</DialogTitle><DialogDescription>Ask a permitted workspace assistant.</DialogDescription><InlineAiQuickAskPopup onClose={()=>setAiPopupOpen(false)} /></DialogContent>
      </Dialog>}
  </>;
}