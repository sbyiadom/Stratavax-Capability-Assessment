// pages/candidate/dashboard.js
// Redesigned candidate dashboard.
// - Left sidebar navigation (CandidateSidebar)
// - Layered background: blurred image + navy vignette overlay
// - 5-KPI stats row (Solid white for WCAG compliance)
// - Filter chips above assessment table
// - Right-side drawer for assessment detail
// - Assessment guidelines + info note + footer
// - WCAG 2.1 AA Accessibility fixes (WAVE compliant)

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Head from "next/head";
import { useRequireAuth } from "../../utils/requireAuth";
import { supabase } from "../../supabase/client";
import CandidateSidebar, { MobileMenuButton } from "../../components/CandidateSidebar";

// ============================================================
// PRESERVED HELPERS
// ============================================================

const ASSESSMENT_COLORS = {
  general:                  { gradient: "linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)", border: "#6366f1", light: "rgba(99, 102, 241, 0.08)",  glow: "rgba(99, 102, 241, 0.25)" },
  leadership:               { gradient: "linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)", border: "#8b5cf6", light: "rgba(139, 92, 246, 0.08)",  glow: "rgba(139, 92, 246, 0.25)" },
  cognitive:                { gradient: "linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)", border: "#06b6d4", light: "rgba(6, 182, 212, 0.08)",   glow: "rgba(6, 182, 212, 0.25)" },
  cultural:                 { gradient: "linear-gradient(135deg, #10b981 0%, #059669 100%)", border: "#10b981", light: "rgba(16, 185, 129, 0.08)",  glow: "rgba(16, 185, 129, 0.25)" },
  personality:              { gradient: "linear-gradient(135deg, #14b8a6 0%, #0d9488 100%)", border: "#14b8a6", light: "rgba(20, 184, 166, 0.08)",  glow: "rgba(20, 184, 166, 0.25)" },
  strategic_leadership:     { gradient: "linear-gradient(135deg, #1e40af 0%, #1e3a8a 100%)", border: "#1e40af", light: "rgba(30, 64, 175, 0.08)",   glow: "rgba(30, 64, 175, 0.25)" },
  performance:              { gradient: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)", border: "#f59e0b", light: "rgba(245, 158, 11, 0.08)",  glow: "rgba(245, 158, 11, 0.25)" },
  technical:                { gradient: "linear-gradient(135deg, #ef4444 0%, #dc2626 100%)", border: "#ef4444", light: "rgba(239, 68, 68, 0.08)",   glow: "rgba(239, 68, 68, 0.25)" },
  behavioral:               { gradient: "linear-gradient(135deg, #a855f7 0%, #9333ea 100%)", border: "#a855f7", light: "rgba(168, 85, 247, 0.08)",  glow: "rgba(168, 85, 247, 0.25)" },
  manufacturing_baseline:   { gradient: "linear-gradient(135deg, #22c55e 0%, #16a34a 100%)", border: "#22c55e", light: "rgba(34, 197, 94, 0.08)",   glow: "rgba(34, 197, 94, 0.25)" },
  manufacturing_technical:  { gradient: "linear-gradient(135deg, #ef4444 0%, #dc2626 100%)", border: "#ef4444", light: "rgba(239, 68, 68, 0.08)",   glow: "rgba(239, 68, 68, 0.25)" },
  national_service:         { gradient: "linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%)", border: "#1d4ed8", light: "rgba(29, 78, 216, 0.08)",   glow: "rgba(29, 78, 216, 0.25)" },
  practical_mechanical:     { gradient: "linear-gradient(135deg, #1a237e 0%, #0d47a1 100%)", border: "#1a237e", light: "rgba(26, 35, 126, 0.08)",   glow: "rgba(26, 35, 126, 0.25)" },
  practical_electrical:     { gradient: "linear-gradient(135deg, #b71c1c 0%, #880e4f 100%)", border: "#b71c1c", light: "rgba(183, 28, 28, 0.08)",   glow: "rgba(183, 28, 28, 0.25)" },
  practical_logistics:      { gradient: "linear-gradient(135deg, #e65100 0%, #bf360c 100%)", border: "#e65100", light: "rgba(230, 81, 0, 0.08)",    glow: "rgba(230, 81, 0, 0.25)" },
  practical_quality:        { gradient: "linear-gradient(135deg, #1b5e20 0%, #004d40 100%)", border: "#1b5e20", light: "rgba(27, 94, 32, 0.08)",    glow: "rgba(27, 94, 32, 0.25)" },
};

function getAssessmentColor(typeCode) {
  return ASSESSMENT_COLORS[typeCode] || ASSESSMENT_COLORS.general;
}

function getExpirationStatus(expiresAt) {
  if (!expiresAt) return { status: "no_expiry", label: "", color: "", days: null };
  const now = new Date();
  const expiry = new Date(expiresAt);
  const diffTime = expiry - now;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0)      return { status: "expired", label: "EXPIRED",                  color: "#dc2626", days: diffDays };
  if (diffDays === 0)    return { status: "today",   label: "Expires Today",            color: "#f59e0b", days: 0 };
  if (diffDays <= 7)     return { status: "soon",    label: `${diffDays} days remaining`, color: "#f59e0b", days: diffDays };
  return                        { status: "ok",      label: `${diffDays} days remaining`, color: "#16a34a", days: diffDays };
}

function isNationalServiceAssessment(assessment) {
  return assessment?.isNationalService || assessment?.typeCode === "national_service";
}

function isPracticalAssessment(assessment) {
  return assessment?.typeCode && assessment.typeCode.startsWith("practical_");
}

function getDisplayQuestionCount(assessment) {
  if (isNationalServiceAssessment(assessment)) return assessment.questionCount || 80;
  if (isPracticalAssessment(assessment))       return assessment.questionCount || 40;
  return assessment.questionCount || 100;
}

function getDisplayTimeLimitMinutes(assessment) {
  if (isNationalServiceAssessment(assessment)) return assessment.timeLimitMinutes || 90;
  if (isPracticalAssessment(assessment))       return assessment.timeLimitMinutes || 90;
  return assessment.timeLimitMinutes || 120;
}

function getShortName(title, isNationalService) {
  if (isNationalService) return "National Service";
  if (!title) return "Assessment";
  const original = typeof title === "string" ? title.trim() : "";
  if (!original) return "Assessment";
  const suffixes = [
    " Recruitment Assessment",
    " Technical Assessment",
    " Competence Assessment",
    " Assessment",
  ];
  let short = original;
  for (const suffix of suffixes) {
    if (short.endsWith(suffix)) {
      short = short.slice(0, -suffix.length).trim();
      break;
    }
  }
  return short || original;
}

function getStatusInfo(status) {
  switch (status) {
    case "unblocked":   return { bg: "rgba(34, 197, 94, 0.12)",  color: "#16a34a", label: "Ready to Start", dot: "#16a34a" };
    case "in_progress": return { bg: "rgba(251, 191, 36, 0.12)", color: "#d97706", label: "In Progress",    dot: "#d97706" };
    case "completed":   return { bg: "rgba(59, 130, 246, 0.12)", color: "#2563eb", label: "Completed",      dot: "#2563eb" };
    default:            return { bg: "rgba(148, 163, 184, 0.12)", color: "#64748b", label: "Blocked",        dot: "#64748b" };
  }
}

function formatDate(value) {
  if (!value) return "N/A";
  try {
    return new Date(value).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return value;
  }
}

