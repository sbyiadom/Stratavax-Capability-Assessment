// components/NextActionCard.js
// 60px card at the top of the candidate dashboard.
// Answers "what do I do now?" using a strict priority order:
//   1. in-progress          → Resume
//   2. else unblocked/ready → Start
//   3. else all done        → View results
//   4. else all blocked     → Request unlock
//
// "Request unlock" first calls onRequestUnlock (dashboard scrolls to the
// supervisor card). If no handler is passed, it opens a mailto to the
// Stratavax admin so the button is never dead and never 404s.

import { useMemo } from "react";
import { useRouter } from "next/router";

const ADMIN_EMAIL = "stratavaxadmin@gmail.com";

function adminMailto(candidateName) {
  const subject = encodeURIComponent("Assessment unlock request");
  const body = encodeURIComponent(
    `Hi Stratavax team,\n\n` +
    `I'd like to request that my assessments be unlocked so I can continue.\n\n` +
    `Thank you,\n${candidateName || "Candidate"}`
  );
  return `mailto:${ADMIN_EMAIL}?subject=${subject}&body=${body}`;
}

export default function NextActionCard({
  assessments = [],
  selfStatus = null,
  onStart,
  onStartSelf,
  onRequestUnlock,
  candidateName = "Candidate",
}) {
  const router = useRouter();

  const action = useMemo(() => {
    const inProgress = assessments.find((a) => a.status === "in_progress");
    if (inProgress) {
      return {
        kind: "resume",
        label: "Resume assessment",
        detail: inProgress.title || "Continue where you left off",
        cta: "Resume",
        tone: "primary",
        onClick: () => (onStart ? onStart(inProgress.id) : router.push(`/assessment/${inProgress.id}`)),
      };
    }

    const ready = assessments.find((a) => a.status === "unblocked");
    if (ready) {
      return {
        kind: "start",
        label: "Start assessment",
        detail: ready.title || "Begin your next assessment",
        cta: "Start",
        tone: "primary",
        onClick: () => (onStart ? onStart(ready.id) : router.push(`/assessment/${ready.id}`)),
      };
    }

    const allDone =
      assessments.length > 0 &&
      assessments.every((a) => a.status === "completed");
    if (allDone) {
      return {
        kind: "results",
        label: "View results",
        detail: "All assessments complete — review your reports",
        cta: "Open",
        tone: "muted",
        onClick: () => router.push("/candidate/results"),
      };
    }

    const allBlocked =
      assessments.length > 0 &&
      assessments.every((a) => a.status === "blocked");
    if (allBlocked) {
      return {
        kind: "unlock",
        label: "Request unlock",
        detail: "Your assessments are blocked — ask your supervisor to unlock",
        cta: "Request",
        tone: "warning",
        onClick: () => {
          // Let the dashboard handle it (scroll to supervisor card). If the
          // handler is missing, fall back to emailing the admin directly.
          if (onRequestUnlock) return onRequestUnlock();
          if (typeof window !== "undefined") {
            window.location.href = adminMailto(candidateName);
          }
        },
      };
    }

    if (assessments.length === 0) {
      if (selfStatus === "in_progress") {
        return {
          kind: "resume-self",
          label: "Resume self-assessment",
          detail: "Continue your reflection",
          cta: "Resume",
          tone: "primary",
          onClick: () => (onStartSelf ? onStartSelf() : router.push("/candidate/self-assessment/start")),
        };
      }
      if (selfStatus === "not_started") {
        return {
          kind: "start-self",
          label: "Start self-assessment",
          detail: "Begin your reflection",
          cta: "Start",
          tone: "primary",
          onClick: () => (onStartSelf ? onStartSelf() : router.push("/candidate/self-assessment/start")),
        };
      }
    }

    return null;
  }, [assessments, selfStatus, onStart, onStartSelf, onRequestUnlock, candidateName, router]);

  if (!action) return null;

  const tones = {
    primary: { bg: "linear-gradient(135deg,#6366f1,#4f46e5)", color: "#ffffff", shadow: "0 4px 14px rgba(79,70,229,0.35)" },
    muted:   { bg: "#f1f5f9", color: "#0a1929", shadow: "none" },
    warning: { bg: "linear-gradient(135deg,#f59e0b,#d97706)", color: "#ffffff", shadow: "0 4px 14px rgba(217,119,6,0.35)" },
  }[action.tone];

  return (
    <section style={styles.wrap} role="region" aria-label="Next action">
      <div style={styles.left}>
        <span style={styles.iconBox} aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
        <div style={styles.text}>
          <div style={styles.label}>{action.label}</div>
          <div style={styles.detail}>{action.detail}</div>
        </div>
      </div>
      <button
        type="button"
        onClick={action.onClick}
        style={{ ...styles.cta, background: tones.bg, color: tones.color, boxShadow: tones.shadow }}
      >
        {action.cta}
      </button>
    </section>
  );
}

const styles = {
  wrap: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, minHeight: 60, padding: "8px 14px 8px 16px", marginBottom: 14, background: "rgba(255,255,255,0.96)", backdropFilter: "blur(20px)", borderRadius: 14, border: "1px solid rgba(255,255,255,0.6)", boxShadow: "0 4px 24px rgba(10,25,41,0.08)" },
  left: { display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 },
  iconBox: { width: 34, height: 34, borderRadius: 10, background: "rgba(99,102,241,0.10)", color: "#4f46e5", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  text: { display: "flex", flexDirection: "column", minWidth: 0 },
  label: { fontSize: 13.5, fontWeight: 700, color: "#0a1929", lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  detail: { fontSize: 12, color: "#64748b", lineHeight: 1.35, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  cta: { padding: "9px 18px", border: "none", borderRadius: 9, fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", flexShrink: 0, whiteSpace: "nowrap", transition: "transform 120ms ease, opacity 120ms ease" },
};
