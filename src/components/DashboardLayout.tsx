import { useState, useRef, useCallback } from "react";
import { Outlet } from "react-router-dom";
import { SidebarProvider } from "@/components/ui/sidebar";
import DashboardHeader from "@/components/DashboardHeader";
import AppSidebar from "@/components/AppSidebar";

const HEADER_HEIGHT = "3.5rem";
const SCROLL_THRESHOLD = 60;

const DashboardLayout = () => {
  const [headerVisible, setHeaderVisible] = useState(true);
  const lastScrollY = useRef(0);
  const mainRef = useRef<HTMLElement>(null);

  const handleScroll = useCallback(() => {
    const main = mainRef.current;
    if (!main) return;
    const scrollTop = main.scrollTop;
    if (scrollTop <= 0) {
      setHeaderVisible(true);
    } else if (scrollTop > lastScrollY.current && scrollTop > SCROLL_THRESHOLD) {
      setHeaderVisible(false);
    } else if (scrollTop < lastScrollY.current) {
      setHeaderVisible(true);
    }
    lastScrollY.current = scrollTop;
  }, []);

  return (
    <SidebarProvider>
      <div
        className="dashboard-layout min-h-screen flex flex-col w-full min-w-0 bg-slate-50 dark:bg-gradient-to-br dark:from-slate-900 dark:via-slate-900 dark:to-slate-800"
        style={{ ["--header-height" as string]: HEADER_HEIGHT }}
      >
        {/* Header: se oculta al bajar, reaparece al subir */}
        <div
          className={`fixed top-0 left-0 right-0 z-30 w-screen min-w-full transition-transform duration-300 ease-out ${
            headerVisible ? "translate-y-0" : "-translate-y-full"
          }`}
        >
          <DashboardHeader />
        </div>
        {/* Zona debajo del header: barra lateral + contenido */}
        <div
          className="flex flex-1 min-h-0 w-full pt-14"
          style={{ minHeight: "calc(100vh - 3.5rem)" }}
        >
          <AppSidebar />
          <main
            ref={mainRef}
            className="flex-1 min-w-0 p-6 overflow-auto bg-transparent"
            onScroll={handleScroll}
          >
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default DashboardLayout;
