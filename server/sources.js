// Normalizza le varie sorgenti (export Teams, Microsoft Graph, file di testo) in "documenti":
// { id, title, team, channel, authors[], date, url, text }
// Un documento = un thread Teams (messaggio + risposte) oppure un file.

import crypto from 'node:crypto';

const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);

export function htmlToText(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d)>/gi, '\n')
    .replace(/<attachment[^>]*><\/attachment>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Uniforma un messaggio: formato semplice ({from, date, text}) o chatMessage di Microsoft Graph. */
function normalizeMessage(m) {
  const isGraph = m.body !== undefined || m.createdDateTime !== undefined;
  if (isGraph) {
    return {
      id: m.id,
      from: m.from?.user?.displayName || m.from?.application?.displayName || 'Sconosciuto',
      date: m.createdDateTime,
      subject: m.subject || '',
      text: m.body?.contentType === 'text' ? m.body.content : htmlToText(m.body?.content),
      url: m.webUrl,
      replies: (m.replies || []).map(normalizeMessage),
      system: m.messageType && m.messageType !== 'message',
    };
  }
  return {
    id: m.id,
    from: m.from || m.author || 'Sconosciuto',
    date: m.date,
    subject: m.subject || '',
    text: m.text || m.content || '',
    url: m.url,
    replies: (m.replies || []).map(normalizeMessage),
  };
}

export function threadToDocument(rawMessage, { team, channel, idPrefix = '' }) {
  const m = normalizeMessage(rawMessage);
  if (m.system) return null;
  const all = [m, ...m.replies.filter((r) => !r.system)].filter((x) => x.text?.trim());
  if (!all.length) return null;
  const text = all
    .map((x) => `[${(x.date || '').slice(0, 10)}] ${x.from}: ${x.text.trim()}`)
    .join('\n');
  const firstLine = (m.subject || m.text).split('\n')[0].trim();
  return {
    id: `${idPrefix}${m.id || hash(text)}`,
    title: firstLine.length > 90 ? `${firstLine.slice(0, 87)}...` : firstLine,
    team,
    channel,
    authors: [...new Set(all.map((x) => x.from))],
    date: m.date,
    url: m.url,
    text,
  };
}

function plainDocument(d, fallbackTitle) {
  const text = String(d.text || d.content || '').trim();
  if (!text) return null;
  const authors = d.authors || (d.author ? [d.author] : []);
  return {
    id: String(d.id || `doc:${hash(text)}`),
    title: d.title || fallbackTitle || text.split('\n')[0].slice(0, 90),
    team: d.team,
    channel: d.channel,
    authors,
    date: d.date,
    url: d.url,
    text,
  };
}

/**
 * Converte un payload importato in documenti. Formati supportati:
 * - { teams: [{ name, channels: [{ name, messages: [...] }] }] }   (export EngBrain / dati di esempio)
 * - { value: [chatMessage, ...] }                                   (risposta grezza di Microsoft Graph)
 * - { documents: [...] } oppure [...]                               (documenti generici {title, text, ...})
 * - testo semplice / markdown                                       (un documento)
 */
export function normalizeImport(content, filename = 'file') {
  let data;
  if (typeof content === 'string') {
    const isJson = filename.toLowerCase().endsWith('.json') || /^\s*[[{]/.test(content);
    if (!isJson) return [plainDocument({ text: content, title: filename, id: `file:${filename}:${hash(content)}` })].filter(Boolean);
    data = JSON.parse(content);
  } else {
    data = content;
  }

  if (data && Array.isArray(data.teams)) {
    const docs = [];
    for (const team of data.teams) {
      for (const channel of team.channels || []) {
        for (const msg of channel.messages || channel.threads || []) {
          const doc = threadToDocument(msg, { team: team.name, channel: channel.name, idPrefix: `${team.name}/${channel.name}/` });
          if (doc) docs.push(doc);
        }
      }
    }
    return docs;
  }
  if (data && Array.isArray(data.value)) {
    const channel = filename.replace(/\.json$/i, '');
    return data.value.map((m) => threadToDocument(m, { team: 'Import Graph', channel, idPrefix: 'graph:' })).filter(Boolean);
  }
  const list = Array.isArray(data) ? data : data?.documents;
  if (Array.isArray(list)) return list.map((d, i) => plainDocument(d, `${filename} #${i + 1}`)).filter(Boolean);
  throw new Error(`Formato non riconosciuto per ${filename}`);
}
