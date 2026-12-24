// components/DeadlineBanner.js
// One-line banner at the top of the candidate dashboard when any
// non-completed assessment expires in <= 7 days (or is already expired).
// Renders nothing otherwise.
//
// Props:
//   assessments — array of assessment cards from /api/candidate/dashboard
//                 (each: { id, title, status, expires_at, typeCode, isNationalService })

import { useMemo } from "react";

function daysUntil(expiresAt) {
  if (!expiresAt) return null;
  const now = new Date();
  const expiry = new Date(expiresAt);
  const diff = expiry.getTime() - now.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function shortName(a) {
  if (a?.isNationalService || a?.typeCode === "national_service") return "National Service";
  if (!a?.title) return "Assessment";
  const suffixes = [" Recruitment Assessment", " Technical Assessment", " Competence Assessment", " Assessment"];
  let s = String(a.title).trim();
  for (const suffix of suffixes) {
    if (s.endsWith(suffix)) { s = s.slice(0, -suffix.length).trim(); break; }
  }
  return s || a.title;
}

export default function DeadlineBanner({ assessments = [] }) {
  const summary = useMemo(() => {
    if (!assessments.length) return null;

    const soon = [];
    let expiredCount = 0;

    for (const a of assessments) {
      if (a.status === "completed") continue;
      const d = daysUntil(a.expires_at);
      if (d === null) continue;
      if (d < 0) { expiredCount += 1; continue; }
      if (d <= 7) soon.push({ ...a, days: d });
    }

    if (expiredCount === 0 && soon.length === 0) return null;

    // Sort soonest first
    soon.sort((a, b) => a.days - b.days);

    return { soon, expiredCount };
  }, [assessments]);

  if (!summary) return null;

  const { soon, expiredCount } = summary;

  // Compose the message
  let message;
  if (expiredCount > 0 && soon.length === 0) {
    message = expiredCount === 1
      ? "1 assessment has expired. Contact your supervisor if you need it re-opened."
      : `${expiredCount} assessments have expired. Contact your supervisor if you need them re-opened.`;
  } else if (expiredCount > 0 && soon.length > 0) {
    const first = soon[0];
    message = `${expiredCount} expired · ${shortName(first)} expires in ${first.days === 0 ? "less than a day" : `${first.days} day${first.days === 1 ? "" : "s"}`}${soon.length > 1 ? ` · +${soon.length - 1} more soon` : ""}`;
  } else {
    const first = soon[0];
    const when = first.days === 0 ? "today" : `in ${first.days} day${first.days === 1 ? "" : "s"}`;
    message = soon.length === 1
      ? `${shortName(first)} expires ${when}.`
      : `${shortName(first)} expires ${when} · ${soon.length - 1} more expiring soon.`;
  }

  const tone = expiredCount > 0
    ? { bg: "rgba(220, 38, 38, 0.08)", border: "rgba(220, 38, 38, 0.25)", color: "#b91c1c", iconBg: "#dc2626" }
    : { bg: "rgba(245, 158, 11, 0.10)", border: "rgba(245, 158, 11, 0.30)", color: "#92400e", iconBg: "#f59e0b" };

  return (
    <section
      role="status"
      aria-live="polite"
      style={{
        ...styles.wrap,
        background: tone.bg,
        border: `1px solid ${tone.border}`,
        color: tone.color,
      }}
    >
      <span style={{ ...styles.iconBox, background: tone.iconBg }} aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
          stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      </span>
      <span style={styles.text}>{message}</span>
    </section>
  );
}

const styles = {
  wrap: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "9px 14px",
    marginBottom: 12,
    borderRadius: 10,
    fontSize: 12.5,
    fontWeight: 600,
    lineHeight: 1.4,
  },
  iconBox: {
    width: 24, height: 24, borderRadius: 6,
    display: "flex", alignItems: "center", justifyContent: "center",
    flexShrink: 0,
  },
  text: {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
};
