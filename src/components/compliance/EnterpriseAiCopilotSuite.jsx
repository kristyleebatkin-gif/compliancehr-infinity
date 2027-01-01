import React,{useState} from 'react';
import {Link} from 'react-router-dom';
import {Bot,ArrowUpRight} from 'lucide-react';

const MODES=[
  {
    "id": "operations",
    "label": "AI Operations Copilot",
    "links": [
      {
        "label": "Complete Tasks",
        "to": "/tasks"
      },
      {
        "label": "Due Reviews",
        "to": "/review-due"
      },
      {
        "label": "Audit Schedule",
        "to": "/compliance"
      },
      {
        "label": "Document Vault",
        "to": "/documents"
      }
    ]
  },
  {
    "id": "compliance",
    "label": "AI Compliance Copilot",
    "links": [
      {
        "label": "Compliance Hub",
        "to": "/compliance"
      },
      {
        "label": "Auditor Portal",
        "to": "/auditor-portal"
      },
      {
        "label": "Checklists & Evidence",
        "to": "/checklists"
      }
    ]
  },
  {
    "id": "knowledge",
    "label": "AI Knowledge Assistant",
    "links": [
      {
        "label": "NDIS Portal",
        "to": "/ndis-portal"
      },
      {
        "label": "Training & Skills Studio",
        "to": "/training"
      },
      {
        "label": "User Guides",
        "to": "/user-guides"
      }
    ]
  },
  {
    "id": "review",
    "label": "AI Review Assistant",
    "links": [
      {
        "label": "Review Due Board",
        "to": "/review-due"
      },
      {
        "label": "Participant Profiles",
        "to": "/our-participants"
      },
      {
        "label": "Employee Profiles",
        "to": "/our-employees"
      }
    ]
  },
  {
    "id": "audit",
    "label": "AI Audit Assistant",
    "links": [
      {
        "label": "Auditor Portal",
        "to": "/auditor-portal"
      },
      {
        "label": "CAPA Register",
        "to": "/quality"
      },
      {
        "label": "Company Safe",
        "to": "/company-safe"
      }
    ]
  },
  {
    "id": "evidence",
    "label": "AI Evidence Discovery",
    "links": [
      {
        "label": "Document Vault",
        "to": "/documents"
      },
      {
        "label": "Risks Register",
        "to": "/risks"
      },
      {
        "label": "Assessments",
        "to": "/checklists"
      }
    ]
  },
  {
    "id": "document",
    "label": "AI Document Assistant",
    "links": [
      {
        "label": "Document Vault",
        "to": "/documents"
      },
      {
        "label": "Company Safe",
        "to": "/company-safe"
      }
    ]
  },
  {
    "id": "executive",
    "label": "AI Executive Briefings",
    "links": [
      {
        "label": "Analytics Hub",
        "to": "/analytics"
      },
      {
        "label": "Operations Centre",
        "to": "/operations-centre"
      }
    ]
  },
  {
    "id": "gap-analyzer",
    "label": "AI Gap Analyzer",
    "links": [
      {
        "label": "Checklists",
        "to": "/checklists"
      },
      {
        "label": "Certificates",
        "to": "/certificates"
      },
      {
        "label": "Quality & CAPA",
        "to": "/quality"
      }
    ]
  }
];

export default function EnterpriseAiCopilotSuite(){
 const [selected,setSelected]=useState(MODES[0].id);
 const mode=MODES.find(item=>item.id===selected)||MODES[0];
 return <div className="space-y-3">
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-9">
   {MODES.map(item=><button key={item.id} type="button" aria-pressed={mode.id===item.id} onClick={()=>setSelected(item.id)} className={'rounded-xl border p-2 text-left text-xs font-semibold '+(mode.id===item.id?'bg-[#0F172A] text-white':'bg-card text-foreground')}><Bot className="mb-1 h-4 w-4"/>{item.label}</button>)}
  </div>
  <section className="rounded-xl border bg-card p-4 space-y-3">
   <h3 className="text-sm font-semibold">{mode.label}</h3>
   <p role="status" className="text-sm text-muted-foreground">Workspace navigation only. Live AI analysis, audited evidence discovery, automated corrective actions and generated audit reports are unavailable here until source records, permission checks, processing and receipts are verified. No compliance or human-review claim is made.</p>
   <div className="flex flex-wrap gap-2">{mode.links.map(link=><Link key={link.to} to={link.to} className="flex items-center gap-1 rounded-lg border p-2 text-xs font-semibold">{link.label}<ArrowUpRight className="h-3.5 w-3.5"/></Link>)}</div>
  </section>
 </div>;
}
