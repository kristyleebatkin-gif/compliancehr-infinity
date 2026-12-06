const KEY = 'cs-team-handover';

export const readHandover = (day) => {
  try {
    return localStorage.getItem(`${KEY}:${day}`) || '';
  } catch {
    return '';
  }
};

export const writeHandover = (day, text) => {
  try {
    localStorage.setItem(`${KEY}:${day}`, text);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event('cs-handover-change'));
  return true;
};

export const appendHandover = (day, text) => {
  const current = readHandover(day);
  return writeHandover(day, [current, text].filter(Boolean).join('\n'));
};