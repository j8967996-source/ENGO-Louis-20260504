import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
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
    <>
      <AppSidebar username={username} />
      <div className="ml-[260px] min-h-screen">
        {/* Top bar */}
        <header className="sticky top-0 z-40 flex h-[60px] items-center border-b border-border bg-white/90 px-6 backdrop-blur-sm">
          <h2 className="text-[15px] font-semibold text-foreground">
            El Nido Go
          </h2>
        </header>
        {/* Page content */}
        <main className="p-6">{children}</main>
      </div>
      <Toaster />
    </>
  );
}
