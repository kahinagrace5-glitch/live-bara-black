const COOKIE_NAME = "lbb_session";
const SESSION_DAYS = 7;
const PBKDF2_ITERATIONS = 210000;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers }
  });
}

function cookieValue(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  const item = cookie.split(";").map(v => v.trim()).find(v => v.startsWith(name + "="));
  return item ? item.slice(name.length + 1) : null;
}

function bytesToHex(bytes) {
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
function randomHex(size = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  return [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function hashToken(token) {
  return bytesToHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
}
async function hashPassword(password, saltHex) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: hexToBytes(saltHex), iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key, 256
  );
  return bytesToHex(bits);
}
async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}
function cookieHeader(value, maxAge) {
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
async function createSession(db, userId) {
  const token = randomHex(32);
  const tokenHash = await hashToken(token);
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  await db.prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), userId, tokenHash, expires, new Date().toISOString()).run();
  return token;
}
async function currentUser(request, db) {
  const token = cookieValue(request, COOKIE_NAME);
  if (!token) return null;
  const tokenHash = await hashToken(token);
  const row = await db.prepare(
    "SELECT users.id, users.email, users.created_at FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ? AND sessions.expires_at > ?"
  ).bind(tokenHash, new Date().toISOString()).first();
  return row || null;
}

async function handleApi(request, env) {
  if (!env.DB) return json({ success: false, error: "D1 binding DB is missing." }, 503);
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === "/api/health" && method === "GET") {
    try {
      await env.DB.prepare("SELECT 1 AS ok").first();
      return json({ success: true, project: "LIVE BARA BLACK", database: true, stage: "foundation" });
    } catch {
      return json({ success: false, project: "LIVE BARA BLACK", database: false, error: "D1 schema may not be applied yet." }, 503);
    }
  }

  if (path === "/api/auth/register" && method === "POST") {
    const body = await readJson(request);
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ success: false, error: "Adresse e-mail invalide." }, 400);
    if (password.length < 10 || password.length > 200) return json({ success: false, error: "Le mot de passe doit contenir entre 10 et 200 caractères." }, 400);
    const exists = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
    if (exists) return json({ success: false, error: "Cette adresse e-mail possède déjà un compte." }, 409);
    const id = crypto.randomUUID();
    const salt = randomHex(16);
    const passwordHash = await hashPassword(password, salt);
    const now = new Date().toISOString();
    await env.DB.prepare("INSERT INTO users (id, email, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(id, email, passwordHash, salt, now).run();
    const token = await createSession(env.DB, id);
    return json({ success: true, user: { id, email }, message: "Compte créé." }, 201, { "set-cookie": cookieHeader(token, SESSION_DAYS * 86400) });
  }

  if (path === "/api/auth/login" && method === "POST") {
    const body = await readJson(request);
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    const user = await env.DB.prepare("SELECT id, email, password_hash, password_salt FROM users WHERE email = ?").bind(email).first();
    if (!user) return json({ success: false, error: "Identifiants incorrects." }, 401);
    const candidate = await hashPassword(password, user.password_salt);
    if (candidate !== user.password_hash) return json({ success: false, error: "Identifiants incorrects." }, 401);
    const token = await createSession(env.DB, user.id);
    return json({ success: true, user: { id: user.id, email: user.email } }, 200, { "set-cookie": cookieHeader(token, SESSION_DAYS * 86400) });
  }

  if (path === "/api/auth/me" && method === "GET") {
    const user = await currentUser(request, env.DB);
    return user ? json({ success: true, user }) : json({ success: false, user: null }, 401);
  }

  if (path === "/api/auth/logout" && method === "POST") {
    const token = cookieValue(request, COOKIE_NAME);
    if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await hashToken(token)).run();
    return json({ success: true }, 200, { "set-cookie": cookieHeader("", 0) });
  }

  return json({ success: false, error: "Route API introuvable." }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return handleApi(request, env);
    if (!env.ASSETS) return new Response("Static assets binding ASSETS is missing.", { status: 503 });
    return env.ASSETS.fetch(request);
  }
};
