"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type TaskStatus = "todo" | "in_progress" | "review" | "done";
type TaskPriority = "low" | "medium" | "high" | "urgent";
type DeadlineTab = "overdue" | "today" | "upcoming";

interface Task {
  id: string;
  project_id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee_id: string | null;
  due_date: string | null;
}

interface Project {
  id: string;
  name: string;
}

interface Profile {
  id: string;
  email: string;
  full_name: string;
}

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "Review",
  done: "Done",
};

const STATUS_STYLES: Record<TaskStatus, { bg: string; color: string }> = {
  todo: { bg: "#475569", color: "#ffffff" },
  in_progress: { bg: "#2563eb", color: "#ffffff" },
  review: { bg: "#7c3aed", color: "#ffffff" },
  done: { bg: "#15803d", color: "#ffffff" },
};

const PRIORITY_STYLES: Record<TaskPriority, { bg: string; color: string }> = {
  low: { bg: "#475569", color: "#ffffff" },
  medium: { bg: "#1d4ed8", color: "#ffffff" },
  high: { bg: "#b45309", color: "#ffffff" },
  urgent: { bg: "#b91c1c", color: "#ffffff" },
};

export default function DeadlinesPage() {
  const supabase = useMemo(() => createClient(), []);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [todayStr, setTodayStr] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DeadlineTab>("overdue");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function load() {
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, "0");
      const dd = String(now.getDate()).padStart(2, "0");
      setTodayStr(`${yyyy}-${mm}-${dd}`);

      const [tasksRes, projectsRes, profilesRes] = await Promise.all([
        supabase
          .from("tasks")
          .select("id, project_id, title, status, priority, assignee_id, due_date")
          .neq("status", "done")
          .not("due_date", "is", null)
          .order("due_date", { ascending: true }),
        supabase.from("projects").select("id, name"),
        supabase.from("profiles").select("id, email, full_name"),
      ]);

      if (!mounted) return;

      const firstError = tasksRes.error || projectsRes.error || profilesRes.error;
      if (firstError) {
        setErr(firstError.message);
      } else {
        setTasks((tasksRes.data as Task[]) ?? []);
        setProjects((projectsRes.data as Project[]) ?? []);
        setProfiles((profilesRes.data as Profile[]) ?? []);
      }
      setLoading(false);
    }

    load();

    // Live sync whenever any task is created, edited, moved to done, or deleted
    const channel = supabase
      .channel("deadlines-tasks-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tasks" },
        () => {
          load();
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const projectMap = useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p) => map.set(p.id, p.name));
    return map;
  }, [projects]);

  const profileMap = useMemo(() => {
    const map = new Map<string, string>();
    profiles.forEach((p) => map.set(p.id, p.full_name || p.email));
    return map;
  }, [profiles]);

  const buckets = useMemo(() => {
    if (!todayStr) {
      return { overdue: [] as Task[], today: [] as Task[], upcoming: [] as Task[] };
    }

    const overdue: Task[] = [];
    const today: Task[] = [];
    const upcoming: Task[] = [];

    for (const task of tasks) {
      if (!task.due_date) continue;
      const dueDateOnly = task.due_date.slice(0, 10);
      if (dueDateOnly < todayStr) {
        overdue.push(task);
      } else if (dueDateOnly === todayStr) {
        today.push(task);
      } else {
        upcoming.push(task);
      }
    }

    return { overdue, today, upcoming };
  }, [tasks, todayStr]);

  const visibleTasks = buckets[activeTab];

  if (loading) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">Deadlines</h1>
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          Loading deadlines...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Deadlines</h1>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Track open tasks by due date. Completed tasks are hidden.
          </p>
        </div>

        {/* Filter Tabs */}
        <div
          className="flex flex-wrap gap-1 rounded-lg p-1"
          style={{
            backgroundColor: "var(--surface)",
            border: "1px solid var(--border)",
          }}
        >
          {(
            [
              ["overdue", `Overdue (${buckets.overdue.length})`],
              ["today", `Due Today (${buckets.today.length})`],
              ["upcoming", `Upcoming (${buckets.upcoming.length})`],
            ] as [DeadlineTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className="rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
              style={
                activeTab === key
                  ? { backgroundColor: "var(--accent)", color: "#ffffff" }
                  : { color: "var(--text-muted)" }
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {err && (
        <div
          className="rounded-lg p-3 text-sm"
          style={{
            backgroundColor: "rgba(239, 68, 68, 0.12)",
            border: "1px solid rgba(239, 68, 68, 0.4)",
            color: "#f87171",
          }}
        >
          {err}
        </div>
      )}

      {visibleTasks.length === 0 ? (
        <div className="card-surface p-6 text-sm" style={{ color: "var(--text-muted)" }}>
          No{" "}
          {activeTab === "today"
            ? "tasks due today"
            : activeTab === "overdue"
              ? "overdue tasks"
              : "upcoming tasks"}
          .
        </div>
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border)" }}>
                <th className="whitespace-nowrap px-4 py-3 font-medium" style={{ color: "var(--text-muted)" }}>
                  Task
                </th>
                <th className="whitespace-nowrap px-4 py-3 font-medium" style={{ color: "var(--text-muted)" }}>
                  Project
                </th>
                <th className="whitespace-nowrap px-4 py-3 font-medium" style={{ color: "var(--text-muted)" }}>
                  Assignee
                </th>
                <th className="whitespace-nowrap px-4 py-3 font-medium" style={{ color: "var(--text-muted)" }}>
                  Status
                </th>
                <th className="whitespace-nowrap px-4 py-3 font-medium" style={{ color: "var(--text-muted)" }}>
                  Priority
                </th>
                <th className="whitespace-nowrap px-4 py-3 font-medium" style={{ color: "var(--text-muted)" }}>
                  Due Date
                </th>
                <th className="whitespace-nowrap px-4 py-3 text-right font-medium" style={{ color: "var(--text-muted)" }}>
                  Board
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleTasks.map((task) => {
                const sStyle = STATUS_STYLES[task.status];
                const pStyle = PRIORITY_STYLES[task.priority];
                return (
                  <tr key={task.id} style={{ borderBottom: "1px solid var(--border)" }}>
                    <td className="px-4 py-3 font-medium">{task.title}</td>
                    <td className="whitespace-nowrap px-4 py-3" style={{ color: "var(--text-muted)" }}>
                      {projectMap.get(task.project_id) ?? "Unknown"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3" style={{ color: "var(--text-muted)" }}>
                      {task.assignee_id ? (profileMap.get(task.assignee_id) ?? "—") : "Unassigned"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className="inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium"
                        style={{ backgroundColor: sStyle.bg, color: sStyle.color }}
                      >
                        {STATUS_LABELS[task.status]}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className="inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
                        style={{ backgroundColor: pStyle.bg, color: pStyle.color }}
                      >
                        {task.priority}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">
                      {task.due_date?.slice(0, 10)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <Link
                        href={`/board?project=${task.project_id}`}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium text-white hover:opacity-90"
                        style={{ backgroundColor: "var(--accent)" }}
                      >
                        Open →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}