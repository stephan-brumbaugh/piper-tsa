/**
 * Piper TSA agenda helper (Google Apps Script)
 *
 * Lets students suggest agenda items without any login, and lets the advisor
 * approve them (or edit agendas) with a passcode. Your GitHub token stays here,
 * inside your Google account, and is never sent to anyone's browser.
 *
 * SETUP (one time)
 * 1. Fill in the two lines below: your GitHub token and a passcode you choose.
 * 2. Click Deploy > New deployment. Click the gear next to "Select type" and choose Web app.
 *      Execute as: Me
 *      Who has access: Anyone
 *    Click Deploy, approve the permissions, and copy the Web app URL.
 * 3. Send that URL to Claude (or paste it into config.js in the piper-tsa repository).
 *
 * To change the passcode later: edit ADMIN_PASSCODE, then Deploy > Manage deployments >
 * pencil icon > Version: New version > Deploy. The URL stays the same.
 */

const GITHUB_TOKEN   = 'PASTE_YOUR_GITHUB_TOKEN_HERE';
const ADMIN_PASSCODE = 'PICK_A_PASSCODE_HERE';

const OWNER = 'stephan-brumbaugh', REPO = 'piper-tsa', PATH = 'agendas.json', BRANCH = 'main';
const API = 'https://api.github.com/repos/' + OWNER + '/' + REPO + '/contents/' + PATH;
const MAX_PENDING = 150;

function doGet() {
  return out({ ok: true, message: 'Piper TSA agenda helper is running.' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'Bad request.' }); }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    if (req.action === 'suggest') return out(suggest(req));
    if (req.pass !== ADMIN_PASSCODE) { Utilities.sleep(1500); return out({ ok: false, error: 'Wrong passcode.' }); }
    switch (req.action) {
      case 'check':   return out({ ok: true });
      case 'pending': return out({ ok: true, pending: getPending() });
      case 'agendas': return out({ ok: true, agendas: readAgendas().data });
      case 'approve': return out(approve(req));
      case 'reject':  return out(reject(req));
      case 'save':    return out(saveAgenda(req));
      case 'delete':  return out(deleteAgenda(req));
    }
    return out({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return out({ ok: false, error: String(err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

// ---------- student suggestions ----------
function clip(s, n) { return String(s == null ? '' : s).trim().slice(0, n); }

function suggest(req) {
  const date = clip(req.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: 'Pick a meeting date.' };
  const item = {
    title: clip(req.item && req.item.title, 120),
    text: clip(req.item && req.item.text, 600),
    ask: clip(req.item && req.item.ask, 300)
  };
  if (!item.title) return { ok: false, error: 'Give your item a title.' };
  const pending = getPending();
  if (pending.length >= MAX_PENDING) return { ok: false, error: 'Too many suggestions are waiting. Ask your advisor to review them.' };
  pending.push({
    sid: Utilities.getUuid(),
    at: new Date().toISOString(),
    agendaId: clip(req.agendaId, 20) || date,
    date: date,
    name: clip(req.name, 60) || 'Anonymous',
    item: item
  });
  setPending(pending);
  return { ok: true };
}

function getPending() {
  const raw = PropertiesService.getScriptProperties().getProperty('pending');
  return raw ? JSON.parse(raw) : [];
}
function setPending(list) {
  PropertiesService.getScriptProperties().setProperty('pending', JSON.stringify(list));
}

// ---------- advisor actions ----------
function approve(req) {
  const pending = getPending();
  const s = pending.find(function (p) { return p.sid === req.sid; });
  if (!s) return { ok: false, error: 'That suggestion is gone (maybe already handled).' };
  const item = req.item ? {
    title: clip(req.item.title, 120), text: clip(req.item.text, 600), ask: clip(req.item.ask, 300)
  } : s.item;
  const clean = { title: item.title };
  if (item.text) clean.text = item.text;
  if (item.ask) clean.ask = item.ask;

  writeAgendas(function (list) {
    let a = list.find(function (x) { return x.id === s.agendaId; }) ||
            list.find(function (x) { return x.id === s.date; });
    if (!a) {
      a = { id: s.date, date: longDate(s.date), title: 'Chapter Meeting', items: [] };
      list.push(a);
    }
    a.items = a.items || [];
    a.items.push(clean);
    return list;
  }, 'Add suggested item "' + clean.title + '" from ' + s.name);

  setPending(pending.filter(function (p) { return p.sid !== req.sid; }));
  return { ok: true };
}

function reject(req) {
  setPending(getPending().filter(function (p) { return p.sid !== req.sid; }));
  return { ok: true };
}

function saveAgenda(req) {
  const a = req.agenda;
  if (!a || !/^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(a.id || '')) return { ok: false, error: 'Agenda is missing a date.' };
  let finalId = a.id;
  writeAgendas(function (list) {
    const rest = list.filter(function (x) { return x.id !== req.replaceId; });
    if (rest.some(function (x) { return x.id === finalId; })) {
      let n = 2;
      while (rest.some(function (x) { return x.id === a.id + '-' + n; })) n++;
      finalId = a.id + '-' + n;
    }
    a.id = finalId;
    return rest.concat([a]);
  }, (req.replaceId ? 'Update' : 'Add') + ' agenda for ' + (a.date || a.id));
  return { ok: true, id: finalId };
}

function deleteAgenda(req) {
  writeAgendas(function (list) {
    return list.filter(function (x) { return x.id !== req.id; });
  }, 'Delete agenda ' + req.id);
  return { ok: true };
}

// ---------- GitHub ----------
function gh(method, payload) {
  const opts = {
    method: method,
    headers: { Authorization: 'Bearer ' + GITHUB_TOKEN, Accept: 'application/vnd.github+json' },
    muteHttpExceptions: true
  };
  if (payload) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(payload); }
  const url = method === 'get' ? API + '?ref=' + BRANCH : API;
  const r = UrlFetchApp.fetch(url, opts);
  const code = r.getResponseCode();
  if (code === 401) throw new Error('GitHub did not accept the token in the script. It may have expired.');
  if (code === 403 || code === 404) throw new Error('GitHub refused. Check the token has Contents: Read and write for piper-tsa.');
  if (code >= 300) throw new Error('GitHub error ' + code + '.');
  return JSON.parse(r.getContentText());
}

function readAgendas() {
  const j = gh('get');
  const text = Utilities.newBlob(Utilities.base64Decode(j.content.replace(/\n/g, ''))).getDataAsString('UTF-8');
  return { sha: j.sha, data: JSON.parse(text) };
}

function writeAgendas(mutate, message) {
  const cur = readAgendas();
  const next = mutate(cur.data).sort(function (x, y) { return y.id.localeCompare(x.id); });
  gh('put', {
    message: message,
    content: Utilities.base64Encode(JSON.stringify(next, null, 2) + '\n', Utilities.Charset.UTF_8),
    sha: cur.sha,
    branch: BRANCH
  });
}

function longDate(iso) {
  const p = iso.split('-').map(Number);
  return Utilities.formatDate(new Date(p[0], p[1] - 1, p[2], 12), 'America/Chicago', 'EEEE, MMMM d, yyyy');
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
