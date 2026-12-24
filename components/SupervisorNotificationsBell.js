// components/SupervisorNotificationsBell.js
// Bell icon + unread badge + dropdown (last 5 unread).
// Reads /api/supervisor/notifications; marks read via PATCH.
//
// supervisor_notifications has no `title` column — the heading is
// inferred from the linked ids / message. Click order:
//   result_id → /supervisor/reports/<result_id>
//   user_id   → /supervisor/candidates/<user_id>
//   otherwise → just marks read
//
// Bell button uses the LIGHT variant to match the light supervisor
// header in AppLayout.js.

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/router";
import { supabase } from "../supabase/client";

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
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function headingFor(n) {
  if (n.result_id) return "New report available";
  if (n.assessment_id) return "Assessment update";
  if (n.user_id) return "Candidate update";
  return "Notification";
}

export default function SupervisorNotificationsBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const token = await authToken();
      if (!token) return;
      const resp = await fetch("/api/supervisor/notifications", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json();
      if (resp.ok && data.success) {
        setItems(data.notifications || []);
        setUnread(data.unreadCount || 0);
      }
    } catch {
      /* non-fatal */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 60000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    }
    function onKey(e) { if (e.key === "Escape") setOpen(false); }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function markRead(id) {
    const token = await authToken();
    if (!token) return;
    await fetch("/api/supervisor/notifications", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnread((u) => Math.max(0, u - 1));
  }

  async function markAllRead() {
    const token = await authToken();
    if (!token) return;
    await fetch("/api/supervisor/notifications", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnread(0);
  }

  async function handleItemClick(n) {
    if (!n.is_read) await markRead(n.id);
    setOpen(false);
    if (n.result_id) return router.push(`/supervisor/reports/${n.result_id}`);
    if (n.user_id) return router.push(`/supervisor/candidates/${n.user_id}`);
  }

  const unreadItems = items.filter((n) => !n.is_read).slice(0, 5);
  const shown = unreadItems.length > 0 ? unreadItems : items.slice(0, 5);

  return (
    <div ref={wrapRef} style={styles.wrap}>
      <button
        type="button"
        aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ""}`}
        onClick={() => setOpen((o) => !o)}
        style={styles.bellBtn}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread > 0 && (
          <span style={styles.badge}>{unread > 99 ? "99+" : unread}</span>
        )}
      </button>

      {open && (
        <div style={styles.dropdown} role="menu">
          <div style={styles.dropdownHeader}>
            <span style={styles.dropdownTitle}>Notifications</span>
            {unread > 0 && (
              <button type="button" onClick={markAllRead} style={styles.markAllBtn}>
                Mark all read
              </button>
            )}
          </div>

          {loading && items.length === 0 ? (
            <div style={styles.empty}>Loading…</div>
          ) : shown.length === 0 ? (
            <div style={styles.empty}>You're all caught up.</div>
          ) : (
            <div style={styles.list}>
              {shown.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleItemClick(n)}
                  style={{
                    ...styles.item,
                    background: n.is_read ? "transparent" : "rgba(99,102,241,0.06)",
                  }}
                >
                  <span style={{
                    ...styles.dot,
                    background: n.is_read ? "transparent" : "#6366f1",
                  }} />
                  <span style={styles.itemBody}>
                    <span style={styles.itemTitle}>{headingFor(n)}</span>
                    {n.candidate_name && (
                      <span style={styles.itemCandidate}>{n.candidate_name}</span>
                    )}
                    <span style={styles.itemMessage}>{n.message || "—"}</span>
                    <span style={styles.itemTime}>{timeAgo(n.created_at)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {items.length > shown.length && (
            <div style={styles.footerNote}>
              Showing {shown.length} of {items.length}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const styles = {
  wrap: { position: "relative", display: "inline-block" },
  bellBtn: {
    position: "relative",
    width: 38, height: 38, borderRadius: 10,
    background: "rgba(10,25,41,0.04)",
    border: "1px solid rgba(10,25,41,0.06)",
    color: "#0a1929",
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    cursor: "pointer", padding: 0,
  },
  badge: {
    position: "absolute", top: -4, right: -4,
    minWidth: 18, height: 18, padding: "0 5px",
    borderRadius: 9,
    background: "#ef4444", color: "white",
    fontSize: 10, fontWeight: 800,
    display: "flex", alignItems: "center", justifyContent: "center",
    boxShadow: "0 2px 6px rgba(239,68,68,0.45)",
  },
  dropdown: {
    position: "absolute", top: "calc(100% + 8px)", right: 0,
    width: 340, maxWidth: "92vw",
    background: "white",
    borderRadius: 14,
    border: "1px solid rgba(10,25,41,0.08)",
    boxShadow: "0 12px 40px rgba(10,25,41,0.18)",
    zIndex: 1200,
    overflow: "hidden",
  },
  dropdownHeader: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    padding: "12px 14px",
    borderBottom: "1px solid rgba(10,25,41,0.06)",
    background: "#f8fafc",
  },
  dropdownTitle: { fontSize: 13, fontWeight: 700, color: "#0a1929" },
  markAllBtn: {
    fontSize: 11.5, fontWeight: 700, color: "#4f46e5",
    background: "none", border: "none", cursor: "pointer", padding: 0,
    fontFamily: "inherit",
  },
  list: { maxHeight: 360, overflowY: "auto" },
  item: {
    display: "flex", alignItems: "flex-start", gap: 10,
    width: "100%", textAlign: "left",
    padding: "11px 14px",
    border: "none",
    borderBottom: "1px solid rgba(10,25,41,0.04)",
    cursor: "pointer", fontFamily: "inherit",
  },
  dot: { width: 8, height: 8, borderRadius: "50%", marginTop: 6, flexShrink: 0 },
  itemBody: { display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 },
  itemTitle: { fontSize: 12.5, fontWeight: 700, color: "#0a1929", lineHeight: 1.3 },
  itemCandidate: { fontSize: 11.5, fontWeight: 600, color: "#4f46e5", lineHeight: 1.3 },
  itemMessage: { fontSize: 12, color: "#475569", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" },
  itemTime: { fontSize: 10.5, color: "#94a3b8", fontWeight: 600, marginTop: 2 },
  empty: { padding: "26px 14px", textAlign: "center", fontSize: 12.5, color: "#64748b" },
  footerNote: {
    padding: "8px 14px", fontSize: 11, color: "#94a3b8",
    textAlign: "center", borderTop: "1px solid rgba(10,25,41,0.06)",
  },
};
