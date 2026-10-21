import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.ENGBRAIN_DATA_DIR || path.join(SERVER_DIR, 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

const DEFAULTS = {
  llm: {
    // 'ollama' (API nativa) oppure 'openai' (qualsiasi server compatibile OpenAI:
    // LM Studio, vLLM, llama.cpp server, LocalAI, Ollama /v1, ecc.)
    provider: 'ollama',
    baseUrl: 'http://localhost:11434',
    model: '',
    apiKey: '',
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
    clientSecret: '',
  },
};

fs.mkdirSync(DATA_DIR, { recursive: true });

function merge(base, override) {
  const out = { ...base };
  for (const [k, v] of Object.entries(override || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(base[k] || {}, v) : v;
  }
  return out;
}

export function loadConfig() {
  try {
    return merge(DEFAULTS, JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')));
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export function saveConfig(patch) {
  const next = merge(loadConfig(), patch);
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2));
  return next;
}

/** Config senza segreti, da restituire al browser. */
export function publicConfig(cfg = loadConfig()) {
  return {
    ...cfg,
    llm: { ...cfg.llm, apiKey: '', hasApiKey: Boolean(cfg.llm.apiKey) },
    teams: { ...cfg.teams, clientSecret: '', hasClientSecret: Boolean(cfg.teams.clientSecret) },
  };
}
