"use client";

import { ReactNode } from "react";
import { Menu } from "lucide-react";
import { useSidebar } from "./sidebar-context";

export function MainContent({ children }: { children: ReactNode }) {
  const { collapsed, toggle } = useSidebar();

  return (
    <div
      className="flex h-screen flex-col transition-all duration-300"
      style={{ marginLeft: collapsed ? 0 : 260 }}
    >
      {/* Top bar */}
      <header className="flex h-[60px] shrink-0 items-center gap-3 border-b border-border bg-white/90 px-6">
        <button
          onClick={toggle}
          className="rounded-md p-1.5 text-[#6b7280] transition-colors hover:bg-[#f3f4f6] hover:text-[#111827]"
          title={collapsed ? "展開側邊欄" : "收合側邊欄"}
        >
          <Menu className="h-5 w-5" />
        </button>
        <h2 className="text-[15px] font-semibold text-foreground">
          El Nido Go
        </h2>
      </header>
      {/* Page content */}
      <main className="flex-1 overflow-y-auto p-6">{children}</main>
    </div>
  );
}
