export const TRAINING_PACKAGE_PREFIX = 'CHR-TRAINING-PACKAGE:1\n';
export const TRAINING_PACKAGE_SECTIONS = [
  ['purpose', 'Purpose and scope'],
  ['outcomes', 'Learning outcomes'],
  ['learnerGuide', 'Learner guide and worked examples'],
  ['sessionPlan', 'Facilitator session plan'],
  ['knowledgeCheck', 'Knowledge checks and assessment criteria'],
  ['practicalCheck', 'Practical observation checklist'],
  ['participantAdaptation', 'Participant-specific adaptations and limits'],
  ['evidence', 'Evidence required and assessment records'],
  ['sources', 'Policies, standards and source references'],
  ['followUp', 'Remediation, supervision and refresher plan'],
];
export function readTrainingPackage(description) {
  if (typeof description !== 'string' || !description.startsWith(TRAINING_PACKAGE_PREFIX)) return null;
  try {
    const value = JSON.parse(description.slice(TRAINING_PACKAGE_PREFIX.length));
    return value && value.version === 1 && value.sections && typeof value.sections === 'object' && !Array.isArray(value.sections) && Object.values(value.sections).every(v=>typeof v==='string') ? value : null;
  } catch { return null; }
}
export function trainingTemplateSummary(template) {
  const pack = readTrainingPackage(template.description);
  return pack ? (typeof pack.summary==='string'&&pack.summary.trim()?pack.summary:'Provider-authored training package') : (typeof template.description==='string'&&template.description.startsWith(TRAINING_PACKAGE_PREFIX)?'Saved package format could not be confirmed.':template.description||'');
}
export function trainingPackageText(template) {
  const pack = readTrainingPackage(template.description);
  if (!pack) return template.description || '';
  return [
    '# ' + template.name, 'Role: ' + template.role,
    'Recorded status (review not independently verified): ' + pack.status, 'Version: ' + (pack.revision || 'Draft'),
    'Recorded reviewer: ' + (pack.reviewer || 'Not recorded'),
    'Reviewed: ' + (pack.reviewedDate || 'Not recorded'),
    'Next review: ' + (pack.reviewDate || 'Not set'),
    'Internal provider training. Not an accredited qualification or proof of practical competence.',
    ...TRAINING_PACKAGE_SECTIONS.flatMap(([key, label]) => ['\n## ' + label, pack.sections[key] || 'Content not recorded.']),
  ].join('\n\n');
}
