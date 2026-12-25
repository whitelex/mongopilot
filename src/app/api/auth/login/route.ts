import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  createSessionToken,
  getClientKey,
  getSessionCookieOptions,
  recordLoginFailure,
  verifyAdminCredentials,
} from "@/lib/auth";
import { isAuthConfigured } from "@/lib/config";

const LoginSchema = z.object({
  username: z.string().min(1).max(128),
  password: z.string().min(1).max(256),
});

export async function POST(req: Request) {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          "Server auth is not configured. Set ADMIN_USERNAME, ADMIN_PASSWORD (or ADMIN_PASSWORD_HASH), and SESSION_SECRET (16+ chars).",
      },
      { status: 503 }
    );
  }

  const clientKey = getClientKey(req);
  const limit = checkLoginRateLimit(clientKey);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many failed attempts. Try again in ${limit.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Username and password are required." }, { status: 400 });
  }

  if (!verifyAdminCredentials(parsed.data.username, parsed.data.password)) {
    recordLoginFailure(clientKey);
    return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
  }

  clearLoginFailures(clientKey);
  const token = await createSessionToken(parsed.data.username.trim());
  const res = NextResponse.json({
    ok: true,
    user: { username: parsed.data.username.trim(), role: "admin" },
  });
  res.cookies.set({ ...getSessionCookieOptions(req), value: token });
  return res;
}
