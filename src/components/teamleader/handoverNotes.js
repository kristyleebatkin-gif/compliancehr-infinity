const KEY = 'cs-team-handover';

const draftKey = (scope, day) => `${KEY}:${encodeURIComponent(scope)}:${day}`;

export const readHandover = (scope, day) => {
  if (!scope) return '';
  try {
    return localStorage.getItem(draftKey(scope, day)) || '';
  } catch {
    return '';
  }
};

export const writeHandover = (scope, day, text) => {
  if (!scope) return false;
  try {
    localStorage.setItem(draftKey(scope, day), text);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event('cs-handover-change'));
  return true;
};

export const appendHandover = (scope, day, text) => {
  const current = readHandover(scope, day);
  return writeHandover(scope, day, [current, text].filter(Boolean).join('\n'));
};