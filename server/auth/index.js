import { createRemoteJWKSet, jwtVerify } from 'jose';

/**
 * Verifica degli access token Microsoft Entra ID: firma (chiavi pubbliche del tenant),
 * issuer, audience, scadenza e tenant. Il principal che le route vedono come req.user è
 * { id, username, displayName, role, source }, con role viewer | operator | admin
 * ricavato dai ruoli applicativi del token.
 */

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1']);

export const LOCAL_USER = Object.freeze({
  id: 'local', username: 'local', displayName: 'Utente locale', role: 'admin', source: 'local',
});

/** Configurazioni pericolose o incomplete bloccano l'avvio invece di degradare in silenzio. */
export function assertAuthConfig(cfg, host) {
  if (!['none', 'entra'].includes(cfg.mode)) {
    throw new Error(`AUTH_MODE non valido: "${cfg.mode}" (valori ammessi: entra, none)`);
  }
  if (cfg.mode === 'none' && !LOOPBACK.has(host)) {
    throw new Error(`HOST=${host} espone il server in rete senza autenticazione: imposta AUTH_MODE=entra`);
  }
  if (cfg.mode === 'entra') {
    const missing = [['AUTH_TENANT_ID', cfg.tenantId], ['AUTH_CLIENT_ID', cfg.clientId]].filter(([, v]) => !v).map(([k]) => k);
    if (missing.length) throw new Error(`AUTH_MODE=entra richiede ${missing.join(' e ')}`);
  }
}

/** Ruolo dell'app dai ruoli applicativi Entra: admin > operator > viewer. */
export function principalFromClaims(claims, cfg) {
  const roles = Array.isArray(claims.roles) ? claims.roles.map(String) : [];
  const role = roles.includes(cfg.adminRole) ? 'admin' : roles.includes(cfg.operatorRole) ? 'operator' : 'viewer';
  return {
    id: String(claims.oid || claims.sub),
    username: String(claims.preferred_username || claims.upn || claims.azp || claims.sub),
    displayName: claims.name ? String(claims.name) : null,
    role,
    source: 'entra',
  };
}

/**
 * Restituisce verify(token) → claims. `jwks` permette ai test di usare chiavi locali
 * al posto di quelle pubblicate da Microsoft.
 */
export function createVerifier(cfg, { jwks } = {}) {
  const keys = jwks || createRemoteJWKSet(new URL(`https://login.microsoftonline.com/${cfg.tenantId}/discovery/v2.0/keys`));
  const options = {
    // Gli access token Entra v2 e v1 hanno issuer diversi.
    issuer: [`https://login.microsoftonline.com/${cfg.tenantId}/v2.0`, `https://sts.windows.net/${cfg.tenantId}/`],
    audience: [cfg.audience, cfg.clientId].filter(Boolean),
    algorithms: ['RS256'],
    clockTolerance: 60,
  };
  return async (token) => {
    const { payload } = await jwtVerify(token, keys, options);
    if (payload.tid !== cfg.tenantId) throw new Error('Tenant non ammesso');
    return payload;
  };
}

/** Come il browser deve fare login (GET /api/v1/basic/config). */
export function clientConfig(cfg) {
  if (cfg.mode !== 'entra') return { auth: 'none' };
  return {
    auth: 'entra',
    entra: {
      clientId: cfg.spaClientId,
      authority: `https://login.microsoftonline.com/${cfg.tenantId}`,
      scopes: [cfg.scope],
    },
  };
}
