import { NextResponse } from "next/server";
import { z } from "zod";
import { getClusterIdParam, jsonError, requireApiSession } from "@/lib/api-helpers";
import { recordAudit } from "@/lib/audit";
import {
  createCollectionInDb,
  dropCollectionInDb,
  listCollectionsInfo,
} from "@/lib/mongo-ops";

const CreateCollectionSchema = z.object({
  name: z.string().min(1).max(120),
  capped: z.boolean().optional(),
  sizeBytes: z.number().int().positive().optional(),
  maxDocs: z.number().int().positive().optional(),
  timeField: z.string().optional(),
  metaField: z.string().optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ db: string }> }
) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  try {
    const { db } = await context.params;
    const collections = await listCollectionsInfo({
      clusterId: getClusterIdParam(req),
      dbName: decodeURIComponent(db),
    });
    return NextResponse.json({ dbName: decodeURIComponent(db), collections });
  } catch (err) {
    return jsonError(err, 502);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ db: string }> }
) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  const clusterId = getClusterIdParam(req) || "primary";
  try {
    const { db } = await context.params;
    const dbName = decodeURIComponent(db);
    const parsed = CreateCollectionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input." },
        { status: 400 }
      );
    }
    const result = await createCollectionInDb({
      clusterId,
      dbName,
      collectionName: parsed.data.name,
      capped: parsed.data.capped,
      sizeBytes: parsed.data.sizeBytes,
      maxDocs: parsed.data.maxDocs,
      timeField: parsed.data.timeField,
      metaField: parsed.data.metaField,
    });
    await recordAudit({
      actor: "ui",
      action: "collection.create",
      target: `${result.dbName}.${result.collectionName}`,
      clusterId,
      status: "ok",
      summary: `Created collection "${result.dbName}.${result.collectionName}".`,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ db: string }> }
) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  const clusterId = getClusterIdParam(req) || "primary";
  try {
    const { db } = await context.params;
    const dbName = decodeURIComponent(db);
    const url = new URL(req.url);
    const name = url.searchParams.get("name") || "";
    if (!name) {
      return NextResponse.json({ error: "name query parameter is required." }, { status: 400 });
    }
    const result = await dropCollectionInDb({
      clusterId,
      dbName,
      collectionName: name,
    });
    await recordAudit({
      actor: "ui",
      action: "collection.drop",
      target: `${result.dbName}.${result.collectionName}`,
      clusterId,
      status: "ok",
      summary: `Dropped collection "${result.dbName}.${result.collectionName}".`,
    });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
