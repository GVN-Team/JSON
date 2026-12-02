const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,PUT,OPTIONS", "access-control-allow-headers": "content-type,x-admin-password" } });

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,PUT,OPTIONS", "access-control-allow-headers": "content-type,x-admin-password" } });
    const id = env.STORE.idFromName("post-dictionary-single-store");
    return env.STORE.get(id).fetch(request);
  }
};

export class RulesStore {
  constructor(ctx) {
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS rules (id TEXT PRIMARY KEY, data TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0)");
  }
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method === "GET" && path === "/health") return json({ ok: true, service: "post-dictionary-api" });
    if (request.method === "GET" && path === "/api/status") return json({ initialized: !!(await this.ctx.storage.get("adminPassword")) });
    if (request.method === "POST" && path === "/api/setup") {
      const body = await request.json().catch(() => ({}));
      if (await this.ctx.storage.get("adminPassword")) return json({ error: "already_initialized" }, 409);
      if (typeof body.password !== "string" || body.password.length < 8) return json({ error: "password_must_be_at_least_8_characters" }, 400);
      await this.ctx.storage.put("adminPassword", body.password);
      return json({ ok: true });
    }
    if (["GET", "PUT", "POST"].includes(request.method) && ["/api/records", "/api/shortcuts"].includes(path)) {
      if (!(await this.authorized(request))) return json({ error: "unauthorized" }, 401);
      if (request.method === "GET" && path === "/api/records") return json({ records: this.getRecords() });
      if (request.method === "PUT" && path === "/api/records") {
        const body = await request.json().catch(() => null);
        if (!body || !Array.isArray(body.records)) return json({ error: "records_array_required" }, 400);
        this.sql.exec("DELETE FROM rules");
        body.records.forEach((record, i) => {
          const id = String(record.id || crypto.randomUUID());
          this.sql.exec("INSERT INTO rules (id, data, position) VALUES (?, ?, ?)", id, JSON.stringify({ ...record, id }), i);
        });
        return json({ ok: true, count: body.records.length });
      }
      if (request.method === "POST" && path === "/api/shortcuts") {
        const record = await request.json().catch(() => null);
        if (!record || typeof record !== "object") return json({ error: "record_required" }, 400);
        const id = String(record.id || crypto.randomUUID());
        const count = this.getRecords().length;
        this.sql.exec("INSERT OR REPLACE INTO rules (id, data, position) VALUES (?, ?, ?)", id, JSON.stringify({ ...record, id }), count);
        return json({ ok: true, id });
      }
    }
    if (request.method === "POST" && path === "/api/lookup") {
      const body = await request.json().catch(() => null);
      if (body === null) return json({ error: "invalid_json" }, 400);
      const records = this.getRecords();
      const matches = records.map((r, i) => ({ r, i, score: matchScore(r.post ?? r.POST ?? r.request ?? {}, body) })).filter(x => x.score >= 0).sort((a,b) => b.score-a.score || a.i-b.i);
      if (!matches.length) return json({ found: false, result: null }, 404);
      const record = matches[0].r;
      return json({ found: true, result: record.returns ?? record.response ?? record.return ?? null, name: record.name ?? null });
    }
    return json({ error: "not_found" }, 404);
  }
  async authorized(request) {
    const saved = await this.ctx.storage.get("adminPassword");
    return !!saved && request.headers.get("x-admin-password") === saved;
  }
  getRecords() {
    return [...this.sql.exec("SELECT data FROM rules ORDER BY position ASC")].map(row => { try { return JSON.parse(row.data); } catch { return null; } }).filter(Boolean);
  }
}
function matchScore(rule, input) {
  if (!rule || typeof rule !== "object" || Array.isArray(rule)) return -1;
  let score = 0;
  for (const [key, value] of Object.entries(rule)) {
    if (!(key in (input || {}))) return -1;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const nested = matchScore(value, input[key]);
      if (nested < 0) return -1;
      score += nested;
    } else {
      if (JSON.stringify(input[key]) !== JSON.stringify(value)) return -1;
      score++;
    }
  }
  return score;
}