// ============================================================
// FILTER CONFIG
// ============================================================
const FILTERS = [
  { key: "all",         label: "All",         statuses: null,                                                    color: "#6366f1" },
  { key: "ready",       label: "Ready",       statuses: ["unblocked"],                                           color: "#16a34a" },
  { key: "in_progress", label: "In Progress", statuses: ["in_progress"],                                         color: "#d97706" },
  { key: "completed",   label: "Completed",   statuses: ["completed"],                                           color: "#2563eb" },
  { key: "blocked",     label: "Blocked",     statuses: ["blocked", "locked", null, undefined],                 color: "#64748b" },
];

function matchesFilter(assessment, filterKey) {
  if (filterKey === "all") return true;
  const filter = FILTERS.find((f) => f.key === filterKey);
  if (!filter || !filter.statuses) return true;
  return filter.statuses.includes(assessment.status);
}

// ============================================================
// COMPONENT
// ============================================================
export default function CandidateDashboard() {
  const router = useRouter();
  const { session, loading: authLoading } = useRequireAuth();

  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState("Candidate");
  const [assessments, setAssessments] = useState([]);
  const [selectedAssessment, setSelectedAssessment] = useState(null);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState({ total: 0, completed: 0, ready: 0, inProgress: 0, blocked: 0 });
  const [currentYear] = useState(new Date().getFullYear());

  // Filter + drawer state
  const [activeFilter, setActiveFilter] = useState("all");
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Responsive + mobile drawer
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [viewport, setViewport] = useState({ isMobile: false, isTablet: false });

  useEffect(() => {
    function update() {
      if (typeof window === "undefined") return;
      const w = window.innerWidth;
      setViewport({ isMobile: w < 768, isTablet: w >= 768 && w < 1024 });
    }
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    if (!session?.user) return;
    fetchDashboardData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // Esc closes drawer
  useEffect(() => {
    if (!drawerOpen) return;
    function onKey(e) {
      if (e.key === "Escape") setDrawerOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  // Body scroll lock when drawer open
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (drawerOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = prev; };
    }
  }, [drawerOpen]);

  async function fetchDashboardData() {
    try {
      setLoading(true);
      setError(null);

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        setError("Not authenticated");
        setLoading(false);
        return;
      }

      const response = await fetch("/api/candidate/dashboard", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to load dashboard");
      }

      setUserName(data.candidateName || "Candidate");
      setAssessments(data.assessmentCards || []);
      setStats(data.stats || { total: 0, completed: 0, ready: 0, inProgress: 0, blocked: 0 });

      setLoading(false);
    } catch (err) {
      console.error("Error:", err);
      setError(err.message || "Failed to load dashboard");
      setLoading(false);
    }
  }

  function handleStartAssessment(assessmentId) {
    router.push(`/assessment/${assessmentId}`);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  const handleOpenDetail = useCallback((assessment) => {
    setSelectedAssessment(assessment);
    setDrawerOpen(true);
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  // Filtered list (client-side)
  const filteredAssessments = useMemo(() => {
    return assessments.filter((a) => matchesFilter(a, activeFilter));
  }, [assessments, activeFilter]);

  // Filter counts
  const filterCounts = useMemo(() => {
    const counts = { all: assessments.length };
    for (const f of FILTERS) {
      if (f.key === "all") continue;
      counts[f.key] = assessments.filter((a) => matchesFilter(a, f.key)).length;
    }
    return counts;
  }, [assessments]);

  // Layout offsets
  const sidebarWidth = viewport.isMobile ? 0 : viewport.isTablet ? 72 : 260;

  // ------------------------------------------------------------
  // Loading
  // ------------------------------------------------------------
  if (authLoading || loading) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.loadingBackground} />
        <div style={styles.loadingOverlay} />
        <div style={styles.loadingContent}>
          <div style={styles.loadingLogo}>Stratavax</div>
          <div style={styles.loadingSpinner} />
          <div style={styles.loadingText}>Loading your dashboard...</div>
        </div>
      </div>
    );
  }

  if (!session) return null;

  // ------------------------------------------------------------
  // Render
  // ------------------------------------------------------------
  return (
    <div style={styles.pageContainer}>
      <Head><title>Dashboard | Stratavax</title></Head>

      {/* Sidebar */}
      <CandidateSidebar
        userName={userName}
        userEmail={session?.user?.email || ""}
        onSignOut={handleSignOut}
        activePath="/candidate/dashboard"
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      {/* Main column */}
      <div style={{ ...styles.mainColumn, marginLeft: sidebarWidth }}>
        <div style={styles.pageBackground} />
        <div style={styles.pageOverlay} />

        <div
          style={{
            ...styles.content,
            padding: viewport.isMobile ? "16px 16px 0" : styles.content.padding,
          }}
        >
          {/* Top bar */}
          <header style={styles.topBar}>
            <div style={styles.topBarLeft}>
              {viewport.isMobile && (
                <MobileMenuButton
                  onClick={() => setMobileNavOpen(true)}
                  visible={true}
                />
              )}
              <div>
                <h1 style={styles.pageTitle}>Dashboard</h1>
                <div style={styles.breadcrumb}>
                  <span>Candidate Portal</span>
                  <span style={styles.breadcrumbSep}>/</span>
                  <span style={styles.breadcrumbActive}>Dashboard</span>
                </div>
              </div>
            </div>
            <div style={styles.topBarRight}>
              <Link href="/candidate/profile" style={styles.profileChip} aria-label="View your profile">
                <span style={styles.profileChipAvatar} aria-hidden="true">
                  {userName.charAt(0).toUpperCase()}
                </span>
                <span style={styles.profileChipName}>{userName}</span>
              </Link>
            </div>
          </header>

          {/* Welcome */}
          <section style={styles.welcomeCard}>
            <div style={styles.welcomeLeft}>
              <div style={styles.welcomeEyebrow}>WELCOME BACK</div>
              <h2 style={styles.welcomeTitle}>
                {userName.split(" ")[0]}, you have{" "}
                <span style={styles.welcomeAccent}>
                  {stats.ready + stats.inProgress}
                </span>{" "}
                {stats.ready + stats.inProgress === 1 ? "assessment" : "assessments"} awaiting you
              </h2>
              <p style={styles.welcomeText}>
                {stats.ready + stats.inProgress > 0
                  ? "Pick up where you left off or start a new assessment below."
                  : "All assessments are currently blocked. Contact your supervisor to unlock them."}
              </p>
            </div>
            <div style={styles.progressRing}>
              <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden="true">
                <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(10,25,41,0.08)" strokeWidth="10" />
                <circle
                  cx="60" cy="60" r="52" fill="none"
                  stroke="url(#progressGrad)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${stats.total > 0 ? (stats.completed / stats.total) * 326.7 : 0} 326.7`}
                  transform="rotate(-90 60 60)"
                />
                <defs>
                  <linearGradient id="progressGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffd700" />
                    <stop offset="100%" stopColor="#f59e0b" />
                  </linearGradient>
                </defs>
              </svg>
              <div style={styles.progressRingInner}>
                <div style={styles.progressRingNumber}>
                  {stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0}%
                </div>
                <div style={styles.progressRingLabel}>
                  {stats.completed}/{stats.total}
                </div>
              </div>
            </div>
          </section>

          {/* KPI row */}
          <section
            style={{
              ...styles.kpiGrid,
              gridTemplateColumns: viewport.isMobile
                ? "repeat(2, minmax(0, 1fr))"
                : viewport.isTablet
                ? "repeat(3, minmax(0, 1fr))"
                : "repeat(5, minmax(0, 1fr))",
            }}
          >
            <KpiCard compact={viewport.isMobile} label="Total Assigned" value={stats.total}      accent="rgba(99, 102, 241, 0.12)"  icon="◈" />
            <KpiCard compact={viewport.isMobile} label="Completed"      value={stats.completed}  accent="rgba(34, 197, 94, 0.12)"   icon="✔" />
            <KpiCard compact={viewport.isMobile} label="Ready"          value={stats.ready}      accent="rgba(59, 130, 246, 0.12)"  icon="▢" />
            <KpiCard compact={viewport.isMobile} label="In Progress"    value={stats.inProgress} accent="rgba(251, 191, 36, 0.12)" icon="◉" />
            <KpiCard compact={viewport.isMobile} label="Blocked"        value={stats.blocked}    accent="rgba(148, 163, 184, 0.12)" icon="●" />
          </section>

          {/* Error */}
          {error && (
            <div style={styles.errorBox}>
              <span>{error}</span>
              <button onClick={fetchDashboardData} style={styles.retryButton}>
                Retry
              </button>
            </div>
          )}

          {/* Assessment section */}
          <section style={styles.section}>
            <div style={styles.sectionHeader}>
              <div>
                <h3 style={styles.sectionTitle}>Your Assessments</h3>
                <p style={styles.sectionSubtitle}>
                  Select a row to view details and begin
                </p>
              </div>
              <span style={styles.sectionCount}>
                {filteredAssessments.length} of {assessments.length}
              </span>
            </div>

            {/* Filter chips */}
            <div style={styles.filterChips}>
              {FILTERS.map((filter) => {
                const isActive = activeFilter === filter.key;
                const count = filterCounts[filter.key] ?? 0;
                return (
                  <button
                    key={filter.key}
                    type="button"
                    onClick={() => setActiveFilter(filter.key)}
                    style={{
                      ...styles.filterChip,
                      background: isActive ? filter.color + "18" : "#ffffff",
                      borderColor: isActive ? filter.color : "rgba(226, 232, 240, 1)",
                      color: isActive ? filter.color : "#1e293b",
                      fontWeight: isActive ? 700 : 600,
                    }}
                  >
                    <span
                      style={{
                        ...styles.filterChipDot,
                        background: filter.color,
                        opacity: isActive ? 1 : 0.8,
                      }}
                    />
                    <span>{filter.label}</span>
                    <span
                      style={{
                        ...styles.filterChipCount,
                        background: isActive ? filter.color : "rgba(241, 245, 249, 1)",
                        color: isActive ? "white" : "#475569",
                      }}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {assessments.length === 0 ? (
              <div style={styles.emptyState}>
                <div style={styles.emptyIcon}>◇</div>
                <p style={styles.emptyTitle}>No assessments available</p>
                <p style={styles.emptySub}>
                  Contact your supervisor to get assessments assigned to you.
                </p>
              </div>
            ) : filteredAssessments.length === 0 ? (
              <div style={styles.emptyState}>
                <div style={styles.emptyIcon}>◇</div>
                <p style={styles.emptyTitle}>
                  No assessments in this category
                </p>
                <p style={styles.emptySub}>
                  Try a different filter or click "All" to see everything.
                </p>
                <button
                  onClick={() => setActiveFilter("all")}
                  style={styles.emptyResetBtn}
                >
                  Show all
                </button>
              </div>
            ) : (
              <>
                {/* Desktop / tablet table */}
                {!viewport.isMobile && (
                  <div style={styles.tableWrapper}>
                    <table style={styles.table}>
                      <thead>
                        <tr>
                          <th style={styles.th}>Assessment</th>
                          <th style={styles.th}>Type</th>
                          <th style={styles.th}>Status</th>
                          <th style={styles.th}>Questions</th>
                          <th style={styles.th}>Time</th>
                          <th style={styles.th}>Expires</th>
                          <th style={{ ...styles.th, textAlign: "right" }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAssessments.map((assessment) => {
                          const colors = getAssessmentColor(assessment.typeCode);
                          const isSelected = selectedAssessment?.id === assessment.id && drawerOpen;
                          const ns = isNationalServiceAssessment(assessment);
                          const displayName = getShortName(assessment.title, ns);
                          const expiry = getExpirationStatus(assessment.expires_at);
                          const isExpired = expiry.status === "expired";
                          const statusInfo = getStatusInfo(assessment.status);

                          return (
                            <tr
                              key={assessment.id}
                              onClick={() => !isExpired && handleOpenDetail(assessment)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  if (!isExpired) handleOpenDetail(assessment);
                                }
                              }}
                              tabIndex={isExpired ? -1 : 0}
                              role="button"
                              aria-label={`View details for ${displayName}`}
                              style={{
                                ...styles.tr,
                                background: isSelected ? colors.light : "transparent",
                                opacity: isExpired ? 0.55 : 1,
                                cursor: isExpired ? "not-allowed" : "pointer",
                                borderLeft: isSelected
                                  ? `3px solid ${colors.border}`
                                  : "3px solid transparent",
                              }}
                            >
                              <td style={styles.td}>
                                <div style={styles.tdName}>
                                  <span
                                    style={{
                                      ...styles.tdColorDot,
                                      background: colors.gradient,
                                    }}
                                  />
                                  <div style={styles.tdNameStack}>
                                    <span
                                      style={{
                                        ...styles.tdNameText,
                                        textDecoration: isExpired ? "line-through" : "none",
                                        color: isSelected ? colors.border : "#0a1929",
                                      }}
                                    >
                                      {displayName}
                                    </span>
                                    {ns && <span style={styles.tdNsTag}>NS</span>}
                                  </div>
                                </div>
                              </td>
                              <td style={styles.td}>
                                <span style={styles.tdType}>{assessment.typeName || "—"}</span>
                              </td>
                              <td style={styles.td}>
                                <span
                                  style={{
                                    ...styles.statusPill,
                                    background: statusInfo.bg,
                                    color: statusInfo.color,
                                  }}
                                >
                                  <span
                                    style={{
                                      ...styles.statusDot,
                                      background: statusInfo.dot,
                                    }}
                                  />
                                  {statusInfo.label}
                                </span>
                              </td>
                              <td style={styles.td}>
                                <span style={styles.tdMuted}>
                                  {getDisplayQuestionCount(assessment)}
                                </span>
                              </td>
                              <td style={styles.td}>
                                <span style={styles.tdMuted}>
                                  {getDisplayTimeLimitMinutes(assessment)} min
                                </span>
                              </td>
                              <td style={styles.td}>
                                {assessment.expires_at && expiry.status !== "no_expiry" ? (
                                  <span
                                    style={{
                                      ...styles.expiryPill,
                                      background:
                                        expiry.status === "expired"
                                          ? "rgba(220, 38, 38, 0.12)"
                                          : expiry.status === "soon" || expiry.status === "today"
                                          ? "rgba(245, 158, 11, 0.14)"
                                          : "rgba(34, 197, 94, 0.12)",
                                      color:
                                        expiry.status === "expired"
                                          ? "#dc2626"
                                          : expiry.status === "soon" || expiry.status === "today"
                                          ? "#d97706"
                                          : "#16a34a",
                                    }}
                                  >
                                    {expiry.status === "expired"
                                      ? "Expired"
                                      : expiry.status === "today"
                                      ? "Today"
                                      : `${expiry.days}d`}
                                  </span>
                                ) : (
                                  <span style={styles.tdMuted}>—</span>
                                )}
                              </td>
                              <td style={{ ...styles.td, textAlign: "right" }}>
                                {assessment.status === "unblocked" || assessment.status === "in_progress" ? (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleStartAssessment(assessment.id);
                                    }}
                                    style={{
                                      ...styles.rowAction,
                                      background: colors.gradient,
                                    }}
                                  >
                                    {assessment.status === "in_progress" ? "Continue" : "Start"}
                                  </button>
                                ) : assessment.status === "completed" ? (
                                  <span style={styles.tdCompleted}>Done</span>
                                ) : (
                                  <span style={styles.tdMuted}>Locked</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Mobile stacked rows */}
                {viewport.isMobile && (
                  <div style={styles.mobileList}>
                    {filteredAssessments.map((assessment) => {
                      const colors = getAssessmentColor(assessment.typeCode);
                      const isSelected = selectedAssessment?.id === assessment.id && drawerOpen;
                      const ns = isNationalServiceAssessment(assessment);
                      const displayName = getShortName(assessment.title, ns);
                      const expiry = getExpirationStatus(assessment.expires_at);
                      const isExpired = expiry.status === "expired";
                      const statusInfo = getStatusInfo(assessment.status);

                      return (
                        <div
                          key={assessment.id}
                          onClick={() => !isExpired && handleOpenDetail(assessment)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              if (!isExpired) handleOpenDetail(assessment);
                            }
                          }}
                          tabIndex={isExpired ? -1 : 0}
                          role="button"
                          aria-label={`View details for ${displayName}`}
                          style={{
                            ...styles.mobileCard,
                            borderLeft: `4px solid ${colors.border}`,
                            opacity: isExpired ? 0.55 : 1,
                            background: isSelected ? colors.light : "white",
                          }}
                        >
                          <div style={styles.mobileCardHeader}>
                            <span
                              style={{
                                ...styles.mobileCardName,
                                color: isSelected ? colors.border : "#0a1929",
                              }}
                            >
                              {displayName}
                            </span>
                            {ns && <span style={styles.tdNsTag}>NS</span>}
                          </div>
                          <div style={styles.mobileCardMeta}>
                            <span
                              style={{
                                ...styles.statusPill,
                                background: statusInfo.bg,
                                color: statusInfo.color,
                              }}
                            >
                              <span style={{ ...styles.statusDot, background: statusInfo.dot }} />
                              {statusInfo.label}
                            </span>
                            {assessment.expires_at && expiry.status !== "no_expiry" && (
                              <span
                                style={{
                                  ...styles.expiryPill,
                                  background:
                                    expiry.status === "expired"
                                      ? "rgba(220, 38, 38, 0.12)"
                                      : expiry.status === "soon" || expiry.status === "today"
                                      ? "rgba(245, 158, 11, 0.14)"
                                      : "rgba(34, 197, 94, 0.12)",
                                  color:
                                    expiry.status === "expired"
                                      ? "#dc2626"
                                      : expiry.status === "soon" || expiry.status === "today"
                                      ? "#d97706"
                                      : "#16a34a",
                                }}
                              >
                                {expiry.status === "expired"
                                  ? "Expired"
                                  : expiry.status === "today"
                                  ? "Expires today"
                                  : `${expiry.days}d left`}
                              </span>
                            )}
                          </div>
                          <div style={styles.mobileCardStats}>
                            <span>{getDisplayQuestionCount(assessment)} Q</span>
                            <span style={styles.mobileDot}>·</span>
                            <span>{getDisplayTimeLimitMinutes(assessment)} min</span>
                          </div>
                          {(assessment.status === "unblocked" || assessment.status === "in_progress") && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStartAssessment(assessment.id);
                              }}
                              style={{
                                ...styles.mobileAction,
                                background: colors.gradient,
                              }}
                            >
                              {assessment.status === "in_progress" ? "Continue" : "Start"}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Guidelines */}
          <section style={styles.guidelinesSection}>
            <h3 style={styles.guidelinesTitle}>Assessment Guidelines</h3>
            <div style={styles.guidelinesGrid}>
              <GuidelineCard icon="⏱" title="Time Limit" text="Assessment time limits depend on the assessment type. National Service is 90 minutes; other assessments are 120 minutes." />
              <GuidelineCard icon="↻" title="Single Attempt" text="Each assessment can only be taken once. Results are final upon submission." />
              <GuidelineCard icon="◉" title="Supervisor Approval" text="Most assessments require supervisor approval. National Service is always available." />
              <GuidelineCard icon="◈" title="Auto-Save" text="Your answers are automatically saved. Resume in-progress assessments anytime." />
              <GuidelineCard icon="◒" title="Data Privacy" text="Your assessment data is encrypted. Results are only shared with authorized supervisors." />
              <GuidelineCard icon="◐" title="Fair Assessment" text="All candidates are assessed using the same standardized criteria." />
            </div>
          </section>

          {/* Info note */}
          <div style={styles.infoNote}>
            <span style={styles.infoIcon}>i</span>
            <span>
              <strong>Note:</strong> The <strong>National Service Assessment</strong> is
              always available to all candidates. Other assessments must be{" "}
              <strong>unblocked by your supervisor</strong> before starting. If an
              assessment has been reset, refresh the dashboard and it will show as
              ready.
            </span>
          </div>

          {/* Footer */}
          <footer style={styles.footer}>
            <div style={styles.footerContent}>
              <div style={styles.footerLeft}>
                <span style={styles.footerBrand}>Stratavax</span>
                <span style={styles.footerDivider}>|</span>
                <span style={styles.footerText}>Talent Assessment Platform</span>
              </div>
              <div style={styles.footerCenter}>
                <span style={styles.footerText}>
                  © {currentYear} Stratavax. All rights reserved.
                </span>
              </div>
              <div style={styles.footerRight}>
                <Link href="/privacy" style={styles.footerLink}>Privacy Policy</Link>
                <span style={styles.footerDot}>•</span>
                <Link href="/terms" style={styles.footerLink}>Terms of Service</Link>
                <span style={styles.footerDot}>•</span>
                <Link href="/support" style={styles.footerLink}>Support</Link>
              </div>
            </div>
          </footer>
        </div>
      </div>

      {/* ============== DRAWER ============== */}
      {drawerOpen && selectedAssessment && (
        <AssessmentDrawer
          assessment={selectedAssessment}
          isMobile={viewport.isMobile}
          onClose={handleCloseDrawer}
          onStart={handleStartAssessment}
        />
      )}

      <style jsx>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideInRight {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        @keyframes fadeInBackdrop {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>
    </div>
  );
}

// ============================================================
// DRAWER COMPONENT
// ============================================================
function AssessmentDrawer({ assessment, isMobile, onClose, onStart }) {
  const colors = getAssessmentColor(assessment.typeCode);
  const ns = isNationalServiceAssessment(assessment);
  const expiry = getExpirationStatus(assessment.expires_at);
  const statusInfo = getStatusInfo(assessment.status);
  const canStart = assessment.status === "unblocked" || assessment.status === "in_progress";
  const isCompleted = assessment.status === "completed";
  const isExpired = expiry.status === "expired";

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={styles.drawerBackdrop}
        aria-hidden="true"
      />

      {/* Drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${assessment.title} details`}
        style={{
          ...styles.drawer,
          width: isMobile ? "100%" : 520,
        }}
      >
        {/* Header */}
        <div style={styles.drawerHeader}>
          <div style={styles.drawerHeaderLeft}>
            <span
              style={{
                ...styles.drawerColorDot,
                background: colors.gradient,
              }}
            />
            <div style={styles.drawerHeaderText}>
              <div style={styles.drawerEyebrow}>ASSESSMENT DETAIL</div>
              <h2 style={styles.drawerTitle}>{assessment.title}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            style={styles.drawerCloseBtn}
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div style={styles.drawerBody}>
          {/* Type + status */}
          <div style={styles.drawerStatusRow}>
            <span style={styles.drawerTypePill}>{assessment.typeName}</span>
            <span
              style={{
                ...styles.drawerStatusBadge,
                background: statusInfo.bg,
                color: statusInfo.color,
              }}
            >
              <span style={{ ...styles.statusDot, background: statusInfo.dot }} />
              {statusInfo.label}
            </span>
            {ns && (
              <span style={styles.drawerNsBadge}>National Service</span>
            )}
          </div>

          {/* Expiry alert */}
          {assessment.expires_at && expiry.status !== "no_expiry" && (
            <div
              style={{
                ...styles.drawerAlert,
                background:
                  expiry.status === "expired"
                    ? "rgba(220, 38, 38, 0.08)"
                    : expiry.status === "soon" || expiry.status === "today"
                    ? "rgba(245, 158, 11, 0.1)"
                    : "rgba(34, 197, 94, 0.08)",
                borderColor:
                  expiry.status === "expired"
                    ? "rgba(220, 38, 38, 0.25)"
                    : expiry.status === "soon" || expiry.status === "today"
                    ? "rgba(245, 158, 11, 0.25)"
                    : "rgba(34, 197, 94, 0.25)",
                color:
                  expiry.status === "expired"
                    ? "#991b1b"
                    : expiry.status === "soon" || expiry.status === "today"
                    ? "#92400e"
                    : "#166534",
              }}
            >
              <span style={styles.drawerAlertIcon}>
                {expiry.status === "expired" ? "✕" : expiry.status === "soon" || expiry.status === "today" ? "⚠️" : "📅"}
              </span>
              <div>
                <div style={styles.drawerAlertTitle}>
                  {expiry.status === "expired"
                    ? "This assessment has expired"
                    : expiry.status === "today"
                    ? "Expires today"
                    : expiry.status === "soon"
                    ? `${expiry.days} days remaining — act soon`
                    : `${expiry.days} days remaining`}
                </div>
                <div style={styles.drawerAlertSub}>
                  Deadline: {formatDate(assessment.expires_at)}
                </div>
              </div>
            </div>
          )}

          {/* Description */}
          {assessment.description && (
            <div style={styles.drawerSection}>
              <div style={styles.drawerSectionLabel}>About this assessment</div>
              <p style={styles.drawerDescription}>{assessment.description}</p>
            </div>
          )}

          {/* Areas */}
          <div style={styles.drawerSection}>
            <div style={styles.drawerSectionLabel}>Assessment Areas</div>
            {assessment.sections && assessment.sections.length > 0 ? (
              <div style={styles.drawerAreasGrid}>
                {assessment.sections.map((section, i) => (
                  <div key={i} style={styles.drawerAreaItem}>
                    <span style={styles.drawerAreaBullet}>•</span>
                    <span style={styles.drawerAreaText}>
                      {section.name}
                      {section.questionCount ? (
                        <span style={styles.drawerAreaCount}>
                          ({section.questionCount})
                        </span>
                      ) : null}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={styles.drawerAreaItem}>
                <span style={styles.drawerAreaText}>
                  Sections will appear once configured.
                </span>
              </div>
            )}
          </div>

          {/* Metadata */}
          <div style={styles.drawerSection}>
            <div style={styles.drawerSectionLabel}>Details</div>
            <div style={styles.drawerMetaGrid}>
              <div style={styles.drawerMetaItem}>
                <div style={styles.drawerMetaLabel}>Time Limit</div>
                <div style={styles.drawerMetaValue}>
                  {getDisplayTimeLimitMinutes(assessment)} minutes
                </div>
              </div>
              <div style={styles.drawerMetaItem}>
                <div style={styles.drawerMetaLabel}>Questions</div>
                <div style={styles.drawerMetaValue}>
                  {getDisplayQuestionCount(assessment)}
                </div>
              </div>
              <div style={styles.drawerMetaItem}>
                <div style={styles.drawerMetaLabel}>Attempts</div>
                <div style={styles.drawerMetaValue}>
                  {assessment.attemptsAllowed === 1
                    ? "Single attempt"
                    : `${assessment.attemptsAllowed} attempts`}
                </div>
              </div>
              <div style={styles.drawerMetaItem}>
                <div style={styles.drawerMetaLabel}>Type</div>
                <div style={styles.drawerMetaValue}>{assessment.typeName}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div style={styles.drawerFooter}>
          {canStart ? (
            <>
              <button
                type="button"
                onClick={onClose}
                style={styles.drawerSecondaryBtn}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => onStart(assessment.id)}
                style={{
                  ...styles.drawerPrimaryBtn,
                  background: colors.gradient,
                }}
              >
                {assessment.status === "in_progress"
                  ? "Continue Assessment"
                  : "Start Assessment"}
              </button>
            </>
          ) : isCompleted ? (
            <>
              <button
                type="button"
                onClick={onClose}
                style={styles.drawerSecondaryBtn}
              >
                Close
              </button>
              <span style={styles.drawerCompletedTag}>
                ✓ Completed
              </span>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                style={styles.drawerSecondaryBtn}
              >
                Close
              </button>
              <span style={styles.drawerLockedTag}>
                {isExpired
                  ? "Expired"
                  : assessment.isNationalService
                  ? "Contact support"
                  : "Awaiting supervisor unlock"}
              </span>
            </>
          )}
        </div>
      </aside>
    </>
  );
}

// ============================================================
// SUBCOMPONENTS
// ============================================================
function KpiCard({ label, value, accent, icon, compact = false }) {
  return (
    <div style={{ ...styles.kpiCard, ...(compact ? styles.kpiCardMobile : {}) }}>
      <div
        style={{
          ...styles.kpiIconBox,
          ...(compact ? styles.kpiIconBoxMobile : {}),
          background: accent,
          color: "#0a1929",
        }}
        aria-hidden="true"
      >
        {icon}
      </div>
      <div style={{ ...styles.kpiBody, ...(compact ? styles.kpiBodyMobile : {}) }}>
        <div style={{ ...styles.kpiValue, ...(compact ? styles.kpiValueMobile : {}), color: "#0a1929" }}>{value}</div>
        <div style={{ ...styles.kpiLabel, ...(compact ? styles.kpiLabelMobile : {}) }}>{label}</div>
      </div>
    </div>
  );
}

function GuidelineCard({ icon, title, text }) {
  return (
    <div style={styles.guidelineCard}>
      <div style={styles.guidelineIcon}>{icon}</div>
      <div>
        <h4 style={styles.guidelineCardTitle}>{title}</h4>
        <p style={styles.guidelineCardText}>{text}</p>
      </div>
    </div>
  );
}

// ============================================================
// STYLES
// ============================================================
const styles = {
  // ---------- Page ----------
  pageContainer: {
    position: "relative",
    minHeight: "100vh",
    width: "100%",
    background: "#f8fafc",
  },
  mainColumn: {
    position: "relative",
    minHeight: "100vh",
    transition: "margin-left 200ms ease",
    overflow: "hidden",
  },
  pageBackground: {
    position: "fixed",
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundImage: "url(/images/dashboard1-bg.jpg)",
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundAttachment: "fixed",
    zIndex: 0,
    pointerEvents: "none",
    filter: "blur(2px) saturate(1.05)",
    transform: "scale(1.03)",
  },
  pageOverlay: {
    position: "fixed",
    top: 0, left: 0, right: 0, bottom: 0,
    background:
      "linear-gradient(180deg, rgba(10, 25, 41, 0.28) 0%, rgba(10, 25, 41, 0.14) 35%, rgba(10, 25, 41, 0.32) 100%)",
    zIndex: 0,
    pointerEvents: "none",
  },
  content: {
    position: "relative",
    zIndex: 1,
    minHeight: "100vh",
    width: "100%",
    display: "flex",
    flexDirection: "column",
    padding: "24px 32px 0",
    boxSizing: "border-box",
    maxWidth: 1440,
    margin: "0 auto",
  },

  // ---------- Loading ----------
  loadingContainer: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    overflow: "hidden",
    background: "#0a1929",
  },
  loadingBackground: {
    position: "absolute", inset: 0,
    backgroundImage: "url(/images/loading-bg.jpg)",
    backgroundSize: "cover",
    backgroundPosition: "center",
    filter: "brightness(0.7)",
    zIndex: 0,
  },
  loadingOverlay: {
    position: "absolute", inset: 0,
    background: "linear-gradient(180deg, rgba(10,25,41,0.6), rgba(10,25,41,0.85))",
    zIndex: 0,
  },
  loadingContent: {
    position: "relative",
    textAlign: "center",
    color: "white",
    zIndex: 1,
    textShadow: "2px 2px 4px rgba(0,0,0,0.5)",
  },
  loadingLogo: {
    fontSize: 32, fontWeight: 700, marginBottom: 20,
    letterSpacing: 2, color: "white",
  },
  loadingSpinner: {
    width: 50, height: 50,
    border: "4px solid rgba(255,255,255,0.2)",
    borderTop: "4px solid white",
    borderRadius: "50%",
    animation: "spin 1s linear infinite",
    margin: "0 auto 20px",
  },
  loadingText: { fontSize: 16, opacity: 0.9 },

  // ---------- Top bar ----------
  topBar: {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    gap: 16, padding: "16px 20px",
    background: "rgba(255,255,255,0.82)",
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
    borderRadius: 16,
    border: "1px solid rgba(255, 255, 255, 0.5)",
    boxShadow: "0 1px 3px rgba(10, 25, 41, 0.08)",
    marginBottom: 20, flexWrap: "wrap",
  },
  topBarLeft: { display: "flex", alignItems: "center", gap: 14 },
  topBarRight: { display: "flex", alignItems: "center", gap: 10 },
  pageTitle: {
    fontSize: 22, fontWeight: 700, color: "#0a1929",
    margin: 0, letterSpacing: "-0.01em",
  },
  breadcrumb: {
    display: "flex", alignItems: "center", gap: 6,
    fontSize: 12, color: "#94a3b8", marginTop: 2,
  },
  breadcrumbSep: { color: "#cbd5e1" },
  breadcrumbActive: { color: "#334155", fontWeight: 500 },
  profileChip: {
    display: "flex", alignItems: "center", gap: 8,
    padding: "6px 14px 6px 6px",
    background: "rgba(10, 25, 41, 0.04)",
    border: "1px solid rgba(10, 25, 41, 0.06)",
    borderRadius: 50, textDecoration: "none",
    color: "#0a1929", fontSize: 13, fontWeight: 500,
    transition: "background 150ms ease",
  },
  profileChipAvatar: {
    width: 28, height: 28, borderRadius: "50%",
    background: "linear-gradient(135deg, #6366f1, #4f46e5)",
    color: "white", fontWeight: 700, fontSize: 12,
    display: "flex", alignItems: "center", justifyContent: "center",
  },
  profileChipName: {
    maxWidth: 140, overflow: "hidden",
    textOverflow: "ellipsis", whiteSpace: "nowrap",
  },

  // ---------- Welcome ----------
  welcomeCard: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    gap: 24, padding: "28px 32px",
    background: "rgba(255,255,255,0.92)",
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
    borderRadius: 18,
    border: "1px solid rgba(255, 255, 255, 0.5)",
    boxShadow: "0 4px 24px rgba(10, 25, 41, 0.08)",
    marginBottom: 20, flexWrap: "wrap",
  },
  welcomeLeft: { flex: "1 1 320px", minWidth: 0 },
  welcomeEyebrow: {
    fontSize: 11, fontWeight: 700, letterSpacing: "0.12em",
    color: "#6366f1", marginBottom: 8,
  },
  welcomeTitle: {
    fontSize: 24, fontWeight: 700, color: "#0a1929",
    margin: "0 0 6px 0", lineHeight: 1.3, letterSpacing: "-0.01em",
  },
  welcomeAccent: { color: "#6366f1" },
  welcomeText: { fontSize: 14, color: "#64748b", margin: 0, lineHeight: 1.5 },
  progressRing: { position: "relative", width: 120, height: 120, flexShrink: 0 },
  progressRingInner: {
    position: "absolute", inset: 0,
    display: "flex", flexDirection: "column",
    alignItems: "center", justifyContent: "center",
  },
  progressRingNumber: {
    fontSize: 22, fontWeight: 800, color: "#0a1929", lineHeight: 1,
  },
  progressRingLabel: {
    fontSize: 11, color: "#64748b", fontWeight: 600, marginTop: 2,
  },

  // ---------- KPI ----------
  kpiGrid: {
    display: "grid",
    gap: 12, marginBottom: 24,
  },
  kpiCard: {
    display: "flex", alignItems: "center", gap: 14,
    padding: "16px 18px",
    background: "#ffffff", // SOLID WHITE FOR ACCESSIBILITY
    borderRadius: 14,
    border: "1px solid rgba(10, 25, 41, 0.06)", // solid border
    boxShadow: "0 1px 3px rgba(10, 25, 41, 0.08)",
    transition: "transform 200ms ease, box-shadow 200ms ease",
  },
  kpiCardMobile: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 8,
    minWidth: 0,
    padding: 12,
  },
  kpiIconBox: {
    width: 40, height: 40, borderRadius: 10,
    display: "flex", alignItems: "center", justifyContent: "center",
    fontSize: 18, fontWeight: 700, flexShrink: 0,
  },
  kpiIconBoxMobile: { width: 34, height: 34, borderRadius: 9, fontSize: 16 },
  kpiBody: { display: "flex", flexDirection: "column", minWidth: 0 },
  kpiBodyMobile: { width: "100%" },
  kpiValue: {
    fontSize: 24, fontWeight: 800, lineHeight: 1,
    letterSpacing: "-0.02em",
  },
  kpiValueMobile: { fontSize: 21 },
  kpiLabel: {
    fontSize: 13, color: "#1e293b", fontWeight: 600,
    marginTop: 4, textTransform: "uppercase", letterSpacing: "0.05em",
  },
  kpiLabelMobile: {
    fontSize: 10,
    lineHeight: 1.25,
    letterSpacing: "0.03em",
    overflowWrap: "anywhere",
  },

  // ---------- Section ----------
  section: { marginBottom: 24 },
  sectionHeader: {
    display: "flex", justifyContent: "space-between", alignItems: "flex-end",
    marginBottom: 14, flexWrap: "wrap", gap: 12,
  },
  sectionTitle: {
    fontSize: 18, fontWeight: 700, color: "#0a1929",
    margin: 0, letterSpacing: "-0.01em",
  },
  sectionSubtitle: { fontSize: 13, color: "#475569", margin: "3px 0 0 0" },
  sectionCount: {
    fontSize: 12, fontWeight: 600, color: "#334155",
    padding: "6px 14px",
    background: "rgba(255,255,255,0.9)",
    backdropFilter: "blur(20px)",
    borderRadius: 50,
    border: "1px solid rgba(255, 255, 255, 0.5)",
    whiteSpace: "nowrap",
  },

  // ---------- Filter chips ----------
  filterChips: {
    display: "flex",
    gap: 8,
    marginBottom: 14,
    flexWrap: "wrap",
  },
  filterChip: {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "8px 14px",
    border: "1px solid",
    borderRadius: 50,
    cursor: "pointer",
    fontFamily: "inherit",
    fontSize: 13,
    transition: "all 150ms ease",
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
  },
  filterChipDot: {
    width: 8, height: 8, borderRadius: "50%",
    transition: "opacity 150ms ease",
  },
  filterChipCount: {
    fontSize: 12, fontWeight: 700,
    padding: "1px 7px", borderRadius: 50,
    minWidth: 20, textAlign: "center",
  },

  // ---------- Table ----------
  tableWrapper: {
    background: "rgba(255,255,255,0.96)",
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
    borderRadius: 14,
    border: "1px solid rgba(255, 255, 255, 0.6)",
    boxShadow: "0 4px 24px rgba(10, 25, 41, 0.08)",
    overflow: "hidden",
    marginBottom: 20,
  },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13.5 },
  th: {
    padding: "12px 16px", textAlign: "left",
    fontSize: 12, fontWeight: 700, color: "#64748b",
    textTransform: "uppercase", letterSpacing: "0.06em",
    background: "rgba(248, 250, 252, 0.9)",
    borderBottom: "1px solid rgba(10, 25, 41, 0.06)",
    whiteSpace: "nowrap",
  },
  tr: {
    transition: "background 150ms ease",
    borderBottom: "1px solid rgba(10, 25, 41, 0.04)",
  },
  td: {
    padding: "14px 16px",
    color: "#334155", verticalAlign: "middle",
  },
  tdName: { display: "flex", alignItems: "center", gap: 10, minWidth: 0 },
  tdColorDot: {
    width: 8, height: 8, borderRadius: "50%", flexShrink: 0,
    boxShadow: "0 0 0 3px rgba(255,255,255,0.6)",
  },
  tdNameStack: {
    display: "flex", alignItems: "center", gap: 8, minWidth: 0,
  },
  tdNameText: {
    fontSize: 14, fontWeight: 600,
    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
  },
  tdNsTag: {
    fontSize: 9, fontWeight: 800, padding: "2px 6px",
    background: "rgba(29, 78, 216, 0.12)",
    color: "#1d4ed8", borderRadius: 4,
    letterSpacing: "0.04em", flexShrink: 0,
  },
  tdType: { fontSize: 12.5, color: "#64748b" },
  tdMuted: { fontSize: 13, color: "#64748b" },
  tdCompleted: { fontSize: 13, fontWeight: 600, color: "#16a34a" },
  statusPill: {
    display: "inline-flex", alignItems: "center", gap: 6,
    padding: "4px 10px", borderRadius: 50,
    fontSize: 12, fontWeight: 600, whiteSpace: "nowrap",
  },
  statusDot: {
    width: 6, height: 6, borderRadius: "50%", flexShrink: 0,
  },
  expiryPill: {
    display: "inline-block", padding: "4px 10px", borderRadius: 6,
    fontSize: 12, fontWeight: 700, whiteSpace: "nowrap",
  },
  rowAction: {
    padding: "7px 16px", color: "white",
    border: "none", borderRadius: 8,
    fontSize: 13, fontWeight: 600,
    cursor: "pointer", fontFamily: "inherit",
    transition: "transform 150ms ease, box-shadow 150ms ease",
    boxShadow: "0 2px 8px rgba(10, 25, 41, 0.15)",
  },

  // ---------- Mobile list ----------
  mobileList: {
    display: "flex", flexDirection: "column", gap: 10, marginBottom: 20,
  },
  mobileCard: {
    padding: "16px",
    background: "rgba(255,255,255,0.96)",
    backdropFilter: "blur(20px)",
    borderRadius: 12,
    border: "1px solid rgba(255, 255, 255, 0.6)",
    boxShadow: "0 1px 3px rgba(10, 25, 41, 0.08)",
    cursor: "pointer",
  },
  mobileCardHeader: {
    display: "flex", alignItems: "center", gap: 8, marginBottom: 10,
  },
  mobileCardName: {
    fontSize: 15, fontWeight: 700, flex: 1, minWidth: 0,
    overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
  },
  mobileCardMeta: {
    display: "flex", alignItems: "center", gap: 8,
    marginBottom: 8, flexWrap: "wrap",
  },
  mobileCardStats: {
    display: "flex", alignItems: "center", gap: 6,
    fontSize: 13, color: "#64748b", marginBottom: 12,
  },
  mobileDot: { color: "#cbd5e1" },
  mobileAction: {
    width: "100%", padding: "10px 16px",
    color: "white", border: "none", borderRadius: 8,
    fontSize: 13, fontWeight: 600,
    cursor: "pointer", fontFamily: "inherit",
  },

  // ---------- Empty ----------
  emptyState: {
    textAlign: "center", padding: "60px 40px",
    background: "rgba(255,255,255,0.92)",
    backdropFilter: "blur(20px)",
    borderRadius: 16,
    border: "1px solid rgba(255, 255, 255, 0.5)",
    marginBottom: 20,
  },
  emptyIcon: { fontSize: 42, color: "#cbd5e1", marginBottom: 12 },
  emptyTitle: {
    fontSize: 17, fontWeight: 700, color: "#0a1929", margin: "0 0 6px 0",
  },
  emptySub: { fontSize: 13.5, color: "#64748b", margin: 0 },
  emptyResetBtn: {
    marginTop: 16, padding: "8px 20px",
    background: "linear-gradient(135deg, #1a237e, #4f46e5)",
    color: "white", border: "none", borderRadius: 8,
    fontSize: 13, fontWeight: 600,
    cursor: "pointer", fontFamily: "inherit",
  },

  // ---------- Error ----------
  errorBox: {
    marginBottom: 16, padding: "12px 16px",
    borderRadius: 12,
    background: "rgba(239, 68, 68, 0.08)",
    border: "1px solid rgba(239, 68, 68, 0.2)",
    color: "#b91c1c",
    display: "flex", alignItems: "center",
    justifyContent: "space-between",
    fontSize: 13.5, gap: 12,
  },
  retryButton: {
    padding: "6px 16px", background: "#ef4444",
    color: "white", border: "none", borderRadius: 6,
    cursor: "pointer", fontSize: 12, fontWeight: 600,
    fontFamily: "inherit",
  },

  // ---------- Guidelines ----------
  guidelinesSection: {
    marginBottom: 20,
    background: "rgba(255,255,255,0.92)",
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
    borderRadius: 16,
    padding: "24px 28px",
    border: "1px solid rgba(255, 255, 255, 0.5)",
    boxShadow: "0 1px 3px rgba(10, 25, 41, 0.08)",
  },
  guidelinesTitle: {
    fontSize: 16, fontWeight: 700, color: "#0a1929",
    margin: "0 0 16px 0", letterSpacing: "-0.01em",
  },
  guidelinesGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
    gap: 12,
  },
  guidelineCard: {
    display: "flex", alignItems: "flex-start", gap: 12,
    padding: "14px 16px",
    background: "#f8fafc", borderRadius: 10,
    border: "1px solid #f1f5f9",
  },
  guidelineIcon: {
    fontSize: 20, flexShrink: 0,
    color: "#6366f1", fontWeight: 700, lineHeight: 1.2,
  },
  guidelineCardTitle: {
    fontSize: 13, fontWeight: 700, color: "#0a1929", margin: "0 0 3px 0",
  },
  guidelineCardText: {
    fontSize: 12.5, color: "#475569", margin: 0, lineHeight: 1.5,
  },

  // ---------- Info note ----------
  infoNote: {
    padding: "14px 20px",
    background: "rgba(219, 234, 254, 0.75)",
    backdropFilter: "blur(10px)",
    borderRadius: 12,
    display: "flex", alignItems: "flex-start", gap: 12,
    color: "#1e40af", fontSize: 13,
    border: "1px solid rgba(59, 130, 246, 0.2)",
    lineHeight: 1.6, marginBottom: 20,
  },
  infoIcon: {
    fontSize: 15, fontWeight: 700, flexShrink: 0, marginTop: 1,
    width: 18, height: 18, borderRadius: "50%",
    background: "#3b82f6", color: "white",
    display: "flex", alignItems: "center", justifyContent: "center",
    fontStyle: "italic", fontFamily: "Georgia, serif",
  },

  // ---------- Footer ----------
  footer: {
    marginTop: "auto", padding: "20px 0 24px",
    borderTop: "1px solid rgba(10, 25, 41, 0.06)",
  },
  footerContent: {
    display: "flex", justifyContent: "space-between",
    alignItems: "center", gap: 12, flexWrap: "wrap",
  },
  footerLeft: { display: "flex", alignItems: "center", gap: 8 },
  footerBrand: { fontSize: 13, fontWeight: 700, color: "#0a1929" },
  footerDivider: { color: "#cbd5e1" },
  footerText: { fontSize: 12, color: "#64748b" },
  footerCenter: { display: "flex", alignItems: "center", gap: 8 },
  footerRight: {
    display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap",
  },
  footerLink: {
    fontSize: 12, color: "#475569", textDecoration: "none",
    transition: "color 0.2s",
  },
  footerDot: { fontSize: 12, color: "#cbd5e1" },

  // ---------- Drawer ----------
  drawerBackdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(10, 25, 41, 0.45)",
    backdropFilter: "blur(4px)",
    WebkitBackdropFilter: "blur(4px)",
    zIndex: 60,
    animation: "fadeInBackdrop 200ms ease",
  },
  drawer: {
    position: "fixed",
    top: 0,
    right: 0,
    bottom: 0,
    background: "white",
    zIndex: 61,
    display: "flex",
    flexDirection: "column",
    boxShadow: "-8px 0 40px rgba(10, 25, 41, 0.18)",
    animation: "slideInRight 240ms cubic-bezier(0.4, 0, 0.2, 1)",
    overflow: "hidden",
  },
  drawerHeader: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    padding: "20px 24px",
    borderBottom: "1px solid rgba(10, 25, 41, 0.06)",
    background: "linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)",
    flexShrink: 0,
  },
  drawerHeaderLeft: {
    display: "flex",
    alignItems: "flex-start",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  drawerColorDot: {
    width: 12,
    height: 12,
    borderRadius: "50%",
    flexShrink: 0,
    marginTop: 6,
    boxShadow: "0 0 0 4px rgba(255,255,255,0.8)",
  },
  drawerHeaderText: { flex: 1, minWidth: 0 },
  drawerEyebrow: {
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: "0.14em",
    color: "#94a3b8",
    marginBottom: 4,
  },
  drawerTitle: {
    fontSize: 18,
    fontWeight: 700,
    color: "#0a1929",
    margin: 0,
    lineHeight: 1.3,
    letterSpacing: "-0.01em",
  },
  drawerCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    background: "rgba(10, 25, 41, 0.04)",
    border: "1px solid rgba(10, 25, 41, 0.06)",
    color: "#64748b",
    fontSize: 14,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    fontFamily: "inherit",
    transition: "all 150ms ease",
  },
  drawerBody: {
    flex: 1,
    overflowY: "auto",
    padding: "20px 24px",
    display: "flex",
    flexDirection: "column",
    gap: 20,
  },
  drawerStatusRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  drawerTypePill: {
    fontSize: 11.5,
    color: "#64748b",
    padding: "4px 12px",
    background: "#f1f5f9",
    borderRadius: 50,
    fontWeight: 600,
  },
  drawerStatusBadge: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "4px 12px",
    borderRadius: 50,
    fontSize: 12,
    fontWeight: 700,
  },
  drawerNsBadge: {
    fontSize: 11,
    fontWeight: 700,
    padding: "4px 12px",
    background: "#dbeafe",
    color: "#1e40af",
    borderRadius: 50,
  },
  drawerAlert: {
    display: "flex",
    alignItems: "flex-start",
    gap: 12,
    padding: "14px 16px",
    borderRadius: 12,
    border: "1px solid",
  },
  drawerAlertIcon: { fontSize: 20, lineHeight: 1, flexShrink: 0 },
  drawerAlertTitle: { fontSize: 13.5, fontWeight: 700, marginBottom: 2 },
  drawerAlertSub: { fontSize: 12, opacity: 0.8 },
  drawerSection: { display: "flex", flexDirection: "column", gap: 8 },
  drawerSectionLabel: {
    fontSize: 11,
    fontWeight: 700,
    color: "#94a3b8",
    letterSpacing: "0.06em",
    textTransform: "uppercase",
  },
  drawerDescription: {
    fontSize: 13.5,
    color: "#334155",
    lineHeight: 1.6,
    margin: 0,
  },
  drawerAreasGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
    gap: 6,
  },
  drawerAreaItem: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "8px 12px",
    background: "#f8fafc",
    borderRadius: 8,
    border: "1px solid #f1f5f9",
  },
  drawerAreaBullet: {
    color: "#6366f1",
    fontSize: 14,
    fontWeight: "bold",
    lineHeight: 1,
  },
  drawerAreaText: { fontSize: 12.5, color: "#334155" },
  drawerAreaCount: { color: "#94a3b8", marginLeft: 6, fontSize: 11 },
  drawerMetaGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: 12,
  },
  drawerMetaItem: {
    padding: "12px 14px",
    background: "#f8fafc",
    borderRadius: 10,
    border: "1px solid #f1f5f9",
  },
  drawerMetaLabel: {
    fontSize: 10.5,
    color: "#94a3b8",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    marginBottom: 4,
  },
  drawerMetaValue: {
    fontSize: 14,
    fontWeight: 700,
    color: "#0a1929",
  },
  drawerFooter: {
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 10,
    padding: "16px 24px",
    borderTop: "1px solid rgba(10, 25, 41, 0.06)",
    background: "#f8fafc",
    flexShrink: 0,
    flexWrap: "wrap",
  },
  drawerSecondaryBtn: {
    padding: "10px 20px",
    background: "white",
    color: "#334155",
    border: "1px solid rgba(10, 25, 41, 0.12)",
    borderRadius: 10,
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
    transition: "all 150ms ease",
  },
  drawerPrimaryBtn: {
    padding: "10px 24px",
    color: "white",
    border: "none",
    borderRadius: 10,
    fontSize: 13.5,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: "inherit",
    boxShadow: "0 4px 14px rgba(10, 25, 41, 0.2)",
    transition: "all 150ms ease",
  },
  drawerCompletedTag: {
    fontSize: 13,
    fontWeight: 700,
    color: "#16a34a",
    padding: "10px 16px",
  },
  drawerLockedTag: {
    fontSize: 13,
    fontWeight: 600,
    color: "#64748b",
    padding: "10px 16px",
  },
};
