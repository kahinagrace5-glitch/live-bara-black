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
async function consumeAuthAttempt(db, request, action, email, maxAttempts, windowMs) {
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS auth_rate_limits (
      key_hash TEXT PRIMARY KEY,
      window_started_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `).run();
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const keyHash = await hashToken(action + "\\0" + email + "\\0" + ip);
  const now = Date.now();
  const row = await db.prepare(`
    INSERT INTO auth_rate_limits (key_hash, window_started_at, attempts, updated_at)
    VALUES (?, ?, 1, ?)
    ON CONFLICT(key_hash) DO UPDATE SET
      attempts = CASE WHEN auth_rate_limits.window_started_at <= ? THEN 1 ELSE auth_rate_limits.attempts + 1 END,
      window_started_at = CASE WHEN auth_rate_limits.window_started_at <= ? THEN excluded.window_started_at ELSE auth_rate_limits.window_started_at END,
      updated_at = excluded.updated_at
    RETURNING attempts, window_started_at
  `).bind(keyHash, now, now, now - windowMs, now - windowMs).first();
  if (!row || row.attempts > maxAttempts) {
    const retryAfter = Math.max(1, Math.ceil((Number(row?.window_started_at || now) + windowMs - now) / 1000));
    return { allowed: false, retryAfter };
  }
  return { allowed: true };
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


const CHAPCAM_API = "https://chapcam.com/api/v1";

function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}

async function chapcamRequest(env, path, options = {}) {
  if (!env.CHAPCAM_API_KEY) {
    return { response: null, data: null, missingKey: true };
  }
  const response = await fetch(CHAPCAM_API + path, {
    ...options,
    headers: {
      "Authorization": `Bearer ${env.CHAPCAM_API_KEY}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(25000)
  });
  let data = null;
  try { data = await response.json(); } catch {}
  return { response, data, missingKey: false };
}

