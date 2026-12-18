// Client minimale per LLM locali / self-hosted.
// - provider 'ollama': API nativa (/api/chat, /api/tags)
// - provider 'openai': qualsiasi endpoint compatibile OpenAI (/chat/completions, /models)

const trimSlash = (url) => url.replace(/\/+$/, '');

function headers(llm) {
  const h = { 'Content-Type': 'application/json' };
  if (llm.apiKey) h.Authorization = `Bearer ${llm.apiKey}`;
  return h;
}

async function request(url, init, timeoutSec) {
  let res;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutSec * 1000) });
  } catch (err) {
    const reason = err.name === 'TimeoutError' ? `timeout dopo ${timeoutSec}s` : err.cause?.code || err.message;
    throw new Error(`Impossibile contattare ${url} (${reason})`);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`${url} ha risposto ${res.status}: ${body.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

/** Rimuove i blocchi di ragionamento dei modelli "thinking" (DeepSeek-R1, Qwen3, ...). */
function stripThinking(text) {
  return (text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export async function chat(llm, messages, { json = false } = {}) {
  if (!llm.model) throw new Error('Nessun modello selezionato: configuralo nelle impostazioni LLM.');
  const base = trimSlash(llm.baseUrl);
  const timeout = llm.timeoutSec || 300;

  if (llm.provider === 'ollama') {
    const data = await request(`${base}/api/chat`, {
      method: 'POST',
      headers: headers(llm),
      body: JSON.stringify({
        model: llm.model,
        messages,
        stream: false,
        ...(json && llm.jsonMode ? { format: 'json' } : {}),
        options: { temperature: llm.temperature },
      }),
    }, timeout);
    return stripThinking(data.message?.content);
  }

  const body = { model: llm.model, messages, temperature: llm.temperature, stream: false };
  const send = (b) => request(`${base}/chat/completions`, { method: 'POST', headers: headers(llm), body: JSON.stringify(b) }, timeout);
  let data;
  if (json && llm.jsonMode) {
    try {
      data = await send({ ...body, response_format: { type: 'json_object' } });
    } catch (err) {
      // Alcuni server (es. LM Studio) non supportano json_object: riprova senza.
      if (err.status !== 400 && err.status !== 422) throw err;
      data = await send(body);
    }
  } else {
    data = await send(body);
  }
  return stripThinking(data.choices?.[0]?.message?.content);
}

export async function listModels(llm) {
  const base = trimSlash(llm.baseUrl);
  if (llm.provider === 'ollama') {
    const data = await request(`${base}/api/tags`, { headers: headers(llm) }, 15);
    return (data.models || []).map((m) => m.name);
  }
  const data = await request(`${base}/models`, { headers: headers(llm) }, 15);
  return (data.data || []).map((m) => m.id);
}

/** Calcola gli embeddings di più testi con lo stesso server del modello (API Ollama o OpenAI). */
export async function embed(llm, model, inputs) {
  if (!model) throw new Error('Nessun modello di embedding configurato');
  const base = trimSlash(llm.baseUrl);
  const timeout = llm.timeoutSec || 300;
  if (llm.provider === 'ollama') {
    const data = await request(`${base}/api/embed`, {
      method: 'POST', headers: headers(llm), body: JSON.stringify({ model, input: inputs }),
    }, timeout);
    return data.embeddings || [];
  }
  const data = await request(`${base}/embeddings`, {
    method: 'POST', headers: headers(llm), body: JSON.stringify({ model, input: inputs }),
  }, timeout);
  return (data.data || []).sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

/** Estrae un oggetto JSON da una risposta LLM anche se "sporca" (code fence, testo extra, virgole finali). */
export function parseJsonLoose(text) {
  let s = stripThinking(text).replace(/```(?:json)?/gi, '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('La risposta del modello non contiene JSON');
  s = s.slice(start, end + 1);
  try {
    return JSON.parse(s);
  } catch {
    return JSON.parse(s.replace(/,\s*([}\]])/g, '$1'));
  }
}
