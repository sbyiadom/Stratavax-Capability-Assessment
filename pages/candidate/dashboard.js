// pages/candidate/dashboard.js
import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Head from "next/head";
import { useRequireAuth } from "../../utils/requireAuth";
import { supabase } from "../../supabase/client";
import AppLayout from "../../components/AppLayout";
import { MobileMenuButton } from "../../components/CandidateSidebar";

// ============================================================
// PRESERVED HELPERS
// ============================================================
const ASSESSMENT_COLORS = {
  general:                  { gradient: "linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)", border: "#6366f1", light: "rgba(99, 102, 241, 0.08)" },
  leadership:               { gradient: "linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)", border: "#8b5cf6", light: "rgba(139, 92, 246, 0.08)" },
  cognitive:                { gradient: "linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)", border: "#06b6d4", light: "rgba(6, 182, 212, 0.08)" },
  cultural:                 { gradient: "linear-gradient(135deg, #10b981 0%, #059669 100%)", border: "#10b981", light: "rgba(16, 185, 129, 0.08)" },
  personality:              { gradient: "linear-gradient(135deg, #14b8a6 0%, #0d9488 100%)", border: "#14b8a6", light: "rgba(20, 184, 166, 0.08)" },
  strategic_leadership:     { gradient: "linear-gradient(135deg, #1e40af 0%, #1e3a8a 100%)", border: "#1e40af", light: "rgba(30, 64, 175, 0.08)" },
  performance:              { gradient: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)", border: "#f59e0b", light: "rgba(245, 158, 11, 0.08)" },
  technical:                { gradient: "linear-gradient(135deg, #ef4444 0%, #dc2626 100%)", border: "#ef4444", light: "rgba(239, 68, 68, 0.08)" },
  behavioral:               { gradient: "linear-gradient(135deg, #a855f7 0%, #9333ea 100%)", border: "#a855f7", light: "rgba(168, 85, 247, 0.08)" },
  manufacturing_baseline:   { gradient: "linear-gradient(135deg, #22c55e 0%, #16a34a 100%)", border: "#22c55e", light: "rgba(34, 197, 94, 0.08)" },
  manufacturing_technical:  { gradient: "linear-gradient(135deg, #ef4444 0%, #dc2626 100%)", border: "#ef4444", light: "rgba(239, 68, 68, 0.08)" },
  national_service:         { gradient: "linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%)", border: "#1d4ed8", light: "rgba(29, 78, 216, 0.08)" },
  practical_mechanical:     { gradient: "linear-gradient(135deg, #1a237e 0%, #0d47a1 100%)", border: "#1a237e", light: "rgba(26, 35, 126, 0.08)" },
  practical_electrical:     { gradient: "linear-gradient(135deg, #b71c1c 0%, #880e4f 100%)", border: "#b71c1c", light: "rgba(183, 28, 28, 0.08)" },
  practical_logistics:      { gradient: "linear-gradient(135deg, #e65100 0%, #bf360c 100%)", border: "#e65100", light: "rgba(230, 81, 0, 0.08)" },
  practical_quality:        { gradient: "linear-gradient(135deg, #1b5e20 0%, #004d40 100%)", border: "#1b5e20", light: "rgba(27, 94, 32, 0.08)" },
};

