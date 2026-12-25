import crypto from "node:crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { getMcpApiKey, isAuthConfigured } from "./config";

export const SESSION_COOKIE_NAME = "mongopilot_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export interface SessionPayload {
  sub: string;
  role: "admin";
  iat: number;
  exp: number;
}

function getSessionSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET is not configured (minimum 16 characters required).");
  }
  return new TextEncoder().encode(secret);
}

function timingSafeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyPasswordAgainstHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex) return false;
  try {
    const expected = Buffer.from(hashHex, "hex");
    const derived = crypto.scryptSync(password, saltHex, expected.length);
    if (expected.length !== derived.length) return false;
    return crypto.timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

export function verifyAdminCredentials(username: string, password: string): boolean {
  if (!isAuthConfigured()) return false;
  const expectedUser = process.env.ADMIN_USERNAME?.trim() ?? "";
  if (!timingSafeEqualString(username, expectedUser)) return false;

  const passwordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
  if (passwordHash) {
    return verifyPasswordAgainstHash(password, passwordHash);
  }

  const expectedPassword = process.env.ADMIN_PASSWORD?.trim() ?? "";
  return timingSafeEqualString(password, expectedPassword);
}

export async function createSessionToken(username: string): Promise<string> {
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(username)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getSessionSecretKey());
}

export async function verifySessionToken(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token || !isAuthConfigured()) return null;
  try {
    const { payload } = await jwtVerify(token, getSessionSecretKey(), {
      algorithms: ["HS256"],
    });
    if (typeof payload.sub !== "string" || payload.role !== "admin") {
      return null;
    }
    return {
      sub: payload.sub,
      role: "admin",
      iat: payload.iat ?? 0,
      exp: payload.exp ?? 0,
    };
  } catch {
    return null;
  }
}

export async function getSessionFromCookies(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function getSessionFromRequest(req: Request): Promise<SessionPayload | null> {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!match) return null;
  const raw = match.slice(SESSION_COOKIE_NAME.length + 1);
  try {
    return verifySessionToken(decodeURIComponent(raw));
  } catch {
    return verifySessionToken(raw);
  }
}

export function shouldUseSecureCookie(req?: Request): boolean {
  const explicit = process.env.LOGIN_COOKIE_SECURE?.trim().toLowerCase();
  if (explicit === "true") return true;
  if (explicit === "false") return false;
  if (req) {
    const proto = req.headers.get("x-forwarded-proto");
    if (proto) return proto.split(",")[0].trim() === "https";
    try {
      return new URL(req.url).protocol === "https:";
    } catch {
      // fall through
    }
  }
  return process.env.NODE_ENV === "production";
}

export function verifyMcpBearerToken(req: Request): boolean {
  const expectedKey = getMcpApiKey();
  if (!expectedKey) return false;

  const authHeader = req.headers.get("authorization");
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (token && timingSafeEqualString(token, expectedKey)) {
      return true;
    }
  }

  const altHeader = req.headers.get("x-mcp-api-key")?.trim();
  if (altHeader && timingSafeEqualString(altHeader, expectedKey)) {
    return true;
  }

  return false;
}

export function getSessionCookieOptions(req?: Request) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    secure: shouldUseSecureCookie(req),
  };
}

// Simple per-instance login attempt throttle (note: serverless deployments scale horizontally).
interface AttemptBucket {
  count: number;
  resetAt: number;
}

const MAX_ATTEMPTS = 10;
const WINDOW_MS = 10 * 60 * 1000;
const globalForRateLimit = globalThis as unknown as {
  __mongopilotLoginAttempts?: Map<string, AttemptBucket>;
};
const attempts = globalForRateLimit.__mongopilotLoginAttempts ?? new Map<string, AttemptBucket>();
globalForRateLimit.__mongopilotLoginAttempts = attempts;

export function getClientKey(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const bucket = attempts.get(key);
  if (!bucket || now > bucket.resetAt) {
    attempts.set(key, { count: 0, resetAt: now + WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (bucket.count >= MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  const bucket = attempts.get(key);
  if (!bucket || now > bucket.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  bucket.count += 1;
}

export function clearLoginFailures(key: string): void {
  attempts.delete(key);
}
