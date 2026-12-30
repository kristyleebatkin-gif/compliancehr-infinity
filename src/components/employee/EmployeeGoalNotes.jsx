import React, { useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import GoalNotes from '@/components/goals/GoalNotes';
import { functionData, findScopedRecord } from '@/lib/workflowUiReceipts';

export default function EmployeeGoalNotes({ goal, participantId }) {
  const api = useMemo(() => ({
    filter: async (_query, options = {}) => functionData(await base44.functions.invoke('employeeGoals', { action: 'notesList', participant_id: participantId, goal_id: goal.id, cursor: options.cursor })),
    count: async () => functionData(await base44.functions.invoke('employeeGoals', { action: 'notesCount', participant_id: participantId, goal_id: goal.id })).count,
    create: async (values) => functionData(await base44.functions.invoke('employeeGoals', { action: 'notesCreate', participant_id: participantId, goal_id: goal.id, values })).note,
    get: async (id) => findScopedRecord(
      cursor => base44.functions.invoke('employeeGoals', { action: 'notesList', participant_id: participantId, goal_id: goal.id, cursor }).then(functionData), id),
  }), [goal.id, participantId]);
  return <GoalNotes goal={goal} participantName={goal.participant_name} api={api} />;
}