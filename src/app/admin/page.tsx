"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function AdminPage() {
  const [email, setEmail] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const supabase = createClient();

    async function checkRole() {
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

      setEmail(user.email ?? null);

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (mounted) {
        if (profileError) setErr(profileError.message);
        setRole(profile?.role ?? null);
        setLoading(false);
      }
    }

    checkRole();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold tracking-tight">Admin &amp; Groups</h1>
      {loading ? (
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          Checking access...
        </p>
      ) : err ? (
        <div className="card-surface p-4 text-sm text-red-400">
          Failed to read role for <strong>{email ?? "unknown"}</strong>: {err}
        </div>
      ) : role === "admin" ? (
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          Admin access verified for <strong>{email}</strong>. Group management, project assignment, and overview dashboard will be implemented in Part 2.
        </p>
      ) : (
        <div className="card-surface p-4 text-sm" style={{ color: "var(--text-muted)" }}>
          This area requires the <strong>admin</strong> role. Signed in as{" "}
          <strong>{email ?? "unknown"}</strong>, current role:{" "}
          <strong className="capitalize">{role ?? "none"}</strong>.
        </div>
      )}
    </div>
  );
}