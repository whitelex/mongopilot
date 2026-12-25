import { NextResponse } from "next/server";
import { getClusterIdParam, jsonError, requireApiSession } from "@/lib/api-helpers";
import { getCollectionStatsAndSchema } from "@/lib/mongo-ops";

export async function GET(
  req: Request,
  context: { params: Promise<{ db: string; collection: string }> }
) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  try {
    const { db, collection } = await context.params;
    const result = await getCollectionStatsAndSchema({
      clusterId: getClusterIdParam(req),
      dbName: decodeURIComponent(db),
      collectionName: decodeURIComponent(collection),
      sampleSize: 100,
    });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
