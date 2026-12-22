import { MODULE_DIRECTORY } from './moduleDirectory.js';
import { isVaultProvider } from '../components/documents/vaultAccess.js';
import {BookOpen, Bell, ShieldCheck, Lock, LayoutDashboard, Wallet, Workflow, FlaskConical, FolderOpen, FileText, Archive, CalendarDays, Sparkles, Mail, ClipboardList, UploadCloud, BriefcaseBusiness, IdCard} from 'lucide-react';

// Distinct entry points missing from the canonical catalog. Permission keys match
// their real destination and do not change a route's existing authorization.
export const REMOTE_ENTRIES = [
 {key:'user-guides', permissionKey:'user-guides', kind:'controls', label:'User Guides',path:'/user-guides',icon:BookOpen,group:'Administration & help'},
 {key:'notifications',permissionKey:'notifications',kind:'shortcuts',label:'Notifications & Alerts',path:'/notifications',icon:Bell,group:'My workspace'},
 {key:'company-safe',permissionKey:'company-safe',requires:'documents',kind:'controls',label:'Business Settings & Company Safe',path:'/documents?tab=company-safe',icon:Lock,group:'Administration & help'},
 {key:'data-control',permissionKey:'documents',vaultProvider:true,kind:'controls',label:'Data Control & Privacy',path:'/documents?tab=data-control',icon:ShieldCheck,group:'Administration & help'},
 {key:'executive-dashboards',permissionKey:'analytics',kind:'shortcuts',label:'Executive Dashboards',path:'/executive-dashboards',icon:LayoutDashboard,group:'Reports & analytics'},
 {key:'my-payroll',permissionKey:'my-payroll',kind:'shortcuts',label:'My Payroll',path:'/my-payroll',icon:Wallet,group:'Finance'},
 {key:'risk-chemical-dashboard',permissionKey:'risks',kind:'module',label:'Risk & Chemicals',path:'/risk-chemical-dashboard',icon:FlaskConical,group:'Incidents, risk & safety'},
 {key:'connected-workflows',permissionKey:'operations-centre',kind:'module',label:'Connected Workflows',path:'/connected-workflows',icon:Workflow,group:'Governance & operations'},
 {key:'my-work',permissionKey:'my-profile',kind:'personal',label:'My Work',path:'/my-profile?module=work',icon:BriefcaseBusiness,group:'My workspace'},
 {key:'my-documents',permissionKey:'my-profile',kind:'personal',label:'My Documents',path:'/my-profile?module=documents',icon:FolderOpen,group:'My workspace'},
 {key:'my-forms',permissionKey:'my-profile',kind:'personal',label:'My Forms',path:'/my-profile?module=forms',icon:FileText,group:'My workspace'},
 {key:'my-files',permissionKey:'my-profile',kind:'personal',label:'My File Checklist',path:'/my-profile?module=files',icon:ClipboardList,group:'My workspace'},
 {key:'name-tags',permissionKey:'my-profile',kind:'personal',label:'My Name Tag',path:'/my-profile?module=name-tag',icon:IdCard,group:'My workspace'},
 {key:'registers',permissionKey:'documents',kind:'document',label:'Master Registers & Catalogue',path:'/documents?tab=registers-hub',icon:ClipboardList,group:'Documents & policies'},
 {key:'universal-storage',permissionKey:'documents',kind:'document',label:'Universal Storage & Export',path:'/documents?tab=universal-storage',icon:Archive,group:'Documents & policies'},
 {key:'record-intelligence',permissionKey:'documents',kind:'document',label:'Record Intelligence & Routing',path:'/documents?tab=record-intelligence',icon:Sparkles,group:'Documents & policies'},
 {key:'smart-mailroom',permissionKey:'documents',kind:'document',label:'Smart Mailroom',path:'/documents?tab=smart-mailroom',icon:Mail,group:'Documents & policies'},
 {key:'expiry-calendar',permissionKey:'documents',kind:'document',label:'Expiry & Renewal Calendar',path:'/documents?tab=expiry-calendar',icon:CalendarDays,group:'Documents & policies'},
 {key:'controlled-forms-vault',permissionKey:'documents',kind:'document',label:'Forms Vault & Templates',path:'/documents?tab=controlled-forms-vault',icon:FileText,group:'Documents & policies'},
 {key:'vault-uploads',permissionKey:'documents',vaultManager:true,kind:'document',label:'Vault Uploads & Templates',path:'/documents?tab=vault-uploads',icon:UploadCloud,group:'Documents & policies'},
];
import { isVaultManager } from '../components/documents/vaultAccess.js';
const gateByKey={'workflow-studio':'compliance','assurance-matrix':'evidence'};
export function permittedRemoteEntries(can,role) {
 return [...MODULE_DIRECTORY.map(m=>({...m,permissionKey:gateByKey[m.key]||m.key})),...REMOTE_ENTRIES]
   .filter(m=>can(m.permissionKey)&&(!m.requires||can(m.requires))&&(!m.vaultProvider||isVaultProvider(role))&&(!m.vaultManager||isVaultManager(role)));
}
