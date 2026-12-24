// pages/support.js
// Support form with specific categories.
// Routing (server-side, POST /api/support/request):
//   unlock                                      → the candidate's supervisor (fallback: admin)
//   password / system / assessment / supervisor / general → admin
//
// Reads ?category=... from the URL to preselect a category.

import { useState, useEffect } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Link from "next/link";
import { supabase } from "../supabase/client";

const ADMIN_EMAIL = "stratavaxadmin@gmail.com";

const CATEGORIES = [
  { value: "unlock",     label: "Unlock an assessment",       hint: "Routed to your supervisor" },
  { value: "password",   label: "Password / login problem",   hint: "Routed to Stratavax admin" },
  { value: "system",     label: "System issue / bug",         hint: "Routed to Stratavax admin" },
  { value: "assessment", label: "Assessment content issue",   hint: "Routed to Stratavax admin" },
  { value: "supervisor", label: "Supervisor link issue",      hint: "Routed to Stratavax admin" },
  { value: "general",    label: "General question",           hint: "Routed to Stratavax admin" },
];

export default function SupportPage() {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("unlock");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [fallbackHref, setFallbackHref] = useState(null);

  // Preselect category from ?category=... (e.g. /support?category=unlock)
  useEffect(() => {
    const q = router.query.category;
    const value = Array.isArray(q) ? q[0] : q;
    if (value && CATEGORIES.some((c) => c.value === value)) {
      setCategory(value);
    }
  }, [router.query.category]);

  const selectedCategory = CATEGORIES.find((c) => c.value === category);

  function buildMailto() {
    const s = subject || "Support request — Stratavax Assessment Platform";
    const b = message || "Hi Stratavax team,\n\nI need help with:\n\n";
    return `mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent(s)}&body=${encodeURIComponent(b)}`;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (sending) return;
    setError(null);

    if (!subject.trim() || !message.trim()) {
      setError("Please enter a subject and a message.");
      return;
    }

    setSending(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token || null;

      const resp = await fetch("/api/support/request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          subject,
          message,
          category,
          page: typeof window !== "undefined" ? window.location.pathname : "",
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.success) {
        setFallbackHref(buildMailto());
        setError(
          (data.error || "Could not submit the request to the platform.") +
          " You can still email us directly using the button below."
        );
      } else {
        setResult({ routedTo: data.routedTo, emailSent: data.emailSent, id: data.id });
      }
    } catch (err) {
      setFallbackHref(buildMailto());
      setError("Could not reach the platform. You can still email us directly using the button below.");
    } finally {
      setSending(false);
    }
  }

  const routedLabel =
    result?.routedTo === "supervisor" ? "your supervisor" : "the Stratavax admin team";

  return (
    <>
      <Head><title>Support | Stratavax</title></Head>
      <div style={styles.page}>
        <div style={styles.background} />
        <div style={styles.overlay} />
        <div style={styles.card}>
          <div style={styles.brandRow}>
            <span style={styles.brandMark}>S</span>
            <span style={styles.brandName}>STRATAVAX</span>
          </div>

          {result ? (
            <>
              <h1 style={styles.title}>Request received</h1>
              <p style={styles.subtitle}>
                Your request has been routed to <strong>{routedLabel}</strong>.
                {result.emailSent
                  ? " A notification email has been sent."
                  : " (Email notification could not be sent, but the request is saved and visible in the inbox.)"}
                {" "}You’ll be notified when it’s resolved.
              </p>
              <div style={styles.footerRow}>
                <Link href="/candidate/dashboard" style={styles.secondaryBtn}>Back to dashboard</Link>
                <Link href="/support" style={styles.ghostBtn}>Submit another</Link>
              </div>
            </>
          ) : (
            <>
              <h1 style={styles.title}>How can we help?</h1>
              <p style={styles.subtitle}>
                Pick the type of request — we’ll route it to the right person
                (your supervisor for unlocks, the admin team for everything else).
              </p>

              <form onSubmit={handleSubmit} style={styles.form}>
                <label style={styles.label}>
                  Type of request
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    style={styles.input}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                  <span style={styles.hint}>{selectedCategory?.hint}</span>
                </label>
                <label style={styles.label}>
                  Subject
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Briefly, what do you need help with?"
                    style={styles.input}
                    maxLength={200}
                  />
                </label>
                <label style={styles.label}>
                  Message
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={5}
                    placeholder="Describe what you need help with…"
                    style={{ ...styles.input, resize: "vertical", fontFamily: "inherit" }}
                    maxLength={5000}
                  />
                </label>

                {error && <div style={styles.errorBox}>{error}</div>}

                <div style={styles.actionRow}>
                  <button type="submit" disabled={sending} style={{ ...styles.primaryBtn, opacity: sending ? 0.7 : 1 }}>
                    {sending ? "Sending…" : "Send request"}
                  </button>
                  {fallbackHref && (
                    <a href={fallbackHref} style={styles.secondaryBtn}>Email admin instead</a>
                  )}
                </div>
              </form>

              <div style={styles.divider} />
              <p style={styles.helpText}>Where do my requests go?</p>
              <ul style={styles.helpList}>
                <li><strong>Unlock an assessment</strong> → your supervisor.</li>
                <li><strong>Password / login, system, assessment content, supervisor link issues, general</strong> → the Stratavax admin team.</li>
              </ul>

              <div style={styles.footerRow}>
                <Link href="/candidate/dashboard" style={styles.ghostBtn}>Back to dashboard</Link>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

const styles = {
  page: { position: "relative", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, boxSizing: "border-box", background: "#0a1929" },
  background: { position: "fixed", inset: 0, backgroundImage: "url(/images/dashboard1-bg.jpg)", backgroundSize: "cover", backgroundPosition: "center", filter: "blur(3px) saturate(1.05)", transform: "scale(1.04)", zIndex: 0 },
  overlay: { position: "fixed", inset: 0, background: "linear-gradient(180deg, rgba(10,25,41,0.82), rgba(10,25,41,0.92))", zIndex: 0 },
  card: { position: "relative", zIndex: 1, width: "100%", maxWidth: 560, background: "white", borderRadius: 18, padding: "32px 32px 28px", boxShadow: "0 24px 80px rgba(0,0,0,0.45)" },
  brandRow: { display: "flex", alignItems: "center", gap: 10, marginBottom: 20 },
  brandMark: { width: 34, height: 34, borderRadius: 9, background: "linear-gradient(135deg,#6366f1,#4f46e5)", color: "white", fontWeight: 800, fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center" },
  brandName: { fontSize: 16, fontWeight: 800, letterSpacing: "0.14em", color: "#0a1929" },
  title: { fontSize: 24, fontWeight: 800, color: "#0a1929", margin: "0 0 6px 0", lineHeight: 1.25 },
  subtitle: { fontSize: 14, color: "#475569", lineHeight: 1.55, margin: "0 0 20px 0" },
  form: { display: "flex", flexDirection: "column", gap: 12 },
  label: { display: "flex", flexDirection: "column", gap: 6, fontSize: 12, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.06em" },
  hint: { fontSize: 11, fontWeight: 500, color: "#94a3b8", textTransform: "none", letterSpacing: 0, marginTop: 2 },
  input: { padding: "10px 12px", borderRadius: 10, border: "1px solid rgba(10,25,41,0.14)", fontSize: 14, color: "#0a1929", fontWeight: 500, outline: "none", background: "#f8fafc" },
  errorBox: { padding: "10px 12px", borderRadius: 10, background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", color: "#b91c1c", fontSize: 13, lineHeight: 1.45 },
  actionRow: { display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 },
  primaryBtn: { display: "inline-block", padding: "12px 20px", borderRadius: 10, background: "linear-gradient(135deg,#6366f1,#4f46e5)", color: "white", fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", fontFamily: "inherit", boxShadow: "0 6px 18px rgba(79,70,229,0.35)" },
  secondaryBtn: { display: "inline-block", padding: "12px 20px", borderRadius: 10, background: "#0a1929", color: "white", fontWeight: 700, fontSize: 14, textDecoration: "none" },
  divider: { height: 1, background: "rgba(10,25,41,0.08)", margin: "22px 0 16px" },
  helpText: { fontSize: 12, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.06em", margin: "0 0 8px 0" },
  helpList: { margin: "0 0 18px 0", paddingLeft: 18, color: "#475569", fontSize: 13, lineHeight: 1.7 },
  footerRow: { display: "flex", gap: 10, flexWrap: "wrap" },
  ghostBtn: { display: "inline-block", padding: "9px 16px", borderRadius: 9, background: "transparent", border: "1px solid rgba(10,25,41,0.15)", color: "#334155", fontWeight: 600, fontSize: 13, textDecoration: "none" },
};
