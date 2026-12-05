import crypto from "crypto";

export const SESSION_COOKIE_NAME = "jago_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export type UserRole = "ADMIN" | "USER";

export interface SessionPayload {
  userId: number;
  username: string;
  name: string;
  role: UserRole;
  iat: number;
  exp: number;
}

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  return "jago-default-dev-secret-please-set-auth-secret-in-env";
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64url");
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

export function signSessionToken(
  user: Omit<SessionPayload, "iat" | "exp">,
  ttlSeconds = SESSION_TTL_SECONDS
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    ...user,
    iat: now,
    exp: now + ttlSeconds,
  };

  const headerB64 = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = crypto
    .createHmac("sha256", getAuthSecret())
    .update(signingInput)
    .digest("base64url");

  return `${signingInput}.${signature}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token || typeof token !== "string") return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) return null;

  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(signingInput)
    .digest();

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(signatureB64, "base64url");
  } catch {
    return null;
  }

  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(payloadB64)) as SessionPayload;
    if (
      !parsed ||
      typeof parsed.userId !== "number" ||
      typeof parsed.username !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    const now = Math.floor(Date.now() / 1000);
    if (parsed.exp <= now) return null;

    return {
      userId: parsed.userId,
      username: parsed.username,
      name: parsed.name || parsed.username,
      role: parsed.role === "ADMIN" ? "ADMIN" : "USER",
      iat: parsed.iat,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}
