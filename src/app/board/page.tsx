"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { createClient } from "@/lib/supabase/client";

type TaskStatus = "todo" | "in_progress" | "review" | "done";
type TaskPriority = "low" | "medium" | "high" | "urgent";

interface Project {
  id: string;
  name: string;
  group_id: string | null;
}

interface Profile {
  id: string;
  email: string;
  full_name: string;
}

interface Task {
  id: string;
  project_id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  position: number;
  assignee_id: string | null;
  due_date: string | null;
  created_by: string | null;
}

const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: "todo", label: "To Do" },
  { id: "in_progress", label: "In Progress" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

const PRIORITY_STYLES: Record<TaskPriority, { bg: string; color: string }> = {
  low: { bg: "rgba(148, 163, 184, 0.18)", color: "#94a3b8" },
  medium: { bg: "rgba(59, 130, 246, 0.18)", color: "#60a5fa" },
  high: { bg: "rgba(245, 158, 11, 0.18)", color: "#fbbf24" },
  urgent: { bg: "rgba(239, 68, 68, 0.2)", color: "#f87171" },
};

function TaskCard({
  task,
  assigneeLabel,
  onEdit,
}: {
  task: Task;
  assigneeLabel: string | null;
  onEdit: (task: Task) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: task.id, data: { status: task.status } });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    backgroundColor: "var(--surface-elevated)",
    border: "1px solid var(--border)",
  };

  const pStyle = PRIORITY_STYLES[task.priority];

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onEdit(task)}
      className="cursor-grab active:cursor-grabbing rounded-lg p-3 space-y-2 shadow-sm hover:opacity-95"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-medium leading-snug">{task.title}</h3>
        <span
          className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium capitalize"
          style={{ backgroundColor: pStyle.bg, color: pStyle.color }}
        >
          {task.priority}
        </span>
      </div>

      {task.description && (
        <p
          className="line-clamp-2 text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          {task.description}
        </p>
      )}

      <div
        className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]"
        style={{ color: "var(--text-muted)" }}
      >
        <span>{assigneeLabel ? `👤 ${assigneeLabel}` : "Unassigned"}</span>
        {task.due_date && (
          <span>📅 {task.due_date.slice(0, 10)}</span>
        )}
      </div>
    </div>
  );
}

function KanbanColumn({
  id,
  label,
  tasks,
  profileMap,
  onAddTask,
  onEditTask,
}: {
  id: TaskStatus;
  label: string;
  tasks: Task[];
  profileMap: Map<string, Profile>;
  onAddTask: (status: TaskStatus) => void;
  onEditTask: (task: Task) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className="flex min-h-[420px] flex-col rounded-xl p-3 space-y-3 transition-colors"
      style={{
        backgroundColor: "var(--surface)",
        border: isOver ? "1px solid var(--accent)" : "1px solid var(--border)",
      }}
    >
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">{label}</h2>
          <span
            className="rounded-full px-2 py-0.5 text-xs"
            style={{
              backgroundColor: "var(--surface-elevated)",
              color: "var(--text-muted)",
            }}
          >
            {tasks.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onAddTask(id)}
          className="rounded px-2 py-0.5 text-xs font-medium hover:opacity-80"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--text)",
          }}
        >
          + Add
        </button>
      </div>

      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex flex-1 flex-col gap-2.5">
          {tasks.map((task) => {
            const p = task.assignee_id ? profileMap.get(task.assignee_id) : null;
            const assigneeLabel = p ? p.full_name || p.email : null;
            return (
              <TaskCard
                key={task.id}
                task={task}
                assigneeLabel={assigneeLabel}
                onEdit={onEditTask}
              />
            );
          })}
          {tasks.length === 0 && (
            <div
              className="flex flex-1 items-center justify-center rounded-lg border border-dashed p-4 text-xs"
              style={{
                borderColor: "var(--border)",
                color: "var(--text-muted)",
              }}
            >
              Drop tasks here
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  );
}

