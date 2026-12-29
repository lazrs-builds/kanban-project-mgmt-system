"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "./ThemeToggle";
import { AnnouncementBanner } from "./AnnouncementBanner";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: "grid" },
  { href: "/board", label: "Kanban Board", icon: "columns" },
  { href: "/deadlines", label: "Deadlines", icon: "clock" },
  { href: "/documents", label: "Documents", icon: "file" },
  { href: "/admin", label: "Admin & Groups", icon: "users" },
] as const;

type UserInfo = {
  email: string;
  fullName: string;
  role: string;
};

function NavIcon({ name }: { name: (typeof NAV_ITEMS)[number]["icon"] }) {
  const props = {
    width: 17,
    height: 17,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  switch (name) {
    case "grid":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
        </svg>
      );
    case "columns":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M9 3v18M15 3v18" />
        </svg>
      );
    case "clock":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "file":
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h6" />
        </svg>
      );
    case "users":
      return (
        <svg {...props}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
  }
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);

  useEffect(() => {
    if (pathname === "/login" || pathname === "/signup") return;
    let mounted = true;
    const supabase = createClient();

    async function loadUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !mounted) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, role")
        .eq("id", user.id)
        .single();

      if (!mounted) return;
      setUserInfo({
        email: user.email ?? "",
        fullName: profile?.full_name || user.email?.split("@")[0] || "User",
        role: profile?.role ?? "member",
      });
    }

    loadUser();
    return () => {
      mounted = false;
    };
  }, [pathname]);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUserInfo(null);
    router.push("/login");
    router.refresh();
  }

  if (pathname === "/login" || pathname === "/signup") {
    return (
      <div className="min-h-screen flex flex-col">
        <div className="flex justify-end p-4">
          <ThemeToggle />
        </div>
        <main className="flex-1 flex items-center justify-center px-4 pb-12">
          {children}
        </main>
      </div>
    );
  }

  function renderNavLinks(onNavigate?: () => void) {
    return (
      <nav className="flex flex-col gap-1">
        {NAV_ITEMS.filter((item) => item.href !== "/admin" || userInfo?.role === "admin").map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent-hover)" : "var(--text-muted)",
              }}
            >
              <NavIcon name={item.icon} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  function renderFooter() {
    return (
      <div className="border-t p-4 space-y-3" style={{ borderColor: "var(--border)" }}>
        {userInfo && (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold">{userInfo.fullName}</div>
              <div className="truncate text-[11px] capitalize" style={{ color: "var(--text-muted)" }}>
                {userInfo.role}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="text-xs font-medium hover:underline cursor-pointer shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              Sign out
            </button>
          </div>
        )}
        <div className="flex items-center justify-between">
          {!userInfo && (
            <Link
              href="/login"
              className="text-xs font-medium hover:underline"
              style={{ color: "var(--text-muted)" }}
            >
              Sign in
            </Link>
          )}
          <ThemeToggle />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex">
      <aside
        className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div
          className="flex h-16 items-center gap-2.5 px-5 border-b"
          style={{ borderColor: "var(--border)" }}
        >
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-white"
            style={{ backgroundColor: "var(--accent)" }}
          >
            K
          </span>
          <div className="leading-tight">
            <div className="text-sm font-semibold">Project Tracker</div>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              Groups &amp; Deadlines
            </div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-3">{renderNavLinks()}</div>
        {renderFooter()}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 flex flex-col border-r transform transition-transform duration-200 md:hidden ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div
          className="flex h-16 items-center justify-between px-4 border-b"
          style={{ borderColor: "var(--border)" }}
        >
          <span className="text-sm font-semibold">Project Tracker</span>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
            className="rounded-md p-1.5"
            style={{ color: "var(--text-muted)" }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {renderNavLinks(() => setMobileOpen(false))}
        </div>
        {renderFooter()}
      </aside>

      <div className="flex-1 flex flex-col md:pl-64 min-w-0">
        <header
          className="sticky top-0 z-30 flex h-14 items-center justify-between border-b px-4 md:hidden"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            className="rounded-md p-1.5"
            style={{ color: "var(--text)" }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 6h18M3 12h18M3 18h18" />
            </svg>
          </button>
          <span className="text-sm font-semibold">Project Tracker</span>
          <ThemeToggle />
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
          <AnnouncementBanner />
          {children}
        </main>
      </div>
    </div>
  );
}