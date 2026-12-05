import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, getSessionCookieOptions } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const res = NextResponse.json({ success: true, message: "Logout berhasil." });
  res.cookies.set(SESSION_COOKIE_NAME, "", getSessionCookieOptions(req, 0));
  return res;
}
