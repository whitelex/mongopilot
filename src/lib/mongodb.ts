import { MongoClient } from "mongodb";
import { resolveClusterUri } from "./config";

interface CachedClient {
  uri: string;
  promise: Promise<MongoClient>;
}

const globalForMongo = globalThis as unknown as {
  __mongopilotClients?: Map<string, CachedClient>;
};

const clientCache = globalForMongo.__mongopilotClients ?? new Map<string, CachedClient>();
globalForMongo.__mongopilotClients = clientCache;

export async function getMongoClient(clusterId?: string | null): Promise<{
  client: MongoClient;
  clusterId: string;
  clusterLabel: string;
  defaultDb: string;
  uri: string;
}> {
  const { cluster, uri } = resolveClusterUri(clusterId);
  const existing = clientCache.get(cluster.id);

  if (existing && existing.uri === uri) {
    try {
      const client = await existing.promise;
      return {
        client,
        clusterId: cluster.id,
        clusterLabel: cluster.label,
        defaultDb: cluster.defaultDb,
        uri,
      };
    } catch {
      clientCache.delete(cluster.id);
    }
  }

  const client = new MongoClient(uri, {
    maxPoolSize: 8,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
    socketTimeoutMS: 15000,
    retryReads: true,
    retryWrites: true,
    appName: "MongoPilot",
  });

  const promise = client.connect().catch((err) => {
    clientCache.delete(cluster.id);
    throw err;
  });

  clientCache.set(cluster.id, { uri, promise });
  const connected = await promise;

  return {
    client: connected,
    clusterId: cluster.id,
    clusterLabel: cluster.label,
    defaultDb: cluster.defaultDb,
    uri,
  };
}

export async function resetMongoClient(clusterId?: string): Promise<void> {
  if (clusterId) {
    const entry = clientCache.get(clusterId);
    clientCache.delete(clusterId);
    if (entry) {
      try {
        const client = await entry.promise;
        await client.close();
      } catch {
        // ignore close errors
      }
    }
    return;
  }

  for (const [id, entry] of clientCache.entries()) {
    clientCache.delete(id);
    try {
      const client = await entry.promise;
      await client.close();
    } catch {
      // ignore close errors
    }
  }
}
