import React from 'react';
import { GitBranch } from 'lucide-react';
import ModuleShell from '@/components/module/ModuleShell';
import UniversalRecordIntelligenceRoutingSuite from '@/components/operations/UniversalRecordIntelligenceRoutingSuite';

export default function UniversalRecordIntelligenceHub() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <ModuleShell
        icon={GitBranch}
        moduleKey="communications"
        title="Universal Record Intelligence, Communications & Data Routing Engine"
        subtitle="Review draft text for possible follow-ups, then use authorised record workflows. No automatic routing or export from this preview."
      />
      <UniversalRecordIntelligenceRoutingSuite />
    </div>
  );
}