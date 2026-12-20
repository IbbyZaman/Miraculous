// MiraculousHub account and comments API (beta). Runs on Cloudflare Pages Functions
// with a D1 database bound as ACCOUNTS. Replaces Firebase Auth and Firestore on beta.
// Sessions are opaque bearer tokens (mhs_...). Only SHA-256 hashes are stored.

const OWNER_UID = "1ft8LYVgdUfzpexPhNgVptFWB7c2";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 100000;
const DATA_KINDS = new Set(["playback", "watched", "favourites", "profile"]);

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
const fail = (status, code, error) => json({ error, code }, status);

const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
const sha256Hex = async text => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
const randomToken = (bytes = 32) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes))))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function pbkdf2(password, saltHex) {
  const salt = Uint8Array.from(saltHex.match(/../g).map(h => parseInt(h, 16)));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" }, key, 256);
  return hex(bits);
}

async function readJson(request) {
  try { return await request.json(); } catch { return {}; }
}

async function currentUser(request, db) {
  const match = /^Bearer\s+(mhs_[A-Za-z0-9_-]{20,})$/.exec(request.headers.get("Authorization") || "");
  if (!match) return null;
  const row = await db.prepare(
    "SELECT users.uid, users.email, users.nickname, users.is_owner FROM sessions JOIN users ON users.uid = sessions.uid WHERE sessions.token_hash = ? AND sessions.expires_at > ?"
  ).bind(await sha256Hex(match[1]), Date.now()).first();
  if (!row) return null;
  return { uid: row.uid, email: row.email, nickname: row.nickname || null, isOwner: row.is_owner === 1 };
}

function publicUser(user) {
  return {
    uid: user.uid,
    email: user.email,
    emailVerified: user.isOwner === true,
    isAnonymous: false,
    nickname: user.nickname || null
  };
}

