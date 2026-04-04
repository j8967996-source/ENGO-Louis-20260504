"use client";

import { usePathname, useRouter } from "next/navigation";

const transactionItems = [
  { title: "Calendar", href: "/", icon: "📅" },
  { title: "Bookings", href: "/bookings", icon: "👥" },
  { title: "Groups", href: "/groups", icon: "🏔" },
];

const masterItems = [
  { title: "Tour Types", href: "/masters/tour-types" },
  { title: "Guides", href: "/masters/guides" },
  { title: "Service Items", href: "/masters/service-items" },
  { title: "Pricing", href: "/masters/pricing" },
  { title: "Transaction Codes", href: "/masters/transaction-codes" },
  { title: "Templates", href: "/masters/templates" },
  { title: "Users", href: "/masters/users" },
];

export function AppSidebar({ username }: { username: string }) {
  const pathname = usePathname();
  const router = useRouter();

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col bg-[#74a2b4]">
      {/* Logo */}
      <div className="flex h-[60px] items-center gap-3 border-b border-white/20 px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/25">
          <span className="text-sm font-bold text-white">H</span>
        </div>
        <div>
          <h1 className="text-sm font-semibold text-white">El Nido Go</h1>
          <p className="text-[11px] text-white/60">Back Office</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {/* Transactions */}
        <div className="mb-6">
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-white/70">
            Transactions
          </p>
          <ul className="space-y-1">
            {transactionItems.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  className={`flex items-center gap-3 rounded-md px-3 py-2 text-[13px] font-medium transition-colors ${
                    isActive(item.href)
                      ? "bg-white/25 text-white font-semibold"
                      : "text-white/70 hover:bg-white/15 hover:text-white"
                  }`}
                >
                  <span className="text-base">{item.icon}</span>
                  {item.title}
                </a>
              </li>
            ))}
          </ul>
        </div>

        {/* Masters */}
        <div>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-white/70">
            Masters
          </p>
          <ul className="space-y-1">
            {masterItems.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  className={`block rounded-md px-3 py-2 text-[13px] font-medium transition-colors ${
                    isActive(item.href)
                      ? "bg-white/25 text-white font-semibold"
                      : "text-white/70 hover:bg-white/15 hover:text-white"
                  }`}
                >
                  {item.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      {/* Footer */}
      <div className="border-t border-white/20 px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/25 text-xs font-semibold text-white">
              {username.charAt(0).toUpperCase()}
            </div>
            <span className="text-xs text-white/80">{username}</span>
          </div>
          <button
            onClick={handleLogout}
            className="rounded px-2 py-1 text-xs text-white/70 transition-colors hover:bg-white/15 hover:text-white/70"
          >
            Logout
          </button>
        </div>
      </div>
    </aside>
  );
}
