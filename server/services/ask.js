// "Chiedi al grafo": retrieval sul grafo (parole chiave + embeddings se attivi) e risposta dell'LLM.

import { chat } from './llm.js';
import { getDerived, getDocumentsWithText, normKey } from '../models/Graph.js';
import { semanticSearch } from '../models/Embedding.js';

const STOPWORDS = new Set(('il lo la i gli le un uno una di a da in con su per tra fra e o che chi cosa come ' +
  'quale quali quando dove perche del della dei delle dello degli al alla ai alle nel nella nei nelle sul sulla ' +
  'è sono ha hanno ci si mi ti non piu più sappiamo usiamo the a an of to in on for and or is are what who how which ' +
  'do does we our el la los las que qui quoi est sont der die das und wer was wie').split(' '));

export function tokens(text) {
  return normKey(text).split(' ').filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

/** Punteggio per parole chiave: il match sul nome pesa molto più di quello sulla descrizione. */
export function keywordSearch(nodes, question) {
  const q = tokens(question);
  const qKey = ` ${normKey(question)} `;
  return nodes.map((n) => {
    const nameText = normKey([n.name, ...n.aliases].join(' '));
    const words = nameText.split(' ');
    const desc = normKey(n.descriptions.join(' '));
    let score = qKey.includes(` ${n.id} `) ? 10 : 0;
    for (const t of q) {
      if (words.includes(t)) score += 4;
      else if (nameText.includes(t)) score += 2;
      if (desc.includes(t)) score += 1;
    }
    return { id: n.id, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
}

export async function askGraph(question, config) {
  const { nodes, nodesById, links } = await getDerived();
  if (!nodes.length) throw new Error('Il grafo è vuoto: importa prima qualche dato.');

  const keyword = keywordSearch(nodes, question).slice(0, 8).map((x) => x.id);
  let semantic = [];
  try {
    semantic = (await semanticSearch(config, question, 8)).filter((x) => x.score > 0.35).map((x) => x.id);
  } catch (err) {
    console.warn('Ricerca semantica non disponibile:', err.message);
  }
  // Prima i risultati presenti in entrambe le liste, poi alternati.
  const both = keyword.filter((id) => semantic.includes(id));
  let seeds = [...new Set([...both, ...keyword.slice(0, 5), ...semantic.slice(0, 5), ...keyword, ...semantic])].slice(0, 10);
  if (!seeds.length) {
    // Nessun match: usa le entità più centrali come contesto generico.
    seeds = [...nodes].sort((a, b) => b.degree - a.degree).slice(0, 8).map((n) => n.id);
  }

  const contextIds = new Set(seeds);
  const relEdges = links
    .filter((e) => contextIds.has(e.source) || contextIds.has(e.target))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 80);
  for (const e of relEdges) {
    contextIds.add(e.source);
    contextIds.add(e.target);
  }

  // Documenti più citati dai nodi seme.
  const docScore = {};
  seeds.forEach((id, rank) => {
    for (const d of nodesById.get(id)?.sources || []) docScore[d] = (docScore[d] || 0) + 1 / (1 + rank * 0.2);
  });
  const docs = await getDocumentsWithText(
    Object.entries(docScore).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => id),
  );

  const name = (id) => nodesById.get(id)?.name || id;
  const context = [
    '## Entità',
    ...[...contextIds].slice(0, 60).map((id) => {
      const n = nodesById.get(id);
      return `- ${n.name} [${n.type}]${n.descriptions.length ? `: ${n.descriptions.slice(0, 3).join(' ')}` : ''}`;
    }),
    '',
    '## Relazioni',
    ...relEdges.map((e) => `- ${name(e.source)} --${e.type}--> ${name(e.target)}`),
    '',
    '## Estratti dalle conversazioni',
    ...docs.map((d) => `### ${d.title} (${d.team || ''} / ${d.channel || ''}, ${(d.date || '').slice(0, 10)})\n${d.text.slice(0, 1500)}`),
  ].join('\n');

  const answer = await chat(config.llm, [
    {
      role: 'system',
      content: 'Sei l\'assistente della knowledge base aziendale. Rispondi usando SOLO il contesto fornito. ' +
        'Se l\'informazione non c\'è, dillo chiaramente. Cita i nomi delle entità esattamente come appaiono. ' +
        'Rispondi nella lingua della domanda, in modo conciso.',
    },
    { role: 'user', content: `Contesto:\n${context}\n\nDomanda: ${question}` },
  ]);

  // Evidenzia nel grafo le entità di contesto menzionate nella risposta (o i semi se nessuna).
  const answerKey = ` ${normKey(answer)} `;
  const mentioned = [...contextIds].filter((id) => answerKey.includes(` ${id} `));
  return {
    answer,
    nodeIds: mentioned.length ? mentioned : seeds,
    documents: docs.map(({ text, ...d }) => d),
    semantic: semantic.length > 0,
  };
}
