import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Cartella del backend (server/). */
export const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const env = (name, fallback = '') => process.env[name] || fallback;

/**
 * Autenticazione (vedi .env.example). Funzione e non costante: i test la costruiscono
 * con ambienti diversi.
 *
 * AUTH_MODE=entra → access token Microsoft Entra ID obbligatorio.
 *   Ruoli applicativi: AUTH_ADMIN_ROLE → admin, AUTH_OPERATOR_ROLE → operator, altrimenti viewer.
 *   AUTH_READER_ROLE (facoltativo) è richiesto per usare l'app.
 * AUTH_MODE=none  → nessun login (solo con HOST su localhost), utente locale admin.
 */
export function authConfig(e = process.env) {
  const clientId = e.AUTH_CLIENT_ID || '';
  const audience = e.AUTH_AUDIENCE || (clientId ? `api://${clientId}` : '');
  return {
    mode: String(e.AUTH_MODE || 'none').toLowerCase(),
    tenantId: e.AUTH_TENANT_ID || '',
    clientId,
    // L'app del browser può essere la stessa registrazione dell'API o una separata.
    spaClientId: e.AUTH_SPA_CLIENT_ID || clientId,
    audience,
    scope: e.AUTH_SCOPE || (audience ? `${audience}/access_as_user` : ''),
    adminRole: e.AUTH_ADMIN_ROLE || 'EngBrain.Admin',
    operatorRole: e.AUTH_OPERATOR_ROLE || 'EngBrain.Operator',
    readerRole: e.AUTH_READER_ROLE || '',
  };
}

/** Configurazione dall'ambiente. I valori sono letti al momento dell'uso (getter). */
const config = {
  get stage() { return env('NODE_ENV', 'development'); },
  get port() { return Number(env('PORT', '3001')); },
  // Di default solo localhost. HOST=0.0.0.0 per esporre il server in rete (richiede AUTH_MODE=entra).
  get host() { return env('HOST', '127.0.0.1'); },
  get expressLimit() { return env('EXPRESS_LIMIT', '100mb'); },
  get trustProxy() { return env('TRUST_PROXY') === 'true'; },

  neo4j: {
    get uri() { return env('NEO4J_URI', 'bolt://localhost:7687'); },
    get user() { return env('NEO4J_USER', 'neo4j'); },
    get password() { return env('NEO4J_PASSWORD'); },
    get database() { return env('NEO4J_DATABASE', 'neo4j'); },
  },

  get auth() { return authConfig(); },

  // Segreti: solo da ambiente, mai salvati nel database né restituiti al browser.
  secrets: {
    get llmApiKey() { return env('LLM_API_KEY'); },
    get teamsClientSecret() { return env('TEAMS_CLIENT_SECRET'); },
  },

  graph: {
    // Oltre qualche migliaio di nodi la vista 3D non è più leggibile.
    get maxNodes() { return Number(env('GRAPH_MAX_NODES')) || 4000; },
  },
};

export default config;
