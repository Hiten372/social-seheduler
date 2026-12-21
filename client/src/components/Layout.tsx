import { Navigate, Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import { useState } from "react";
import { MenuIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const pageTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/accounts": "Accounts",
  "/schedule": "Scheduler",
  "/ai-composer": "AI Composer",
};

const Layout = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const { pathname } = useLocation();
  const title = pageTitles[pathname] || "Social Scheduler";

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <div className="size-8 border-4 border-red-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return (
    <div className="flex h-dvh bg-slate-50">
      {/* mobile overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      <Sidebar isOpen={isMobileMenuOpen} setIsOpen={setIsMobileMenuOpen} />
      <div className="min-w-0 flex-1 flex flex-col overflow-hidden">
        {/* top bar */}
        <header className="h-16 shrink-0 bg-white border-b border-slate-200 flex items-center  px-4 md:px-8 gap-4">
          <button
            aria-label="Open menu"
            className="lg:hidden p-2 -ml-2 text-slate-500"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          >
            <MenuIcon className="size-6" />
          </button>
          <div>
            <h1 className="text-slate-900">{title}</h1>
            <p className="text-sm text-slate-400 hidden sm:block">
              Manage and automate your social media presence
            </p>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-auto p-4 sm:p-6 xl:p-8 2xl:p-12">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default Layout;
