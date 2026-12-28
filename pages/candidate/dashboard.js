// pages/candidate/dashboard.js
import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Head from "next/head";
import { useRequireAuth } from "../../utils/requireAuth";
import { supabase } from "../../supabase/client";
import CandidateSidebar, { MobileMenuButton } from "../../components/CandidateSidebar";
import SupervisorContactCard from "../../components/SupervisorContactCard";
import DeadlineBanner from "../../components/DeadlineBanner";
import NotificationsBell from "../../components/NotificationsBell";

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

function getAssessmentColor(typeCode) { return ASSESSMENT_COLORS[typeCode] || ASSESSMENT_COLORS.general; }

function getExpirationStatus(expiresAt) {
  if (!expiresAt) return { status: "no_expiry", label: "", color: "", days: null };
  const now = new Date();
  const expiry = new Date(expiresAt);
  const diffDays = Math.ceil((expiry - now) / (1000 * 60 * 60 * 24));
  if (diffDays < 0)   return { status: "expired", label: "EXPIRED", color: "#dc2626", days: diffDays };
  if (diffDays === 0) return { status: "today", label: "Expires Today", color: "#f59e0b", days: 0 };
  if (diffDays <= 7)  return { status: "soon", label: `${diffDays} days remaining`, color: "#f59e0b", days: diffDays };
  return { status: "ok", label: `${diffDays} days remaining`, color: "#16a34a", days: diffDays };
}

function isNationalServiceAssessment(a) { return a?.isNationalService || a?.typeCode === "national_service"; }
function isPracticalAssessment(a) { return a?.typeCode && a.typeCode.startsWith("practical_"); }
function getDisplayQuestionCount(a) {
  if (isNationalServiceAssessment(a)) return a.questionCount || 80;
  if (isPracticalAssessment(a))       return a.questionCount || 40;
  return a.questionCount || 100;
}
function getDisplayTimeLimitMinutes(a) {
  if (isNationalServiceAssessment(a)) return a.timeLimitMinutes || 90;
  if (isPracticalAssessment(a))       return a.timeLimitMinutes || 90;
  return a.timeLimitMinutes || 120;
}
function getShortName(title, isNationalService) {
  if (isNationalService) return "National Service";
  if (!title) return "Assessment";
  const original = typeof title === "string" ? title.trim() : "";
  if (!original) return "Assessment";
  const suffixes = [" Recruitment Assessment", " Technical Assessment", " Competence Assessment", " Assessment"];
  let short = original;
  for (const suffix of suffixes) {
    if (short.endsWith(suffix)) { short = short.slice(0, -suffix.length).trim(); break; }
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
  try { return new Date(value).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }); }
  catch { return value; }
}

const FILTERS = [
  { key: "all",         label: "All",         statuses: null,                                    color: "#6366f1" },
  { key: "ready",       label: "Ready",       statuses: ["unblocked"],                           color: "#16a34a" },
  { key: "in_progress", label: "In Progress", statuses: ["in_progress"],                         color: "#d97706" },
  { key: "completed",   label: "Completed",   statuses: ["completed"],                           color: "#2563eb" },
  { key: "blocked",     label: "Blocked",     statuses: ["blocked", "locked", null, undefined], color: "#64748b" },
];
const FILTER_KEYS = FILTERS.map((f) => f.key);

function matchesFilter(a, key) {
  if (key === "all") return true;
  const f = FILTERS.find((x) => x.key === key);
  if (!f || !f.statuses) return true;
  return f.statuses.includes(a.status);
}

function resolveFilterFromQuery(queryValue) {
  if (Array.isArray(queryValue)) queryValue = queryValue[0];
  if (typeof queryValue === "string" && FILTER_KEYS.includes(queryValue)) return queryValue;
  return "all";
}

