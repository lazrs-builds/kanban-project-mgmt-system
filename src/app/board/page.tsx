export default function BoardPage() {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Kanban Board</h1>
      <p className="text-sm" style={{ color: "var(--text-muted)" }}>
        Drag-and-drop columns, task CRUD, and realtime sync will be implemented in Part 2.
      </p>
    </div>
  );
}