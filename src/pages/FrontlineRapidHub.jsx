import React from 'react';
import { Smartphone } from 'lucide-react';
import VehicleSafetyCheckPanel from '@/components/rostering/VehicleSafetyCheckPanel';
import ModuleShell from '@/components/module/ModuleShell';
import FrontlineWorkerMobileRapidSuite from '@/components/operations/FrontlineWorkerMobileRapidSuite';
import Frontline60SecondFieldBar from '@/components/operations/Frontline60SecondFieldBar';

export default function FrontlineRapidHub() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <ModuleShell
        icon={Smartphone}
        moduleKey="tasks"
        title="Frontline Worker, Mobile-First & Rapid Completion Hub"
        subtitle="My Day Dashboard, Single-Screen Shift Workspace, Voice-to-Text, AI-Assisted Notes, ✓ Yes / ✗ No Smart Checklists, Shift preparation & evidence review"
      />
      <VehicleSafetyCheckPanel />
      <Frontline60SecondFieldBar />
      <FrontlineWorkerMobileRapidSuite />
    </div>
  );
}