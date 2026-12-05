// Shared helper for talking to the Google Apps Script backend.
window.tsaCall = async function (body) {
  if (!window.TSA_API) throw new Error('The agenda helper is not set up yet. Ask your advisor.');
  let r;
  try {
    r = await fetch(window.TSA_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  } catch (e) { throw new Error('Could not reach the agenda helper. Check your internet connection and try again.'); }
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('The agenda helper sent back something unexpected. Try again in a minute.'); }
  if (!j.ok) throw new Error(j.error || 'Something went wrong.');
  return j;
};
window.tsaEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
window.tsaToday = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
window.tsaLongDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }); };
