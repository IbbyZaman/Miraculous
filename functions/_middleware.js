// Beta site password gate. Runs on Cloudflare Pages for beta.miraculoushub.co.uk.
// The password lives in the BETA_PASSWORD secret, never in the site files.
// After a correct password, a cookie keeps the visitor signed in for 30 days.

const COOKIE = "mh_beta";
const LOGIN = "/beta-login";

async function hmacHex(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return Array.from(new Uint8Array(sig), b => b.toString(16).padStart(2, "0")).join("");
}

function safeNext(value) {
  const s = String(value || "/");
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : "/";
}

function loginPage(next, failed) {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Beta · MiraculousHub</title>
<style>
 :root{color-scheme:dark}
 body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b12;color:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:16px;box-sizing:border-box}
 .card{width:100%;max-width:360px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:26px}
 h1{margin:0 0 6px;font-size:22px}
 p{margin:0 0 18px;opacity:.7;font-size:14px;line-height:1.5}
 label{display:block;font-size:13px;font-weight:700;margin-bottom:6px;opacity:.85}
 input{width:100%;box-sizing:border-box;background:#15151f;color:inherit;border:1px solid #444;border-radius:12px;padding:12px 14px;font:inherit}
 button{margin-top:16px;width:100%;padding:13px;border:0;border-radius:999px;font-weight:800;font-size:15px;cursor:pointer;background:linear-gradient(120deg,#1fb3a6,#0d6f6a 55%,#b9832a);color:#fff}
 .err{color:#ff8a8a;font-size:14px;margin:0 0 14px}
</style></head>
<body><main class="card">
 <h1>MiraculousHub beta</h1>
 <p>Enter the beta password to continue. You only need to do this once on this device.</p>
 ${failed ? '<p class="err" role="alert">That password is not right. Try again.</p>' : ""}
 <form method="post" action="${LOGIN}?next=${encodeURIComponent(next)}" autocomplete="off">
  <label for="pw">Password</label>
  <input id="pw" name="password" type="password" required autofocus autocomplete="current-password">
  <button type="submit">Continue</button>
 </form>
</main></body></html>`;
  return new Response(html, {
    status: failed ? 401 : 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" }
  });
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const secret = env.BETA_PASSWORD;
  if (!secret) return new Response("Beta is locked, but the password is not set yet.", { status: 503, headers: { "Cache-Control": "no-store" } });

  const expected = await hmacHex(secret, "mh-beta-v1");
  const cookies = (request.headers.get("Cookie") || "").split(";").map(c => c.trim());
  if (cookies.includes(`${COOKIE}=${expected}`)) return next();

  if (url.pathname === LOGIN) {
    if (request.method === "POST") {
      const form = await request.formData();
      const given = String(form.get("password") || "");
      const ok = (await hmacHex(secret, given)) === (await hmacHex(secret, secret));
      if (!ok) return loginPage(safeNext(url.searchParams.get("next")), true);
      return new Response(null, {
        status: 303,
        headers: {
          Location: safeNext(url.searchParams.get("next")),
          "Set-Cookie": `${COOKIE}=${expected}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`,
          "Cache-Control": "no-store"
        }
      });
    }
    return loginPage(safeNext(url.searchParams.get("next")), false);
  }

  if (request.headers.get("Accept")?.includes("text/html") || request.method === "GET" && url.pathname === "/") {
    const target = new URL(LOGIN, url.origin);
    target.searchParams.set("next", url.pathname + url.search);
    return Response.redirect(target.toString(), 302);
  }
  return new Response("Sign in to the beta first.", { status: 401, headers: { "Cache-Control": "no-store" } });
}