function getAssessmentColor(typeCode) { return ASSESSMENT_COLORS[typeCode] || ASSESSMENT_COLORS.general; }
function getExpirationStatus(expiresAt) {
  if (!expiresAt) return { status: "no_expiry", label: "", color: "", days: null };
  const now = new Date();
  const expiry = new Date(expiresAt);
  const diffTime = expiry - now;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { status: "expired", label: "EXPIRED", color: "#dc2626", days: diffDays };
  if (diffDays === 0) return { status: "today", label: "Expires Today", color: "#f59e0b", days: 0 };
  if (diffDays <= 7) return { status: "soon", label: `${diffDays} days remaining`, color: "#f59e0b", days: diffDays };
  return { status: "ok", label: `${diffDays} days remaining`, color: "#16a34a", days: diffDays };
}
function isNationalServiceAssessment(assessment) { return assessment?.isNationalService || assessment?.typeCode === "national_service"; }
function isPracticalAssessment(assessment) { return assessment?.typeCode && assessment.typeCode.startsWith("practical_"); }
function getDisplayQuestionCount(assessment) {
  if (isNationalServiceAssessment(assessment)) return assessment.questionCount || 80;
  if (isPracticalAssessment(assessment)) return assessment.questionCount || 40;
  return assessment.questionCount || 100;
}
function getDisplayTimeLimitMinutes(assessment) {
  if (isNationalServiceAssessment(assessment)) return assessment.timeLimitMinutes || 90;
  if (isPracticalAssessment(assessment)) return assessment.timeLimitMinutes || 90;
  return assessment.timeLimitMinutes || 120;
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
    case "unblocked": return { bg: "rgba(34, 197, 94, 0.12)", color: "#16a34a", label: "Ready to Start", dot: "#16a34a" };
    case "in_progress": return { bg: "rgba(251, 191, 36, 0.12)", color: "#d97706", label: "In Progress", dot: "#d97706" };
    case "completed": return { bg: "rgba(59, 130, 246, 0.12)", color: "#2563eb", label: "Completed", dot: "#2563eb" };
    default: return { bg: "rgba(148, 163, 184, 0.12)", color: "#64748b", label: "Blocked", dot: "#64748b" };
  }
}
function formatDate(value) {
  if (!value) return "N/A";
  try { return new Date(value).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }); } catch { return value; }
}

