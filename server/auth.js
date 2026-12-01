import { createHmac, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const TOKEN_TTL_SECONDS = 8 * 60 * 60;
const HASH_FORMAT = /^[a-f0-9]{32}:[a-f0-9]{128}$/i;
export const ADMIN_COOKIE_NAME = "rede_semeia_admin";

const FAILED_LOGINS = new Map();
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

function getConfiguration() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const passwordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
  const jwtSecret = process.env.JWT_SECRET;

  if (!email || !passwordHash || !HASH_FORMAT.test(passwordHash)) return null;
  if (!jwtSecret || Buffer.byteLength(jwtSecret, "utf8") < 32) return null;

  const [saltHex, digestHex] = passwordHash.split(":");
  return {
    email,
    salt: Buffer.from(saltHex, "hex"),
    digest: Buffer.from(digestHex, "hex"),
    jwtSecret,
  };
}

export function isAuthConfigured() {
  return getConfiguration() !== null;
}

export function getLoginAvailability(ip) {
  const entry = FAILED_LOGINS.get(ip);
  if (!entry) return { blocked: false, retryAfter: 0 };

  if (entry.blockedUntil && entry.blockedUntil > Date.now()) {
    return {
      blocked: true,
      retryAfter: Math.ceil((entry.blockedUntil - Date.now()) / 1000),
    };
  }

  if (entry.blockedUntil && entry.blockedUntil <= Date.now()) {
    FAILED_LOGINS.delete(ip);
  }

  return { blocked: false, retryAfter: 0 };
}

export function recordFailedLogin(ip) {
  const entry = FAILED_LOGINS.get(ip) ?? { failures: 0, blockedUntil: 0 };
  entry.failures += 1;

  if (entry.failures >= MAX_FAILED_LOGINS) {
    entry.blockedUntil = Date.now() + LOCKOUT_MS;
    entry.failures = 0;
  }

  FAILED_LOGINS.set(ip, entry);
}

export function clearFailedLogins(ip) {
  FAILED_LOGINS.delete(ip);
}

export async function authenticateAdmin(email, password) {
  const config = getConfiguration();
  if (!config) throw new Error("AUTH_NOT_CONFIGURED");

  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const candidatePassword = typeof password === "string" && password.length <= 1024 ? password : "";
  const candidateDigest = await scrypt(candidatePassword, config.salt, config.digest.length);
  const passwordMatches =
    candidateDigest.length === config.digest.length &&
    timingSafeEqual(candidateDigest, config.digest);

  return normalizedEmail === config.email && passwordMatches;
}

export function createAdminToken() {
  const config = getConfiguration();
  if (!config) throw new Error("AUTH_NOT_CONFIGURED");

  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub: config.email,
      role: "admin",
      iss: "rede-semeia",
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    }),
  ).toString("base64url");

  const unsignedToken = header + "." + payload;
  const signature = createHmac("sha256", config.jwtSecret)
    .update(unsignedToken)
    .digest("base64url");

  return unsignedToken + "." + signature;
}

function verifyAdminToken(token) {
  const config = getConfiguration();
  if (!config || typeof token !== "string") return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const expectedSignature = createHmac("sha256", config.jwtSecret)
    .update(encodedHeader + "." + encodedPayload)
    .digest();
  const suppliedSignature = Buffer.from(encodedSignature, "base64url");

  if (
    suppliedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(suppliedSignature, expectedSignature)
  ) {
    return null;
  }

  try {
    const header = JSON.parse(Buffer.from(encodedHeader, "base64url").toString("utf8"));
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    const now = Math.floor(Date.now() / 1000);

    if (header.alg !== "HS256" || header.typ !== "JWT") return null;
    if (payload.iss !== "rede-semeia" || payload.role !== "admin") return null;
    if (payload.sub !== config.email || !Number.isInteger(payload.exp) || payload.exp <= now) {
      return null;
    }

    return { email: payload.sub, role: payload.role, expiresAt: payload.exp };
  } catch {
    return null;
  }
}

function tokenFromCookie(req) {
  const cookies = (req.headers.cookie ?? "").split(";");
  const prefix = ADMIN_COOKIE_NAME + "=";
  const cookie = cookies.map((part) => part.trim()).find((part) => part.startsWith(prefix));
  if (!cookie) return null;

  try {
    return decodeURIComponent(cookie.slice(prefix.length));
  } catch {
    return null;
  }
}

export function requireSameOrigin(req, res, next) {
  const origin = req.get("origin");
  if (!origin) return next();

  try {
    const originUrl = new URL(origin);
    const configuredOrigins = process.env.APP_ORIGIN?.split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    if (configuredOrigins?.length) {
      const allowedOrigins = configuredOrigins.map((value) => new URL(value).origin);
      if (!allowedOrigins.includes(originUrl.origin)) {
        return res.status(403).json({ erro: "Origem da requisição não autorizada." });
      }
      return next();
    }

    const forwardedProtocol = req.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const protocol = forwardedProtocol || req.protocol;
    const expectedOrigin = protocol + "://" + req.get("host");

    if (originUrl.origin !== expectedOrigin) {
      return res.status(403).json({ erro: "Origem da requisição não autorizada." });
    }
    return next();
  } catch {
    return res.status(403).json({ erro: "Origem da requisição inválida." });
  }
}

export function adminCookie(token) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return (
    ADMIN_COOKIE_NAME +
    "=" +
    encodeURIComponent(token) +
    "; HttpOnly; SameSite=Strict; Path=/api; Max-Age=" +
    TOKEN_TTL_SECONDS +
    secure
  );
}

export function clearAdminCookie() {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return (
    ADMIN_COOKIE_NAME +
    "=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT" +
    secure
  );
}

export function requireAdmin(req, res, next) {
  if (!isAuthConfigured()) {
    return res.status(503).json({
      erro: "Login administrativo não configurado. Defina ADMIN_EMAIL, ADMIN_PASSWORD_HASH e JWT_SECRET.",
    });
  }

  const authorization = req.get("authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1] : tokenFromCookie(req);
  const admin = token ? verifyAdminToken(token) : null;

  if (!admin) {
    return res.status(401).json({ erro: "Sessão inválida ou expirada. Entre novamente." });
  }

  req.admin = admin;
  return next();
}

export const ADMIN_TOKEN_TTL_SECONDS = TOKEN_TTL_SECONDS;
