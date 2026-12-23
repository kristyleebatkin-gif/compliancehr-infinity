import React from 'react';
import { Smartphone } from 'lucide-react';
import VehicleSafetyCheckPanel from '@/components/rostering/VehicleSafetyCheckPanel';
import ModuleShell from '@/components/module/ModuleShell';
import FrontlineWorkerMobileRapidSuite from '@/components/operations/FrontlineWorkerMobileRapidSuite';
import MyShiftsToday from '@/components/operations/MyShiftsToday';
import Frontline60SecondFieldBar from '@/components/operations/Frontline60SecondFieldBar';

export default function FrontlineRapidHub() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <ModuleShell
        icon={Smartphone}
        moduleKey="tasks"
        title="My Day"
        subtitle="Your shifts, car check, shift notes and checklists in one place."
      />
      <MyShiftsToday />
      <VehicleSafetyCheckPanel />
      <Frontline60SecondFieldBar />
      <FrontlineWorkerMobileRapidSuite />
    </div>
  );
}