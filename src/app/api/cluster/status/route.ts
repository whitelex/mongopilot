import { NextResponse } from "next/server";
import { getClusterIdParam, jsonError, requireApiSession } from "@/lib/api-helpers";
import { getClusters } from "@/lib/config";
import { getClusterOverview } from "@/lib/mongo-ops";

export async function GET(req: Request) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;

  const clusterId = getClusterIdParam(req);
  try {
    const overview = await getClusterOverview(clusterId);
    return NextResponse.json({
      ...overview,
      availableClusters: getClusters(),
    });
  } catch (err) {
    return jsonError(err, 502);
  }
}
