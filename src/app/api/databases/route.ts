import { NextResponse } from "next/server";
import { z } from "zod";
import { getClusterIdParam, jsonError, requireApiSession } from "@/lib/api-helpers";
import { recordAudit } from "@/lib/audit";
import {
  createDatabaseWithCollection,
  dropDatabaseByName,
  listDatabasesInfo,
} from "@/lib/mongo-ops";

const CreateDbSchema = z.object({
  dbName: z.string().min(1).max(63),
  initialCollection: z.string().min(1).max(120).default("init"),
});

export async function GET(req: Request) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  try {
    const databases = await listDatabasesInfo(getClusterIdParam(req));
    return NextResponse.json({ databases });
  } catch (err) {
    return jsonError(err, 502);
  }
}

export async function POST(req: Request) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  const clusterId = getClusterIdParam(req) || "primary";
  try {
    const parsed = CreateDbSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input." },
        { status: 400 }
      );
    }
    const result = await createDatabaseWithCollection({
      clusterId,
      dbName: parsed.data.dbName,
      initialCollection: parsed.data.initialCollection,
    });
    await recordAudit({
      actor: "ui",
      action: "database.create",
      target: `${result.dbName}.${result.initialCollection}`,
      clusterId,
      status: "ok",
      summary: `Created database "${result.dbName}" with collection "${result.initialCollection}".`,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(req: Request) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  const clusterId = getClusterIdParam(req) || "primary";
  try {
    const url = new URL(req.url);
    const dbName = url.searchParams.get("dbName") || "";
    if (!dbName) {
      return NextResponse.json({ error: "dbName query parameter is required." }, { status: 400 });
    }
    const result = await dropDatabaseByName({ clusterId, dbName });
    await recordAudit({
      actor: "ui",
      action: "database.drop",
      target: result.dbName,
      clusterId,
      status: "ok",
      summary: `Dropped database "${result.dbName}".`,
    });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
