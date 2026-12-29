"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type AnnouncementRow = {
  id: string;
  project_id: string;
  task_id: string | null;
  type: "approaching" | "overdue";
  message: string;
  is_active: boolean;
  created_at: string;
};

const STORAGE_KEY = "kanboard_dismissed_announcements";

export function AnnouncementBanner() {
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setDismissedIds(parsed);
      }
    } catch {
      // ignore localStorage errors
    }

    const supabase = createClient();

    const fetchActive = async () => {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) {
        setAnnouncements([]);
        return;
      }

      const { data } = await supabase
        .from("announcements")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (data) {
        setAnnouncements(data as AnnouncementRow[]);
      }
    };

    fetchActive();

    const channel = supabase
      .channel("public-announcements-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "announcements" },
        () => {
          fetchActive();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  if (!mounted) return null;

  const visible = announcements.filter((a) => !dismissedIds.includes(a.id));
  if (visible.length === 0) return null;

  const dismiss = (id: string) => {
    const next = [...dismissedIds, id];
    setDismissedIds(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-2 mb-5" aria-label="Deadline announcements">
      {visible.map((item) => {
        const isOverdue = item.type === "overdue";
        return (
          <div
            key={item.id}
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
            style={{
              backgroundColor: isOverdue
                ? "rgba(239, 68, 68, 0.12)"
                : "rgba(245, 158, 11, 0.14)",
              borderColor: isOverdue
                ? "rgba(239, 68, 68, 0.45)"
                : "rgba(245, 158, 11, 0.45)",
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold uppercase tracking-wide"
                style={{
                  backgroundColor: isOverdue ? "#dc2626" : "#d97706",
                  color: "#ffffff",
                }}
              >
                {isOverdue ? "Overdue" : "Due Soon"}
              </span>
              <span>{item.message}</span>
              <Link
                href={`/board?project=${item.project_id}`}
                className="font-medium underline hover:opacity-80"
                style={{ color: "var(--accent-hover)" }}
              >
                View Board →
              </Link>
            </div>

            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="rounded-lg border px-2.5 py-1 text-xs font-medium transition hover:opacity-80"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface)",
                color: "var(--text)",
              }}
            >
              Dismiss
            </button>
          </div>
        );
      })}
    </div>
  );
}
