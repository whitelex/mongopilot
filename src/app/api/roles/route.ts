import { NextResponse } from "next/server";
import { z } from "zod";
import { getClusterIdParam, jsonError, requireApiSession } from "@/lib/api-helpers";
import { recordAudit } from "@/lib/audit";
import {
  createMongoRole,
  dropMongoRole,
  listMongoRoles,
} from "@/lib/mongo-ops";

const CreateRoleSchema = z.object({
  roleName: z.string().min(1).max(128),
  dbName: z.string().min(1).max(63).default("admin"),
  privileges: z
    .array(
      z.object({
        resource: z.record(z.string(), z.unknown()),
        actions: z.array(z.string().min(1)).min(1),
      })
    )
    .default([]),
  inheritedRoles: z
    .array(
      z.object({
        role: z.string().min(1),
        db: z.string().min(1),
      })
    )
    .default([]),
});

export async function GET(req: Request) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  try {
    const url = new URL(req.url);
    const dbName = url.searchParams.get("dbName") || "admin";
    const showBuiltin = url.searchParams.get("showBuiltin") !== "false";
    const roles = await listMongoRoles({
      clusterId: getClusterIdParam(req),
      dbName,
      showBuiltin,
    });
    return NextResponse.json({ roles });
  } catch (err) {
    return jsonError(err, 502);
  }
}

export async function POST(req: Request) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  const clusterId = getClusterIdParam(req) || "primary";
  try {
    const parsed = CreateRoleSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid role input." },
        { status: 400 }
      );
    }
    const result = await createMongoRole({
      clusterId,
      roleName: parsed.data.roleName,
      dbName: parsed.data.dbName,
      privileges: parsed.data.privileges,
      inheritedRoles: parsed.data.inheritedRoles,
    });
    await recordAudit({
      actor: "ui",
      action: "role.create",
      target: `${result.db}.${result.role}`,
      clusterId,
      status: "ok",
      summary: `Created custom role "${result.role}" on "${result.db}".`,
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
    const roleName = url.searchParams.get("roleName") || "";
    const dbName = url.searchParams.get("dbName") || "admin";
    if (!roleName) {
      return NextResponse.json({ error: "roleName query parameter is required." }, { status: 400 });
    }
    const result = await dropMongoRole({ clusterId, roleName, dbName });
    await recordAudit({
      actor: "ui",
      action: "role.drop",
      target: `${result.db}.${result.role}`,
      clusterId,
      status: "ok",
      summary: `Dropped custom role "${result.role}" from "${result.db}".`,
    });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
