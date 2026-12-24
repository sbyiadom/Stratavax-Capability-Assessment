// components/SupervisorContactCard.js
// Renders ONLY when a real supervisor is linked to the candidate.
// No admin fallback card (that was cluttering the dashboard).
// The "Request unlock" button opens /support?category=unlock — the
// candidate submits a request through the support flow, which routes
// it to the right inbox.

import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { supabase } from "../supabase/client";

export default function SupervisorContactCard() {
  const router = useRouter();
  const [supervisor, setSupervisor] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (!token) return;
        const resp = await fetch("/api/candidate/supervisor", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await resp.json();
        if (cancelled) return;
        if (resp.ok && data.success) setSupervisor(data.supervisor || null);
      } catch {
        /* non-fatal */
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  if (!loaded || !supervisor) return null;

  const initial = (supervisor.full_name || "S").charAt(0).toUpperCase();

  return (
    <section style={styles.wrap} aria-label="Your supervisor">
      <div style={styles.left}>
        <div style={styles.avatar} aria-hidden="true">{initial}</div>
        <div style={styles.text}>
          <div style={styles.eyebrow}>YOUR SUPERVISOR</div>
          <div style={styles.name}>{supervisor.full_name}</div>
          {supervisor.email && (
            <a href={`mailto:${supervisor.email}`} style={styles.email}>
              {supervisor.email}
            </a>
          )}
        </div>
      </div>
      <div style={styles.right}>
        <button
          type="button"
          onClick={() => router.push("/support?category=unlock")}
          style={styles.button}
        >
          Request unlock
        </button>
      </div>
    </section>
  );
}

const styles = {
  wrap: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, padding: "10px 14px", marginBottom: 14, background: "rgba(255,255,255,0.96)", backdropFilter: "blur(20px)", borderRadius: 14, border: "1px solid rgba(255,255,255,0.6)", boxShadow: "0 4px 24px rgba(10,25,41,0.08)", flexWrap: "wrap", minHeight: 60 },
  left: { display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 },
  avatar: { width: 36, height: 36, borderRadius: "50%", background: "linear-gradient(135deg,#0a1929,#1a237e)", color: "white", fontWeight: 700, fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  text: { display: "flex", flexDirection: "column", minWidth: 0 },
  eyebrow: { fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: "#94a3b8" },
  name: { fontSize: 13.5, fontWeight: 700, color: "#0a1929", lineHeight: 1.2, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  email: { fontSize: 12, color: "#4f46e5", textDecoration: "none", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  right: { display: "flex", alignItems: "center", gap: 10, flexShrink: 0 },
  button: { padding: "9px 18px", borderRadius: 9, background: "linear-gradient(135deg,#6366f1,#4f46e5)", color: "white", fontSize: 12.5, fontWeight: 700, cursor: "pointer", border: "none", fontFamily: "inherit", whiteSpace: "nowrap", boxShadow: "0 4px 14px rgba(79,70,229,0.35)" },
};