const FILTERS = [
  { key: "all", label: "All", statuses: null, color: "#6366f1" },
  { key: "ready", label: "Ready", statuses: ["unblocked"], color: "#16a34a" },
  { key: "in_progress", label: "In Progress", statuses: ["in_progress"], color: "#d97706" },
  { key: "completed", label: "Completed", statuses: ["completed"], color: "#2563eb" },
  { key: "blocked", label: "Blocked", statuses: ["blocked", "locked", null, undefined], color: "#64748b" },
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
      setLoading(true);
      setError(null);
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

  function handleStartAssessment(assessmentId) { router.push(`/assessment/${assessmentId}`); }
  async function handleSignOut() { await supabase.auth.signOut(); router.push("/login"); }

  const handleOpenDetail = useCallback((assessment) => { setSelectedAssessment(assessment); setDrawerOpen(true); }, []);
  const handleCloseDrawer = useCallback(() => { setDrawerOpen(false); }, []);

  const filteredAssessments = useMemo(() => assessments.filter((a) => matchesFilter(a, activeFilter)), [assessments, activeFilter]);
  const filterCounts = useMemo(() => {
    const counts = { all: assessments.length };
    for (const f of FILTERS) {
      if (f.key === "all") continue;
      counts[f.key] = assessments.filter((a) => matchesFilter(a, f.key)).length;
    }
    return counts;
  }, [assessments]);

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
    <AppLayout background="/images/dashboard1-bg.jpg">
      <Head><title>Dashboard | Stratavax</title></Head>

      <div style={styles.content}>
        {/* Top bar */}
        <header style={styles.topBar}>
          <div style={styles.topBarLeft}>
            {/* If we need a hamburger here, we can add it, but AppLayout already has one on mobile */}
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
              {userName.split(" ")[0]}, you have <span style={styles.welcomeAccent}>{stats.ready + stats.inProgress}</span> {stats.ready + stats.inProgress === 1 ? "assessment" : "assessments"} awaiting you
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
              <circle cx="60" cy="60" r="52" fill="none" stroke="url(#progressGrad)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${stats.total > 0 ? (stats.completed / stats.total) * 326.7 : 0} 326.7`} transform="rotate(-90 60 60)" />
              <defs>
                <linearGradient id="progressGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ffd700" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
              </defs>
            </svg>
            <div style={styles.progressRingInner}>
              <div style={styles.progressRingNumber}>{stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0}%</div>
              <div style={styles.progressRingLabel}>{stats.completed}/{stats.total}</div>
            </div>
          </div>
        </section>

        {/* KPI row */}
        <section style={styles.kpiGrid}>
          <KpiCard label="Total Assigned" value={stats.total} accent="rgba(99, 102, 241, 0.12)" icon="◈" />
          <KpiCard label="Completed" value={stats.completed} accent="rgba(34, 197, 94, 0.12)" icon="✔" />
          <KpiCard label="Ready" value={stats.ready} accent="rgba(59, 130, 246, 0.12)" icon="▢" />
          <KpiCard label="In Progress" value={stats.inProgress} accent="rgba(251, 191, 36, 0.12)" icon="◉" />
          <KpiCard label="Blocked" value={stats.blocked} accent="rgba(148, 163, 184, 0.12)" icon="●" />
        </section>

        {error && (
          <div style={styles.errorBox}>
            <span>{error}</span>
            <button onClick={fetchDashboardData} style={styles.retryButton}>Retry</button>
          </div>
        )}

        {/* Assessment section */}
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
                <button key={filter.key} type="button" onClick={() => setActiveFilter(filter.key)} style={{ ...styles.filterChip, background: isActive ? filter.color + "18" : "#ffffff", borderColor: isActive ? filter.color : "rgba(226, 232, 240, 1)", color: isActive ? filter.color : "#1e293b", fontWeight: isActive ? 700 : 600 }}>
                  <span style={{ ...styles.filterChipDot, background: filter.color, opacity: isActive ? 1 : 0.8 }} />
                  <span>{filter.label}</span>
                  <span style={{ ...styles.filterChipCount, background: isActive ? filter.color : "rgba(241, 245, 249, 1)", color: isActive ? "white" : "#475569" }}>{count}</span>
                </button>
              );
            })}
          </div>

          {assessments.length === 0 ? (
            <div style={styles.emptyState}>
              <div style={styles.emptyIcon}>◇</div>
              <p style={styles.emptyTitle}>No assessments available</p>
              <p style={styles.emptySub}>Contact your supervisor to get assessments assigned to you.</p>
            </div>
          ) : filteredAssessments.length === 0 ? (
            <div style={styles.emptyState}>
              <div style={styles.emptyIcon}>◇</div>
              <p style={styles.emptyTitle}>No assessments in this category</p>
              <p style={styles.emptySub}>Try a different filter or click "All" to see everything.</p>
              <button onClick={() => setActiveFilter("all")} style={styles.emptyResetBtn}>Show all</button>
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
                          <tr key={assessment.id} onClick={() => !isExpired && handleOpenDetail(assessment)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!isExpired) handleOpenDetail(assessment); } }} tabIndex={isExpired ? -1 : 0} role="button" style={{ ...styles.tr, background: isSelected ? colors.light : "transparent", opacity: isExpired ? 0.55 : 1, cursor: isExpired ? "not-allowed" : "pointer", borderLeft: isSelected ? `3px solid ${colors.border}` : "3px solid transparent" }}>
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
                            <td style={styles.td}><span style={{ ...styles.statusPill, background: statusInfo.bg, color: statusInfo.color }}><span style={{ ...styles.statusDot, background: statusInfo.dot }} />{statusInfo.label}</span></td>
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
                                <button onClick={(e) => { e.stopPropagation(); handleStartAssessment(assessment.id); }} style={{ ...styles.rowAction, background: colors.gradient }}>{assessment.status === "in_progress" ? "Continue" : "Start"}</button>
                              ) : assessment.status === "completed" ? (<span style={styles.tdCompleted}>Done</span>) : (<span style={styles.tdMuted}>Locked</span>)}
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
                      <div key={assessment.id} onClick={() => !isExpired && handleOpenDetail(assessment)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!isExpired) handleOpenDetail(assessment); } }} tabIndex={isExpired ? -1 : 0} role="button" style={{ ...styles.mobileCard, borderLeft: `4px solid ${colors.border}`, opacity: isExpired ? 0.55 : 1, background: isSelected ? colors.light : "white" }}>
                        <div style={styles.mobileCardHeader}>
                          <span style={{ ...styles.mobileCardName, color: isSelected ? colors.border : "#0a1929" }}>{displayName}</span>
                          {ns && <span style={styles.tdNsTag}>NS</span>}
                        </div>
                        <div style={styles.mobileCardMeta}>
                          <span style={{ ...styles.statusPill, background: statusInfo.bg, color: statusInfo.color }}><span style={{ ...styles.statusDot, background: statusInfo.dot }} />{statusInfo.label}</span>
                          {assessment.expires_at && expiry.status !== "no_expiry" && (
                            <span style={{ ...styles.expiryPill, background: expiry.status === "expired" ? "rgba(220, 38, 38, 0.12)" : expiry.status === "soon" || expiry.status === "today" ? "rgba(245, 158, 11, 0.14)" : "rgba(34, 197, 94, 0.12)", color: expiry.status === "expired" ? "#dc2626" : expiry.status === "soon" || expiry.status === "today" ? "#d97706" : "#16a34a" }}>
                              {expiry.status === "expired" ? "Expired" : expiry.status === "today" ? "Expires today" : `${expiry.days}d left`}
                            </span>
                          )}
                        </div>
                        <div style={styles.mobileCardStats}>
                          <span>{getDisplayQuestionCount(assessment)} Q</span>
                          <span style={styles.mobileDot}>·</span>
                          <span>{getDisplayTimeLimitMinutes(assessment)} min</span>
                        </div>
                        {(assessment.status === "unblocked" || assessment.status === "in_progress") && (
                          <button onClick={(e) => { e.stopPropagation(); handleStartAssessment(assessment.id); }} style={{ ...styles.mobileAction, background: colors.gradient }}>{assessment.status === "in_progress" ? "Continue" : "Start"}</button>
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
            <GuidelineCard icon="⏱" title="Time Limit" text="Assessment time limits depend on the assessment type. National Service is 90 minutes; other assessments are 120 minutes." />
            <GuidelineCard icon="↻" title="Single Attempt" text="Each assessment can only be taken once. Results are final upon submission." />
            <GuidelineCard icon="◉" title="Supervisor Approval" text="Most assessments require supervisor approval. National Service is always available." />
            <GuidelineCard icon="◈" title="Auto-Save" text="Your answers are automatically saved. Resume in-progress assessments anytime." />
            <GuidelineCard icon="◒" title="Data Privacy" text="Your assessment data is encrypted. Results are only shared with authorized supervisors." />
            <GuidelineCard icon="◐" title="Fair Assessment" text="All candidates are assessed using the same standardized criteria." />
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

      {drawerOpen && selectedAssessment && (
        <AssessmentDrawer assessment={selectedAssessment} isMobile={viewport.isMobile} onClose={handleCloseDrawer} onStart={handleStartAssessment} />
      )}

      <style jsx>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes slideInRight { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes fadeInBackdrop { from { opacity: 0; } to { opacity: 1; } }
      `}</style>
    </AppLayout>
  );
}

function AssessmentDrawer({ assessment, isMobile, onClose, onStart }) {
  // (Component content remains the same)
  return null; // Keep your original content here
}

function KpiCard({ label, value, accent, icon }) {
  return (
    <div style={styles.kpiCard}>
      <div style={{ ...styles.kpiIconBox, background: accent, color: "#0a1929" }} aria-hidden="true">{icon}</div>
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
      <div style={styles.guidelineIcon}>{icon}</div>
      <div>
        <h4 style={styles.guidelineCardTitle}>{title}</h4>
        <p style={styles.guidelineCardText}>{text}</p>
      </div>
    </div>
  );
}

// Keep all your existing `styles` object here exactly as it was.
const styles = {
  // ... (Your styles object is already correctly defined from the previous message, just paste it back here)
};
