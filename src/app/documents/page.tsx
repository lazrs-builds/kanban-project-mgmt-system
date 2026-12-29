"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type ProjectOption = {
  id: string;
  name: string;
};

type TaskOption = {
  id: string;
  project_id: string;
  title: string;
};

type DocumentItem = {
  id: string;
  project_id: string;
  task_id: string | null;
  title: string;
  doc_type: "file" | "link";
  storage_path: string | null;
  mime_type: string | null;
  file_size: number | null;
  external_url: string | null;
  uploaded_by: string | null;
  created_at: string;
  projects: { name: string } | { name: string }[] | null;
  tasks: { title: string } | { title: string }[] | null;
  uploader:
    | { full_name: string; email: string }
    | { full_name: string; email: string }[]
    | null;
};

const BUCKET_NAME = "project-documents";

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}
export default function DocumentsPage() {
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [tasks, setTasks] = useState<TaskOption[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedProjectFilter, setSelectedProjectFilter] =
    useState<string>("all");

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string>("member");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [mode, setMode] = useState<"file" | "link">("file");
  const [projectId, setProjectId] = useState<string>("");
  const [taskId, setTaskId] = useState<string>("");
  const [title, setTitle] = useState<string>("");
  const [externalUrl, setExternalUrl] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const supabase = createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setLoading(false);
      return;
    }

    setCurrentUserId(user.id);

    const [profileRes, projectsRes, tasksRes, docsRes] = await Promise.all([
      supabase.from("profiles").select("role").eq("id", user.id).single(),
      supabase
        .from("projects")
        .select("id, name")
        .order("name", { ascending: true }),
      supabase
        .from("tasks")
        .select("id, project_id, title")
        .order("title", { ascending: true }),
      supabase
        .from("documents")
        .select(
          `
          id,
          project_id,
          task_id,
          title,
          doc_type,
          storage_path,
          mime_type,
          file_size,
          external_url,
          uploaded_by,
          created_at,
          projects(name),
          tasks(title),
          uploader:profiles!documents_uploaded_by_fkey(full_name, email)
        `
        )
        .order("created_at", { ascending: false }),
    ]);

    if (profileRes.data?.role) {
      setCurrentUserRole(profileRes.data.role);
    }

    const loadedProjects = (projectsRes.data ?? []) as ProjectOption[];
    setProjects(loadedProjects);
    setProjectId((prev) => prev || loadedProjects[0]?.id || "");
    setTasks((tasksRes.data ?? []) as TaskOption[]);

    if (docsRes.error) {
      setErrorMsg(docsRes.error.message);
    } else {
      setDocuments((docsRes.data ?? []) as DocumentItem[]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const projectTasks = tasks.filter((t) => t.project_id === projectId);

  const canDeleteDocument = (doc: DocumentItem) => {
    if (currentUserRole === "admin" || currentUserRole === "manager") return true;
    return Boolean(currentUserId && doc.uploaded_by === currentUserId);
  };
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!projectId) {
      setErrorMsg("Please select a project.");
      return;
    }

    if (mode === "file" && !selectedFile) {
      setErrorMsg("Please choose a file to upload.");
      return;
    }

    if (mode === "link" && !externalUrl.trim()) {
      setErrorMsg("Please enter a valid external URL.");
      return;
    }

    const finalTitle =
      title.trim() ||
      (mode === "file" && selectedFile ? selectedFile.name : externalUrl.trim());

    setSubmitting(true);
    const supabase = createClient();

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        throw new Error("You must be signed in to add documents.");
      }

      if (mode === "file" && selectedFile) {
        const sanitizedName = selectedFile.name.replace(
          /[^a-zA-Z0-9._-]/g,
          "_"
        );
        const storagePath = `${projectId}/${crypto.randomUUID()}-${sanitizedName}`;

        const { error: uploadError } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(storagePath, selectedFile, {
            contentType: selectedFile.type || "application/octet-stream",
            upsert: false,
          });

        if (uploadError) {
          throw new Error(`Storage upload failed: ${uploadError.message}`);
        }

        const { error: insertError } = await supabase.from("documents").insert({
          project_id: projectId,
          task_id: taskId || null,
          title: finalTitle,
          doc_type: "file",
          storage_path: storagePath,
          mime_type: selectedFile.type || null,
          file_size: selectedFile.size,
          external_url: null,
          uploaded_by: user.id,
        });

        if (insertError) {
          await supabase.storage.from(BUCKET_NAME).remove([storagePath]);
          throw new Error(insertError.message);
        }
      } else {
        let normalizedUrl = externalUrl.trim();
        if (!/^https?:\/\//i.test(normalizedUrl)) {
          normalizedUrl = `https://${normalizedUrl}`;
        }

        const { error: insertError } = await supabase.from("documents").insert({
          project_id: projectId,
          task_id: taskId || null,
          title: finalTitle,
          doc_type: "link",
          storage_path: null,
          mime_type: null,
          file_size: null,
          external_url: normalizedUrl,
          uploaded_by: user.id,
        });

        if (insertError) {
          throw new Error(insertError.message);
        }
      }

      setTitle("");
      setExternalUrl("");
      setTaskId("");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setSuccessMsg(
        mode === "file" ? "File uploaded successfully." : "External link saved."
      );
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save document."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOpenFile(doc: DocumentItem) {
    if (doc.doc_type === "link" && doc.external_url) {
      window.open(doc.external_url, "_blank", "noopener,noreferrer");
      return;
    }

    if (!doc.storage_path) return;
    setOpeningId(doc.id);
    setErrorMsg(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase.storage
        .from(BUCKET_NAME)
        .createSignedUrl(doc.storage_path, 600);

      if (error || !data?.signedUrl) {
        throw new Error(error?.message || "Could not generate signed URL.");
      }

      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to open file.");
    } finally {
      setOpeningId(null);
    }
  }

  async function handleDelete(doc: DocumentItem) {
    if (!window.confirm(`Delete "${doc.title}"?`)) return;

    setDeletingId(doc.id);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const supabase = createClient();

      if (doc.doc_type === "file" && doc.storage_path) {
        const { error: storageError } = await supabase.storage
          .from(BUCKET_NAME)
          .remove([doc.storage_path]);

        if (storageError) {
          throw new Error(`Storage delete failed: ${storageError.message}`);
        }
      }

      const { error: dbError } = await supabase
        .from("documents")
        .delete()
        .eq("id", doc.id);

      if (dbError) {
        throw new Error(dbError.message);
      }

      setDocuments((prev) => prev.filter((item) => item.id !== doc.id));
      setSuccessMsg("Document deleted.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setDeletingId(null);
    }
  }

  const filteredDocuments =
    selectedProjectFilter === "all"
      ? documents
      : documents.filter((d) => d.project_id === selectedProjectFilter);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
        <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
          Upload private project files (accessed via time-limited signed URLs) or
          share external links.
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: "rgba(239, 68, 68, 0.12)",
            borderColor: "rgba(239, 68, 68, 0.45)",
          }}
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: "rgba(16, 185, 129, 0.12)",
            borderColor: "rgba(16, 185, 129, 0.45)",
          }}
        >
          {successMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="card-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Add Document or Link</h2>
          <div
            className="inline-flex rounded-lg p-1 border"
            style={{
              backgroundColor: "var(--surface-elevated)",
              borderColor: "var(--border)",
            }}
          >
            <button
              type="button"
              onClick={() => setMode("file")}
              className="rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer"
              style={{
                backgroundColor: mode === "file" ? "var(--accent)" : "transparent",
                color: mode === "file" ? "#ffffff" : "var(--text-muted)",
              }}
            >
              Upload File
            </button>
            <button
              type="button"
              onClick={() => setMode("link")}
              className="rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer"
              style={{
                backgroundColor: mode === "link" ? "var(--accent)" : "transparent",
                color: mode === "link" ? "#ffffff" : "var(--text-muted)",
              }}
            >
              External Link
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="doc-project"
              className="block text-xs font-medium mb-1"
              style={{ color: "var(--text-muted)" }}
            >
              Project *
            </label>
            <select
              id="doc-project"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setTaskId("");
              }}
              required
              disabled={projects.length === 0}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: "var(--surface-elevated)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              {projects.length === 0 ? (
                <option value="">No accessible projects</option>
              ) : (
                projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="doc-task"
              className="block text-xs font-medium mb-1"
              style={{ color: "var(--text-muted)" }}
            >
              Related Task (Optional)
            </label>
            <select
              id="doc-task"
              value={taskId}
              onChange={(e) => setTaskId(e.target.value)}
              disabled={projectTasks.length === 0}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: "var(--surface-elevated)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              <option value="">None (Project-level)</option>
              {projectTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="doc-title"
              className="block text-xs font-medium mb-1"
              style={{ color: "var(--text-muted)" }}
            >
              Title {mode === "file" ? "(Optional — defaults to filename)" : "*"}
            </label>
            <input
              id="doc-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                mode === "file"
                  ? "e.g., Architecture Spec v2"
                  : "e.g., Figma Design Prototype"
              }
              required={mode === "link"}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: "var(--surface-elevated)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            />
          </div>

          {mode === "file" ? (
            <div>
              <label
                htmlFor="doc-file"
                className="block text-xs font-medium mb-1"
                style={{ color: "var(--text-muted)" }}
              >
                File *
              </label>
              <input
                key="file-input"
                id="doc-file"
                ref={fileInputRef}
                type="file"
                required
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-lg border px-3 py-1.5 text-sm file:mr-3 file:rounded-md file:border-0 file:px-2.5 file:py-1 file:text-xs file:font-medium"
                style={{
                  backgroundColor: "var(--surface-elevated)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>
          ) : (
            <div>
              <label
                htmlFor="doc-url"
                className="block text-xs font-medium mb-1"
                style={{ color: "var(--text-muted)" }}
              >
                URL *
              </label>
              <input
                key="url-input"
                id="doc-url"
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://google.com..."
                required
                className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                style={{
                  backgroundColor: "var(--surface-elevated)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || projects.length === 0}
            className="rounded-lg px-4 py-2 text-sm font-medium text-white transition disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: "var(--accent)" }}
          >
            {submitting
              ? mode === "file"
                ? "Uploading..."
                : "Saving..."
              : mode === "file"
              ? "Upload File"
              : "Add Link"}
          </button>
        </div>
      </form>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">
            Shared Resources ({filteredDocuments.length})
          </h2>

          <div className="flex items-center gap-2">
            <label
              htmlFor="doc-project-filter"
              className="text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              Project:
            </label>
            <select
              id="doc-project-filter"
              value={selectedProjectFilter}
              onChange={(e) => setSelectedProjectFilter(e.target.value)}
              className="rounded-lg border px-3 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              <option value="all">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div
            className="card-surface p-6 text-sm"
            style={{ color: "var(--text-muted)" }}
          >
            Loading documents...
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div
            className="card-surface p-6 text-sm"
            style={{ color: "var(--text-muted)" }}
          >
            No documents or links shared yet for this selection.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {filteredDocuments.map((doc) => {
              const proj = getSingle(doc.projects);
              const task = getSingle(doc.tasks);
              const uploader = getSingle(doc.uploader);
              const uploaderName =
                uploader?.full_name || uploader?.email || "Team member";
              const sizeLabel = formatBytes(doc.file_size);

              return (
                <div
                  key={doc.id}
                  className="card-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent-hover)",
                        }}
                      >
                        {doc.doc_type === "file"
                          ? "Private File"
                          : "External Link"}
                      </span>
                      <span className="font-medium truncate">{doc.title}</span>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {proj?.name && <span>Project: {proj.name}</span>}
                      {task?.title && <span>• Task: {task.title}</span>}
                      <span>• Added by {uploaderName}</span>
                      {sizeLabel && <span>• {sizeLabel}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenFile(doc)}
                      disabled={openingId === doc.id}
                      className="rounded-lg px-3 py-1.5 text-xs font-medium text-white transition disabled:opacity-50 cursor-pointer"
                      style={{ backgroundColor: "var(--accent)" }}
                    >
                      {openingId === doc.id
                        ? "Generating link..."
                        : doc.doc_type === "file"
                        ? "Open / Download"
                        : "Visit Link"}
                    </button>

                    {canDeleteDocument(doc) && (
                      <button
                        type="button"
                        onClick={() => handleDelete(doc)}
                        disabled={deletingId === doc.id}
                        className="rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:opacity-80 disabled:opacity-50 cursor-pointer"
                        style={{
                          borderColor: "rgba(239, 68, 68, 0.45)",
                          color: "#ef4444",
                          backgroundColor: "transparent",
                        }}
                      >
                        {deletingId === doc.id ? "Deleting..." : "Delete"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