async function ensureChapcamTable(db) {
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS chapcam_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      provider_session_id TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      ended_at TEXT
    )
  `).run();
}

function chapcamError(status, data) {
  if (status === 401) return "La clé ChapCam est invalide ou révoquée.";
  if (status === 402) return "Crédits ChapCam insuffisants : il faut au moins 10 crédits pour démarrer.";
  if (status === 429) return "La limite de sessions ChapCam actives est atteinte.";
  if (status === 503) return "Le moteur Chapex est momentanément indisponible. Aucun crédit ne devrait être consommé.";
  return data?.error?.message || data?.message || "Le service ChapCam n'a pas pu traiter la demande.";
}

async function handleChapcam(request, env, path, method) {
  if (!sameOrigin(request)) return json({ success: false, error: "Origine non autorisée." }, 403);
  const user = await currentUser(request, env.DB);
  if (!user) return json({ success: false, error: "Connecte-toi pour utiliser la transformation en direct." }, 401);
  if (!env.CHAPCAM_API_KEY) {
    return json({ success: false, error: "La clé CHAPCAM_API_KEY n'est pas encore configurée dans les secrets Cloudflare." }, 503);
  }

  if (path === "/api/chapcam/verify" && method === "GET") {
    const result = await chapcamRequest(env, "/auth/verify");
    if (!result.response?.ok) {
      return json({ success: false, error: chapcamError(result.response?.status || 500, result.data) }, result.response?.status || 502);
    }
    return json({
      success: true,
      valid: Boolean(result.data?.valid),
      credits: result.data?.credits?.balance ?? null
    });
  }

  if (path === "/api/chapcam/session" && method === "POST") {
    await ensureChapcamTable(env.DB);
    const active = await env.DB.prepare(
      "SELECT id FROM chapcam_sessions WHERE user_id = ? AND status = 'active' LIMIT 1"
    ).bind(user.id).first();
    if (active) return json({ success: false, error: "Tu as déjà une session active. Termine-la avant d'en ouvrir une autre." }, 409);

    const body = await readJson(request);
    if (!body || typeof body !== "object") return json({ success: false, error: "Corps JSON invalide." }, 400);
    const prompt = String(body.prompt || "Remplacer la personne filmée par l'identité de référence, en conservant ses mouvements et le décor.").trim();
    if (prompt.length < 1 || prompt.length > 1500) return json({ success: false, error: "La description doit contenir entre 1 et 1500 caractères." }, 400);

    let referenceImage = body.reference_image;
    if (referenceImage !== undefined && referenceImage !== null && referenceImage !== "") {
      if (typeof referenceImage !== "string") return json({ success: false, error: "Image de référence invalide." }, 400);
      const clean = referenceImage.replace(/^data:image\/(png|jpeg|jpg);base64,/i, "");
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(clean) || Math.floor(clean.length * 3 / 4) > 2 * 1024 * 1024) {
        return json({ success: false, error: "L'image doit être un PNG ou JPEG de 2 Mo maximum." }, 400);
      }
      referenceImage = referenceImage.startsWith("data:image/") ? referenceImage : clean;
    }

    const payload = { mode: "live_transform", prompt };
    if (referenceImage) payload.reference_image = referenceImage;

    let result;
    try {
      result = await chapcamRequest(env, "/sessions", { method: "POST", body: JSON.stringify(payload) });
    } catch {
      return json({ success: false, error: "Impossible de joindre ChapCam. Réessaie dans un instant." }, 502);
    }
    if (!result.response?.ok) {
      return json({ success: false, error: chapcamError(result.response?.status || 500, result.data), provider_status: result.response?.status || null }, result.response?.status || 502);
    }

    const session = result.data?.session;
    if (!session?.id || !session?.connect_url || !session?.token) {
      return json({ success: false, error: "ChapCam a répondu sans fournir les informations de connexion attendues." }, 502);
    }

    try {
      await env.DB.prepare(
        "INSERT INTO chapcam_sessions (id, user_id, provider_session_id, status, created_at) VALUES (?, ?, ?, 'active', ?)"
      ).bind(crypto.randomUUID(), user.id, session.id, new Date().toISOString()).run();
    } catch {
      try { await chapcamRequest(env, `/sessions/${encodeURIComponent(session.id)}/end`, { method: "POST" }); } catch {}
      return json({ success: false, error: "La session a été ouverte mais son suivi sécurisé a échoué. Elle a été arrêtée automatiquement." }, 503);
    }

    return json({
      success: true,
      session: {
        id: session.id,
        mode: session.mode || "live_transform",
        status: session.status || "active",
        connect_url: session.connect_url,
        token: session.token,
        max_duration_seconds: session.max_duration_seconds || 0
      }
    }, 201);
  }

  const endMatch = path.match(/^\/api\/chapcam\/session\/([A-Za-z0-9_-]+)\/end$/);
  if (endMatch && method === "POST") {
    await ensureChapcamTable(env.DB);
    const providerId = endMatch[1];
    const owned = await env.DB.prepare(
      "SELECT id, status FROM chapcam_sessions WHERE provider_session_id = ? AND user_id = ?"
    ).bind(providerId, user.id).first();
    if (!owned) return json({ success: false, error: "Session introuvable ou non autorisée." }, 404);
    if (owned.status === "ended") return json({ success: true, already_ended: true });

    let result;
    try {
      result = await chapcamRequest(env, `/sessions/${encodeURIComponent(providerId)}/end`, { method: "POST" });
    } catch {
      return json({ success: false, error: "Impossible de contacter ChapCam pour arrêter la session. Réessaie." }, 502);
    }
    if (!result.response?.ok) {
      return json({ success: false, error: chapcamError(result.response?.status || 500, result.data) }, result.response?.status || 502);
    }
    await env.DB.prepare(
      "UPDATE chapcam_sessions SET status = 'ended', ended_at = ? WHERE provider_session_id = ? AND user_id = ?"
    ).bind(new Date().toISOString(), providerId, user.id).run();
    return json({ success: true, usage: result.data?.usage || result.data?.session || null });
  }

  return json({ success: false, error: "Route ChapCam introuvable." }, 404);
}


function googleStateCookie(value, maxAge = 600) {
  return `lbb_google_state=${value}; Path=/api/auth/google; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
