// Local keyword review only. A match is not a verified event, clinical
// interpretation, completed workflow, or authorization to write a register.
export function reviewRecordSignals(signals, subject, narrative) {
  const text = [subject, narrative].filter(value => typeof value === 'string').join(' ').toLocaleLowerCase('en-AU');
  return signals.map(signal => {
    const matches = signal.keywords.filter(keyword => text.includes(keyword.toLocaleLowerCase('en-AU')));
    return { ...signal, matches, detected: matches.length > 0 };
  });
}
