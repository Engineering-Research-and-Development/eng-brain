// Configurazione dell'applicazione.
//
// Le impostazioni modificabili dall'interfaccia sono salvate in Neo4j (nodo :Meta), così più
// istanze del server condividono la stessa configurazione e il server non ha stato su disco.
// I segreti NON vengono mai salvati: si leggono solo dalle variabili d'ambiente
// (LLM_API_KEY, TEAMS_CLIENT_SECRET), tipicamente da .env o da un secret manager.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { META_ID, read, write } from './db.js';

export const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));

const DEFAULTS = {
  llm: {
    // 'ollama' (API nativa) oppure 'openai' (qualsiasi server compatibile OpenAI:
    // LM Studio, vLLM, llama.cpp server, LocalAI, Ollama /v1, ecc.)
    provider: 'ollama',
    baseUrl: 'http://localhost:11434',
    model: '',
    temperature: 0.1,
    timeoutSec: 300,
    jsonMode: true,
  },
  extraction: {
    maxCharsPerChunk: 6000,
    concurrency: 1,
    language: 'it', // lingua delle descrizioni estratte
  },
  embeddings: {
    // Ricerca semantica per "Chiedi al grafo", con lo stesso server del modello.
    enabled: false,
    model: 'nomic-embed-text',
  },
  teams: {
    tenantId: '',
    clientId: '',
  },
};

function merge(base, override) {
  const out = { ...base };
  for (const [k, v] of Object.entries(override || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(base[k] || {}, v) : v;
  }
  return out;
}

/** Rimuove segreti e campi di sola lettura prima di salvare. */
export function stripSecrets(cfg) {
  const out = structuredClone(cfg || {});
  if (out.llm) {
    delete out.llm.apiKey;
    delete out.llm.hasApiKey;
    delete out.llm.clearApiKey;
  }
  if (out.teams) {
    delete out.teams.clientSecret;
    delete out.teams.hasClientSecret;
  }
  delete out.secretsFromEnv;
  delete out.entityTypes;
  return out;
}

function withEnvSecrets(cfg) {
  cfg.llm.apiKey = process.env.LLM_API_KEY || '';
  cfg.teams.clientSecret = process.env.TEAMS_CLIENT_SECRET || '';
  return cfg;
}

async function loadStored() {
  const [row] = await read('MATCH (m:Meta {id: $id}) RETURN m.config AS config', { id: META_ID });
  try {
    return stripSecrets(JSON.parse(row?.config || '{}'));
  } catch {
    return {};
  }
}

/** Configurazione completa, segreti compresi (solo per l'uso lato server). */
export async function loadConfig() {
  return withEnvSecrets(merge(DEFAULTS, await loadStored()));
}

export async function saveConfig(patch) {
  const next = merge(await loadStored(), stripSecrets(patch));
  await write('MERGE (m:Meta {id: $id}) SET m.config = $config', { id: META_ID, config: JSON.stringify(next) });
  return withEnvSecrets(merge(DEFAULTS, next));
}

/** Config senza segreti, da restituire al browser. */
export function publicConfig(cfg) {
  return {
    ...cfg,
    secretsFromEnv: true,
    llm: { ...cfg.llm, apiKey: '', hasApiKey: Boolean(cfg.llm.apiKey) },
    teams: { ...cfg.teams, clientSecret: '', hasClientSecret: Boolean(cfg.teams.clientSecret) },
  };
}
