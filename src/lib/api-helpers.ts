import { NextResponse } from "next/server";
import { getSessionFromRequest, type SessionPayload } from "./auth";

export async function requireApiSession(
  req: Request
): Promise<{ session: SessionPayload; error?: never } | { session?: never; error: NextResponse }> {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return {
      error: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }
  return { session };
}

export function getClusterIdParam(req: Request): string | null {
  try {
    const url = new URL(req.url);
    return url.searchParams.get("cluster") || req.headers.get("x-cluster-id");
  } catch {
    return null;
  }
}

export function jsonError(err: unknown, defaultStatus = 400): NextResponse {
  const rawMessage = err instanceof Error ? err.message : "Operation failed.";
  // Scrub any accidental URI credentials from driver errors before returning to the client.
  const sanitized = rawMessage.replace(
    /mongodb(?:\+srv)?:\/\/[^@\s]+@/gi,
    "mongodb://***:***@"
  );
  const status = /not configured/i.test(sanitized)
    ? 503
    : /unauthorized|authentication failed/i.test(sanitized)
      ? 403
      : /refusing to drop|disabled/i.test(sanitized)
        ? 403
        : defaultStatus;
  return NextResponse.json({ error: sanitized }, { status });
}
