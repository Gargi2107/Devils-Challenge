import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const deriveKey = promisify(scrypt);
const sessionLifetime = 8 * 60 * 60 * 1000;
const sessionCookie = "devils_session";
const digest = token => createHash("sha256").update(token).digest("hex");

async function credentials(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 4096) throw new Error("Request too large.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export function createAuthHandler() {
  const accounts = new Map();
  const sessions = new Map();
  const attempts = new Map();
  const missingAccountSalt = randomBytes(16);

  return async function handleAuth(request, response, path) {
    const send = (status, result) => {
      response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      response.end(JSON.stringify(result));
    };
    if (request.method !== "POST") return send(405, { error: "Method not allowed." });
    const origin = request.headers.origin;
    if (request.headers["sec-fetch-site"] === "cross-site" ||
        (origin && !["http://", "https://"].some(scheme => origin === scheme + request.headers.host))) {
      return send(403, { error: "Request origin is not allowed." });
    }

    const token = request.headers.cookie?.match(/(?:^|;\s*)devils_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    const sessionKey = token && digest(token);
    const session = sessions.get(sessionKey);
    const currentUser = session?.expires > Date.now() ? session.username : null;
    if (path === "/api/auth/session") return send(200, { username: currentUser });

    function setCookie(value, maxAge) {
      const secure = origin?.startsWith("https://") ? "; Secure" : "";
      response.setHeader("Set-Cookie", `${sessionCookie}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`);
    }

    if (path === "/api/auth/logout") {
      sessions.delete(sessionKey);
      setCookie("", 0);
      return send(200, { username: null });
    }

    const register = path === "/api/auth/register";
    if (!register && path !== "/api/auth/login") return send(404, { error: "Not found." });
    if (request.headers["content-type"]?.split(";")[0] !== "application/json") {
      return send(415, { error: "Expected JSON credentials." });
    }
    const now = Date.now();
    for (const [ip, entry] of attempts) if (entry.expires <= now) attempts.delete(ip);
    const ip = request.socket.remoteAddress;
    const entry = attempts.get(ip) ?? { count: 0, expires: now + 10 * 60 * 1000 };
    if (entry.count >= 20) return send(429, { error: "Too many attempts. Try again later." });
    entry.count++;
    attempts.set(ip, entry);

    let input;
    try { input = await credentials(request); }
    catch { return send(400, { error: "Invalid credentials request." }); }
    const username = typeof input?.username === "string" ? input.username.trim() : "";
    const password = input?.password;
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username) || typeof password !== "string" || password.length < 8 || password.length > 128) {
      return send(400, { error: "Use 3–24 letters, numbers, or underscores for your username and 8–128 characters for your password." });
    }

    const key = username.toLowerCase();
    let account = accounts.get(key);
    if (register) {
      const salt = randomBytes(16);
      const passwordHash = await deriveKey(password, salt, 64);
      if (accounts.has(key)) return send(409, { error: "That username is already taken." });
      account = { username, salt, passwordHash };
      accounts.set(key, account);
    } else {
      const candidate = await deriveKey(password, account?.salt ?? missingAccountSalt, 64);
      if (!account || !timingSafeEqual(candidate, account.passwordHash)) {
        return send(401, { error: "Incorrect username or password." });
      }
    }

    sessions.delete(sessionKey);
    for (const [id, saved] of sessions) if (saved.expires <= now) sessions.delete(id);
    const newToken = randomBytes(32).toString("hex");
    sessions.set(digest(newToken), { username: account.username, expires: Date.now() + sessionLifetime });
    setCookie(newToken, sessionLifetime / 1000);
    return send(200, { username: account.username });
  };
}
