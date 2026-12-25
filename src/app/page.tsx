"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const MODULES = [
  {
    href: "/board",
    title: "Kanban Board",
    desc: "Drag-and-drop workflow across To Do, In Progress, Review, and Done.",
    adminOnly: false,
  },
  {
    href: "/deadlines",
    title: "Deadline Views",
    desc: "Upcoming, Due Today, and Overdue filters with clear status indicators.",
    adminOnly: false,
  },
  {
    href: "/documents",
    title: "Documents",
    desc: "Private file uploads via signed URLs and external project links.",
    adminOnly: false,
  },
  {
    href: "/admin",
    title: "Admin & Groups",
    desc: "Create groups of 2+ members, assign projects, and track progress.",
    adminOnly: true,
  },
];

export default function HomePage() {
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const supabase = createClient();

    async function loadRole() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !mounted) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (mounted) {
        setRole(profile?.role ?? "member");
      }
    }

    loadRole();
    return () => {
      mounted = false;
    };
  }, []);

  const visibleModules = MODULES.filter(
    (mod) => !mod.adminOnly || role === "admin"
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
          Database schema, UI shell, and authentication are active.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {visibleModules.map((mod) => (
          <Link
            key={mod.href}
            href={mod.href}
            className="card-surface p-5 transition hover:opacity-90 block"
          >
            <h2 className="text-base font-semibold">{mod.title}</h2>
            <p className="mt-1.5 text-sm" style={{ color: "var(--text-muted)" }}>
              {mod.desc}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}