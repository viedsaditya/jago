import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  ensureInitialAdmin,
  getSessionCookieOptions,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const rawUsername = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!rawUsername || !password) {
      return NextResponse.json(
        { success: false, error: "Username dan password wajib diisi." },
        { status: 400 }
      );
    }

    // Bootstrap default admin automatically if users table is empty
    await ensureInitialAdmin();

    const user = await prisma.user.findUnique({
      where: { username: rawUsername },
    });

    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { success: false, error: "Username atau password salah." },
        { status: 401 }
      );
    }

    if (!user.is_active) {
      return NextResponse.json(
        { success: false, error: "Akun Anda dinonaktifkan. Hubungi Administrator." },
        { status: 403 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { last_login_at: new Date() },
    });

    const role = user.role === "ADMIN" ? "ADMIN" : "USER";
    const token = signSessionToken({
      userId: user.id,
      username: user.username,
      name: user.name,
      role,
    });

    const res = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role,
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions(req));
    return res;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[API/auth/login] Error:", msg);
    return NextResponse.json(
      {
        success: false,
        error: "Gagal memproses login. Pastikan koneksi database PostgreSQL aktif dan tabel users sudah dibuat.",
      },
      { status: 500 }
    );
  }
}
