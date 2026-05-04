"use client";

import { useEffect, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  CalendarDays, BookOpen, Users, Map, ScanLine,
  Compass, UserCheck, Package, Tag, CreditCard, UserCog, Layers,
  MessageSquare, Bot, Database, Waves, ChevronLeft, Receipt,
} from "lucide-react";
import { useSidebar } from "./sidebar-context";

const transactionItems = [
  { title: "Calendar",        href: "/",               icon: CalendarDays },
  { title: "Bookings",        href: "/bookings",        icon: BookOpen },
  { title: "Groups",          href: "/groups",          icon: Users },
  { title: "Bills",           href: "/bills",           icon: Receipt },
  { title: "Reconciliation",  href: "/reconciliation",  icon: ScanLine },
];

const masterItems = [
  { title: "Tour Types",         href: "/masters/tour-types",         icon: Compass },
  { title: "Guides",             href: "/masters/guides",             icon: UserCheck },
  { title: "Service Items",      href: "/masters/service-items",      icon: Package },
  { title: "Pricing",            href: "/masters/pricing",            icon: Tag },
  { title: "Transaction Codes",  href: "/masters/transaction-codes",  icon: CreditCard },
  { title: "Vendors",            href: "/masters/vendors",            icon: Map },
  { title: "Cost Types",         href: "/masters/cost-types",         icon: Layers },
  { title: "Users",              href: "/masters/users",              icon: UserCog },
];

const aiItems = [
  { title: "Chat Management", href: "/chat-management",      icon: MessageSquare },
  { title: "AI Models",       href: "/masters/ai-models",    icon: Bot },
  { title: "Knowledge Base",  href: "/masters/knowledge-base", icon: Database },
];

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  booking_id: string | null;
  is_read: boolean;
  created_at: string;
}

export function AppSidebar({ username }: { username: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const { collapsed, close } = useSidebar();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);

  const fetchNotifications = useCallback(async () => {
    const { data, count } = await supabase
      .from("notifications")
      .select("*", { count: "exact" })
      .eq("is_read", false)
      .order("created_at", { ascending: false })
      .limit(20);
    setNotifications((data as Notification[]) || []);
    setUnreadCount(count || 0);
  }, []);

  useEffect(() => {
    fetchNotifications();
    // Poll every 30 seconds for new notifications
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  async function markAsRead(id: string) {
    await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    fetchNotifications();
  }

  async function markAllRead() {
    await supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
    fetchNotifications();
    setShowNotifications(false);
  }

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  function renderSection(label: string, items: typeof transactionItems) {
    return (
      <div className="mb-6">
        <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-white/70">
          {label}
        </p>
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.href}>
              <a
                href={item.href}
                onClick={() => { if (window.innerWidth < 768) close(); }}
                className={`flex items-center gap-3 rounded-md px-3 py-2 text-[15px] font-medium transition-colors ${
                  isActive(item.href)
                    ? "bg-white/25 text-white font-semibold"
                    : "text-white/70 hover:bg-white/15 hover:text-white"
                }`}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                {item.title}
              </a>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <aside suppressHydrationWarning className={`fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col bg-[#74a2b4] transition-transform duration-300 ${collapsed ? "-translate-x-full" : "translate-x-0"}`}>
      {/* Logo + Notification Bell */}
      <div className="flex h-[60px] items-center justify-between border-b border-white/20 px-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/25">
            <Waves className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-white">El Nido Go</h1>
            <p className="text-[11px] text-white/60">Back Office</p>
          </div>
        </div>
        {/* Notification Bell + Collapse Arrow */}
        <div className="flex items-center gap-1">
        <div className="relative">
          <button
            suppressHydrationWarning
            onClick={() => setShowNotifications(!showNotifications)}
            className="relative rounded-md p-1.5 text-white/70 transition-colors hover:bg-white/15 hover:text-white"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {/* Notification Dropdown */}
          {showNotifications && (
            <div className="absolute right-0 top-full mt-2 w-80 rounded-xl border border-[#e5e7eb] bg-white shadow-lg z-[100]">
              <div className="flex items-center justify-between border-b border-[#e5e7eb] px-4 py-3">
                <span className="text-sm font-semibold text-[#111827]">Notifications</span>
                {unreadCount > 0 && (
                  <button onClick={markAllRead} className="text-[11px] text-[#74a2b4] hover:underline">
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-[400px] overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-sm text-[#9ca3af]">No new notifications</div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className="border-b border-[#f3f4f6] px-4 py-3 hover:bg-[#f9fafb] cursor-pointer"
                      onClick={() => {
                        markAsRead(n.id);
                        if (n.booking_id) {
                          router.push(`/bookings/${n.booking_id}`);
                          setShowNotifications(false);
                        }
                      }}
                    >
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5 text-base">
                          {n.type === "room_change" ? "🏨" : "🔔"}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-[#111827]">{n.title}</div>
                          <div className="mt-0.5 text-[11px] text-[#6b7280] whitespace-pre-line">{n.message}</div>
                          <div className="mt-1 text-[10px] text-[#9ca3af]">
                            {new Date(n.created_at).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
          {/* Collapse arrow */}
          <button
            suppressHydrationWarning
            onClick={close}
            className="rounded-md p-1.5 text-white/70 hover:bg-white/15 hover:text-white transition-colors"
            title="收合側邊欄"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {renderSection("Transactions", transactionItems)}
        {renderSection("Masters", masterItems)}
        {renderSection("AI Chatbot", aiItems)}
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
            suppressHydrationWarning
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
