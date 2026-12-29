import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";


export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Missing Supabase server configuration" },
      { status: 500 }
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const now = new Date();
  const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);

  // 1. Fetch all incomplete tasks that have a due_date
  const { data: tasks, error: tasksError } = await supabase
    .from("tasks")
    .select("id, title, due_date, status, project_id, projects(name)")
    .neq("status", "done")
    .not("due_date", "is", null);

  if (tasksError) {
    return NextResponse.json({ error: tasksError.message }, { status: 500 });
  }

  // 2. Fetch currently active announcements
  const { data: activeAlerts, error: alertsError } = await supabase
    .from("announcements")
    .select("id, task_id, type")
    .eq("is_active", true);

  if (alertsError) {
    return NextResponse.json({ error: alertsError.message }, { status: 500 });
  }

  const existingKeys = new Set(
    (activeAlerts ?? []).map((a) => `${a.task_id}:${a.type}`)
  );

  const validKeys = new Set<string>();
  const toInsert: Array<{
    project_id: string;
    task_id: string;
    type: "approaching" | "overdue";
    message: string;
    is_active: boolean;
  }> = [];

  for (const task of tasks ?? []) {
    if (!task.due_date) continue;
    const due = new Date(task.due_date);
    const projectObj = Array.isArray(task.projects)
      ? task.projects[0]
      : (task.projects as { name?: string } | null);
    const projectName = projectObj?.name ?? "Project";

    const formattedDate = due.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    if (due < now) {
      const key = `${task.id}:overdue`;
      validKeys.add(key);
      if (!existingKeys.has(key)) {
        toInsert.push({
          project_id: task.project_id,
          task_id: task.id,
          type: "overdue",
          message: `Overdue: "${task.title}" in ${projectName} was due on ${formattedDate}.`,
          is_active: true,
        });
      }
    } else if (due <= in48Hours) {
      const key = `${task.id}:approaching`;
      validKeys.add(key);
      if (!existingKeys.has(key)) {
        toInsert.push({
          project_id: task.project_id,
          task_id: task.id,
          type: "approaching",
          message: `Due soon: "${task.title}" in ${projectName} is due within 48 hours (${formattedDate}).`,
          is_active: true,
        });
      }
    }
  }

  // 3. Deactivate alerts for tasks that are now done or no longer approaching/overdue
  const staleIds = (activeAlerts ?? [])
    .filter((a) => a.task_id && !validKeys.has(`${a.task_id}:${a.type}`))
    .map((a) => a.id);

  if (staleIds.length > 0) {
    await supabase
      .from("announcements")
      .update({ is_active: false })
      .in("id", staleIds);
  }

  // 4. Insert new active announcements
  if (toInsert.length > 0) {
    const { error: insertError } = await supabase
      .from("announcements")
      .insert(toInsert);

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }
  }

  return NextResponse.json({
    ok: true,
    checked: (tasks ?? []).length,
    inserted: toInsert.length,
    deactivated: staleIds.length,
  });
}
