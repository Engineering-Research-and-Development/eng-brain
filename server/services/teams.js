// Connettore Microsoft Teams via Microsoft Graph.
// Due modalità di autenticazione:
//  1. Token delegato (es. copiato da Graph Explorer): legge i team di cui l'utente fa parte.
//  2. App Registration (client credentials): legge tutti i team del tenant.
//     NB: la lettura dei messaggi in modalità applicativa (ChannelMessage.Read.All) è una
//     "protected API" e richiede consenso admin + approvazione Microsoft.

import { threadToDocument } from './sources.js';

const GRAPH = 'https://graph.microsoft.com/v1.0';

async function getAppToken({ tenantId, clientId, clientSecret }) {
  const res = await fetch(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Autenticazione Azure fallita: ${data.error_description || data.error}`);
  return data.access_token;
}

async function graphGet(url, token) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url.startsWith('http') ? url : `${GRAPH}${url}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 429 || res.status === 503) {
      const wait = Number(res.headers.get('Retry-After') || 2 ** attempt) * 1000;
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Graph ${res.status} su ${url}: ${data.error?.message || res.statusText}`);
    return data;
  }
  throw new Error(`Graph: troppi tentativi su ${url}`);
}

async function* paginate(url, token) {
  let next = url;
  while (next) {
    const page = await graphGet(next, token);
    yield* page.value || [];
    next = page['@odata.nextLink'];
  }
}

/**
 * Scarica i thread dai canali Teams e li restituisce come documenti.
 * @param {object} opts { token?, tenantId?, clientId?, clientSecret?, teamFilter?, maxThreadsPerChannel?, sinceDays?, log? }
 */
export async function fetchTeamsDocuments(opts) {
  const log = opts.log || (() => {});
  const delegated = Boolean(opts.token);
  const token = opts.token || await getAppToken(opts);
  const filters = (opts.teamFilter || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const since = opts.sinceDays ? Date.now() - opts.sinceDays * 86400000 : 0;
  const maxThreads = opts.maxThreadsPerChannel || 200;

  const docs = [];
  for await (const team of paginate(delegated ? '/me/joinedTeams' : '/teams', token)) {
    if (filters.length && !filters.some((f) => team.displayName.toLowerCase().includes(f))) continue;
    log(`Team: ${team.displayName}`);
    for await (const channel of paginate(`/teams/${team.id}/channels`, token)) {
      let count = 0;
      try {
        for await (const msg of paginate(`/teams/${team.id}/channels/${channel.id}/messages?$top=50&$expand=replies`, token)) {
          if (since && new Date(msg.lastModifiedDateTime || msg.createdDateTime).getTime() < since) continue;
          const doc = threadToDocument(msg, {
            team: team.displayName,
            channel: channel.displayName,
            idPrefix: `teams:${team.id}:${channel.id}:`,
          });
          if (doc) docs.push(doc);
          if (++count >= maxThreads) break;
        }
        log(`  #${channel.displayName}: ${count} thread`);
      } catch (err) {
        log(`  #${channel.displayName}: saltato (${err.message})`);
      }
    }
  }
  return docs;
}
