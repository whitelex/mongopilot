import { NextResponse } from "next/server";
import { z } from "zod";
import { getClusterIdParam, jsonError, requireApiSession } from "@/lib/api-helpers";
import { recordAudit } from "@/lib/audit";
import {
  createIndexInCollection,
  dropIndexInCollection,
  listIndexesInCollection,
} from "@/lib/mongo-ops";

const CreateIndexSchema = z.object({
  keys: z.unknown(),
  name: z.string().optional(),
  unique: z.boolean().optional(),
  sparse: z.boolean().optional(),
  expireAfterSeconds: z.number().nonnegative().optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ db: string; collection: string }> }
) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  try {
    const { db, collection } = await context.params;
    const indexes = await listIndexesInCollection({
      clusterId: getClusterIdParam(req),
      dbName: decodeURIComponent(db),
      collectionName: decodeURIComponent(collection),
    });
    return NextResponse.json({ indexes });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ db: string; collection: string }> }
) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  const clusterId = getClusterIdParam(req) || "primary";
  try {
    const { db, collection } = await context.params;
    const dbName = decodeURIComponent(db);
    const collectionName = decodeURIComponent(collection);
    const parsed = CreateIndexSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid index payload." }, { status: 400 });
    }
    const result = await createIndexInCollection({
      clusterId,
      dbName,
      collectionName,
      keys: parsed.data.keys,
      name: parsed.data.name,
      unique: parsed.data.unique,
      sparse: parsed.data.sparse,
      expireAfterSeconds: parsed.data.expireAfterSeconds,
    });
    await recordAudit({
      actor: "ui",
      action: "index.create",
      target: `${dbName}.${collectionName}:${result.indexName}`,
      clusterId,
      status: "ok",
      summary: `Created index "${result.indexName}" on "${dbName}.${collectionName}".`,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ db: string; collection: string }> }
) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  const clusterId = getClusterIdParam(req) || "primary";
  try {
    const { db, collection } = await context.params;
    const dbName = decodeURIComponent(db);
    const collectionName = decodeURIComponent(collection);
    const url = new URL(req.url);
    const name = url.searchParams.get("name") || "";
    if (!name) {
      return NextResponse.json({ error: "name query parameter is required." }, { status: 400 });
    }
    const result = await dropIndexInCollection({
      clusterId,
      dbName,
      collectionName,
      indexName: name,
    });
    await recordAudit({
      actor: "ui",
      action: "index.drop",
      target: `${dbName}.${collectionName}:${name}`,
      clusterId,
      status: "ok",
      summary: `Dropped index "${name}" from "${dbName}.${collectionName}".`,
    });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
