// components/SupervisorContactCard.js
// Shows the candidate's linked supervisor (name + email + mailto unlock).
// If no supervisor is linked (or the API fails), falls back to a compact
// "Contact Stratavax admin" card so the candidate always has a working path.
// Always renders an element with id="supervisor-contact-card" so the
// NextActionCard's scroll-to behaviour has a target.

import { useEffect, useState } from "react";
import { supabase } from "../supabase/client";

const ADMIN_EMAIL = "stratavaxadmin@gmail.com";

function buildMailto({ to, subject, body }) {
  if (!to) return null;
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export default function SupervisorContactCard({ candidateName = "Candidate" }) {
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

  if (!loaded) {
    return <section id="supervisor-contact-card" style={styles.wrap} aria-label="Your supervisor" />;
  }

  const hasSupervisor = !!supervisor;
  const displayName = hasSupervisor ? (supervisor.full_name || "Your supervisor") : "Stratavax Support";
  const displayEmail = hasSupervisor ? supervisor.email : ADMIN_EMAIL;
  const initial = (displayName || "S").charAt(0).toUpperCase();

  const mailto = buildMailto({
    to: displayEmail,
    subject: "Assessment unlock request",
    body:
      `Hi ${hasSupervisor ? (supervisor.full_name || "there") : "Stratavax team"},\n\n` +
      `I'd like to request that my assessments be unlocked so I can continue.\n\n` +
      `Thank you,\n${candidateName || "Candidate"}`,
  });

  return (
    <section id="supervisor-contact-card" style={styles.wrap} aria-label={hasSupervisor ? "Your supervisor" : "Support contact"}>
      <div style={styles.left}>
        <div style={styles.avatar} aria-hidden="true">{initial}</div>
        <div style={styles.text}>
          <div style={styles.eyebrow}>{hasSupervisor ? "YOUR SUPERVISOR" : "SUPPORT"}</div>
          <div style={styles.name}>{displayName}</div>
          {displayEmail && (
            <a href={`mailto:${displayEmail}`} style={styles.email}>{displayEmail}</a>
          )}
        </div>
      </div>
      <div style={styles.right}>
        {mailto ? (
          <a href={mailto} style={styles.button} title="Opens your email client">Request unlock</a>
        ) : (
          <span style={styles.noEmail}>No email on file</span>
        )}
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
  button: { display: "inline-block", padding: "8px 16px", borderRadius: 9, background: "linear-gradient(135deg,#6366f1,#4f46e5)", color: "white", fontSize: 12.5, fontWeight: 700, textDecoration: "none", whiteSpace: "nowrap", boxShadow: "0 4px 14px rgba(79,70,229,0.35)" },
  noEmail: { fontSize: 12, color: "#94a3b8", fontWeight: 600 },
};
