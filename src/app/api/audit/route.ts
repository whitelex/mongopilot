import { NextResponse } from "next/server";
import { getClusterIdParam, jsonError, requireApiSession } from "@/lib/api-helpers";
import { listAuditEntries } from "@/lib/audit";

export async function GET(req: Request) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  try {
    const url = new URL(req.url);
    const limit = Number(url.searchParams.get("limit") || 100);
    const result = await listAuditEntries(getClusterIdParam(req), limit);
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
