import { chat, parseJsonLoose } from './llm.js';
import { ENTITY_TYPES } from '../models/Graph.js';

const SYSTEM_PROMPT = `Sei un motore di estrazione per un knowledge graph aziendale.
Leggi conversazioni e documenti interni e restituisci SOLO un oggetto JSON valido, senza testo aggiuntivo.`;

const LANGUAGES = { it: 'italiano', en: 'English', es: 'español', fr: 'français', de: 'Deutsch' };

function userPrompt(doc, text, language) {
  return `Estrai le entità rilevanti per la conoscenza aziendale e le relazioni tra di esse.

Tipi di entità ammessi: ${ENTITY_TYPES.filter((t) => t !== 'Canale').join(', ')}.

Regole:
- Usa il nome completo e canonico (es. "Marco Bianchi", non "Marco"; "Kubernetes", non "k8s") se ricavabile dal testo.
- Ignora concetti generici ("riunione", "problema", "email") e saluti.
- "description": una frase breve (max 20 parole) su cosa sappiamo dell'entità DA QUESTO testo.
- Le relazioni collegano solo entità presenti in "entities". "type" è un verbo breve in snake_case
  (es. lavora_su, responsabile_di, usa, cliente_di, dipende_da, decide, sostituisce, integra).
- Massimo 25 entità e 40 relazioni. Lingua delle descrizioni: ${LANGUAGES[language] || LANGUAGES.it}.

Formato:
{"entities":[{"name":"...","type":"...","description":"..."}],"relations":[{"source":"...","target":"...","type":"..."}]}

Contesto: team "${doc.team || '-'}", canale "${doc.channel || '-'}", titolo "${doc.title || '-'}".

Testo:
"""
${text}
"""`;
}

export function chunkText(text, maxChars) {
  if (text.length <= maxChars) return [text];
  const chunks = [];
  let current = '';
  for (const line of text.split('\n')) {
    if (current.length + line.length + 1 > maxChars && current) {
      chunks.push(current);
      current = '';
    }
    // Righe singole più lunghe del limite vengono spezzate brutalmente.
    for (let i = 0; i < line.length; i += maxChars) {
      const piece = line.slice(i, i + maxChars);
      current += (current ? '\n' : '') + piece;
      if (current.length >= maxChars) {
        chunks.push(current);
        current = '';
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function extractFromDocument(doc, config) {
  const merged = { entities: [], relations: [] };
  for (const chunk of chunkText(doc.text, config.extraction.maxCharsPerChunk)) {
    const raw = await chat(config.llm, [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt(doc, chunk, config.extraction.language) },
    ], { json: true });
    const parsed = parseJsonLoose(raw);
    if (Array.isArray(parsed.entities)) merged.entities.push(...parsed.entities.filter((e) => e && e.name));
    if (Array.isArray(parsed.relations)) merged.relations.push(...parsed.relations.filter((r) => r && r.source && r.target));
  }
  return merged;
}
