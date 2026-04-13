"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";

interface SidebarContextType {
  collapsed: boolean;
  toggle: () => void;
  close: () => void;
}

const SidebarContext = createContext<SidebarContextType>({
  collapsed: true,
  toggle: () => {},
  close: () => {},
});

export function SidebarProvider({ children }: { children: ReactNode }) {
  // Default collapsed on mobile, open on desktop
  const [collapsed, setCollapsed] = useState(true);

  useEffect(() => {
    const isMobile = window.innerWidth < 768;
    setCollapsed(isMobile);
  }, []);

  return (
    <SidebarContext.Provider value={{
      collapsed,
      toggle: () => setCollapsed((c) => !c),
      close: () => setCollapsed(true),
    }}>
      {children}
    </SidebarContext.Provider>
  );
}

export function useSidebar() {
  return useContext(SidebarContext);
}
