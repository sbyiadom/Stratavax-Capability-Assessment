// pages/support.js
// Candidate/supervisor support page.
// Replaces the 404 that /support was returning.
// All support is routed to the Stratavax admin:
//   - email: stratavaxadmin@gmail.com
//   - a prefilled mailto link (works without any backend)

import { useState } from "react";
import Head from "next/head";
import Link from "next/link";

const ADMIN_EMAIL = "stratavaxadmin@gmail.com";

export default function SupportPage() {
  const [subject, setSubject] = useState("Support request — Stratavax Assessment Platform");
  const [message, setMessage] = useState("");

  const mailtoHref = `mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message || "Hi Stratavax team,\n\nI need help with:\n\n")}`;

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
          <h1 style={styles.title}>How can we help?</h1>
          <p style={styles.subtitle}>
            Support is handled by the Stratavax admin team. Reach us at
            {" "}<a href={`mailto:${ADMIN_EMAIL}`} style={styles.inlineLink}>{ADMIN_EMAIL}</a>.
          </p>

          <div style={styles.form}>
            <label style={styles.label}>
              Subject
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                style={styles.input}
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
              />
            </label>
            <a href={mailtoHref} style={styles.primaryBtn}>
              Email support
            </a>
          </div>

          <div style={styles.divider} />

          <p style={styles.helpText}>
            Common issues:
          </p>
          <ul style={styles.helpList}>
            <li>An assessment is blocked and needs to be unlocked — your supervisor or the admin can unlock it.</li>
            <li>You can't log in — use the “Reset Password” flow, or email the admin.</li>
            <li>Your supervisor isn't showing on your dashboard — the admin can link your accounts.</li>
          </ul>

          <div style={styles.footerRow}>
            <Link href="/candidate/dashboard" style={styles.secondaryBtn}>Back to dashboard</Link>
            <Link href="/login" style={styles.ghostBtn}>Go to login</Link>
          </div>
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
  inlineLink: { color: "#4f46e5", fontWeight: 600, textDecoration: "none" },
  form: { display: "flex", flexDirection: "column", gap: 12 },
  label: { display: "flex", flexDirection: "column", gap: 6, fontSize: 12, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.06em" },
  input: { padding: "10px 12px", borderRadius: 10, border: "1px solid rgba(10,25,41,0.14)", fontSize: 14, color: "#0a1929", fontWeight: 500, outline: "none", background: "#f8fafc" },
  primaryBtn: { display: "inline-block", textAlign: "center", padding: "12px 20px", borderRadius: 10, background: "linear-gradient(135deg,#6366f1,#4f46e5)", color: "white", fontWeight: 700, fontSize: 14, textDecoration: "none", boxShadow: "0 6px 18px rgba(79,70,229,0.35)", marginTop: 4 },
  divider: { height: 1, background: "rgba(10,25,41,0.08)", margin: "22px 0 16px" },
  helpText: { fontSize: 12, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.06em", margin: "0 0 8px 0" },
  helpList: { margin: "0 0 18px 0", paddingLeft: 18, color: "#475569", fontSize: 13, lineHeight: 1.7 },
  footerRow: { display: "flex", gap: 10, flexWrap: "wrap" },
  secondaryBtn: { display: "inline-block", padding: "9px 16px", borderRadius: 9, background: "#0a1929", color: "white", fontWeight: 600, fontSize: 13, textDecoration: "none" },
  ghostBtn: { display: "inline-block", padding: "9px 16px", borderRadius: 9, background: "transparent", border: "1px solid rgba(10,25,41,0.15)", color: "#334155", fontWeight: 600, fontSize: 13, textDecoration: "none" },
};
