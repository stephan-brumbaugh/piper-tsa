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

// Read agendas straight from GitHub (shows changes right away), falling back to the site's copy.
window.tsaLoadAgendas = function () {
  const local = () => fetch('agendas.json?v=' + Date.now(), { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000);
  return fetch('https://api.github.com/repos/stephan-brumbaugh/piper-tsa/contents/agendas.json?ref=main', { headers: { Accept: 'application/vnd.github.raw+json' }, cache: 'no-store', signal: ctl.signal })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => { if (!Array.isArray(d)) throw new Error('bad'); return d; })
    .catch(local).finally(() => clearTimeout(t));
}