const Icon = {
  Total: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1.5"/>
      <rect x="14" y="3" width="7" height="7" rx="1.5"/>
      <rect x="14" y="14" width="7" height="7" rx="1.5"/>
      <rect x="3" y="14" width="7" height="7" rx="1.5"/>
    </svg>
  ),
  Completed: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5"/>
    </svg>
  ),
  Ready: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="4" width="16" height="16" rx="3"/>
    </svg>
  ),
  InProgress: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9"/>
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>
    </svg>
  ),
  Blocked: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9"/>
      <path d="M5 5l14 14"/>
    </svg>
  ),
};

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

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [viewport, setViewport] = useState({ isMobile: false, isTablet: false });

  const [selfAssessmentStatus, setSelfAssessmentStatus] = useState(null);

  const activeFilter = useMemo(
    () => resolveFilterFromQuery(router.query.filter),
    [router.query.filter]
  );

  const setFilter = useCallback((key) => {
    if (!FILTER_KEYS.includes(key)) return;
    const next = key === "all"
      ? { pathname: router.pathname }
      : { pathname: router.pathname, query: { ...router.query, filter: key } };
    router.replace(next, undefined, { shallow: true, scroll: false });
  }, [router]);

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
    fetchSelfAssessmentStatus();
  }, [session]);

  useEffect(() => {
    if (!drawerOpen) return;
    function onKey(e) { if (e.key === "Escape") setDrawerOpen(false); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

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
      setLoading(true); setError(null);
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) { setError("Not authenticated"); setLoading(false); return; }

      const response = await fetch("/api/candidate/dashboard", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Failed to load dashboard");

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

  async function fetchSelfAssessmentStatus() {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) return;
      const resp = await fetch('/api/candidate/self-assessments', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) return;
      const items = data.items || [];
      if (items.length === 0) { setSelfAssessmentStatus(null); return; }
      if (items.some((i) => i.status === 'in_progress')) { setSelfAssessmentStatus('in_progress'); return; }
      if (items.every((i) => i.status === 'completed')) { setSelfAssessmentStatus('completed'); return; }
      setSelfAssessmentStatus('not_started');
    } catch {
      // Non-fatal — badge just doesn't show
    }
  }

  function handleStartAssessment(id) { router.push(`/assessment/${id}`); }
  async function handleSignOut() { await supabase.auth.signOut(); router.push("/login"); }

  const handleOpenDetail = useCallback((a) => { setSelectedAssessment(a); setDrawerOpen(true); }, []);
  const handleCloseDrawer = useCallback(() => { setDrawerOpen(false); }, []);

  const filteredAssessments = useMemo(
    () => assessments.filter((a) => matchesFilter(a, activeFilter)),
    [assessments, activeFilter]
  );
  const filterCounts = useMemo(() => {
    const counts = { all: assessments.length };
    for (const f of FILTERS) {
      if (f.key === "all") continue;
      counts[f.key] = assessments.filter((a) => matchesFilter(a, f.key)).length;
    }
    return counts;
  }, [assessments]);

  // Only pass counts to sidebar once data has actually loaded.
  // Until then, filterCounts prop is null → sidebar renders no count badges (no 0 0 0 0 flicker).
  const sidebarFilterCounts = assessments.length > 0 || stats.total > 0
    ? {
        all: assessments.length,
        ready: filterCounts.ready,
        in_progress: filterCounts.in_progress,
        completed: filterCounts.completed,
        blocked: filterCounts.blocked,
      }
    : null;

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

  return (
    <div style={styles.pageContainer}>
      <Head><title>Dashboard | Stratavax</title></Head>

      <div style={{
        position: 'fixed',
        zIndex: 1000,
        height: '100vh',
        top: 0, left: 0,
        width: viewport.isMobile ? '260px' : viewport.isTablet ? '72px' : '260px',
        transform: viewport.isMobile ? (mobileNavOpen ? 'translateX(0)' : 'translateX(-100%)') : 'none',
        transition: 'transform 220ms cubic-bezier(0.4, 0, 0.2, 1)',
      }}>
        <CandidateSidebar
          userName={userName}
          userEmail={session?.user?.email || ""}
          onSignOut={handleSignOut}
          activePath="/candidate/dashboard"
          onCloseMobile={() => setMobileNavOpen(false)}
          showCloseButton={viewport.isMobile}
          filterCounts={sidebarFilterCounts}
          selfAssessmentStatus={selfAssessmentStatus}
        />
      </div>

      {viewport.isMobile && mobileNavOpen && (
        <div onClick={() => setMobileNavOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 998 }} />
      )}

      <div style={{ ...styles.mainColumn, marginLeft: viewport.isMobile ? 0 : viewport.isTablet ? '72px' : '260px' }}>
        <div style={styles.pageBackground} />
        <div style={styles.pageOverlay} />

        <div style={styles.content}>
          <header style={styles.topBar}>
            <div style={styles.topBarLeft}>
              {viewport.isMobile && (
                <MobileMenuButton onClick={() => setMobileNavOpen(true)} visible={true} />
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
              <button
                type="button"
                aria-label="Help"
                title="Help"
                onClick={() => router.push("/support")}
                style={styles.requestIconBtn}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M9.5 9.2a2.6 2.6 0 1 1 3.6 2.4c-.7.3-1.1.9-1.1 1.6v.3" />
                  <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
                </svg>
              </button>
              <NotificationsBell />
              <Link href="/candidate/profile" style={styles.profileChip}>
                <span style={styles.profileChipAvatar}>{userName.charAt(0).toUpperCase()}</span>
                <span style={styles.profileChipName}>{userName}</span>
              </Link>
            </div>
          </header>

          <section style={styles.welcomeCard}>
            <div style={styles.welcomeLeft}>
              <div style={styles.welcomeEyebrow}>WELCOME BACK</div>
              <h2 style={styles.welcomeTitle}>
                {userName.split(" ")[0]}, you have <span style={styles.welcomeAccent}>{stats.ready + stats.inProgress}</span> {stats.ready + stats.inProgress === 1 ? "assessment" : "assessments"} awaiting you
              </h2>
              <p style={styles.welcomeText}>
                {stats.ready + stats.inProgress > 0
                  ? "Pick up where you left off or start a new assessment below."
                  : "All assessments are currently blocked. Use the Help button above to request an unlock."}
              </p>
            </div>
            <div style={styles.progressRing}>
              <svg width="96" height="96" viewBox="0 0 120 120">
                <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(10,25,41,0.08)" strokeWidth="10" />
                <circle cx="60" cy="60" r="52" fill="none" stroke="url(#progressGrad)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${stats.total > 0 ? (stats.completed / stats.total) * 326.7 : 0} 326.7`} transform="rotate(-90 60 60)" />
                <defs>
                  <linearGradient id="progressGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffd700" /><stop offset="100%" stopColor="#f59e0b" />
                  </linearGradient>
                </defs>
              </svg>
              <div style={styles.progressRingInner}>
                <div style={styles.progressRingNumber}>{stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0}%</div>
                <div style={styles.progressRingLabel}>{stats.completed}/{stats.total}</div>
              </div>
            </div>
          </section>

          <SupervisorContactCard />

          <DeadlineBanner assessments={assessments} />

          <section style={{
            display: "grid",
            gridTemplateColumns: viewport.isMobile ? "repeat(2, minmax(0, 1fr))" : viewport.isTablet ? "repeat(3, minmax(0, 1fr))" : "repeat(5, minmax(0, 1fr))",
            gap: 10, marginBottom: 14,
          }}>
            <KpiCard label="Total Assigned" value={stats.total} accent="rgba(99, 102, 241, 0.12)" icon={<Icon.Total />} />
            <KpiCard label="Completed" value={stats.completed} accent="rgba(34, 197, 94, 0.12)" icon={<Icon.Completed />} />
            <KpiCard label="Ready" value={stats.ready} accent="rgba(59, 130, 246, 0.12)" icon={<Icon.Ready />} />
            <KpiCard label="In Progress" value={stats.inProgress} accent="rgba(251, 191, 36, 0.12)" icon={<Icon.InProgress />} />
            <KpiCard label="Blocked" value={stats.blocked} accent="rgba(148, 163, 184, 0.12)" icon={<Icon.Blocked />} />
          </section>

          {error && (
            <div style={styles.errorBox}>
              <span>{error}</span>
              <button onClick={fetchDashboardData} style={styles.retryButton}>Retry</button>
            </div>
          )}

          <section style={styles.section}>
            <div style={styles.sectionHeader}>
              <div>
                <h3 style={styles.sectionTitle}>Your Assessments</h3>
                <p style={styles.sectionSubtitle}>Select a row to view details and begin</p>
              </div>
              <span style={styles.sectionCount}>{filteredAssessments.length} of {assessments.length}</span>
            </div>

            <div style={styles.filterChips}>
              {FILTERS.map((filter) => {
                const isActive = activeFilter === filter.key;
                const count = filterCounts[filter.key] ?? 0;
                return (
                  <button
                    key={filter.key}
                    type="button"
                    onClick={() => setFilter(filter.key)}
                    style={{
                      ...styles.filterChip,
                      background: isActive ? filter.color + "18" : "#ffffff",
                      borderColor: isActive ? filter.color : "rgba(226, 232, 240, 1)",
                      color: isActive ? filter.color : "#1e293b",
                      fontWeight: isActive ? 700 : 600,
                    }}
                  >
                    <span style={{ ...styles.filterChipDot, background: filter.color, opacity: isActive ? 1 : 0.8 }} />
                    <span>{filter.label}</span>
                    <span style={{ ...styles.filterChipCount, background: isActive ? filter.color : "rgba(241, 245, 249, 1)", color: isActive ? "white" : "#475569" }}>{count}</span>
                  </button>
                );
              })}
            </div>

            {assessments.length === 0 ? (
              <div style={styles.emptyStateCompact}>
                <span style={styles.emptyIconInline}>&#9671;</span>
                <div style={styles.emptyTextWrap}>
                  <span style={styles.emptyTitleInline}>No assessments available</span>
                  <span style={styles.emptySubInline}>Contact your supervisor to get assessments assigned to you.</span>
                </div>
              </div>
            ) : filteredAssessments.length === 0 ? (
              <div style={styles.emptyStateCompact}>
                <span style={styles.emptyIconInline}>&#9671;</span>
                <div style={styles.emptyTextWrap}>
                  <span style={styles.emptyTitleInline}>No assessments in this category</span>
                  <span style={styles.emptySubInline}>Try a different filter or click "All" to see everything.</span>
                </div>
                <button onClick={() => setFilter("all")} style={styles.emptyResetBtnInline}>Show all</button>
              </div>
            ) : (
              <>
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
                              tabIndex={isExpired ? -1 : 0}
                              style={{
                                ...styles.tr,
                                background: isSelected ? colors.light : "transparent",
                                opacity: isExpired ? 0.55 : 1,
                                cursor: isExpired ? "not-allowed" : "pointer",
                                borderLeft: isSelected ? `3px solid ${colors.border}` : "3px solid transparent",
                              }}
                            >
                              <td style={styles.td}>
                                <div style={styles.tdName}>
                                  <span style={{ ...styles.tdColorDot, background: colors.gradient }} />
                                  <div style={styles.tdNameStack}>
                                    <span style={{ ...styles.tdNameText, textDecoration: isExpired ? "line-through" : "none", color: isSelected ? colors.border : "#0a1929" }}>{displayName}</span>
                                    {ns && <span style={styles.tdNsTag}>NS</span>}
                                  </div>
                                </div>
                              </td>
                              <td style={styles.td}><span style={styles.tdType}>{assessment.typeName || "—"}</span></td>
                              <td style={styles.td}>
                                <span style={{ ...styles.statusPill, background: statusInfo.bg, color: statusInfo.color }}>
                                  <span style={{ ...styles.statusDot, background: statusInfo.dot }} />{statusInfo.label}
                                </span>
                              </td>
                              <td style={styles.td}><span style={styles.tdMuted}>{getDisplayQuestionCount(assessment)}</span></td>
                              <td style={styles.td}><span style={styles.tdMuted}>{getDisplayTimeLimitMinutes(assessment)} min</span></td>
                              <td style={styles.td}>
                                {assessment.expires_at && expiry.status !== "no_expiry" ? (
                                  <span style={{ ...styles.expiryPill, background: expiry.status === "expired" ? "rgba(220, 38, 38, 0.12)" : expiry.status === "soon" || expiry.status === "today" ? "rgba(245, 158, 11, 0.14)" : "rgba(34, 197, 94, 0.12)", color: expiry.status === "expired" ? "#dc2626" : expiry.status === "soon" || expiry.status === "today" ? "#d97706" : "#16a34a" }}>
                                    {expiry.status === "expired" ? "Expired" : expiry.status === "today" ? "Today" : `${expiry.days}d`}
                                  </span>
                                ) : (<span style={styles.tdMuted}>—</span>)}
                              </td>
                              <td style={{ ...styles.td, textAlign: "right" }}>
                                {assessment.status === "unblocked" || assessment.status === "in_progress" ? (
                                  <button
                                    onClick={(e) => { e.stopPropagation(); handleStartAssessment(assessment.id); }}
                                    style={{ ...styles.rowAction, background: colors.gradient }}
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
                          tabIndex={isExpired ? -1 : 0}
                          style={{
                            ...styles.mobileCard,
                            borderLeft: `4px solid ${colors.border}`,
                            opacity: isExpired ? 0.55 : 1,
                            background: isSelected ? colors.light : "white",
                          }}
                        >
                          <div style={styles.mobileCardHeader}>
                            <span style={{ ...styles.mobileCardName, color: isSelected ? colors.border : "#0a1929" }}>{displayName}</span>
                            {ns && <span style={styles.tdNsTag}>NS</span>}
                          </div>
                          <div style={styles.mobileCardMeta}>
                            <span style={{ ...styles.statusPill, background: statusInfo.bg, color: statusInfo.color }}>
                              <span style={{ ...styles.statusDot, background: statusInfo.dot }} />{statusInfo.label}
                            </span>
                          </div>
                          <div style={styles.mobileCardStats}>
                            <span>{getDisplayQuestionCount(assessment)} Q</span>
                            <span style={styles.mobileDot}>·</span>
                            <span>{getDisplayTimeLimitMinutes(assessment)} min</span>
                          </div>
                          {(assessment.status === "unblocked" || assessment.status === "in_progress") && (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleStartAssessment(assessment.id); }}
                              style={{ ...styles.mobileAction, background: colors.gradient }}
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

          <section style={styles.guidelinesSection}>
            <h3 style={styles.guidelinesTitle}>Assessment Guidelines</h3>
            <div style={styles.guidelinesGrid}>
              <GuidelineCard icon="01" title="Time Limit" text="Time limits depend on the assessment type. National Service is 90 minutes; other assessments are 120 minutes." />
              <GuidelineCard icon="02" title="Single Attempt" text="Each assessment can only be taken once. Results are final upon submission." />
              <GuidelineCard icon="03" title="Supervisor Approval" text="Most assessments require supervisor approval. National Service is always available." />
              <GuidelineCard icon="04" title="Auto-Save" text="Your answers are automatically saved. Resume in-progress assessments anytime." />
              <GuidelineCard icon="05" title="Data Privacy" text="Your assessment data is encrypted. Results are only shared with authorized supervisors." />
              <GuidelineCard icon="06" title="Fair Assessment" text="All candidates are assessed using the same standardized criteria." />
            </div>
          </section>

          <div style={styles.infoNote}>
            <span style={styles.infoIcon}>i</span>
            <span><strong>Note:</strong> The <strong>National Service Assessment</strong> is always available to all candidates. Other assessments must be <strong>unblocked by your supervisor</strong> before starting. If an assessment has been reset, refresh the dashboard and it will show as ready.</span>
          </div>

          <footer style={styles.footer}>
            <div style={styles.footerContent}>
              <div style={styles.footerLeft}><span style={styles.footerBrand}>Stratavax</span><span style={styles.footerDivider}>|</span><span style={styles.footerText}>Talent Assessment Platform</span></div>
              <div style={styles.footerCenter}><span style={styles.footerText}>© {currentYear} Stratavax. All rights reserved.</span></div>
              <div style={styles.footerRight}><Link href="/privacy" style={styles.footerLink}>Privacy Policy</Link><span style={styles.footerDot}>•</span><Link href="/terms" style={styles.footerLink}>Terms of Service</Link><span style={styles.footerDot}>•</span><Link href="/support" style={styles.footerLink}>Support</Link></div>
            </div>
          </footer>
        </div>
      </div>

      {drawerOpen && selectedAssessment && (
        <AssessmentDrawer assessment={selectedAssessment} isMobile={viewport.isMobile} onClose={handleCloseDrawer} onStart={handleStartAssessment} />
      )}

      <style jsx>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes slideInRight { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes fadeInBackdrop { from { opacity: 0; } to { opacity: 1; } }
      `}</style>
    </div>
  );
}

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
      <div onClick={onClose} style={styles.drawerBackdrop} aria-hidden="true" />
      <aside role="dialog" aria-modal="true" style={{ ...styles.drawer, width: isMobile ? "100%" : 520 }}>
        <div style={styles.drawerHeader}>
          <div style={styles.drawerHeaderLeft}>
            <span style={{ ...styles.drawerColorDot, background: colors.gradient }} />
            <div style={styles.drawerHeaderText}>
              <div style={styles.drawerEyebrow}>ASSESSMENT DETAIL</div>
              <h2 style={styles.drawerTitle}>{assessment.title}</h2>
            </div>
          </div>
          <button type="button" onClick={onClose} style={styles.drawerCloseBtn}>✕</button>
        </div>
        <div style={styles.drawerBody}>
          <div style={styles.drawerStatusRow}>
            <span style={styles.drawerTypePill}>{assessment.typeName}</span>
            <span style={{ ...styles.drawerStatusBadge, background: statusInfo.bg, color: statusInfo.color }}>
              <span style={{ ...styles.statusDot, background: statusInfo.dot }} />{statusInfo.label}
            </span>
            {ns && (<span style={styles.drawerNsBadge}>National Service</span>)}
          </div>
          {assessment.description && (
            <div style={styles.drawerSection}>
              <div style={styles.drawerSectionLabel}>About this assessment</div>
              <p style={styles.drawerDescription}>{assessment.description}</p>
            </div>
          )}
          <div style={styles.drawerSection}>
            <div style={styles.drawerSectionLabel}>Details</div>
            <div style={styles.drawerMetaGrid}>
              <div style={styles.drawerMetaItem}><div style={styles.drawerMetaLabel}>Time Limit</div><div style={styles.drawerMetaValue}>{getDisplayTimeLimitMinutes(assessment)} minutes</div></div>
              <div style={styles.drawerMetaItem}><div style={styles.drawerMetaLabel}>Questions</div><div style={styles.drawerMetaValue}>{getDisplayQuestionCount(assessment)}</div></div>
              <div style={styles.drawerMetaItem}><div style={styles.drawerMetaLabel}>Attempts</div><div style={styles.drawerMetaValue}>{assessment.attemptsAllowed === 1 ? "Single attempt" : `${assessment.attemptsAllowed} attempts`}</div></div>
              <div style={styles.drawerMetaItem}><div style={styles.drawerMetaLabel}>Type</div><div style={styles.drawerMetaValue}>{assessment.typeName}</div></div>
            </div>
          </div>
        </div>
        <div style={styles.drawerFooter}>
          {canStart ? (
            <>
              <button type="button" onClick={onClose} style={styles.drawerSecondaryBtn}>Close</button>
              <button type="button" onClick={() => onStart(assessment.id)} style={{ ...styles.drawerPrimaryBtn, background: colors.gradient }}>{assessment.status === "in_progress" ? "Continue Assessment" : "Start Assessment"}</button>
            </>
          ) : isCompleted ? (
            <>
              <button type="button" onClick={onClose} style={styles.drawerSecondaryBtn}>Close</button>
              <span style={styles.drawerCompletedTag}>Completed</span>
            </>
          ) : (
            <>
              <button type="button" onClick={onClose} style={styles.drawerSecondaryBtn}>Close</button>
              <span style={styles.drawerLockedTag}>{isExpired ? "Expired" : assessment.isNationalService ? "Contact support" : "Awaiting supervisor unlock"}</span>
            </>
          )}
        </div>
      </aside>
    </>
  );
}

function KpiCard({ label, value, accent, icon }) {
  return (
    <div style={styles.kpiCard}>
      <div style={{ ...styles.kpiIconBox, background: accent, color: "#0a1929" }}>{icon}</div>
      <div style={styles.kpiBody}>
        <div style={{ ...styles.kpiValue, color: "#0a1929" }}>{value}</div>
        <div style={styles.kpiLabel}>{label}</div>
      </div>
    </div>
  );
}

function GuidelineCard({ icon, title, text }) {
  return (
    <div style={styles.guidelineCard}>
      <div style={styles.guidelineNum}>{icon}</div>
      <div>
        <h4 style={styles.guidelineCardTitle}>{title}</h4>
        <p style={styles.guidelineCardText}>{text}</p>
      </div>
    </div>
  );
}

const styles = {
  pageContainer: { position: "relative", minHeight: "100vh", width: "100%", background: "#f8fafc" },
  mainColumn: { position: "relative", minHeight: "100vh", transition: "margin-left 220ms ease", overflow: "hidden" },
  pageBackground: { position: "fixed", inset: 0, backgroundImage: "url(/images/dashboard1-bg.jpg)", backgroundSize: "cover", backgroundPosition: "center", backgroundAttachment: "fixed", zIndex: 0, pointerEvents: "none", filter: "blur(2px) saturate(1.05)", transform: "scale(1.03)" },
  pageOverlay: { position: "fixed", inset: 0, background: "linear-gradient(180deg, rgba(10,25,41,0.28) 0%, rgba(10,25,41,0.14) 35%, rgba(10,25,41,0.32) 100%)", zIndex: 0, pointerEvents: "none" },
  content: { position: "relative", zIndex: 1, minHeight: "100vh", width: "100%", display: "flex", flexDirection: "column", padding: "16px 20px 0", boxSizing: "border-box", maxWidth: 1800, margin: "0 auto" },
  loadingContainer: { minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden", background: "#0a1929" },
  loadingBackground: { position: "absolute", inset: 0, backgroundImage: "url(/images/loading-bg.jpg)", backgroundSize: "cover", backgroundPosition: "center", filter: "brightness(0.7)", zIndex: 0 },
  loadingOverlay: { position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(10,25,41,0.6), rgba(10,25,41,0.85))", zIndex: 0 },
  loadingContent: { position: "relative", textAlign: "center", color: "white", zIndex: 1 },
  loadingLogo: { fontSize: 32, fontWeight: 700, marginBottom: 20, letterSpacing: 2, color: "white" },
  loadingSpinner: { width: 50, height: 50, border: "4px solid rgba(255,255,255,0.2)", borderTop: "4px solid white", borderRadius: "50%", animation: "spin 1s linear infinite", margin: "0 auto 20px" },
  loadingText: { fontSize: 16, opacity: 0.9 },
  topBar: { position: "relative", zIndex: 50, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "12px 18px", background: "rgba(255,255,255,0.82)", backdropFilter: "blur(20px)", borderRadius: 14, border: "1px solid rgba(255,255,255,0.5)", boxShadow: "0 1px 3px rgba(10,25,41,0.08)", marginBottom: 14, flexWrap: "wrap" },
  topBarLeft: { display: "flex", alignItems: "center", gap: 14 },
  topBarRight: { display: "flex", alignItems: "center", gap: 10 },
  pageTitle: { fontSize: 20, fontWeight: 700, color: "#0a1929", margin: 0 },
  breadcrumb: { display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#94a3b8", marginTop: 2 },
  breadcrumbSep: { color: "#cbd5e1" },
  breadcrumbActive: { color: "#334155", fontWeight: 500 },
  requestIconBtn: { width: 38, height: 38, borderRadius: 10, background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.30)", color: "#b45309", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0 },
  profileChip: { display: "flex", alignItems: "center", gap: 8, padding: "6px 14px 6px 6px", background: "rgba(10,25,41,0.04)", border: "1px solid rgba(10,25,41,0.06)", borderRadius: 50, textDecoration: "none", color: "#0a1929", fontSize: 13, fontWeight: 500 },
  profileChipAvatar: { width: 28, height: 28, borderRadius: "50%", background: "linear-gradient(135deg,#6366f1,#4f46e5)", color: "white", fontWeight: 700, fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center" },
  profileChipName: { maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  welcomeCard: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20, padding: "20px 24px", background: "rgba(255,255,255,0.92)", backdropFilter: "blur(20px)", borderRadius: 16, border: "1px solid rgba(255,255,255,0.5)", boxShadow: "0 4px 24px rgba(10,25,41,0.08)", marginBottom: 14, flexWrap: "wrap" },
  welcomeLeft: { flex: "1 1 300px", minWidth: 0 },
  welcomeEyebrow: { fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#6366f1", marginBottom: 6 },
  welcomeTitle: { fontSize: 20, fontWeight: 700, color: "#0a1929", margin: "0 0 4px 0", lineHeight: 1.3 },
  welcomeAccent: { color: "#6366f1" },
  welcomeText: { fontSize: 13.5, color: "#64748b", margin: 0, lineHeight: 1.5 },
  progressRing: { position: "relative", width: 96, height: 96, flexShrink: 0 },
  progressRingInner: { position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" },
  progressRingNumber: { fontSize: 18, fontWeight: 800, color: "#0a1929", lineHeight: 1 },
  progressRingLabel: { fontSize: 10, color: "#64748b", fontWeight: 600, marginTop: 2 },
  kpiCard: { display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: "#ffffff", borderRadius: 12, border: "1px solid rgba(10,25,41,0.06)", boxShadow: "0 1px 3px rgba(10,25,41,0.08)", minWidth: 0 },
  kpiIconBox: { width: 32, height: 32, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  kpiBody: { display: "flex", flexDirection: "column", minWidth: 0 },
  kpiValue: { fontSize: 20, fontWeight: 800, lineHeight: 1 },
  kpiLabel: { fontSize: 11, color: "#1e293b", fontWeight: 600, marginTop: 3, textTransform: "uppercase", letterSpacing: "0.04em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  section: { marginBottom: 14 },
  sectionHeader: { display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 10, flexWrap: "wrap", gap: 10 },
  sectionTitle: { fontSize: 17, fontWeight: 700, color: "#0a1929", margin: 0 },
  sectionSubtitle: { fontSize: 12.5, color: "#475569", margin: "2px 0 0 0" },
  sectionCount: { fontSize: 11.5, fontWeight: 600, color: "#334155", padding: "5px 12px", background: "rgba(255,255,255,0.9)", backdropFilter: "blur(20px)", borderRadius: 50, border: "1px solid rgba(255,255,255,0.5)", whiteSpace: "nowrap" },
  filterChips: { display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" },
  filterChip: { display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", border: "1px solid", borderRadius: 50, cursor: "pointer", fontFamily: "inherit", fontSize: 12.5 },
  filterChipDot: { width: 7, height: 7, borderRadius: "50%" },
  filterChipCount: { fontSize: 11, fontWeight: 700, padding: "1px 6px", borderRadius: 50, minWidth: 18, textAlign: "center" },
  tableWrapper: { background: "rgba(255,255,255,0.96)", backdropFilter: "blur(20px)", borderRadius: 14, border: "1px solid rgba(255,255,255,0.6)", boxShadow: "0 4px 24px rgba(10,25,41,0.08)", overflow: "hidden", marginBottom: 12 },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: { padding: "10px 14px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.06em", background: "rgba(248,250,252,0.9)", borderBottom: "1px solid rgba(10,25,41,0.06)", whiteSpace: "nowrap" },
  tr: { borderBottom: "1px solid rgba(10,25,41,0.04)" },
  td: { padding: "12px 14px", color: "#334155", verticalAlign: "middle" },
  tdName: { display: "flex", alignItems: "center", gap: 10, minWidth: 0 },
  tdColorDot: { width: 8, height: 8, borderRadius: "50%", flexShrink: 0 },
  tdNameStack: { display: "flex", alignItems: "center", gap: 8, minWidth: 0 },
  tdNameText: { fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  tdNsTag: { fontSize: 9, fontWeight: 800, padding: "2px 6px", background: "rgba(29,78,216,0.12)", color: "#1d4ed8", borderRadius: 4 },
  tdType: { fontSize: 12, color: "#64748b" },
  tdMuted: { fontSize: 12.5, color: "#64748b" },
  tdCompleted: { fontSize: 12.5, fontWeight: 600, color: "#16a34a" },
  statusPill: { display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 9px", borderRadius: 50, fontSize: 11.5, fontWeight: 600, whiteSpace: "nowrap" },
  statusDot: { width: 6, height: 6, borderRadius: "50%", flexShrink: 0 },
  expiryPill: { display: "inline-block", padding: "3px 9px", borderRadius: 6, fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap" },
  rowAction: { padding: "6px 14px", color: "white", border: "none", borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" },
  mobileList: { display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 },
  mobileCard: { padding: "16px", background: "rgba(255,255,255,0.96)", backdropFilter: "blur(20px)", borderRadius: 12, border: "1px solid rgba(255,255,255,0.6)", cursor: "pointer" },
  mobileCardHeader: { display: "flex", alignItems: "center", gap: 8, marginBottom: 10 },
  mobileCardName: { fontSize: 15, fontWeight: 700, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  mobileCardMeta: { display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" },
  mobileCardStats: { display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#64748b", marginBottom: 12 },
  mobileDot: { color: "#cbd5e1" },
  mobileAction: { width: "100%", padding: "10px 16px", color: "white", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" },
  emptyStateCompact: { display: "flex", alignItems: "center", gap: 14, padding: "16px 20px", background: "rgba(255,255,255,0.92)", backdropFilter: "blur(20px)", borderRadius: 12, border: "1px solid rgba(255,255,255,0.5)", marginBottom: 16 },
  emptyIconInline: { fontSize: 22, color: "#cbd5e1", lineHeight: 1 },
  emptyTextWrap: { display: "flex", flexDirection: "column", gap: 2, flex: 1, minWidth: 0 },
  emptyTitleInline: { fontSize: 14, fontWeight: 700, color: "#0a1929" },
  emptySubInline: { fontSize: 12.5, color: "#64748b" },
  emptyResetBtnInline: { marginLeft: "auto", padding: "7px 16px", background: "linear-gradient(135deg,#1a237e,#4f46e5)", color: "white", border: "none", borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" },
  errorBox: { marginBottom: 12, padding: "10px 14px", borderRadius: 10, background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", color: "#b91c1c", display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13, gap: 12 },
  retryButton: { padding: "5px 14px", background: "#ef4444", color: "white", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 12, fontWeight: 600 },
  guidelinesSection: { marginBottom: 14, background: "rgba(255,255,255,0.92)", backdropFilter: "blur(20px)", borderRadius: 14, padding: "16px 20px", border: "1px solid rgba(255,255,255,0.5)", boxShadow: "0 1px 3px rgba(10,25,41,0.08)" },
  guidelinesTitle: { fontSize: 14, fontWeight: 700, color: "#0a1929", margin: "0 0 10px 0" },
  guidelinesGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 },
  guidelineCard: { display: "flex", alignItems: "flex-start", gap: 10, padding: "10px 12px", background: "#f8fafc", borderRadius: 10, border: "1px solid #f1f5f9" },
  guidelineNum: { width: 24, height: 24, borderRadius: 6, background: "rgba(99,102,241,0.1)", color: "#4f46e5", fontSize: 10, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, letterSpacing: "0.04em" },
  guidelineCardTitle: { fontSize: 12, fontWeight: 700, color: "#0a1929", margin: "0 0 2px 0" },
  guidelineCardText: { fontSize: 11.5, color: "#475569", margin: 0, lineHeight: 1.45 },
  infoNote: { padding: "10px 14px", background: "rgba(219,234,254,0.75)", borderRadius: 10, display: "flex", alignItems: "flex-start", gap: 10, color: "#1e40af", fontSize: 12.5, border: "1px solid rgba(59,130,246,0.2)", lineHeight: 1.55, marginBottom: 14 },
  infoIcon: { fontSize: 14, fontWeight: 700, flexShrink: 0, width: 16, height: 16, borderRadius: "50%", background: "#3b82f6", color: "white", display: "flex", alignItems: "center", justifyContent: "center", fontStyle: "italic", fontFamily: "Georgia, serif" },
  footer: { marginTop: "auto", padding: "14px 0 18px", borderTop: "1px solid rgba(10,25,41,0.06)" },
  footerContent: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" },
  footerLeft: { display: "flex", alignItems: "center", gap: 8 },
  footerBrand: { fontSize: 13, fontWeight: 700, color: "#0a1929" },
  footerDivider: { color: "#cbd5e1" },
  footerText: { fontSize: 12, color: "#64748b" },
  footerCenter: { display: "flex", alignItems: "center", gap: 8 },
  footerRight: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" },
  footerLink: { fontSize: 12, color: "#475569", textDecoration: "none" },
  footerDot: { fontSize: 12, color: "#cbd5e1" },
  drawerBackdrop: { position: "fixed", inset: 0, background: "rgba(10,25,41,0.45)", backdropFilter: "blur(4px)", zIndex: 60 },
  drawer: { position: "fixed", top: 0, right: 0, bottom: 0, background: "white", zIndex: 61, display: "flex", flexDirection: "column", boxShadow: "-8px 0 40px rgba(10,25,41,0.18)", overflow: "hidden" },
  drawerHeader: { display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: "20px 24px", borderBottom: "1px solid rgba(10,25,41,0.06)", background: "linear-gradient(180deg,#f8fafc 0%,#ffffff 100%)", flexShrink: 0 },
  drawerHeaderLeft: { display: "flex", alignItems: "flex-start", gap: 12, flex: 1, minWidth: 0 },
  drawerColorDot: { width: 12, height: 12, borderRadius: "50%", flexShrink: 0, marginTop: 6 },
  drawerHeaderText: { flex: 1, minWidth: 0 },
  drawerEyebrow: { fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", color: "#94a3b8", marginBottom: 4 },
  drawerTitle: { fontSize: 18, fontWeight: 700, color: "#0a1929", margin: 0, lineHeight: 1.3 },
  drawerCloseBtn: { width: 34, height: 34, borderRadius: 8, background: "rgba(10,25,41,0.04)", border: "1px solid rgba(10,25,41,0.06)", color: "#64748b", fontSize: 14, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  drawerBody: { flex: 1, overflowY: "auto", padding: "20px 24px", display: "flex", flexDirection: "column", gap: 20 },
  drawerStatusRow: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" },
  drawerTypePill: { fontSize: 11.5, color: "#64748b", padding: "4px 12px", background: "#f1f5f9", borderRadius: 50, fontWeight: 600 },
  drawerStatusBadge: { display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 12px", borderRadius: 50, fontSize: 12, fontWeight: 700 },
  drawerNsBadge: { fontSize: 11, fontWeight: 700, padding: "4px 12px", background: "#dbeafe", color: "#1e40af", borderRadius: 50 },
  drawerSection: { display: "flex", flexDirection: "column", gap: 8 },
  drawerSectionLabel: { fontSize: 11, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.06em", textTransform: "uppercase" },
  drawerDescription: { fontSize: 13.5, color: "#334155", lineHeight: 1.6, margin: 0 },
  drawerMetaGrid: { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 },
  drawerMetaItem: { padding: "12px 14px", background: "#f8fafc", borderRadius: 10, border: "1px solid #f1f5f9" },
  drawerMetaLabel: { fontSize: 10.5, color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 },
  drawerMetaValue: { fontSize: 14, fontWeight: 700, color: "#0a1929" },
  drawerFooter: { display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, padding: "16px 24px", borderTop: "1px solid rgba(10,25,41,0.06)", background: "#f8fafc", flexShrink: 0, flexWrap: "wrap" },
  drawerSecondaryBtn: { padding: "10px 20px", background: "white", color: "#334155", border: "1px solid rgba(10,25,41,0.12)", borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: "pointer" },
  drawerPrimaryBtn: { padding: "10px 24px", color: "white", border: "none", borderRadius: 10, fontSize: 13.5, fontWeight: 700, cursor: "pointer", boxShadow: "0 4px 14px rgba(10,25,41,0.2)" },
  drawerCompletedTag: { fontSize: 13, fontWeight: 700, color: "#16a34a", padding: "10px 16px" },
  drawerLockedTag: { fontSize: 13, fontWeight: 600, color: "#64748b", padding: "10px 16px" },
};
