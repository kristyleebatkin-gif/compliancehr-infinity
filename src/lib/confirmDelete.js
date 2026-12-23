// Ask before anything is deleted. Resolves true only when the person chooses Delete.
let open = null;
export function registerDeletePrompt(show) {
  open = show;
  return () => { if (open === show) open = null; };
}
export function confirmDelete(what = 'this record') {
  return open ? new Promise((resolve) => open({ what, resolve })) : Promise.resolve(window.confirm(`Delete ${what}? This cannot be undone.`));
}
