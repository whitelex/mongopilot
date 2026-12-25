import { NextResponse } from "next/server";
import { getClusterIdParam, jsonError, requireApiSession } from "@/lib/api-helpers";
import { aggregateCollectionPipeline } from "@/lib/mongo-ops";

export async function POST(
  req: Request,
  context: { params: Promise<{ db: string; collection: string }> }
) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  try {
    const { db, collection } = await context.params;
    const body = (await req.json()) as { pipeline?: unknown };
    const result = await aggregateCollectionPipeline({
      clusterId: getClusterIdParam(req),
      dbName: decodeURIComponent(db),
      collectionName: decodeURIComponent(collection),
      pipeline: body.pipeline ?? [],
      allowWriteStages: false,
    });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
