import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarProvider } from "@/components/sidebar-context";
import { MainContent } from "@/components/main-content";
import { Toaster } from "@/components/ui/sonner";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const isDevPreview =
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL.includes("placeholder") ||
    !process.env.ACU_BASE_URL;

  let username = "Dev User";

  if (!isDevPreview) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      redirect("/login");
    }

    username =
      user.user_metadata?.username || user.email?.split("@")[0] || "User";
  }

  return (
    <SidebarProvider>
      <AppSidebar username={username} />
      <MainContent>{children}</MainContent>
      <Toaster />
    </SidebarProvider>
  );
}
