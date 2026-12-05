import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  SessionPayload,
  UserRole,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth-token";

export {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifySessionToken,
};
export type { SessionPayload, UserRole };

export interface AuthUser {
  id: number;
  username: string;
  name: string;
  role: UserRole;
  is_active: boolean;
  last_login_at: Date | null;
  created_at: Date;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !password) return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;

  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;

  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(hashHex, "hex");
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

export function isSecureRequest(req: NextRequest): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  }
  return req.nextUrl.protocol === "https:";
}

export function getSessionCookieOptions(req: NextRequest, maxAge = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isSecureRequest(req),
    path: "/",
    maxAge,
  };
}

/**
 * Ensures at least one ADMIN user exists when the users table is empty.
 */
export async function ensureInitialAdmin(): Promise<void> {
  const count = await prisma.user.count();
  if (count > 0) return;

  const username = (process.env.DEFAULT_ADMIN_USERNAME || "admin").trim().toLowerCase();
  const password = process.env.DEFAULT_ADMIN_PASSWORD || "admin123";
  const name = process.env.DEFAULT_ADMIN_NAME || "Administrator";

  await prisma.user.upsert({
    where: { username },
    update: {},
    create: {
      username,
      name,
      password_hash: hashPassword(password),
      role: "ADMIN",
      is_active: true,
    },
  });
}

export async function getCurrentUserFromDB(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      username: true,
      name: true,
      role: true,
      is_active: true,
      last_login_at: true,
      created_at: true,
    },
  });

  if (!user || !user.is_active) return null;

  return {
    ...user,
    role: user.role === "ADMIN" ? "ADMIN" : "USER",
  };
}

export async function requireAuth(): Promise<
  { user: AuthUser; error?: never } | { user?: never; error: NextResponse }
> {
  const user = await getCurrentUserFromDB();
  if (!user) {
    return {
      error: NextResponse.json(
        { success: false, error: "Sesi berakhir atau belum login. Silakan login kembali." },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export async function requireAdmin(): Promise<
  { user: AuthUser; error?: never } | { user?: never; error: NextResponse }
> {
  const auth = await requireAuth();
  if (auth.error) return auth;

  if (auth.user.role !== "ADMIN") {
    return {
      error: NextResponse.json(
        { success: false, error: "Akses ditolak. Fitur ini khusus Administrator." },
        { status: 403 }
      ),
    };
  }
  return auth;
}