export default function BoardPage() {
  const supabase = useMemo(() => createClient(), []);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [groupProfiles, setGroupProfiles] = useState<Profile[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");

  const profileMap = useMemo(() => {
    const map = new Map<string, Profile>();
    groupProfiles.forEach((p) => map.set(p.id, p));
    return map;
  }, [groupProfiles]);

  // 1. Load accessible projects
  useEffect(() => {
    let mounted = true;

    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user && mounted) setCurrentUserId(user.id);

      const { data, error } = await supabase
        .from("projects")
        .select("id, name, group_id")
        .order("name");

      if (!mounted) return;
      if (error) {
        setErr(error.message);
        setLoading(false);
        return;
      }

      const list = (data as Project[]) ?? [];
      setProjects(list);

      const urlProject = new URLSearchParams(window.location.search).get("project");
      if (urlProject && list.some((p) => p.id === urlProject)) {
        setSelectedProjectId(urlProject);
      } else if (list.length > 0) {
        setSelectedProjectId(list[0].id);
      }
      setLoading(false);
    }

    init();
    return () => {
      mounted = false;
    };
  }, [supabase]);

  // 2. Load tasks for selected project
  const loadTasks = useCallback(
    async (projectId: string) => {
      const { data, error } = await supabase
        .from("tasks")
        .select(
          "id, project_id, title, description, status, priority, position, assignee_id, due_date, created_by"
        )
        .eq("project_id", projectId)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });

      if (error) {
        setErr(error.message);
      } else {
        setTasks((data as Task[]) ?? []);
      }
    },
    [supabase]
  );

  // 3. Load group members + tasks + Realtime subscription when project changes
  useEffect(() => {
    if (!selectedProjectId) {
      setTasks([]);
      setGroupProfiles([]);
      return;
    }

    const activeProject = projects.find((p) => p.id === selectedProjectId);

    async function loadMembers() {
      if (!activeProject?.group_id) {
        setGroupProfiles([]);
        return;
      }

      const { data: gmRows } = await supabase
        .from("group_members")
        .select("user_id")
        .eq("group_id", activeProject.group_id);

      const userIds = (gmRows ?? []).map((r) => r.user_id);
      if (userIds.length === 0) {
        setGroupProfiles([]);
        return;
      }

      const { data: profs } = await supabase
        .from("profiles")
        .select("id, email, full_name")
        .in("id", userIds)
        .order("email");

      setGroupProfiles((profs as Profile[]) ?? []);
    }

    loadMembers();
    loadTasks(selectedProjectId);

    const channel = supabase
      .channel(`board-tasks-${selectedProjectId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tasks",
          filter: `project_id=eq.${selectedProjectId}`,
        },
        () => {
          loadTasks(selectedProjectId);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedProjectId, projects, supabase, loadTasks]);

  // ---------------- MODAL HANDLERS ----------------
  const openCreateModal = (initialStatus: TaskStatus = "todo") => {
    setEditingTaskId(null);
    setTitle("");
    setDescription("");
    setStatus(initialStatus);
    setPriority("medium");
    setAssigneeId("");
    setDueDate("");
    setErr(null);
    setModalOpen(true);
  };

  const openEditModal = (task: Task) => {
    setEditingTaskId(task.id);
    setTitle(task.title);
    setDescription(task.description ?? "");
    setStatus(task.status);
    setPriority(task.priority);
    setAssigneeId(task.assignee_id ?? "");
    setDueDate(task.due_date ? task.due_date.slice(0, 10) : "");
    setErr(null);
    setModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setErr("Task title is required.");
      return;
    }

    setBusy(true);
    setErr(null);

    const payload = {
      title: trimmed,
      description: description.trim(),
      status,
      priority,
      assignee_id: assigneeId || null,
      due_date: dueDate ? `${dueDate}T23:59:59.000Z` : null,
    };

    try {
      if (editingTaskId) {
        const { error } = await supabase
          .from("tasks")
          .update(payload)
          .eq("id", editingTaskId);
        if (error) throw error;
      } else {
        const colCount = tasks.filter((t) => t.status === status).length;
        const { error } = await supabase.from("tasks").insert({
          ...payload,
          project_id: selectedProjectId,
          position: colCount,
          created_by: currentUserId,
        });
        if (error) throw error;
      }

      setModalOpen(false);
      await loadTasks(selectedProjectId);
    } catch (error: unknown) {
      setErr(error instanceof Error ? error.message : "Failed to save task.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!editingTaskId) return;
    if (!confirm("Delete this task?")) return;

    setBusy(true);
    const { error } = await supabase.from("tasks").delete().eq("id", editingTaskId);
    if (error) {
      setErr(error.message);
    } else {
      setModalOpen(false);
      await loadTasks(selectedProjectId);
    }
    setBusy(false);
  };

  // ---------------- DRAG & DROP ----------------
  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const draggedTask = tasks.find((t) => t.id === activeId);
    if (!draggedTask) return;

    const isColumn = COLUMNS.some((c) => c.id === overId);
    const overTask = tasks.find((t) => t.id === overId);
    const targetStatus: TaskStatus = isColumn
      ? (overId as TaskStatus)
      : overTask
        ? overTask.status
        : draggedTask.status;

    const targetColTasks = tasks
      .filter((t) => t.status === targetStatus && t.id !== activeId)
      .sort((a, b) => a.position - b.position);

    let newIndex = targetColTasks.length;
    if (overTask && overTask.id !== activeId) {
      const overIdx = targetColTasks.findIndex((t) => t.id === overTask.id);
      if (overIdx !== -1) newIndex = overIdx;
    }

    let updatedTargetCol: Task[];
    if (draggedTask.status === targetStatus) {
      const sameCol = tasks
        .filter((t) => t.status === targetStatus)
        .sort((a, b) => a.position - b.position);
      const oldIdx = sameCol.findIndex((t) => t.id === activeId);
      const overIdx = sameCol.findIndex((t) => t.id === overId);
      if (oldIdx === -1 || overIdx === -1 || oldIdx === overIdx) return;
      updatedTargetCol = arrayMove(sameCol, oldIdx, overIdx).map((t, idx) => ({
        ...t,
        position: idx,
      }));
    } else {
      const movedTask: Task = { ...draggedTask, status: targetStatus };
      targetColTasks.splice(newIndex, 0, movedTask);
      updatedTargetCol = targetColTasks.map((t, idx) => ({
        ...t,
        position: idx,
      }));
    }

    // Optimistic UI update
    setTasks((prev) => {
      const others = prev.filter(
        (t) => t.status !== targetStatus && t.id !== activeId
      );
      return [...others, ...updatedTargetCol];
    });

    // Persist to Supabase
    const updates = updatedTargetCol.map((t) =>
      supabase
        .from("tasks")
        .update({ status: t.status, position: t.position })
        .eq("id", t.id)
    );
    const results = await Promise.all(updates);
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      setErr(failed.error.message);
      loadTasks(selectedProjectId);
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">Kanban Board</h1>
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          Loading projects...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Kanban Board</h1>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Drag tasks across columns. Changes sync live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="rounded-md px-3 py-2 text-sm font-medium"
            style={{
              backgroundColor: "var(--surface)",
              border: "1px solid var(--border)",
              color: "var(--text)",
            }}
          >
            {projects.length === 0 ? (
              <option value="">No projects available</option>
            ) : (
              projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))
            )}
          </select>

          {selectedProjectId && (
            <button
              type="button"
              onClick={() => openCreateModal("todo")}
              className="rounded-md px-4 py-2 text-sm font-medium text-white"
              style={{ backgroundColor: "var(--accent)" }}
            >
              + New Task
            </button>
          )}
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

      {projects.length === 0 ? (
        <div className="card-surface p-6 text-sm" style={{ color: "var(--text-muted)" }}>
          You don&apos;t have access to any projects yet. Create a project and assign a group in{" "}
          <strong>Admin &amp; Groups</strong>.
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragEnd={handleDragEnd}
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {COLUMNS.map((col) => {
              const colTasks = tasks
                .filter((t) => t.status === col.id)
                .sort((a, b) => a.position - b.position);
              return (
                <KanbanColumn
                  key={col.id}
                  id={col.id}
                  label={col.label}
                  tasks={colTasks}
                  profileMap={profileMap}
                  onAddTask={openCreateModal}
                  onEditTask={openEditModal}
                />
              );
            })}
          </div>
        </DndContext>
      )}

      {/* Task Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.6)" }}
        >
          <form
            onSubmit={handleSaveTask}
            className="w-full max-w-md rounded-xl p-5 space-y-4 shadow-xl"
            style={{
              backgroundColor: "var(--surface)",
              border: "1px solid var(--border)",
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {editingTaskId ? "Edit Task" : "New Task"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-sm"
                style={{ color: "var(--text-muted)" }}
              >
                ✕
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Build login form"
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
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional details"
                className="w-full rounded-md px-3 py-2 text-sm"
                style={{
                  backgroundColor: "var(--bg)",
                  border: "1px solid var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className="w-full rounded-md px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg)",
                    border: "1px solid var(--border)",
                    color: "var(--text)",
                  }}
                >
                  {COLUMNS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full rounded-md px-3 py-2 text-sm capitalize"
                  style={{
                    backgroundColor: "var(--bg)",
                    border: "1px solid var(--border)",
                    color: "var(--text)",
                  }}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                  Assignee
                </label>
                <select
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="w-full rounded-md px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg)",
                    border: "1px solid var(--border)",
                    color: "var(--text)",
                  }}
                >
                  <option value="">Unassigned</option>
                  {groupProfiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name || p.email}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                  Due Date
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-md px-3 py-2 text-sm"
                  style={{
                    backgroundColor: "var(--bg)",
                    border: "1px solid var(--border)",
                    color: "var(--text)",
                  }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              {editingTaskId ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDeleteTask}
                  className="rounded-md px-3 py-2 text-xs font-medium text-red-400"
                  style={{ border: "1px solid rgba(239, 68, 68, 0.4)" }}
                >
                  Delete
                </button>
              ) : (
                <span />
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-md px-3 py-2 text-sm"
                  style={{
                    border: "1px solid var(--border)",
                    color: "var(--text-muted)",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  style={{ backgroundColor: "var(--accent)" }}
                >
                  {editingTaskId ? "Save" : "Create"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}