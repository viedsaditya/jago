import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getCurrentUserFromDB,
  getSessionCookieOptions,
} from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUserFromDB();
    if (!user) {
      const res = NextResponse.json({ authenticated: false, user: null }, { status: 200 });
      // Clear stale or deactivated session cookie if present
      if (req.cookies.get(SESSION_COOKIE_NAME)?.value) {
        res.cookies.set(SESSION_COOKIE_NAME, "", getSessionCookieOptions(req, 0));
      }
      return res;
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        last_login_at: user.last_login_at,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[API/auth/me] Error:", msg);
    return NextResponse.json({ authenticated: false, user: null }, { status: 200 });
  }
}
