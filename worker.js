const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8' };

function responseJson(data, status = 200, origin = '*') {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Password', 'Vary': 'Origin' }
  });
}
function originFor(request, env) {
  const allowed = (env.ALLOWED_ORIGIN || '*').trim();
  const incoming = request.headers.get('Origin') || '*';
  return allowed === '*' || allowed === incoming ? incoming : allowed;
}
function validDictionary(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([key, child]) => key.trim() !== '' &&
      (typeof child === 'string' || validDictionary(child)));
}
function matches(expected, actual) {
  if (!validDictionary(expected) || !actual || typeof actual !== 'object' || Array.isArray(actual)) return false;
  return Object.entries(expected).every(([key, value]) => {
    if (!Object.prototype.hasOwnProperty.call(actual, key)) return false;
    return typeof value === 'string' ? typeof actual[key] === 'string' && actual[key] === value : matches(value, actual[key]);
  });
}
function specificity(value) {
  return Object.entries(value).reduce((n, [key, child]) => n + 1 + (typeof child === 'string' ? 0 : specificity(child)), 0);
}
function passwordFrom(request, body = {}) {
  const auth = (request.headers.get('Authorization') || '').trim();
  if (auth) return /^Bearer\s/i.test(auth) ? auth.replace(/^Bearer\s/i, '').trim() : auth;
  return request.headers.get('X-Admin-Password') || body.admin_password || '';
}
async function authorized(request, env, body = {}) {
  const supplied = passwordFrom(request, body);
  const expected = env.ADMIN_PASSWORD || '';
  if (!expected) return false;
  const a = new TextEncoder().encode(supplied), b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function readBody(request) {
  try { return await request.json(); } catch { return null; }
}
async function ensureTable(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_json TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();
}
function normalizeRule(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('各ルールはオブジェクトで指定してください');
  const post = item.post ?? {}, response = item.response ?? {};
  if (!validDictionary(post)) throw new Error('POSTはTextのキーと値を持つ辞書にしてください');
  if (!validDictionary(response)) throw new Error('返却する内容はTextのキーと値を持つ辞書にしてください');
  if (!Object.keys(post).length) throw new Error('POSTの項目を1つ以上設定してください');
  if (!Object.keys(response).length) throw new Error('返却する内容を1つ以上設定してください');
  return { post, response };
}

export default {
  async fetch(request, env) {
    const origin = originFor(request, env);
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Password', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin'
    }});
    try {
      await ensureTable(env);
      if (url.pathname === '/health' && request.method === 'GET') return responseJson({ ok: true }, 200, origin);
      if (url.pathname === '/api/records' && request.method === 'GET') {
        if (!await authorized(request, env)) return responseJson({ error: '管理者パスワードが正しくありません' }, 401, origin);
        const { results } = await env.DB.prepare('SELECT id, post_json, response_json FROM rules ORDER BY id').all();
        return responseJson({ records: results.map(r => ({ id: String(r.id), post: JSON.parse(r.post_json), response: JSON.parse(r.response_json) })) }, 200, origin);
      }
      if (url.pathname === '/api/records' && request.method === 'PUT') {
        const body = await readBody(request);
        if (!await authorized(request, env, body || {})) return responseJson({ error: '管理者パスワードが正しくありません' }, 401, origin);
        if (!body || !Array.isArray(body.records)) return responseJson({ error: 'records は配列で指定してください' }, 400, origin);
        let prepared; try { prepared = body.records.map(normalizeRule); } catch (e) { return responseJson({ error: e.message }, 400, origin); }
        const statements = [env.DB.prepare('DELETE FROM rules')];
        for (const rule of prepared) statements.push(env.DB.prepare('INSERT INTO rules (post_json, response_json) VALUES (?, ?)').bind(JSON.stringify(rule.post), JSON.stringify(rule.response)));
        await env.DB.batch(statements);
        return responseJson({ ok: true, count: prepared.length }, 200, origin);
      }
      if (url.pathname === '/api/shortcuts' && request.method === 'POST') {
        const body = await readBody(request);
        if (!await authorized(request, env, body || {})) return responseJson({ error: '管理者パスワードが正しくありません' }, 401, origin);
        let rule; try { rule = normalizeRule(body); } catch (e) { return responseJson({ error: e.message }, 400, origin); }
        const result = await env.DB.prepare('INSERT INTO rules (post_json, response_json) VALUES (?, ?)').bind(JSON.stringify(rule.post), JSON.stringify(rule.response)).run();
        return responseJson({ ok: true, id: String(result.meta.last_row_id) }, 200, origin);
      }
      if (url.pathname === '/api/lookup' && request.method === 'POST') {
        const incoming = await readBody(request);
        if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming) || !Object.keys(incoming).length) return responseJson({ error: 'POSTの辞書をJSONで送信してください' }, 400, origin);
        const { results } = await env.DB.prepare('SELECT id, post_json, response_json FROM rules').all();
        const matchesFound = [];
        for (const row of results) {
          const post = JSON.parse(row.post_json);
          if (matches(post, incoming)) matchesFound.push({ id: row.id, score: specificity(post), response: JSON.parse(row.response_json) });
        }
        if (!matchesFound.length) return responseJson({ error: '一致するPOST設定がありません' }, 404, origin);
        matchesFound.sort((a, b) => b.score - a.score || a.id - b.id);
        return responseJson(matchesFound[0].response, 200, origin);
      }
      return responseJson({ error: 'Not found' }, 404, origin);
    } catch (error) {
      return responseJson({ error: error?.message || 'Internal Server Error' }, 500, origin);
    }
  }
};
