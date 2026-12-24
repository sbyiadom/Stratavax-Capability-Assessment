// pages/supervisor/support-inbox.js
// Supervisor support inbox.
// Shows tickets routed to this supervisor (category 'unlock').
// Uses the same API as admin (/api/support/request), which automatically
// scopes GET/PATCH to tickets assigned to the logged-in supervisor.

import { useEffect, useState, useCallback } from "react";
import Head from "next/head";
import Link from "next/link";
import { supabase } from "../../supabase/client";
import AppLayout from "../../components/AppLayout";

async function authToken() {
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

function timeAgo(iso) {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const FILTERS = [
  { key: "open", label: "Open" },
  { key: "resolved", label: "Resolved" },
  { key: "all", label: "All" },
];

export default function SupervisorSupportInboxPage() {
  const [filter, setFilter] = useState("open");
  const [requests, setRequests] = useState([]);
  const [counts, setCounts] = useState({ open: 0, resolved: 0, total: 0 });
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [updating, setUpdating] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = await authToken();
      if (!token) {
        setError("Not authenticated");
        setLoading(false);
        return;
      }
      const resp = await fetch(`/api/support/request?status=${filter}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        throw new Error(data.error || "Failed to load support requests");
      }
      setRequests(data.requests || []);
      setCounts(data.counts || { open: 0, resolved: 0, total: 0 });
      setLoading(false);
    } catch (e) {
      setError(e.message || "Failed to load support requests");
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setResolutionNote("");
  }, [selectedId]);

  const selected = requests.find((r) => r.id === selectedId) || null;

  async function updateStatus(id, status) {
    if (updating) return;
    setUpdating(true);
    try {
      const token = await authToken();
      if (!token) return;
      const resp = await fetch("/api/support/request", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ id, status, resolutionNote }),
      });
      const data = await resp.json();
      if (resp.ok && data.success) {
        setResolutionNote("");
        await load();
      } else {
        alert(data.error || "Update failed");
      }
    } finally {
      setUpdating(false);
    }
  }

  return (
    <AppLayout>
      <Head>
        <title>Support Inbox | Supervisor | Stratavax</title>
      </Head>
      <div style={styles.page}>
        <header style={styles.pageHead}>
          <div>
            <h1 style={styles.title}>Support Inbox</h1>
            <p style={styles.subtitle}>
              Requests routed to you by your candidates (e.g., assessment unlocks).
            </p>
          </div>
          <div style={styles.counts}>
            <span style={{ ...styles.countPill, background: "rgba(245,158,11,0.12)", color: "#b45309" }}>
              Open {counts.open}
            </span>
            <span style={{ ...styles.countPill, background: "rgba(34,197,94,0.12)", color: "#166534" }}>
              Resolved {counts.resolved}
            </span>
            <span style={{ ...styles.countPill, background: "rgba(99,102,241,0.12)", color: "#4338ca" }}>
              Total {counts.total}
            </span>
          </div>
        </header>

        <div style={styles.filters}>
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                style={{
                  ...styles.filterChip,
                  background: active ? "#0a1929" : "white",
                  color: active ? "white" : "#334155",
                  borderColor: active ? "#0a1929" : "rgba(10,25,41,0.12)",
                }}
              >
                {f.label}
              </button>
            );
          })}
          <button type="button" onClick={load} style={styles.refreshBtn}>
            Refresh
          </button>
          <Link href="/supervisor" style={styles.backLink}>
            Back to Dashboard
          </Link>
        </div>

        {error && <div style={styles.errorBox}>{error}</div>}

        <div style={styles.grid}>
          {/* List Panel */}
          <div style={styles.listPanel}>
            {loading ? (
              <div style={styles.empty}>Loading…</div>
            ) : requests.length === 0 ? (
              <div style={styles.empty}>No {filter} requests.</div>
            ) : (
              requests.map((r) => {
                const active = r.id === selectedId;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    style={{
                      ...styles.listItem,
                      background: active ? "rgba(99,102,241,0.08)" : "transparent",
                      borderLeft: active ? "3px solid #4f46e5" : "3px solid transparent",
                    }}
                  >
                    <div style={styles.listTopRow}>
                      <span style={styles.listSubject}>{r.subject}</span>
                      <span
                        style={{
                          ...styles.statusPill,
                          background:
                            r.status === "resolved"
                              ? "rgba(34,197,94,0.14)"
                              : "rgba(245,158,11,0.14)",
                          color: r.status === "resolved" ? "#166534" : "#b45309",
                        }}
                      >
                        {r.status}
                      </span>
                    </div>
                    <div style={styles.listMeta}>
                      <span>{r.user_name || "Unknown"}</span>
                      <span style={styles.dot}>·</span>
                      <span>{r.category || "general"}</span>
                      <span style={styles.dot}>·</span>
                      <span>{timeAgo(r.created_at)}</span>
                    </div>
                    <div style={styles.listPreview}>{r.message}</div>
                  </button>
                );
              })
            )}
          </div>

          {/* Detail Panel */}
          <div style={styles.detailPanel}>
            {!selected ? (
              <div style={styles.empty}>Select a request to view details.</div>
            ) : (
              <>
                <div style={styles.detailHead}>
                  <div style={styles.detailEyebrow}>REQUEST</div>
                  <h2 style={styles.detailSubject}>{selected.subject}</h2>
                  <div style={styles.detailMeta}>
                    <span>
                      <strong>From:</strong> {selected.user_name || "Unknown"} &lt;
                      {selected.user_email || "no email"}&gt;
                    </span>
                    <span style={styles.metaSep}>·</span>
                    <span>
                      <strong>Role:</strong> {selected.user_role || "candidate"}
                    </span>
                    <span style={styles.metaSep}>·</span>
                    <span>
                      <strong>Category:</strong> {selected.category || "general"}
                    </span>
                    <span style={styles.metaSep}>·</span>
                    <span>{timeAgo(selected.created_at)}</span>
                  </div>
                </div>

                <div style={styles.detailBody}>{selected.message}</div>

                {selected.status === "resolved" && selected.resolution_note && (
                  <div style={styles.resolvedBox}>
                    <div style={styles.resolvedLabel}>RESOLUTION NOTE</div>
                    <div>{selected.resolution_note}</div>
                  </div>
                )}

                <div style={styles.detailFooter}>
                  {selected.user_email && (
                    <a
                      href={`mailto:${selected.user_email}?subject=${encodeURIComponent(
                        `Re: ${selected.subject}`
                      )}`}
                      style={styles.replyBtn}
                    >
                      Reply by email
                    </a>
                  )}
                  {selected.status !== "resolved" ? (
                    <>
                      <input
                        type="text"
                        value={resolutionNote}
                        onChange={(e) => setResolutionNote(e.target.value)}
                        placeholder="Resolution note (sent to candidate, optional)"
                        style={styles.noteInput}
                      />
                      <button
                        type="button"
                        disabled={updating}
                        onClick={() => updateStatus(selected.id, "resolved")}
                        style={{ ...styles.resolveBtn, opacity: updating ? 0.6 : 1 }}
                      >
                        {updating ? "Resolving…" : "Mark resolved"}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => updateStatus(selected.id, "open")}
                      style={styles.reopenBtn}
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

const styles = {
  page: { maxWidth: 1400, margin: "0 auto", padding: "24px 24px 48px" },
  pageHead: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: 16,
    flexWrap: "wrap",
    marginBottom: 16,
  },
  title: { fontSize: 24, fontWeight: 800, color: "#0a1929", margin: "0 0 4px" },
  subtitle: { fontSize: 13.5, color: "#64748b", margin: 0 },
  counts: { display: "flex", gap: 8, flexWrap: "wrap" },
  countPill: { fontSize: 12, fontWeight: 700, padding: "6px 12px", borderRadius: 50 },
  filters: {
    display: "flex",
    gap: 8,
    marginBottom: 14,
    flexWrap: "wrap",
    alignItems: "center",
  },
  filterChip: {
    padding: "7px 16px",
    borderRadius: 50,
    border: "1px solid",
    fontSize: 12.5,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  refreshBtn: {
    marginLeft: "auto",
    padding: "7px 14px",
    borderRadius: 8,
    background: "#f1f5f9",
    border: "1px solid rgba(10,25,41,0.08)",
    fontSize: 12.5,
    fontWeight: 600,
    color: "#334155",
    cursor: "pointer",
  },
  backLink: {
    padding: "7px 14px",
    borderRadius: 8,
    background: "transparent",
    border: "1px solid rgba(10,25,41,0.12)",
    fontSize: 12.5,
    fontWeight: 600,
    color: "#4f46e5",
    textDecoration: "none",
  },
  errorBox: {
    padding: "10px 14px",
    background: "rgba(239,68,68,0.08)",
    border: "1px solid rgba(239,68,68,0.2)",
    color: "#b91c1c",
    borderRadius: 10,
    marginBottom: 12,
    fontSize: 13,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "minmax(300px, 380px) 1fr",
    gap: 16,
    alignItems: "start",
  },
  listPanel: {
    background: "white",
    borderRadius: 14,
    border: "1px solid rgba(10,25,41,0.08)",
    boxShadow: "0 4px 24px rgba(10,25,41,0.06)",
    overflow: "hidden",
    maxHeight: "calc(100vh - 220px)",
    overflowY: "auto",
  },
  listItem: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
    width: "100%",
    textAlign: "left",
    padding: "12px 14px",
    border: "none",
    borderBottom: "1px solid rgba(10,25,41,0.05)",
    cursor: "pointer",
    fontFamily: "inherit",
  },
  listTopRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    justifyContent: "space-between",
  },
  listSubject: {
    fontSize: 13.5,
    fontWeight: 700,
    color: "#0a1929",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    minWidth: 0,
    flex: 1,
  },
  statusPill: {
    fontSize: 10.5,
    fontWeight: 700,
    padding: "3px 8px",
    borderRadius: 50,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
    flexShrink: 0,
  },
  listMeta: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: 11.5,
    color: "#64748b",
  },
  dot: { color: "#cbd5e1" },
  listPreview: {
    fontSize: 12,
    color: "#475569",
    lineHeight: 1.4,
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
  },
  detailPanel: {
    background: "white",
    borderRadius: 14,
    border: "1px solid rgba(10,25,41,0.08)",
    boxShadow: "0 4px 24px rgba(10,25,41,0.06)",
    padding: "22px 24px",
    minHeight: 320,
  },
  detailHead: { marginBottom: 14 },
  detailEyebrow: {
    fontSize: 10.5,
    fontWeight: 700,
    letterSpacing: "0.12em",
    color: "#94a3b8",
    marginBottom: 6,
  },
  detailSubject: { fontSize: 20, fontWeight: 800, color: "#0a1929", margin: "0 0 8px" },
  detailMeta: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
    fontSize: 12.5,
    color: "#64748b",
  },
  metaSep: { color: "#cbd5e1" },
  detailBody: {
    background: "#f8fafc",
    borderRadius: 10,
    border: "1px solid #e2e8f0",
    padding: "14px 16px",
    fontSize: 14,
    color: "#1e293b",
    lineHeight: 1.6,
    whiteSpace: "pre-wrap",
  },
  resolvedBox: {
    marginTop: 14,
    background: "rgba(34,197,94,0.08)",
    border: "1px solid rgba(34,197,94,0.25)",
    color: "#166534",
    borderRadius: 10,
    padding: "12px 14px",
    fontSize: 13.5,
    lineHeight: 1.5,
  },
  resolvedLabel: {
    fontSize: 10.5,
    fontWeight: 700,
    letterSpacing: "0.12em",
    color: "#16a34a",
    marginBottom: 4,
  },
  detailFooter: {
    display: "flex",
    gap: 10,
    marginTop: 16,
    flexWrap: "wrap",
    alignItems: "center",
  },
  replyBtn: {
    display: "inline-block",
    padding: "10px 18px",
    borderRadius: 9,
    background: "#0a1929",
    color: "white",
    fontWeight: 700,
    fontSize: 13,
    textDecoration: "none",
  },
  noteInput: {
    flex: "1 1 240px",
    padding: "9px 12px",
    borderRadius: 9,
    border: "1px solid rgba(10,25,41,0.14)",
    fontSize: 13,
    outline: "none",
    background: "#f8fafc",
    fontFamily: "inherit",
  },
  resolveBtn: {
    padding: "10px 18px",
    borderRadius: 9,
    background: "linear-gradient(135deg,#16a34a,#22c55e)",
    color: "white",
    border: "none",
    fontWeight: 700,
    fontSize: 13,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  reopenBtn: {
    padding: "10px 18px",
    borderRadius: 9,
    background: "#f1f5f9",
    color: "#334155",
    border: "1px solid rgba(10,25,41,0.1)",
    fontWeight: 700,
    fontSize: 13,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  empty: {
    padding: "24px 16px",
    textAlign: "center",
    color: "#64748b",
    fontSize: 13,
  },
};
