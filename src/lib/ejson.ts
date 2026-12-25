import { BSON, ObjectId, type Document } from "mongodb";

/**
 * Parse a JSON or Extended JSON (EJSON) string into a MongoDB document.
 */
export function parseEjsonDocument(input: unknown, fallback: Document = {}): Document {
  if (input === undefined || input === null || input === "") {
    return fallback;
  }
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return fallback;
    const parsed = BSON.EJSON.parse(trimmed, { relaxed: true });
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new Error("Expected a JSON object.");
    }
    return parsed as Document;
  }
  if (typeof input === "object" && !Array.isArray(input)) {
    return BSON.EJSON.deserialize(input as Document, { relaxed: true }) as Document;
  }
  throw new Error("Expected a JSON object.");
}

export function parseEjsonArray(input: unknown): Document[] {
  if (input === undefined || input === null || input === "") {
    return [];
  }
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return [];
    const parsed = BSON.EJSON.parse(trimmed, { relaxed: true });
    if (!Array.isArray(parsed)) {
      throw new Error("Expected a JSON array of aggregation pipeline stages.");
    }
    return parsed as Document[];
  }
  if (Array.isArray(input)) {
    return input.map((item) => {
      if (typeof item !== "object" || item === null || Array.isArray(item)) {
        throw new Error("Each pipeline stage must be a JSON object.");
      }
      return BSON.EJSON.deserialize(item as Document, { relaxed: true }) as Document;
    });
  }
  throw new Error("Expected a JSON array.");
}

/**
 * Convert MongoDB BSON documents into JSON-safe relaxed Extended JSON.
 */
export function serializeEjson<T>(value: T): unknown {
  return JSON.parse(BSON.EJSON.stringify(value as Document, { relaxed: true }));
}

export function coerceDocumentId(rawId: unknown): unknown {
  if (typeof rawId === "string" && /^[a-fA-F0-9]{24}$/.test(rawId)) {
    return new ObjectId(rawId);
  }
  if (typeof rawId === "object" && rawId !== null) {
    return BSON.EJSON.deserialize(rawId as Document, { relaxed: true });
  }
  return rawId;
}

export function detectBsonTypeLabel(value: unknown): string {
  if (value === null) return "Null";
  if (value === undefined) return "Undefined";
  if (Array.isArray(value)) return "Array";
  if (value instanceof Date) return "Date";
  if (value instanceof ObjectId) return "ObjectId";
  if (value instanceof RegExp) return "RegExp";
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.$oid === "string") return "ObjectId";
    if (obj.$date !== undefined) return "Date";
    if (obj.$numberLong !== undefined) return "Int64";
    if (obj.$numberDecimal !== undefined) return "Decimal128";
    if (obj.$binary !== undefined) return "Binary";
    if (obj.$uuid !== undefined) return "UUID";
    return "Object";
  }
  if (typeof value === "boolean") return "Boolean";
  if (typeof value === "number") return Number.isInteger(value) ? "Int32" : "Double";
  return "String";
}
