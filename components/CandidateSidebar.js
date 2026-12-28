// components/CandidateSidebar.js
import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/router";
import { supabase } from "../supabase/client";

// ============================================================
// Inline SVG icons
// ============================================================
const Icon = {
  Grid: (props) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
    </svg>
  ),
  Chart: (props) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <path d="M3 20h18" />
      <rect x="5" y="12" width="3.5" height="8" rx="1" />
      <rect x="10.5" y="8" width="3.5" height="12" rx="1" />
      <rect x="16" y="4" width="3.5" height="16" rx="1" />
    </svg>
  ),
  User: (props) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </svg>
  ),
  Shield: (props) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <path d="M12 3l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3z" />
      <path d="M9.5 12.5l1.8 1.8 3.4-3.6" />
    </svg>
  ),
  Help: (props) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.2a2.6 2.6 0 1 1 3.6 2.4c-.7.3-1.1.9-1.1 1.6v.3" />
      <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  ),
  Logout: (props) => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
      <path d="M10 17l-5-5 5-5" />
      <path d="M15 12H5" />
    </svg>
  ),
  Close: (props) => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  ),
  Menu: (props) => (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  ),
  AllAssessments: (props) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  ),
  Ready: (props) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
    </svg>
  ),
  InProgress: (props) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </svg>
  ),
  Completed: (props) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12l3 3 5-6" />
    </svg>
  ),
  Blocked: (props) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M5 5l14 14" />
    </svg>
  ),
  SelfAssessment: (props) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.9 5.8 21.3l2.4-7.4L2 9.4h7.6z" />
    </svg>
  ),
  Training: (props) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round"
      strokeLinejoin="round" {...props}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
      <path d="M8 7h8" />
      <path d="M8 11h8" />
      <path d="M8 15h5" />
    </svg>
  ),
};

// ============================================================
// Nav structure
// ============================================================
const NAV_SECTIONS = [
  {
    label: "MAIN",
    items: [
      { key: "dashboard", label: "Dashboard", href: "/candidate/dashboard", icon: "Grid",  exact: true  },
      { key: "results",   label: "Results",   href: "/candidate/results",   icon: "Chart", exact: false, disabled: true, disabledNote: "Coming soon" },
    ],
  },
  {
    label: "ASSESSMENTS",
    items: [
      { key: "self-assessment", label: "Self-Assessment", href: "/candidate/self-assessment/start", icon: "SelfAssessment", exact: false, special: "self-assessment", dividerAfter: true },
      { key: "all",         label: "All Assessments", href: "/candidate/dashboard?filter=all",         icon: "AllAssessments", exact: false, filterKey: "all", isFilterParent: true },
      { key: "ready",       label: "Ready",           href: "/candidate/dashboard?filter=ready",       icon: "Ready",          exact: false, filterKey: "ready", isFilterChild: true },
      { key: "in_progress", label: "In Progress",     href: "/candidate/dashboard?filter=in_progress", icon: "InProgress",     exact: false, filterKey: "in_progress", isFilterChild: true },
      { key: "completed",   label: "Completed",       href: "/candidate/dashboard?filter=completed",   icon: "Completed",      exact: false, filterKey: "completed", isFilterChild: true },
      { key: "blocked",     label: "Blocked",         href: "/candidate/dashboard?filter=blocked",     icon: "Blocked",        exact: false, filterKey: "blocked", isFilterChild: true },
      { key: "training",    label: "Training",        href: "/candidate/training",                     icon: "Training",       exact: false, special: "training" },
    ],
  },
  {
    label: "ACCOUNT",
    items: [
      { key: "profile", label: "Profile",        href: "/candidate/profile", icon: "User",   exact: false },
      { key: "privacy", label: "Privacy & Data", href: "/candidate/privacy", icon: "Shield", exact: false },
    ],
  },
  {
    label: "SUPPORT",
    items: [
      { key: "help", label: "Help", href: "/support", icon: "Help", exact: false },
    ],
  },
];

function isActive(activePath, item) {
  if (!activePath) return false;
  if (item.exact) return activePath === item.href;
  return activePath === item.href || activePath.startsWith(item.href + "/");
}

