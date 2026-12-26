"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type UserRole = "admin" | "manager" | "member";
type TaskStatus = "todo" | "in_progress" | "review" | "done";

interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
}

interface Group {
  id: string;
  name: string;
  description: string;
  created_by: string | null;
}

interface GroupMember {
  group_id: string;
  user_id: string;
}

interface Project {
  id: string;
  name: string;
  description: string;
  group_id: string | null;
  created_by: string | null;
}

interface Task {
  id: string;
  project_id: string;
  status: TaskStatus;
  due_date: string | null;
}

type AdminTab = "overview" | "groups" | "projects" | "users";

export default function AdminPage() {
  const supabase = useMemo(() => createClient(), []);

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<AdminTab>("overview");

  // Data
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);

  // Group form state
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);

  // Project form state
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("");
  const [projectDesc, setProjectDesc] = useState("");
  const [projectGroupId, setProjectGroupId] = useState<string>("");

  const loadAdminData = useCallback(async () => {
    const [profilesRes, groupsRes, membersRes, projectsRes, tasksRes] =
      await Promise.all([
        supabase.from("profiles").select("id, email, full_name, role").order("email"),
        supabase.from("groups").select("id, name, description, created_by").order("name"),
        supabase.from("group_members").select("group_id, user_id"),
        supabase
          .from("projects")
          .select("id, name, description, group_id, created_by")
          .order("name"),
        supabase.from("tasks").select("id, project_id, status, due_date"),
      ]);

    const firstError =
      profilesRes.error ||
      groupsRes.error ||
      membersRes.error ||
      projectsRes.error ||
      tasksRes.error;

    if (firstError) {
      setErr(firstError.message);
      return;
    }

    setProfiles((profilesRes.data as Profile[]) ?? []);
    setGroups((groupsRes.data as Group[]) ?? []);
    setGroupMembers((membersRes.data as GroupMember[]) ?? []);
    setProjects((projectsRes.data as Project[]) ?? []);
    setTasks((tasksRes.data as Task[]) ?? []);
  }, [supabase]);

  useEffect(() => {
    let mounted = true;

    async function init() {
      setNowMs(Date.now());

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) {
        if (mounted) {
          setErr(userError.message);
          setLoading(false);
        }
        return;
      }

      if (!user || !mounted) {
        if (mounted) setLoading(false);
        return;
      }

      setCurrentUserId(user.id);
      setEmail(user.email ?? null);

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (!mounted) return;

      if (profileError) {
        setErr(profileError.message);
        setLoading(false);
        return;
      }

      const userRole = profile?.role ?? null;
      setRole(userRole);

      if (userRole === "admin") {
        await loadAdminData();
      }
      if (mounted) setLoading(false);
    }

    init();
    return () => {
      mounted = false;
    };
  }, [supabase, loadAdminData]);

  // Helpers
  const flash = (msg: string) => {
    setErr(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const getGroupMemberIds = (groupId: string) =>
    groupMembers.filter((m) => m.group_id === groupId).map((m) => m.user_id);

  const profileMap = useMemo(() => {
    const map = new Map<string, Profile>();
    profiles.forEach((p) => map.set(p.id, p));
    return map;
  }, [profiles]);

  const groupMap = useMemo(() => {
    const map = new Map<string, Group>();
    groups.forEach((g) => map.set(g.id, g));
    return map;
  }, [groups]);

  // Dashboard metrics
  const stats = useMemo(() => {
    const openTasks = tasks.filter((t) => t.status !== "done");
    const overdueTasks =
      nowMs === null
        ? []
        : openTasks.filter((t) => t.due_date && Date.parse(t.due_date) < nowMs);
    const doneTasks = tasks.filter((t) => t.status === "done");
    const overallPct =
      tasks.length > 0 ? Math.round((doneTasks.length / tasks.length) * 100) : 0;

    return {
      totalGroups: groups.length,
      totalProjects: projects.length,
      openTasks: openTasks.length,
      overdueTasks: overdueTasks.length,
      totalTasks: tasks.length,
      overallPct,
    };
  }, [groups, projects, tasks, nowMs]);

  // ---------------- GROUPS CRUD ----------------
  const resetGroupForm = () => {
    setEditingGroupId(null);
    setGroupName("");
    setGroupDesc("");
    setSelectedMemberIds([]);
  };

  const startEditGroup = (group: Group) => {
    setEditingGroupId(group.id);
    setGroupName(group.name);
    setGroupDesc(group.description ?? "");
    setSelectedMemberIds(getGroupMemberIds(group.id));
    setErr(null);
  };

  const toggleMemberSelection = (userId: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);

    const trimmedName = groupName.trim();
    if (!trimmedName) {
      setErr("Group name is required.");
      return;
    }
    if (selectedMemberIds.length < 2) {
      setErr("A group must have at least 2 members.");
      return;
    }

    setBusy(true);
    try {
      let targetGroupId = editingGroupId;

      if (editingGroupId) {
        const { error } = await supabase
          .from("groups")
          .update({ name: trimmedName, description: groupDesc.trim() })
          .eq("id", editingGroupId);
        if (error) throw error;

        // Replace group members
        const { error: delErr } = await supabase
          .from("group_members")
          .delete()
          .eq("group_id", editingGroupId);
        if (delErr) throw delErr;
      } else {
        const { data, error } = await supabase
          .from("groups")
          .insert({
            name: trimmedName,
            description: groupDesc.trim(),
            created_by: currentUserId,
          })
          .select("id")
          .single();
        if (error) throw error;
        targetGroupId = data.id;
      }

      if (targetGroupId) {
        const rows = selectedMemberIds.map((user_id) => ({
          group_id: targetGroupId,
          user_id,
        }));
        const { error: insErr } = await supabase.from("group_members").insert(rows);
        if (insErr) throw insErr;
      }

      await loadAdminData();
      flash(editingGroupId ? "Group updated." : "Group created.");
      resetGroupForm();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Failed to save group.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteGroup = async (group: Group) => {
    if (!confirm(`Delete group "${group.name}"? Assigned projects will be unassigned.`)) {
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("groups").delete().eq("id", group.id);
    if (error) {
      setErr(error.message);
    } else {
      if (editingGroupId === group.id) resetGroupForm();
      await loadAdminData();
      flash("Group deleted.");
    }
    setBusy(false);
  };

  // ---------------- PROJECTS CRUD ----------------
  const resetProjectForm = () => {
    setEditingProjectId(null);
    setProjectName("");
    setProjectDesc("");
    setProjectGroupId("");
  };

  const startEditProject = (project: Project) => {
    setEditingProjectId(project.id);
    setProjectName(project.name);
    setProjectDesc(project.description ?? "");
    setProjectGroupId(project.group_id ?? "");
    setErr(null);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);

    const trimmedName = projectName.trim();
    if (!trimmedName) {
      setErr("Project name is required.");
      return;
    }

    setBusy(true);
    try {
      const payload = {
        name: trimmedName,
        description: projectDesc.trim(),
        group_id: projectGroupId || null,
      };

      if (editingProjectId) {
        const { error } = await supabase
          .from("projects")
          .update(payload)
          .eq("id", editingProjectId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("projects")
          .insert({ ...payload, created_by: currentUserId });
        if (error) throw error;
      }

      await loadAdminData();
      flash(editingProjectId ? "Project updated." : "Project created.");
      resetProjectForm();
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Failed to save project.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProject = async (project: Project) => {
    if (!confirm(`Delete project "${project.name}" and all of its tasks?`)) {
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("projects").delete().eq("id", project.id);
    if (error) {
      setErr(error.message);
    } else {
      if (editingProjectId === project.id) resetProjectForm();
      await loadAdminData();
      flash("Project deleted.");
    }
    setBusy(false);
  };

  // ---------------- USER ROLES ----------------
  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    setErr(null);
    setBusy(true);
    const { error } = await supabase
      .from("profiles")
      .update({ role: newRole })
      .eq("id", userId);

    if (error) {
      setErr(error.message);
    } else {
      setProfiles((prev) =>
        prev.map((p) => (p.id === userId ? { ...p, role: newRole } : p))
      );
      flash("User role updated.");
    }
    setBusy(false);
  };

  // ---------------- RENDER GUARDS ----------------
  if (loading) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">Admin &amp; Groups</h1>
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          Checking access...
        </p>
      </div>
    );
  }

  if (role !== "admin") {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">Admin &amp; Groups</h1>
        <div className="card-surface p-4 text-sm" style={{ color: "var(--text-muted)" }}>
          This area requires the <strong>admin</strong> role. Signed in as{" "}
          <strong>{email ?? "unknown"}</strong>, current role:{" "}
          <strong className="capitalize">{role ?? "none"}</strong>.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Admin &amp; Groups</h1>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Manage teams, assign projects, and control user roles.
          </p>
        </div>

        {/* Tabs */}
        <div
          className="flex flex-wrap gap-1 rounded-lg p-1"
          style={{
            backgroundColor: "var(--surface)",
            border: "1px solid var(--border)",
          }}
        >
          {(
            [
              ["overview", "Overview"],
              ["groups", `Groups (${groups.length})`],
              ["projects", `Projects (${projects.length})`],
              ["users", `Users (${profiles.length})`],
            ] as [AdminTab, string][]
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

      {notice && (
        <div
          className="rounded-lg p-3 text-sm"
          style={{
            backgroundColor: "rgba(34, 197, 94, 0.12)",
            border: "1px solid rgba(34, 197, 94, 0.4)",
            color: "#4ade80",
          }}
        >
          {notice}
        </div>
      )}

      {/* ---------------- OVERVIEW TAB ---------------- */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: "Total Groups", value: stats.totalGroups },
              { label: "Total Projects", value: stats.totalProjects },
              { label: "Open Tasks", value: stats.openTasks },
              { label: "Overdue Tasks", value: stats.overdueTasks, danger: stats.overdueTasks > 0 },
            ].map((card) => (
              <div key={card.label} className="card-surface p-4">
                <p className="text-xs font-medium uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>
                  {card.label}
                </p>
                <p
                  className="mt-2 text-3xl font-semibold"
                  style={{ color: card.danger ? "#f87171" : "var(--text)" }}
                >
                  {card.value}
                </p>
              </div>
            ))}
          </div>

          <div className="card-surface p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Project Completion Progress</h2>
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                Overall: {stats.overallPct}% ({stats.totalTasks} tasks)
              </span>
            </div>

            {projects.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                No projects yet. Create one in the Projects tab.
              </p>
            ) : (
              <div className="space-y-3">
                {projects.map((project) => {
                  const pTasks = tasks.filter((t) => t.project_id === project.id);
                  const done = pTasks.filter((t) => t.status === "done").length;
                  const pct = pTasks.length > 0 ? Math.round((done / pTasks.length) * 100) : 0;
                  const grp = project.group_id ? groupMap.get(project.group_id) : null;

                  return (
                    <div key={project.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <div>
                          <span className="font-medium">{project.name}</span>
                          <span className="ml-2 text-xs" style={{ color: "var(--text-muted)" }}>
                            {grp ? `Group: ${grp.name}` : "Unassigned"}
                          </span>
                        </div>
                        <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                          {done}/{pTasks.length} done ({pct}%)
                        </span>
                      </div>
                      <div
                        className="h-2 w-full overflow-hidden rounded-full"
                        style={{ backgroundColor: "var(--surface-elevated)" }}
                      >
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: "var(--accent)",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- GROUPS TAB ---------------- */}
      {activeTab === "groups" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleSaveGroup} className="card-surface p-5 space-y-4 lg:col-span-5">
            <h2 className="text-base font-semibold">
              {editingGroupId ? "Edit Group" : "Create Group"}
            </h2>

            <div className="space-y-1">
              <label className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                Group Name *
              </label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="e.g. Frontend Squad"
                className="w-full rounded-md px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg)",
                  border: "1px solid var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                Description
              </label>
              <textarea
                rows={2}
                value={groupDesc}
                onChange={(e) => setGroupDesc(e.target.value)}
                placeholder="Optional short description"
                className="w-full rounded-md px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg)",
                  border: "1px solid var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                Members (select at least 2) — {selectedMemberIds.length} selected
              </label>
              <div
                className="max-h-48 space-y-1.5 overflow-y-auto rounded-md p-2"
                style={{
                  backgroundColor: "var(--bg)",
                  border: "1px solid var(--border)",
                }}
              >
                {profiles.map((p) => (
                  <label
                    key={p.id}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={selectedMemberIds.includes(p.id)}
                      onChange={() => toggleMemberSelection(p.id)}
                    />
                    <span className="truncate">
                      {p.full_name || p.email}
                      {p.full_name && (
                        <span className="ml-1 text-xs" style={{ color: "var(--text-muted)" }}>
                          ({p.email})
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </div>
              {profiles.length < 2 && (
                <p className="text-xs text-amber-400">
                  Tip: Sign up a second test user so you can form a 2+ member group.
                </p>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: "var(--accent)" }}
              >
                {editingGroupId ? "Save Changes" : "Create Group"}
              </button>
              {editingGroupId && (
                <button
                  type="button"
                  onClick={resetGroupForm}
                  className="rounded-md px-3 py-2 text-sm"
                  style={{
                    border: "1px solid var(--border)",
                    color: "var(--text-muted)",
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {groups.length === 0 ? (
              <div className="card-surface p-5 text-sm" style={{ color: "var(--text-muted)" }}>
                No groups created yet.
              </div>
            ) : (
              groups.map((g) => {
                const memberIds = getGroupMemberIds(g.id);
                return (
                  <div key={g.id} className="card-surface p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <h3 className="font-semibold">{g.name}</h3>
                      {g.description && (
                        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                          {g.description}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {memberIds.map((uid) => {
                          const m = profileMap.get(uid);
                          return (
                            <span
                              key={uid}
                              className="rounded-full px-2.5 py-0.5 text-xs"
                              style={{
                                backgroundColor: "var(--accent-soft)",
                                color: "var(--text)",
                              }}
                            >
                              {m ? m.full_name || m.email : uid.slice(0, 8)}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => startEditGroup(g)}
                        className="rounded-md px-3 py-1 text-xs font-medium"
                        style={{ border: "1px solid var(--border)" }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(g)}
                        className="rounded-md px-3 py-1 text-xs font-medium text-red-400"
                        style={{ border: "1px solid rgba(239,68,68,0.4)" }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ---------------- PROJECTS TAB ---------------- */}
      {activeTab === "projects" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleSaveProject} className="card-surface p-5 space-y-4 lg:col-span-5">
            <h2 className="text-base font-semibold">
              {editingProjectId ? "Edit Project" : "Create Project"}
            </h2>

            <div className="space-y-1">
              <label className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                Project Name *
              </label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g. Q1 Website Redesign"
                className="w-full rounded-md px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg)",
                  border: "1px solid var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                Description
              </label>
              <textarea
                rows={2}
                value={projectDesc}
                onChange={(e) => setProjectDesc(e.target.value)}
                placeholder="Optional project summary"
                className="w-full rounded-md px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg)",
                  border: "1px solid var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                Assigned Group
              </label>
              <select
                value={projectGroupId}
                onChange={(e) => setProjectGroupId(e.target.value)}
                className="w-full rounded-md px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg)",
                  border: "1px solid var(--border)",
                  color: "var(--text)",
                }}
              >
                <option value="">— Unassigned —</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: "var(--accent)" }}
              >
                {editingProjectId ? "Save Changes" : "Create Project"}
              </button>
              {editingProjectId && (
                <button
                  type="button"
                  onClick={resetProjectForm}
                  className="rounded-md px-3 py-2 text-sm"
                  style={{
                    border: "1px solid var(--border)",
                    color: "var(--text-muted)",
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {projects.length === 0 ? (
              <div className="card-surface p-5 text-sm" style={{ color: "var(--text-muted)" }}>
                No projects created yet.
              </div>
            ) : (
              projects.map((p) => {
                const grp = p.group_id ? groupMap.get(p.group_id) : null;
                return (
                  <div key={p.id} className="card-surface p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <h3 className="font-semibold">{p.name}</h3>
                      {p.description && (
                        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                          {p.description}
                        </p>
                      )}
                      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                        Assigned group:{" "}
                        <strong style={{ color: "var(--text)" }}>
                          {grp ? grp.name : "Unassigned"}
                        </strong>
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => startEditProject(p)}
                        className="rounded-md px-3 py-1 text-xs font-medium"
                        style={{ border: "1px solid var(--border)" }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProject(p)}
                        className="rounded-md px-3 py-1 text-xs font-medium text-red-400"
                        style={{ border: "1px solid rgba(239,68,68,0.4)" }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ---------------- USERS TAB ---------------- */}
      {activeTab === "users" && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border)" }}>
                <th className="px-4 py-3 font-medium" style={{ color: "var(--text-muted)" }}>
                  Name
                </th>
                <th className="px-4 py-3 font-medium" style={{ color: "var(--text-muted)" }}>
                  Email
                </th>
                <th className="px-4 py-3 font-medium" style={{ color: "var(--text-muted)" }}>
                  Role
                </th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => (
                <tr key={p.id} style={{ borderBottom: "1px solid var(--border)" }}>
                  <td className="px-4 py-3 font-medium">
                    {p.full_name || "—"}
                    {p.id === currentUserId && (
                      <span className="ml-2 text-xs" style={{ color: "var(--text-muted)" }}>
                        (you)
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3" style={{ color: "var(--text-muted)" }}>
                    {p.email}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={p.role}
                      disabled={busy || p.id === currentUserId}
                      onChange={(e) => handleRoleChange(p.id, e.target.value as UserRole)}
                      className="rounded-md px-2.5 py-1 text-xs font-medium capitalize disabled:opacity-50"
                      style={{
                        backgroundColor: "var(--bg)",
                        border: "1px solid var(--border)",
                        color: "var(--text)",
                      }}
                    >
                      <option value="admin">admin</option>
                      <option value="manager">manager</option>
                      <option value="member">member</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}