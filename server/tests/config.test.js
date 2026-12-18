import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeDb, needsDb } from './helpers.js';
import { read } from '../db/index.js';
import { loadConfig, publicConfig, saveConfig } from '../models/Settings.js';

after(closeDb);

test('i segreti non vengono mai salvati nel database e arrivano solo dall\'ambiente', needsDb, async () => {
  process.env.LLM_API_KEY = 'chiave-da-env';
  delete process.env.TEAMS_CLIENT_SECRET;

  await saveConfig({
    llm: { model: 'qwen2.5:14b', apiKey: 'NON-SALVARE' },
    teams: { tenantId: 't1', clientSecret: 'NON-SALVARE' },
  });
  const [{ raw }] = await read("MATCH (m:Meta {id: 'engbrain'}) RETURN m.config AS raw");
  assert.ok(!raw.includes('NON-SALVARE'));

  const cfg = await loadConfig();
  assert.equal(cfg.llm.model, 'qwen2.5:14b');
  assert.equal(cfg.llm.provider, 'ollama', 'i default restano per i campi non salvati');
  assert.equal(cfg.llm.apiKey, 'chiave-da-env');
  assert.equal(cfg.teams.tenantId, 't1');
  assert.equal(cfg.teams.clientSecret, '');

  const pub = publicConfig(cfg);
  assert.equal(pub.llm.apiKey, '');
  assert.equal(pub.llm.hasApiKey, true);
  assert.equal(pub.teams.hasClientSecret, false);
});