async function issueSession(db, uid) {
  const token = "mhs_" + randomToken(32);
  await db.prepare("INSERT INTO sessions (token_hash, uid, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256Hex(token), uid, Date.now() + SESSION_MS).run();
  return token;
}

async function ensureSchema(db) {
  // Tables are created by the setup step; this only guards against a fresh database.
  await db.prepare("CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, uid TEXT NOT NULL, expires_at INTEGER NOT NULL)").run();
}

async function handleAuth(path, request, env, db) {
  if (path === "auth/me" && request.method === "GET") {
    const user = await currentUser(request, db);
    return json({ user: user ? publicUser(user) : null });
  }

  if (path === "auth/signup" && request.method === "POST") {
    const body = await readJson(request);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return fail(400, "auth/invalid-email", "Enter a valid email address.");
    if (password.length < 8 || password.length > 200) return fail(400, "auth/weak-password", "Password must be at least 8 characters.");

    const ownerEmail = (await db.prepare("SELECT value FROM config WHERE key = 'owner_email'").first())?.value || "";
    const isOwnerEmail = email === ownerEmail.toLowerCase();
    let uid = crypto.randomUUID();
    let isOwner = 0;
    if (isOwnerEmail) {
      const existingOwner = await db.prepare("SELECT uid FROM users WHERE is_owner = 1").first();
      if (existingOwner) return fail(409, "auth/email-already-in-use", "An account with this email already exists. Sign in instead.");
      const salt = await db.prepare("SELECT value FROM config WHERE key = 'owner_code_salt'").first();
      const storedHash = await db.prepare("SELECT value FROM config WHERE key = 'owner_code_hash'").first();
      const code = String(body.ownerCode || "").trim();
      const givenHash = salt && code ? await sha256Hex(salt.value + ":" + code) : "";
      if (!storedHash || givenHash !== storedHash.value) return fail(403, "auth/owner-code", "The owner setup code is wrong.");
      uid = OWNER_UID;
      isOwner = 1;
    }

    const saltHex = hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
    const pwHash = await pbkdf2(password, saltHex);
    try {
      await db.prepare("INSERT INTO users (uid, email, pw_hash, salt, nickname, is_owner, created_at) VALUES (?, ?, ?, ?, NULL, ?, ?)")
        .bind(uid, email, pwHash, saltHex, isOwner, Date.now()).run();
    } catch {
      return fail(409, "auth/email-already-in-use", "An account with this email already exists. Sign in instead.");
    }
    const token = await issueSession(db, uid);
    return json({ token, user: publicUser({ uid, email, nickname: null, isOwner: isOwner === 1 }) });
  }

  if (path === "auth/login" && request.method === "POST") {
    const body = await readJson(request);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const row = await db.prepare("SELECT uid, email, pw_hash, salt, nickname, is_owner FROM users WHERE email = ?").bind(email).first();
    if (!row) return fail(401, "auth/invalid-credential", "Email or password is incorrect.");
    if ((await pbkdf2(password, row.salt)) !== row.pw_hash) return fail(401, "auth/invalid-credential", "Email or password is incorrect.");
    const token = await issueSession(db, row.uid);
    return json({ token, user: publicUser({ uid: row.uid, email: row.email, nickname: row.nickname, isOwner: row.is_owner === 1 }) });
  }

  if (path === "auth/logout" && request.method === "POST") {
    const match = /^Bearer\s+(mhs_\S+)$/.exec(request.headers.get("Authorization") || "");
    if (match) await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256Hex(match[1])).run();
    return json({ ok: true });
  }

  if (path === "auth/nickname" && request.method === "PUT") {
    const user = await currentUser(request, db);
    if (!user) return fail(401, "auth/required", "Sign in required");
    const body = await readJson(request);
    const nickname = String(body.nickname || "").trim().replace(/\s+/g, " ");
    if (nickname.length < 2 || nickname.length > 24) return fail(400, "nickname-length", "Nickname must be 2–24 characters");
    if (nickname.includes("@")) return fail(400, "nickname-email", "Please use a nickname, not an email address");
    if (!/^[\p{L}\p{N} _.'-]+$/u.test(nickname)) return fail(400, "nickname-chars", "Nickname contains unsupported characters");
    await db.prepare("UPDATE users SET nickname = ? WHERE uid = ?").bind(nickname, user.uid).run();
    return json({ nickname });
  }

  return null;
}

async function handleData(parts, request, db) {
  const user = await currentUser(request, db);
  if (!user) return fail(401, "auth/required", "Sign in required");
  const [kind, key] = parts;
  if (!DATA_KINDS.has(kind)) return fail(404, "not-found", "Not found");

  if (!key && request.method === "GET") {
    const rows = await db.prepare("SELECT key, data, updated_at FROM user_data WHERE uid = ? AND kind = ? ORDER BY updated_at DESC LIMIT 500")
      .bind(user.uid, kind).all();
    return json({ items: rows.results.map(row => ({ id: row.key, ...JSON.parse(row.data), updatedAt: row.updated_at })) });
  }

  if (key && request.method === "GET") {
    const row = await db.prepare("SELECT data, updated_at FROM user_data WHERE uid = ? AND kind = ? AND key = ?").bind(user.uid, kind, key).first();
    return json({ item: row ? { id: key, ...JSON.parse(row.data), updatedAt: row.updated_at } : null });
  }

  if (key && (request.method === "PUT" || request.method === "POST")) {
    const body = await readJson(request);
    const clean = {};
    for (const [field, value] of Object.entries(body || {})) {
      if (field === "id" || field === "updatedAt") continue;
      clean[field] = value;
    }
    const existing = await db.prepare("SELECT data FROM user_data WHERE uid = ? AND kind = ? AND key = ?").bind(user.uid, kind, key).first();
    const merged = { ...(existing ? JSON.parse(existing.data) : {}), ...clean };
    const text = JSON.stringify(merged);
    if (text.length > 20000) return fail(413, "too-large", "Data is too large");
    await db.prepare("INSERT INTO user_data (uid, kind, key, data, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (uid, kind, key) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at")
      .bind(user.uid, kind, key, text, Date.now()).run();
    return json({ ok: true });
  }

  if (key && request.method === "DELETE") {
    await db.prepare("DELETE FROM user_data WHERE uid = ? AND kind = ? AND key = ?").bind(user.uid, kind, key).run();
    return json({ ok: true });
  }

  return fail(405, "method", "Method not allowed");
}

// Each comment carries its author's chosen character (stored in their public profile).
const COMMENT_SELECT = "SELECT comments.*, json_extract(ud.data, '$.character') AS author_character FROM comments LEFT JOIN user_data ud ON ud.uid = comments.author_uid AND ud.kind = 'profile' AND ud.key = 'public'";

function commentView(row) {
  return {
    id: row.id,
    episodeKey: row.episode_key,
    parentId: row.parent_id || null,
    replyToUid: row.reply_to_uid || null,
    text: row.text,
    authorUid: row.author_uid,
    authorNickname: row.author_nickname,
    spoiler: row.spoiler === 1,
    authorCharacter: row.author_character || null,
    createdAt: Number(row.created_at)
  };
}

async function handleComments(parts, request, db) {
  const [id, action] = parts;

  if (!id && request.method === "GET") {
    const url = new URL(request.url);
    const episode = String(url.searchParams.get("episode") || "").slice(0, 120);
    if (!episode) return fail(400, "episode", "Missing episode");
    const rows = await db.prepare(COMMENT_SELECT + " WHERE comments.episode_key = ? ORDER BY comments.created_at ASC LIMIT 500").bind(episode).all();
    return json({ items: rows.results.map(commentView) });
  }

  if (!id && request.method === "POST") {
    const user = await currentUser(request, db);
    if (!user) return fail(401, "auth/required", "Sign in required");
    const body = await readJson(request);
    const episodeKey = String(body.episodeKey || "").slice(0, 120);
    const text = String(body.text || "").trim().slice(0, 500);
    if (!episodeKey) return fail(400, "episode", "Missing episode");
    if (!text) return fail(400, "empty", "Comment cannot be empty");
    if (!user.nickname) return fail(400, "nickname-required", "Set a nickname before commenting");

    let parentId = null;
    let replyToUid = null;
    if (body.parentId) {
      const parent = await db.prepare("SELECT id, author_uid FROM comments WHERE id = ?").bind(String(body.parentId)).first();
      if (!parent) return fail(404, "parent", "That comment no longer exists");
      parentId = parent.id;
      replyToUid = parent.author_uid;
    }
    const row = {
      id: crypto.randomUUID(), episode_key: episodeKey, parent_id: parentId, reply_to_uid: replyToUid,
      text, author_uid: user.uid, author_nickname: user.nickname, created_at: Date.now(), spoiler: 0
    };
    await db.prepare("INSERT INTO comments (id, episode_key, parent_id, reply_to_uid, text, author_uid, author_nickname, created_at, spoiler) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(row.id, row.episode_key, row.parent_id, row.reply_to_uid, row.text, row.author_uid, row.author_nickname, row.created_at, row.spoiler).run();
    return json({ item: commentView(row) });
  }

  if (id && !action && request.method === "DELETE") {
    const user = await currentUser(request, db);
    if (!user) return fail(401, "auth/required", "Sign in required");
    const row = await db.prepare("SELECT author_uid FROM comments WHERE id = ?").bind(id).first();
    if (!row) return json({ ok: true });
    if (!user.isOwner && row.author_uid !== user.uid) return fail(403, "forbidden", "You can only delete your own comments");
    await db.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  if (id && action === "spoiler" && request.method === "POST") {
    const user = await currentUser(request, db);
    if (!user || !user.isOwner) return fail(403, "forbidden", "Only the owner can mark spoilers");
    const body = await readJson(request);
    await db.prepare("UPDATE comments SET spoiler = ? WHERE id = ?").bind(body.spoiler ? 1 : 0, id).run();
    return json({ ok: true });
  }

  return fail(405, "method", "Method not allowed");
}

async function handleReplies(request, db) {
  const user = await currentUser(request, db);
  if (!user) return json({ items: [] });
  const rows = await db.prepare(COMMENT_SELECT + " WHERE comments.reply_to_uid = ? AND comments.author_uid != ? ORDER BY comments.created_at DESC LIMIT 50")
    .bind(user.uid, user.uid).all();
  return json({ items: rows.results.map(commentView) });
}

async function handleReports(parts, request, db) {
  const user = await currentUser(request, db);
  if (!user) return fail(401, "auth/required", "Sign in required");
  if (!parts[0] && request.method === "POST") {
    const body = await readJson(request);
    const clean = {
      episodeKey: String(body.episodeKey || "").slice(0, 80),
      episodeTitle: String(body.episodeTitle || "").slice(0, 120),
      targetType: String(body.targetType || "episode").slice(0, 20),
      targetId: String(body.targetId || "").slice(0, 160),
      reason: String(body.reason || "Other").slice(0, 80),
      details: String(body.details || "").trim().slice(0, 500)
    };
    if (!clean.episodeKey || !clean.targetType || !clean.reason) return fail(400, "invalid", "Invalid report");
    const reportId = crypto.randomUUID();
    const data = { ...clean, reporterNickname: user.nickname || "Miraculous Fan", status: "new" };
    await db.prepare("INSERT INTO reports (id, data, reporter_uid, status, created_at) VALUES (?, ?, ?, 'new', ?)")
      .bind(reportId, JSON.stringify(data), user.uid, Date.now()).run();
    return json({ id: reportId });
  }
  if (!parts[0] && request.method === "GET") {
    if (!user.isOwner) return fail(403, "forbidden", "Only the owner can read reports");
    const rows = await db.prepare("SELECT * FROM reports ORDER BY created_at DESC LIMIT 200").all();
    return json({ items: rows.results.map(row => ({ id: row.id, ...JSON.parse(row.data), reporterUid: row.reporter_uid, status: row.status, createdAt: Number(row.created_at) })) });
  }
  return fail(405, "method", "Method not allowed");
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const db = env.ACCOUNTS;
  if (!db) return fail(500, "config", "Accounts database is not connected");
  const segments = Array.isArray(params.path) ? params.path : [params.path].filter(Boolean);
  const path = segments.join("/");
  try {
    await ensureSchema(db);
    if (request.method === "OPTIONS") return new Response(null, { status: 204 });
    if (path.startsWith("auth/")) {
      const result = await handleAuth(path, request, env, db);
      if (result) return result;
    }
    if (path === "replies") return handleReplies(request, db);
    if (path === "comments" || path.startsWith("comments/")) return handleComments(segments.slice(1), request, db);
    if (path === "reports" || path.startsWith("reports/")) return handleReports(segments.slice(1), request, db);
    if (path.startsWith("data/")) return handleData(segments.slice(1), request, db);
    return fail(404, "not-found", "Not found");
  } catch (error) {
    console.error("api error", path, error?.message || error);
    return fail(500, "server", "Something went wrong. Try again.");
  }
}
