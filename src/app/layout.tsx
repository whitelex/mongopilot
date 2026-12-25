import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MongoPilot — Self-Hosted MongoDB Control Plane & MCP Server",
  description:
    "Atlas-style administration console for self-hosted MongoDB servers with user management, database explorer, and native MCP server connections.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
