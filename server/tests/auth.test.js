// Autenticazione Entra ID simulata: chiavi RSA locali al posto di quelle di Microsoft.
// Questi test non usano il database (le route provate rispondono prima di toccarlo).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { authConfig } from '../config/index.js';
import { assertAuthConfig } from '../auth/index.js';
import { createApp } from '../index.js';

const TENANT = '11111111-1111-1111-1111-111111111111';
const CLIENT = '22222222-2222-2222-2222-222222222222';
const cfg = authConfig({ AUTH_MODE: 'entra', AUTH_TENANT_ID: TENANT, AUTH_CLIENT_ID: CLIENT });
const ADMIN = ['EngBrain.Admin'];
const OPERATOR = ['EngBrain.Operator'];

let key;
let otherKey;
let server;
let base;

async function token(claims = {}, { signWith = key, expiresIn = '10m', iss = `https://login.microsoftonline.com/${TENANT}/v2.0` } = {}) {
  return new SignJWT({ tid: TENANT, oid: 'user-1', name: 'Anna Neri', preferred_username: 'anna@contoso.com', scp: 'access_as_user', ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(iss)
    .setAudience(claims.aud || CLIENT)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(signWith.privateKey);
}

async function listen(app) {
  const s = app.listen(0, '127.0.0.1');
  await new Promise((r) => s.once('listening', r));
  return { s, url: `http://127.0.0.1:${s.address().port}` };
}

async function startApp(config) {
  const jwk = { ...(await exportJWK(key.publicKey)), kid: 'k1', alg: 'RS256' };
  return listen(createApp({ authConfig: config, jwks: createLocalJWKSet({ keys: [jwk] }) }));
}

const call = (path, { tok, method = 'GET', body, url = base } = {}) => fetch(`${url}/api/v1${path}`, {
  method,
  headers: { ...(tok ? { Authorization: `Bearer ${tok}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});

before(async () => {
  process.env.NODE_ENV = 'test';
  key = await generateKeyPair('RS256');
  otherKey = await generateKeyPair('RS256');
  ({ s: server, url: base } = await startApp(cfg));
});
after(() => server?.close());

test('authConfig: audience, scope e ruoli predefiniti', () => {
  assert.equal(cfg.audience, `api://${CLIENT}`);
  assert.equal(cfg.scope, `api://${CLIENT}/access_as_user`);
  assert.equal(cfg.adminRole, 'EngBrain.Admin');
  assert.equal(cfg.operatorRole, 'EngBrain.Operator');
});

test('assertAuthConfig blocca le configurazioni insicure o incomplete', () => {
  assert.doesNotThrow(() => assertAuthConfig(authConfig({}), '127.0.0.1'));
  assert.throws(() => assertAuthConfig(authConfig({}), '0.0.0.0'), /senza autenticazione/);
  assert.throws(() => assertAuthConfig(authConfig({ AUTH_MODE: 'entra' }), '0.0.0.0'), /AUTH_TENANT_ID e AUTH_CLIENT_ID/);
  assert.throws(() => assertAuthConfig(authConfig({ AUTH_MODE: 'basic' }), '127.0.0.1'), /non valido/);
  assert.doesNotThrow(() => assertAuthConfig(cfg, '0.0.0.0'));
});

test('basic/config: come il browser deve fare login', async () => {
  const res = await call('/basic/config');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    auth: 'entra',
    entra: { clientId: CLIENT, authority: `https://login.microsoftonline.com/${TENANT}`, scopes: [`api://${CLIENT}/access_as_user`] },
  });
});

test('senza token o con token non validi: 401 con errore strutturato', async () => {
  const res = await call('/auth/me');
  assert.equal(res.status, 401);
  assert.match((await res.json()).error.message, /Autenticazione richiesta/);
  assert.equal((await call('/auth/graph')).status, 401);
  assert.equal((await call('/auth/me', { tok: 'non-un-jwt' })).status, 401);
  assert.equal((await call('/auth/me', { tok: await token({}, { signWith: otherKey }) })).status, 401, 'firma di un\'altra chiave');
  assert.equal((await call('/auth/me', { tok: await token({ tid: 'altro-tenant' }) })).status, 401, 'tenant diverso');
  assert.equal((await call('/auth/me', { tok: await token({ aud: 'api://altra-app' }) })).status, 401, 'audience diversa');
  assert.equal((await call('/auth/me', { tok: await token({}, { iss: 'https://evil.example.com/' }) })).status, 401, 'issuer diverso');
  assert.equal((await call('/auth/me', { tok: await token({}, { expiresIn: '-5m' }) })).status, 401, 'token scaduto');
});

test('viewer: legge, ma non importa, non corregge e non amministra', async () => {
  const tok = await token();
  assert.deepEqual(await (await call('/auth/me', { tok })).json(), {
    id: 'user-1', username: 'anna@contoso.com', displayName: 'Anna Neri', role: 'viewer', source: 'entra',
  });
  for (const [path, method] of [
    ['/auth/ingest/sample', 'POST'], ['/auth/entities/atlas', 'DELETE'], ['/auth/documents/x', 'DELETE'],
    ['/auth/settings', 'PUT'], ['/auth/data/backup', 'GET'], ['/auth/audit', 'GET'], ['/auth/graph', 'DELETE'],
  ]) {
    const res = await call(path, { tok, method, body: method === 'PUT' ? {} : undefined });
    assert.equal(res.status, 403, `${method} ${path}`);
    assert.match((await res.json()).error.message, /Serve il ruolo/);
  }
});

test('operator: importa e corregge, ma non amministra', async () => {
  const tok = await token({ roles: OPERATOR });
  assert.equal((await (await call('/auth/me', { tok })).json()).role, 'operator');
  // Superano il controllo di ruolo: la risposta non è 403 (è 400 per il body mancante).
  assert.equal((await call('/auth/ingest/files', { tok, method: 'POST', body: { files: [] } })).status, 400);
  assert.equal((await call('/auth/settings', { tok, method: 'PUT', body: {} })).status, 403);
  assert.equal((await call('/auth/data/backup', { tok })).status, 403);
});

test('admin: ruolo dal token; accettati anche i token v1', async () => {
  const tok = await token({ roles: ADMIN });
  assert.equal((await (await call('/auth/me', { tok })).json()).role, 'admin');
  const v1 = await token({ aud: `api://${CLIENT}` }, { iss: `https://sts.windows.net/${TENANT}/` });
  assert.equal((await call('/auth/me', { tok: v1 })).status, 200);
});

test('AUTH_READER_ROLE: senza il ruolo di lettura l\'accesso è negato', async () => {
  const strict = await startApp({ ...cfg, readerRole: 'EngBrain.Reader' });
  try {
    const me = (claims) => token(claims).then((tok) => call('/auth/me', { tok, url: strict.url }));
    assert.equal((await me({})).status, 403);
    assert.equal((await me({ roles: ['EngBrain.Reader'] })).status, 200);
    assert.equal((await me({ roles: OPERATOR })).status, 200);
  } finally {
    strict.s.close();
  }
});

test('AUTH_MODE=none: utente locale admin; route sconosciute → 404', async () => {
  const local = await listen(createApp({ authConfig: authConfig({}) }));
  try {
    const me = await (await call('/auth/me', { url: local.url })).json();
    assert.equal(me.role, 'admin');
    assert.equal(me.source, 'local');
    assert.deepEqual(await (await call('/basic/config', { url: local.url })).json(), { auth: 'none' });
    assert.equal((await call('/auth/non-esiste', { url: local.url })).status, 404);
  } finally {
    local.s.close();
  }
});
