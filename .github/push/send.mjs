// Escale — envoi des notifications (lancé par GitHub Actions toutes les 5 minutes)
// Lit le fil « Quoi de neuf » de chaque voyage dans Firebase et prévient les autres membres.
import webpush from 'web-push';

const FB = 'https://projet-thailande-default-rtdb.europe-west1.firebasedatabase.app/thailande';
const APP = 'https://luka-s64.github.io/escale/';
// La clé publique n'est pas secrète : c'est la même que dans l'app (index.html).
const PUBLIC_KEY = 'BMIF65SiGnYDPqwi68OMEIL-T3eRrPaqXT0W12s5tJsIwX2za2T70PFBkuJYpeS5_sxwiozNBwfvjkC_eSSDcVE';
// Nettoie une clé collée à la main : espaces, retours à la ligne, guillemets, « Secret : »…
const cleanKey = v => { const m = String(v || '').replace(/["'\s]/g, ' ').match(/[A-Za-z0-9_-]{40,}/g); return m ? m[m.length - 1].replace(/=+$/, '') : ''; };
const PRIVATE_KEY = cleanKey(process.env.VAPID_PRIVATE_KEY);
const b64len = k => Buffer.from(k.replace(/-/g, '+').replace(/_/g, '/'), 'base64').length;
if (!PRIVATE_KEY || b64len(PRIVATE_KEY) !== 32) {
  // Pas d'échec (donc pas d'e-mail toutes les 5 min) : un avertissement visible dans l'onglet Actions.
  console.log(`::warning::Clé privée VAPID absente ou invalide (${PRIVATE_KEY.length} caractères après nettoyage, 43 attendus). Vérifiez le secret VAPID_PRIVATE_KEY.`);
  process.exit(0);
}
const subj = String(process.env.VAPID_SUBJECT || '').trim();
webpush.setVapidDetails(/^(mailto:|https:)/.test(subj) ? subj : 'mailto:escale.notifications@example.com', PUBLIC_KEY, PRIVATE_KEY);

const rootOf = id => id === 'thailande-2027' ? `${FB}/v2` : `${FB}/trips/${id}`;
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };
const send = (u, m, b) => fetch(u, { method: m, body: b === undefined ? undefined : JSON.stringify(b) });
const MAX_AGE = 3 * 3600 * 1000; // on n'annonce pas les événements de plus de 3 h

async function tripIds() {
  const idx = (await get(`${FB}/index.json`).catch(() => null)) || {};
  return [...new Set(['thailande-2027', ...Object.keys(idx)])];
}

async function handleTrip(id) {
  const root = rootOf(id);
  const subs = await get(`${root}/data/push.json`).catch(() => null);
  if (!subs || !Object.keys(subs).length) return;
  const state = (await get(`${root}/data/pushState.json`).catch(() => null)) || {};
  const acts = (await get(`${root}/data/activity.json`).catch(() => null)) || {};
  const now = Date.now();
  const all = Object.values(acts).filter(x => x && x.at && x.by && x.t);
  const newest = Math.max(state.last || 0, ...all.map(x => x.at));
  if (!state.last) { await send(`${root}/data/pushState.json`, 'PUT', { last: newest || now }); console.log(id, ': première passe, rien envoyé'); return; }
  const fresh = all.filter(x => x.at > state.last && now - x.at < MAX_AGE).sort((a, b) => a.at - b.at);
  if (!fresh.length) { if (newest > state.last) await send(`${root}/data/pushState.json`, 'PUT', { last: newest }); return; }

  const def = (await get(`${root}/def.json`).catch(() => null)) || {};
  const people = (await get(`${root}/data/people.json`).catch(() => null)) || {};
  const pname = p => (people[p] && people[p].name) || (def.people || [])[+p.slice(1) - 1] || `Voyageur ${p.slice(1)}`;
  const trip = def.title || 'Escale';

  let sent = 0;
  for (const [pid, devices] of Object.entries(subs)) {
    const mine = fresh.filter(x => x.by !== pid);
    if (!mine.length || !devices) continue;
    const lines = mine.map(x => `${pname(x.by)} ${x.t}`);
    const payload = JSON.stringify(mine.length === 1
      ? { title: trip, body: lines[0], url: `${APP}?trip=${encodeURIComponent(id)}`, tag: `escale-${id}` }
      : { title: `${trip} · ${mine.length} nouveautés`, body: lines.slice(-3).reverse().join('\n'), url: `${APP}?trip=${encodeURIComponent(id)}`, tag: `escale-${id}` });
    for (const [key, d] of Object.entries(devices)) {
      if (!d || !d.s) continue;
      try { await webpush.sendNotification(d.s, payload, { TTL: 6 * 3600 }); sent++; }
      catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) { await send(`${root}/data/push/${pid}/${key}.json`, 'DELETE'); console.log(id, pid, 'appareil expiré retiré'); }
        else console.log(id, pid, 'erreur', e.statusCode || e.message);
      }
    }
  }
  await send(`${root}/data/pushState.json`, 'PUT', { last: newest });
  console.log(id, ':', fresh.length, 'nouveauté(s),', sent, 'notification(s) envoyée(s)');
}

for (const id of await tripIds()) {
  try { await handleTrip(id); } catch (e) { console.log(id, 'erreur', e.message); }
}