function initials(name) {
  if (!name) return "?";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

// ============================================================
// Public: MobileMenuButton
// ============================================================
export function MobileMenuButton({ onClick, visible = true }) {
  if (!visible) return null;
  return (
    <button
      type="button"
      aria-label="Open navigation"
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 40, height: 40,
        borderRadius: 10,
        background: "rgba(10, 25, 41, 0.06)",
        border: "1px solid rgba(10, 25, 41, 0.1)",
        color: "#0a1929",
        cursor: "pointer",
        padding: 0,
        flexShrink: 0,
      }}
    >
      <Icon.Menu />
    </button>
  );
}

// ============================================================
// CandidateSidebar
// ============================================================
export default function CandidateSidebar({
  userName = "Candidate",
  userEmail = "",
  onSignOut,
  activePath,
  onCloseMobile,
  showCloseButton = true,
  filterCounts = null,
  selfAssessmentStatus = null,
}) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [isTablet, setIsTablet] = useState(false);
  const [trainingOpenCount, setTrainingOpenCount] = useState(null);

  useEffect(() => {
    function update() {
      if (typeof window === "undefined") return;
      const w = window.innerWidth;
      setIsTablet(w >= 768 && w < 1024);
    }
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    setCollapsed(isTablet);
  }, [isTablet]);

  // D1: fetch open training count (assigned + in_progress)
  useEffect(() => {
    let cancelled = false;
    async function loadTrainingCount() {
      try {
        const { data: sess } = await supabase.auth.getSession();
        const token = sess?.session?.access_token;
        if (!token) return;
        const res = await fetch("/api/candidate/training-assignments", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!cancelled && data?.success) {
          setTrainingOpenCount(Number(data.openCount || 0));
        }
      } catch (e) {
        // non-fatal
      }
    }
    loadTrainingCount();
    return () => { cancelled = true; };
  }, [router.pathname]);

  const path = activePath || (router ? router.pathname : "");
  const queryFilter = router.query?.filter || null;
  const effectiveCollapsed = collapsed;

  function itemIsActive(item) {
    if (item.special === "self-assessment") {
      return path.startsWith("/candidate/self-assessment");
    }
    if (item.special === "training") {
      return path.startsWith("/candidate/training");
    }
    if (item.filterKey) {
      if (path !== "/candidate/dashboard") return false;
      if (item.filterKey === "all") return !queryFilter || queryFilter === "all";
      return queryFilter === item.filterKey;
    }
    return isActive(path, item);
  }

  const getCount = (key) => {
    if (!filterCounts) return null;
    const v = filterCounts[key];
    return typeof v === "number" ? v : 0;
  };

  return (
    <aside style={{ ...styles.sidebar, width: effectiveCollapsed ? 72 : 260 }}>
      <style jsx>{`
        a:focus-visible, button:focus-visible {
          outline: 2px solid #ffd700;
          outline-offset: -2px;
          border-radius: 10px;
        }
      `}</style>

      <div
        style={{
          ...styles.brand,
          justifyContent: effectiveCollapsed ? "center" : "flex-start",
          padding: effectiveCollapsed ? "20px 0" : "20px 20px",
        }}
      >
        <Link href="/candidate/dashboard" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "white" }}>
          <div style={styles.brandMark}>
            <Image src="/images/stratavax-logo.png" alt="Stratavax" width={28} height={28} priority />
          </div>
          {!effectiveCollapsed && (
            <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.1 }}>
              <span style={styles.brandTitle}>STRATAVAX</span>
              <span style={styles.brandSub}>Assessment Portal</span>
            </div>
          )}
        </Link>

        {showCloseButton && onCloseMobile && (
          <button type="button" aria-label="Close navigation" onClick={onCloseMobile} style={styles.closeBtn}>
            <Icon.Close />
          </button>
        )}
      </div>

      <nav style={styles.nav}>
        {NAV_SECTIONS.map((section) => (
          <div key={section.label} style={styles.navSection}>
            {!effectiveCollapsed && (
              <div style={styles.navSectionLabel}>{section.label}</div>
            )}
            {section.items.map((item) => {
              const active = !item.disabled && itemIsActive(item);
              const IconCmp = Icon[item.icon];
              const isTraining = item.special === "training";
              const count = item.filterKey ? getCount(item.filterKey) : (isTraining ? trainingOpenCount : null);
              const isSelfAssessment = item.special === "self-assessment";
              const isZeroCount = count !== null && count === 0;

              const statusTag = isSelfAssessment && selfAssessmentStatus ? (
                selfAssessmentStatus === "completed" ? "Done"
                : selfAssessmentStatus === "in_progress" ? "Resume"
                : null
              ) : null;

              const content = (
                <>
                  <span
                    style={{
                      ...styles.navIcon,
                      color: active
                        ? "#ffd700"
                        : item.disabled
                        ? "rgba(255,255,255,0.25)"
                        : "rgba(255,255,255,0.7)",
                    }}
                  >
                    {IconCmp ? <IconCmp /> : null}
                  </span>
                  {!effectiveCollapsed && (
                    <span
                      style={{
                        ...styles.navLabel,
                        color: active
                          ? "white"
                          : item.disabled
                          ? "rgba(255,255,255,0.3)"
                          : "rgba(255,255,255,0.75)",
                      }}
                    >
                      {item.label}
                    </span>
                  )}
                  {!effectiveCollapsed && statusTag && (
                    <span
                      style={{
                        ...styles.statusTag,
                        background:
                          selfAssessmentStatus === "completed"
                            ? "rgba(34,197,94,0.22)"
                            : "rgba(251,191,36,0.22)",
                        color:
                          selfAssessmentStatus === "completed"
                            ? "#4ade80"
                            : "#fcd34d",
                        border: `1px solid ${
                          selfAssessmentStatus === "completed"
                            ? "rgba(34,197,94,0.4)"
                            : "rgba(251,191,36,0.4)"
                        }`,
                      }}
                    >
                      {statusTag}
                    </span>
                  )}
                  {!effectiveCollapsed && count !== null && (
                    <span
                      style={{
                        ...styles.countBadge,
                        background: active ? "rgba(255,215,0,0.15)" : "rgba(255,255,255,0.08)",
                        color: active ? "#ffd700" : "rgba(255,255,255,0.7)",
                        opacity: isZeroCount && !active ? 0.55 : 1,
                      }}
                    >
                      {count}
                    </span>
                  )}
                  {!effectiveCollapsed && item.disabled && (
                    <span style={styles.soonTag}>{item.disabledNote}</span>
                  )}
                  {active && !effectiveCollapsed && (
                    <span style={styles.activeBar} />
                  )}
                </>
              );

              const sharedStyle = {
                ...styles.navItem,
                justifyContent: effectiveCollapsed ? "center" : "flex-start",
                background: active ? "rgba(255,255,255,0.10)" : "transparent",
                cursor: item.disabled ? "not-allowed" : "pointer",
                opacity: item.disabled ? 0.7 : isZeroCount && !active ? 0.68 : 1,
                ...(item.isFilterChild && !effectiveCollapsed ? { paddingLeft: 28 } : {}),
              };

              if (item.disabled) {
                return (
                  <div key={item.key} style={sharedStyle} title={effectiveCollapsed ? `${item.label} — ${item.disabledNote}` : undefined}>
                    {content}
                  </div>
                );
              }

              return (
                <div key={item.key}>
                  <Link
                    href={item.href}
                    style={sharedStyle}
                    title={effectiveCollapsed ? item.label : undefined}
                    onClick={() => {
                      if (onCloseMobile && typeof window !== "undefined" && window.innerWidth < 768) {
                        onCloseMobile();
                      }
                    }}
                    onMouseEnter={(e) => {
                      if (!active) e.currentTarget.style.background = "rgba(255,255,255,0.05)";
                    }}
                    onMouseLeave={(e) => {
                      if (!active) e.currentTarget.style.background = "transparent";
                    }}
                  >
                    {content}
                  </Link>
                  {item.dividerAfter && !effectiveCollapsed && (
                    <div style={styles.hairline} />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </nav>

      <div
        style={{
          ...styles.userBlock,
          padding: effectiveCollapsed ? "14px 0" : "14px 16px",
          alignItems: effectiveCollapsed ? "center" : "stretch",
        }}
      >
        {!effectiveCollapsed ? (
          <>
            <div style={styles.userRow}>
              <div style={styles.avatar}>{initials(userName)}</div>
              <div style={styles.userMeta}>
                <div style={styles.userName} title={userName}>{userName}</div>
                {userEmail ? <div style={styles.userEmail} title={userEmail}>{userEmail}</div> : null}
              </div>
            </div>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                style={styles.signOutBtn}
                onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; e.currentTarget.style.color = "white"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.03)"; e.currentTarget.style.color = "rgba(255,255,255,0.75)"; }}
              >
                <Icon.Logout />
                <span>Sign Out</span>
              </button>
            )}
          </>
        ) : (
          <div style={styles.avatar} title={`${userName}${userEmail ? " — " + userEmail : ""}`}>
            {initials(userName)}
          </div>
        )}
      </div>
    </aside>
  );
}

// ============================================================
// Styles
// ============================================================
const styles = {
  sidebar: {
    display: "flex",
    flexDirection: "column",
    height: "100%",
    background: "linear-gradient(180deg, #0a1929 0%, #0f172a 55%, #1a237e 100%)",
    color: "white",
    boxShadow: "4px 0 24px rgba(0,0,0,0.18)",
    transition: "width 200ms ease",
    overflow: "hidden",
  },
  brand: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    borderBottom: "1px solid rgba(255,255,255,0.06)", minHeight: 68, gap: 8,
  },
  brandMark: {
    width: 36, height: 36, borderRadius: 10,
    background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)",
    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
  },
  brandTitle: { fontSize: 13, fontWeight: 700, letterSpacing: "0.12em", color: "white" },
  brandSub: { fontSize: 10, color: "rgba(255,255,255,0.45)", letterSpacing: "0.04em", marginTop: 2 },
  closeBtn: {
    background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
    color: "white", width: 36, height: 36, borderRadius: 8, cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center", padding: 0, flexShrink: 0,
  },
  nav: { flex: 1, overflowY: "auto", padding: "12px 0", display: "flex", flexDirection: "column", gap: 18 },
  navSection: { display: "flex", flexDirection: "column", gap: 2, padding: "0 10px" },
  navSectionLabel: { fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: "rgba(255,255,255,0.35)", padding: "8px 10px 6px" },
  navItem: {
    position: "relative", display: "flex", alignItems: "center", gap: 12,
    padding: "10px 12px", borderRadius: 10, textDecoration: "none",
    transition: "background 150ms ease, opacity 150ms ease", overflow: "hidden", minHeight: 42,
  },
  navIcon: { display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, width: 20, transition: "color 150ms ease" },
  navLabel: { fontSize: 13.5, fontWeight: 500, letterSpacing: "0.01em", whiteSpace: "nowrap", flex: 1, transition: "color 150ms ease" },
  countBadge: { fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 50, flexShrink: 0, minWidth: 22, textAlign: "center", transition: "all 150ms ease" },
  statusTag: { fontSize: 9.5, fontWeight: 700, padding: "2px 6px", borderRadius: 4, flexShrink: 0, textTransform: "uppercase", letterSpacing: "0.04em" },
  soonTag: {
    fontSize: 9, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase",
    color: "rgba(255,215,0,0.85)", background: "rgba(255,215,0,0.1)",
    border: "1px solid rgba(255,215,0,0.2)", padding: "2px 6px", borderRadius: 4,
  },
  activeBar: { position: "absolute", left: 0, top: 8, bottom: 8, width: 3, background: "#ffd700", borderRadius: "0 3px 3px 0" },
  hairline: {
    height: 1,
    background: "rgba(255,255,255,0.08)",
    margin: "8px 4px",
  },
  userBlock: { borderTop: "1px solid rgba(255,255,255,0.06)", display: "flex", flexDirection: "column", gap: 10, background: "rgba(0,0,0,0.18)" },
  userRow: { display: "flex", alignItems: "center", gap: 10, minWidth: 0 },
  avatar: {
    width: 36, height: 36, borderRadius: "50%",
    background: "linear-gradient(135deg, #6366f1, #4f46e5)",
    color: "white", fontWeight: 700, fontSize: 13,
    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
    boxShadow: "0 2px 8px rgba(79, 70, 229, 0.4)", letterSpacing: "0.02em",
  },
  userMeta: { display: "flex", flexDirection: "column", minWidth: 0, flex: 1 },
  userName: { fontSize: 13, fontWeight: 600, color: "white", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  userEmail: { fontSize: 11, color: "rgba(255,255,255,0.45)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 1 },
  signOutBtn: {
    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
    padding: "9px 12px", background: "rgba(255,255,255,0.03)",
    color: "rgba(255,255,255,0.75)", border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 8, fontSize: 12.5, fontWeight: 500, cursor: "pointer",
    fontFamily: "inherit", transition: "all 150ms ease",
  },
};
