import { routes, type VercelConfig } from "@vercel/config/v1";

export const config: VercelConfig = {
  framework: "nextjs",
  buildCommand: "npm run build",
  installCommand: "npm ci",
  headers: [
    routes.cacheControl("/api/(.*)", {
      private: true,
      noStore: true,
      mustRevalidate: true,
    }),
  ],
};
