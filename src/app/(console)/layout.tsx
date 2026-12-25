import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ClusterProvider } from "@/components/ClusterProvider";
import { getSessionFromCookies } from "@/lib/auth";
import { getConfigurationStatus } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function ConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionFromCookies();
  if (!session) {
    redirect("/login");
  }

  const config = getConfigurationStatus();

  return (
    <ClusterProvider
      initialUser={{ username: session.sub, role: session.role }}
      initialConfig={config}
    >
      <AppShell>{children}</AppShell>
    </ClusterProvider>
  );
}