async function handleGoogleAuth(request, env, url) {
  const redirectUri = url.origin + "/api/auth/google/callback";
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return json({ success: false, error: "La connexion Google n’est pas encore configurée. Les identifiants OAuth doivent être ajoutés aux secrets Cloudflare." }, 503);
  }
  if (url.pathname === "/api/auth/google/start" && request.method === "GET") {
    const state = randomHex(32);
    const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    target.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
    target.searchParams.set("redirect_uri", redirectUri);
    target.searchParams.set("response_type", "code");
    target.searchParams.set("scope", "openid email profile");
    target.searchParams.set("state", state);
    target.searchParams.set("prompt", "select_account");
    return new Response(null, { status: 302, headers: { location: target.toString(), "set-cookie": googleStateCookie(state) } });
  }
  if (url.pathname === "/api/auth/google/callback" && request.method === "GET") {
    const state = url.searchParams.get("state") || "";
    const savedState = cookieValue(request, "lbb_google_state");
    const clearState = googleStateCookie("", 0);
    if (!state || !savedState || state !== savedState) {
      return new Response(null, { status: 302, headers: { location: "/?auth=google_error", "set-cookie": clearState } });
    }
    const code = url.searchParams.get("code");
    if (!code) return new Response(null, { status: 302, headers: { location: "/?auth=google_error", "set-cookie": clearState } });
    try {
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: "authorization_code"
        })
      });
      if (!tokenResponse.ok) throw new Error("Échange OAuth refusé");
      const tokens = await tokenResponse.json();
      if (!tokens.id_token) throw new Error("Jeton Google absent");
      const verifyResponse = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(tokens.id_token));
      if (!verifyResponse.ok) throw new Error("Jeton Google invalide");
      const identity = await verifyResponse.json();
      if (identity.aud !== env.GOOGLE_CLIENT_ID || !["accounts.google.com", "https://accounts.google.com"].includes(identity.iss) || identity.email_verified !== "true" || !identity.email) {
        throw new Error("Identité Google non vérifiée");
      }
      const email = String(identity.email).trim().toLowerCase();
      let user = await env.DB.prepare("SELECT id, email FROM users WHERE email = ?").bind(email).first();
      if (!user) {
        const id = crypto.randomUUID();
        const salt = randomHex(16);
        const randomPasswordHash = await hashPassword(randomHex(48), salt);
        await env.DB.prepare("INSERT INTO users (id, email, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?)")
          .bind(id, email, randomPasswordHash, salt, new Date().toISOString()).run();
        user = { id, email };
      }
      const session = await createSession(env.DB, user.id);
      const responseHeaders = new Headers({ location: "/" });
      responseHeaders.append("set-cookie", cookieHeader(session, SESSION_DAYS * 86400));
      responseHeaders.append("set-cookie", clearState);
      return new Response(null, { status: 302, headers: responseHeaders });
    } catch (error) {
      return new Response(null, { status: 302, headers: { location: "/?auth=google_error", "set-cookie": clearState } });
    }
  }
  return json({ success: false, error: "Route Google introuvable." }, 404);
}

async function handleApi(request, env) {
  if (!env.DB) return json({ success: false, error: "D1 binding DB is missing." }, 503);
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  // Block cross-origin browser submissions to account-changing endpoints.
  if (method === "POST" && path.startsWith("/api/auth/") && !sameOrigin(request)) {
    return json({ success: false, error: "Origine non autorisée." }, 403);
  }

  if (path.startsWith("/api/chapcam/")) return json({ success: false, disabled: true, error: "Le moteur externe est désactivé pendant la construction et les tests gratuits. Aucune session payante ne sera lancée." }, 410);

  if (path.startsWith("/api/auth/google/")) return handleGoogleAuth(request, env, url);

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
    const registrationLimit = await consumeAuthAttempt(env.DB, request, "register", email, 5, 60 * 60 * 1000);
    if (!registrationLimit.allowed) return json({ success: false, error: "Trop de tentatives de création de compte. Réessaie plus tard." }, 429, { "retry-after": String(registrationLimit.retryAfter) });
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
    const loginLimit = await consumeAuthAttempt(env.DB, request, "login", email, 8, 15 * 60 * 1000);
    if (!loginLimit.allowed) return json({ success: false, error: "Trop de tentatives de connexion. Réessaie plus tard." }, 429, { "retry-after": String(loginLimit.retryAfter) });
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

  if (path === "/api/auth/delete" && method === "POST") {
    const user = await currentUser(request, env.DB);
    if (!user) return json({ success: false, error: "Connecte-toi avant de supprimer ton compte." }, 401);
    const body = await readJson(request);
    const password = String(body?.password || "");
    if (password.length < 10 || password.length > 200) return json({ success: false, error: "Mot de passe de confirmation invalide." }, 400);
    const credentials = await env.DB.prepare("SELECT password_hash, password_salt FROM users WHERE id = ?").bind(user.id).first();
    if (!credentials) return json({ success: false, error: "Compte introuvable." }, 404);
    const candidate = await hashPassword(password, credentials.password_salt);
    if (candidate !== credentials.password_hash) return json({ success: false, error: "Mot de passe incorrect. Le compte n'a pas été supprimé." }, 401);
    await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id).run();
    await env.DB.prepare("DELETE FROM chapcam_sessions WHERE user_id = ?").bind(user.id).run();
    await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id).run();
    return json({ success: true, message: "Compte et données de session supprimés." }, 200, { "set-cookie": cookieHeader("", 0) });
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
