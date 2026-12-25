import { NextResponse } from "next/server";
import { z } from "zod";
import { getClusterIdParam, jsonError, requireApiSession } from "@/lib/api-helpers";
import { recordAudit } from "@/lib/audit";
import {
  BUILTIN_ROLES,
  createMongoUser,
  dropMongoUser,
  listMongoUsers,
  updateMongoUser,
} from "@/lib/mongo-ops";

const RoleSpecSchema = z.object({
  role: z.string().min(1).max(128),
  db: z.string().min(1).max(63),
});

const CreateUserSchema = z.object({
  username: z.string().min(1).max(128),
  password: z.string().min(8).max(256),
  authDb: z.string().min(1).max(63).default("admin"),
  roles: z.array(RoleSpecSchema).min(1),
  description: z.string().max(240).optional(),
});

const UpdateUserSchema = z.object({
  username: z.string().min(1).max(128),
  authDb: z.string().min(1).max(63).default("admin"),
  password: z.string().min(8).max(256).optional(),
  roles: z.array(RoleSpecSchema).min(1).optional(),
  description: z.string().max(240).optional(),
});

export async function GET(req: Request) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  try {
    const url = new URL(req.url);
    const result = await listMongoUsers({
      clusterId: getClusterIdParam(req),
      authDb: url.searchParams.get("authDb"),
    });
    return NextResponse.json({
      ...result,
      builtinRoles: BUILTIN_ROLES,
    });
  } catch (err) {
    return jsonError(err, 502);
  }
}

export async function POST(req: Request) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  const clusterId = getClusterIdParam(req) || "primary";
  try {
    const parsed = CreateUserSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid user input." },
        { status: 400 }
      );
    }
    const result = await createMongoUser({
      clusterId,
      username: parsed.data.username,
      password: parsed.data.password,
      authDb: parsed.data.authDb,
      roles: parsed.data.roles,
      description: parsed.data.description,
    });
    await recordAudit({
      actor: "ui",
      action: "user.create",
      target: `${result.db}.${result.user}`,
      clusterId,
      status: "ok",
      summary: `Created database user "${result.user}" in "${result.db}".`,
      metadata: { roles: result.roles },
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: Request) {
  const auth = await requireApiSession(req);
  if (auth.error) return auth.error;
  const clusterId = getClusterIdParam(req) || "primary";
  try {
    const parsed = UpdateUserSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update input." },
        { status: 400 }
      );
    }
    const result = await updateMongoUser({
      clusterId,
      username: parsed.data.username,
      authDb: parsed.data.authDb,
      password: parsed.data.password,
      roles: parsed.data.roles,
      description: parsed.data.description,
    });
    await recordAudit({
      actor: "ui",
      action: "user.update",
      target: `${result.db}.${result.user}`,
      clusterId,
      status: "ok",
      summary: `Updated database user "${result.user}" in "${result.db}".`,
      metadata: { passwordUpdated: result.passwordUpdated, roles: result.roles },
    });
    return NextResponse.json(result);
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
    const username = url.searchParams.get("username") || "";
    const authDb = url.searchParams.get("authDb") || "admin";
    if (!username) {
      return NextResponse.json({ error: "username query parameter is required." }, { status: 400 });
    }
    const result = await dropMongoUser({ clusterId, username, authDb });
    await recordAudit({
      actor: "ui",
      action: "user.drop",
      target: `${result.db}.${result.user}`,
      clusterId,
      status: "ok",
      summary: `Dropped database user "${result.user}" from "${result.db}".`,
    });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
