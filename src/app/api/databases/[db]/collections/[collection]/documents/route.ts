import { NextResponse } from "next/server";
import { z } from "zod";
import { getClusterIdParam, jsonError, requireApiSession } from "@/lib/api-helpers";
import { recordAudit } from "@/lib/audit";
import {
  deleteDocumentsInCollection,
  findDocumentsInCollection,
  insertDocumentInCollection,
  replaceOrUpdateDocument,
} from "@/lib/mongo-ops";

const InsertSchema = z.object({
  document: z.unknown(),
});

const UpdateSchema = z.object({
  id: z.unknown().optional(),
  filter: z.unknown().optional(),
  update: z.unknown(),
  replace: z.boolean().optional(),
  many: z.boolean().optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ db: string; collection: string }> }
) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  try {
    const { db, collection } = await context.params;
    const url = new URL(req.url);
    const result = await findDocumentsInCollection({
      clusterId: getClusterIdParam(req),
      dbName: decodeURIComponent(db),
      collectionName: decodeURIComponent(collection),
      filter: url.searchParams.get("filter") || "{}",
      projection: url.searchParams.get("projection") || "{}",
      sort: url.searchParams.get("sort") || "{}",
      skip: Number(url.searchParams.get("skip") || 0),
      limit: Number(url.searchParams.get("limit") || 20),
    });
    return NextResponse.json(result);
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
    const parsed = InsertSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Document payload is required." }, { status: 400 });
    }
    const result = await insertDocumentInCollection({
      clusterId,
      dbName,
      collectionName,
      document: parsed.data.document,
    });
    await recordAudit({
      actor: "ui",
      action: "document.insert",
      target: `${dbName}.${collectionName}`,
      clusterId,
      status: "ok",
      summary: `Inserted document into "${dbName}.${collectionName}".`,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(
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
    const parsed = UpdateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
    }
    const result = await replaceOrUpdateDocument({
      clusterId,
      dbName,
      collectionName,
      id: parsed.data.id,
      filter: parsed.data.filter,
      update: parsed.data.update,
      replace: parsed.data.replace,
      many: parsed.data.many,
    });
    await recordAudit({
      actor: "ui",
      action: parsed.data.replace ? "document.replace" : "document.update",
      target: `${dbName}.${collectionName}`,
      clusterId,
      status: "ok",
      summary: `Updated ${result.modifiedCount} document(s) in "${dbName}.${collectionName}".`,
    });
    return NextResponse.json(result);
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
    const body = (await req.json()) as { id?: unknown; filter?: unknown; many?: boolean };
    const result = await deleteDocumentsInCollection({
      clusterId,
      dbName,
      collectionName,
      id: body.id,
      filter: body.filter,
      many: body.many,
    });
    await recordAudit({
      actor: "ui",
      action: "document.delete",
      target: `${dbName}.${collectionName}`,
      clusterId,
      status: "ok",
      summary: `Deleted ${result.deletedCount} document(s) from "${dbName}.${collectionName}".`,
    });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
