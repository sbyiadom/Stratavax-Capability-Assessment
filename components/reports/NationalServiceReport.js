// components/reports/NationalServiceReport.js - REDESIGNED (5-Zone Parity)
// Behaviour thresholds aligned with StratavaxReport.js.
// Removed: floating Behavioral Matrix pill, "Behavioral flags:" sentence,
// duplicate Assessment Statistics block, inline Back button (page shell owns it).

import React, { useEffect, useState } from 'react';
import { supabase } from '../../supabase/client';
import {
  getClassificationDetailsFromPercentage,
  PERFORMANCE_BANDS,
} from '../../utils/scoring';

// ============================================================
// FORMAT TIME HELPERS
// ============================================================
function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '00:00:00';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatAvgTime(seconds) {
  if (!seconds || seconds <= 0) return '0s';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${minutes}m ${secs}s`;
}

function getBandDefinitions() {
  return PERFORMANCE_BANDS.map((band) => ({
    key: band.key,
    label: band.label,
    range: band.max >= 100 ? `${band.min}% and above` : `${band.min}–${Math.floor(band.max)}%`,
    description: band.description,
    color: band.color,
    bg: band.bg,
  })).reverse();
}

// ============================================================
// EXTRACT BEHAVIORAL MATRIX
// ============================================================
function extractBehavioralMatrix(report) {
  if (!report) return null;
  const reportData = report.report_data || report || {};
  let proctoringData = reportData.proctoring || report.proctoring_data || null;
  if (!proctoringData) return null;

  const summary = proctoringData.summary || proctoringData;
  const totalSeconds = summary.duration || 0;
  const totalDurationFormatted = formatTime(totalSeconds);
  const totalQuestions = reportData.totalQuestions || report.totalQuestions || 10;
  const avgTimePerQuestion = totalSeconds > 0 ? formatAvgTime(totalSeconds / totalQuestions) : '0s';

  const externalUrlsList = Array.isArray(proctoringData.externalUrls)
    ? proctoringData.externalUrls
    : Array.isArray(reportData.external_urls_visited)
      ? reportData.external_urls_visited
      : [];

  const rawRiskFactors = proctoringData.riskFactors || proctoringData.risk_factors || [];
  const riskFactorsNormalized = Array.isArray(rawRiskFactors)
    ? rawRiskFactors
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object') return item.description || item.type || null;
          return null;
        })
        .filter(Boolean)
    : [];

  return {
    totalTime: totalDurationFormatted,
    avgTimePerQuestion,
    answerChanges: summary.answerChanges || 0,
    tabSwitches: summary.tabSwitches || 0,
    violations: summary.totalViolations || 0,
    copyPasteAttempts: summary.copyPasteAttempts || 0,
    rightClickAttempts: summary.rightClickAttempts || 0,
    riskLevel: summary.riskLevel || 'Low Risk',
    riskScore: summary.riskScore || 0,
    externalUrlsVisited: summary.externalUrlsVisited || externalUrlsList.length || 0,
    externalUrls: externalUrlsList,
    riskFactors: riskFactorsNormalized,
    flags: {
      violations: summary.totalViolations || 0,
      tabSwitches: summary.tabSwitches || 0,
      answerChanges: summary.answerChanges || 0
    },
    _raw: proctoringData
  };
}

// ============================================================
// STYLES
// ============================================================
const styles = {
  container: {
    maxWidth: '1200px',
    margin: '0 auto',
    padding: '20px',
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif'
  },
  loading: { textAlign: 'center', padding: '40px', fontSize: '18px', color: '#64748b' },
  header: {
    background: 'linear-gradient(135deg, #0b2a4e 0%, #1b4a7a 100%)',
    borderRadius: '12px',
    padding: '24px 30px',
    color: 'white',
    marginBottom: '24px'
  },
  title: { fontSize: '24px', fontWeight: '700', margin: '0 0 16px 0' },
  candidateInfo: { background: 'rgba(255,255,255,0.1)', borderRadius: '8px', padding: '16px 20px', marginTop: '8px' },
  candidateInfoGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', textAlign: 'left' },
  infoLabel: { fontSize: '12px', opacity: 0.7, display: 'block', marginBottom: '2px' },
  infoValue: { fontSize: '15px', fontWeight: '500', display: 'block' },

  statsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' },
  statCard: { background: 'white', padding: '20px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', border: '1px solid #eef2f7', textAlign: 'center', display: 'flex', flexDirection: 'column', justifyContent: 'center' },
  statValue: { fontSize: '26px', fontWeight: '800', color: '#0b2a4e', lineHeight: 1.1 },
  statValueSmall: { fontSize: '20px', fontWeight: '700', color: '#0b2a4e', lineHeight: 1.15 },
  statLabel: { fontSize: '12px', color: '#64748b', marginTop: '6px', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 },
  statSub: { fontSize: '12px', color: '#94a3b8', marginTop: '4px' },
  statBadge: { display: 'inline-block', padding: '2px 12px', borderRadius: '12px', fontSize: '12px', fontWeight: '600', marginTop: '8px' },

  section: { marginBottom: '28px' },
  sectionTitle: { fontSize: '20px', fontWeight: '600', color: '#0b2a4e', margin: '0 0 12px 0' },
  sectionSubtitle: { fontSize: '14px', color: '#64748b', margin: '0 0 16px 0' },

  summaryBox: { background: '#f8fafc', padding: '20px 24px', borderRadius: '12px', border: '1px solid #eef2f7' },
  summaryText: { fontSize: '15px', lineHeight: 1.7, color: '#1a202c', margin: 0 },
  criterionNote: { fontSize: '12px', color: '#64748b', fontStyle: 'italic', marginTop: '10px', lineHeight: 1.5 },
  recBanner: { borderRadius: '12px', padding: '18px 22px', marginBottom: '16px', display: 'flex', alignItems: 'flex-start', gap: '16px' },
  recIcon: { fontSize: '28px', lineHeight: 1 },
  recTitle: { fontSize: '18px', fontWeight: '700', marginBottom: '4px' },
  recNarrative: { fontSize: '14px', color: '#1a202c', lineHeight: 1.6 },

  splitGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' },
  splitCard: { background: 'white', padding: '18px 22px', borderRadius: '12px', border: '1px solid #eef2f7', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' },
  splitCardTitle: { fontSize: '13px', fontWeight: '700', color: '#0b2a4e', margin: '0 0 4px 0', textTransform: 'uppercase', letterSpacing: '0.04em' },
  splitCardSub: { fontSize: '12px', color: '#64748b', margin: '0 0 12px 0' },
  splitList: { margin: 0, padding: 0, listStyle: 'none' },
  splitItem: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f1f5f9', fontSize: '14px' },
  splitItemName: { color: '#1e293b', fontWeight: '500' },
  splitItemScore: { fontWeight: '700', fontSize: '15px' },
  splitEmpty: { fontSize: '13px', color: '#94a3b8', fontStyle: 'italic', margin: 0 },

  categoryGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' },
  categoryCard: { background: 'white', padding: '16px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', border: '1px solid #e2e8f0' },
  categoryHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '10px' },
  categoryName: { fontSize: '14px', fontWeight: 600, color: '#0f172a' },
  categoryScore: { fontSize: '18px', fontWeight: 700 },
  categoryBar: { height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden', marginBottom: '6px' },
  categoryBarFill: { height: '100%', borderRadius: '4px' },
  categoryDetail: { fontSize: '12px', color: '#94a3b8' },
  categoryComment: { fontSize: '13px', fontWeight: '500', marginTop: '4px' },

  placementContainer: { background: 'white', padding: '20px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', border: '1px solid #e2e8f0' },
  placementDescription: { fontSize: '14px', color: '#475569', marginBottom: '16px' },
  placementGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '12px' },
  placementCard: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' },

  behavioralSection: { padding: '20px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' },
  behavioralStats: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '12px', marginBottom: '16px' },
  behavioralStat: { background: 'white', padding: '12px 16px', borderRadius: '8px', border: '1px solid #e2e8f0', textAlign: 'center' },
  behavioralLabel: { display: 'block', fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '4px' },
  behavioralValue: { fontSize: '18px', fontWeight: '700', color: '#0a1929' },
  riskBadge: { display: 'inline-block', padding: '4px 12px', borderRadius: '12px', fontSize: '13px', fontWeight: '600' },
  riskSummary: { padding: '12px 16px', background: 'white', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '12px', fontSize: '14px', color: '#475569' },
  behavioralCommentary: { marginTop: '16px', padding: '16px', background: 'white', borderRadius: '8px', border: '1px solid #e2e8f0' },
  commentaryTitle: { fontSize: '15px', fontWeight: '600', color: '#0a1929', margin: '0 0 12px 0', paddingBottom: '8px', borderBottom: '1px solid #e2e8f0' },
  commentaryMetrics: { display: 'flex', flexDirection: 'column', gap: '8px' },
  commentaryItem: { display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '6px 0', borderBottom: '1px solid #f8fafc' },
  commentaryLabel: { fontWeight: '600', color: '#475569', minWidth: '120px', fontSize: '13px', flexShrink: 0 },
  commentaryText: { fontSize: '13px', color: '#1a202c', lineHeight: 1.5 },
  evidenceBlock: { marginTop: '16px', padding: '16px', background: 'white', borderRadius: '8px', border: '1px solid #e2e8f0' },
  evidenceBlockTitle: { fontSize: '14px', fontWeight: '700', color: '#0a1929', margin: '0 0 10px 0', display: 'flex', alignItems: 'center', gap: '8px' },
  evidenceRow: { display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '6px 0', borderBottom: '1px solid #f1f5f9', fontSize: '13px' },
  evidenceDomain: { fontWeight: '600', color: '#0f172a', minWidth: '160px', flexShrink: 0 },
  evidenceCategoryTag: { display: 'inline-block', padding: '1px 8px', borderRadius: '10px', fontSize: '10px', fontWeight: '700', letterSpacing: '0.03em', textTransform: 'uppercase' },
  evidenceMeta: { fontSize: '11px', color: '#94a3b8', marginLeft: '8px' },
  riskFactorItem: { display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '6px 0', fontSize: '13px', color: '#1e293b', lineHeight: 1.5 },
  riskFactorBullet: { color: '#dc2626', fontWeight: 700, flexShrink: 0 },
  cleanCommentary: { marginTop: '12px', padding: '12px 16px', background: '#dcfce7', borderRadius: '8px', border: '1px solid #bbf7d0', fontSize: '13px', color: '#166534' },
  noBehavioralData: { textAlign: 'center', padding: '30px 20px', color: '#64748b' },
  noBehavioralSubtext: { fontSize: '13px', color: '#94a3b8', marginTop: '8px' },
  loadingBehavioral: { textAlign: 'center', padding: '20px', color: '#64748b' },

  tabBar: { display: 'flex', gap: '4px', borderBottom: '1px solid #e2e8f0', marginBottom: '20px', flexWrap: 'wrap' },
  tabButton: (active) => ({
    padding: '10px 20px', border: 'none', background: 'transparent', cursor: 'pointer',
    fontSize: '14px', fontWeight: active ? 700 : 500,
    color: active ? '#2563EB' : '#64748b',
    borderBottom: active ? '3px solid #2563EB' : '3px solid transparent',
    marginBottom: '-1px'
  }),
  collapsible: { background: 'white', border: '1px solid #eef2f7', borderRadius: '12px', padding: '0', marginTop: '8px', overflow: 'hidden' },
  collapsibleHeader: { width: '100%', textAlign: 'left', padding: '18px 24px', background: 'white', border: 'none', cursor: 'pointer', fontSize: '16px', fontWeight: 600, color: '#0b2a4e', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  collapsibleBody: { padding: '0 24px 24px 24px' },
  bandPanel: { background: '#f8fafc', padding: '20px 24px', borderRadius: '12px', border: '1px solid #eef2f7', marginTop: '16px' },
  bandPanelTitle: { fontSize: '14px', fontWeight: '700', color: '#0b2a4e', margin: '0 0 4px 0', textTransform: 'uppercase', letterSpacing: '0.04em' },
  bandPanelSub: { fontSize: '13px', color: '#64748b', margin: '0 0 14px 0' },
  bandGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px' },
  bandRow: { display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '10px 12px', borderRadius: '8px', background: 'white', border: '1px solid #eef2f7' },
  bandChip: { display: 'inline-block', padding: '3px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: '700', whiteSpace: 'nowrap', flexShrink: 0 },
  bandText: { fontSize: '13px', color: '#334155', lineHeight: 1.5 },
  bandRange: { fontSize: '12px', color: '#94a3b8', fontWeight: '500' },

  emptyState: { textAlign: 'center', padding: '30px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', color: '#64748b' },
  emptyStateSub: { fontSize: '14px', color: '#64748b', marginTop: '8px' }
};

// ============================================================
// URL CATEGORY HELPERS
// ============================================================
const URL_CATEGORY_STYLE = {
  search_engine: { bg: '#fef3c7', fg: '#92400e', label: 'Search engine' },
  ai_tool: { bg: '#fee2e2', fg: '#991b1b', label: 'AI tool' },
  social_media: { bg: '#fef3c7', fg: '#92400e', label: 'Social media' },
  messaging: { bg: '#fef3c7', fg: '#92400e', label: 'Messaging' },
  educational: { bg: '#e0f2fe', fg: '#075985', label: 'Educational' },
  code_reference: { bg: '#e0e7ff', fg: '#3730a3', label: 'Code reference' },
  email: { bg: '#f1f5f9', fg: '#475569', label: 'Email' },
  other: { bg: '#f1f5f9', fg: '#475569', label: 'Other' },
  unknown: { bg: '#f1f5f9', fg: '#475569', label: 'Unknown' }
};

function getUrlCategoryStyle(category) {
  return URL_CATEGORY_STYLE[category] || URL_CATEGORY_STYLE.unknown;
}

// ============================================================
// COMPONENT
// ============================================================
export default function NationalServiceReport({
  report,
  onBack,
  behavioralMatrix: propBehavioralMatrix,
  loadingBehavioral: propLoadingBehavioral
}) {
  const [localBehavioralMatrix, setLocalBehavioralMatrix] = useState(null);
  const [localLoadingBehavioral, setLocalLoadingBehavioral] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [showHowToRead, setShowHowToRead] = useState(false);

  const extractedMatrix = extractBehavioralMatrix(report);
  const behavioralMatrix = extractedMatrix ?? propBehavioralMatrix ?? localBehavioralMatrix ?? null;
  const loadingBehavioral = propLoadingBehavioral ?? localLoadingBehavioral ?? false;

  useEffect(() => {
    if (extractedMatrix) return;
    if (propBehavioralMatrix) return;
    const resultId = report?.resultId || report?.id || report?.result_id;
    if (resultId) fetchBehavioralMatrix(resultId);
  }, [report, propBehavioralMatrix, extractedMatrix]);

  const fetchBehavioralMatrix = async (id) => {
    try {
      setLocalLoadingBehavioral(true);
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) { setLocalLoadingBehavioral(false); return; }
      const response = await fetch(`/api/assessment/behavioral-matrix?resultId=${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await response.json();
      if (data.success) {
        const matrix = data.behavioralMatrix || data.matrixData || data.matrix || data.data || data.result || null;
        if (matrix) setLocalBehavioralMatrix(matrix);
      }
    } catch (error) {
      console.error('[Behavioral Matrix] Error fetching:', error);
    } finally {
      setLocalLoadingBehavioral(false);
    }
  };

  if (!report) {
    return <div style={styles.loading}>Loading report...</div>;
  }

  const reportData = report.report_data || report;
  const candidateInfo = reportData.candidateInfo || report.candidateInfo || {};
  const candidateName = reportData.candidateName || candidateInfo.fullName || report.candidateName || 'Candidate';
  const university = reportData.university || candidateInfo.university || report.university || 'N/A';
  const programme = reportData.programme || candidateInfo.programme || report.programme || 'N/A';
  const graduationYear = reportData.graduationYear || candidateInfo.graduationYear || report.graduationYear || 'N/A';
  const preferredDepartment = reportData.preferredDepartment || candidateInfo.preferredDepartment || report.preferredDepartment || 'Not Specified';

  const completed_at = reportData.completed_at || report.completed_at || null;
  const assessmentDate = candidateInfo.assessmentDate || (completed_at ? new Date(completed_at).toLocaleDateString() : 'N/A');

  let categoryScores = [];
  if (Array.isArray(reportData.category_scores) && reportData.category_scores.length > 0) categoryScores = reportData.category_scores;
  else if (Array.isArray(report.category_scores) && report.category_scores.length > 0) categoryScores = report.category_scores;
  else if (Array.isArray(reportData.categoryBreakdown) && reportData.categoryBreakdown.length > 0) categoryScores = reportData.categoryBreakdown;
  else if (Array.isArray(report.categoryBreakdown) && report.categoryBreakdown.length > 0) categoryScores = report.categoryBreakdown;
  else if (Array.isArray(reportData.categoryScores) && reportData.categoryScores.length > 0) categoryScores = reportData.categoryScores;
  else if (Array.isArray(report.categoryScores) && report.categoryScores.length > 0) categoryScores = report.categoryScores;

  const workplaceSubCategories = [];
  const intellectualSubCategories = [];

  const workplaceCategoryNames = [
    'Communication & Teamwork', 'Ownership & Integrity', 'Safety & Risk Awareness',
    'Technical Fundamentals', 'Workplace Ethics', 'Professional Conduct',
    'Work Ethic', 'Workplace Readiness'
  ];

  const intellectualCategoryNames = [
    'Learning Agility', 'Problem Solving & Troubleshooting', 'Logical Reasoning',
    'Numerical Reasoning', 'Measurement & Engineering Units', 'Problem Solving',
    'Critical Thinking', 'Analytical Skills', 'Intellectual Capability'
  ];

  const safeString = (value) => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return String(value);
    return String(value);
  };

  if (categoryScores && categoryScores.length > 0) {
    categoryScores.forEach(cat => {
      const categoryName = safeString(cat.category || cat.name || cat.key || 'Unknown');
      const trimmedName = categoryName.trim();
      const percentage = Number(cat.percentage ?? cat.score_percentage ?? 0);
      const normalizedCat = { ...cat, category: categoryName, percentage: Number.isFinite(percentage) ? percentage : 0 };

      const isWorkplace = workplaceCategoryNames.some(catName =>
        trimmedName === catName || trimmedName.toLowerCase() === catName.toLowerCase()
      );
      const isIntellectual = intellectualCategoryNames.some(catName =>
        trimmedName === catName || trimmedName.toLowerCase() === catName.toLowerCase()
      );

      const dimension = safeString(cat.dimension || '').toLowerCase();

      if (dimension === 'workplace' || isWorkplace) {
        workplaceSubCategories.push(normalizedCat);
      } else if (dimension === 'intellectual' || isIntellectual) {
        intellectualSubCategories.push(normalizedCat);
      } else {
        const lowerName = trimmedName.toLowerCase();
        const workplaceKeywords = ['safety', 'risk', 'technical', 'communication', 'teamwork', 'ownership', 'integrity', 'workplace', 'ethics', 'professional', 'conduct', 'collaboration', 'work ethic', 'attitude', 'readiness'];
        const intellectualKeywords = ['learning agility', 'problem solving', 'troubleshooting', 'logical reasoning', 'numerical reasoning', 'measurement', 'engineering units', 'engineering', 'critical', 'analytical', 'cognitive', 'intellectual'];

        const hasWorkplaceKeyword = workplaceKeywords.some(keyword => lowerName.includes(keyword));
        const hasIntellectualKeyword = intellectualKeywords.some(keyword => lowerName.includes(keyword));

        if (hasWorkplaceKeyword && !hasIntellectualKeyword) workplaceSubCategories.push(normalizedCat);
        else if (hasIntellectualKeyword && !hasWorkplaceKeyword) intellectualSubCategories.push(normalizedCat);
        else if (lowerName.includes('work') || lowerName.includes('team') || lowerName.includes('communicat')) workplaceSubCategories.push(normalizedCat);
        else intellectualSubCategories.push(normalizedCat);
      }
    });
  }

  const displayWorkplace = workplaceSubCategories.length > 0
    ? Math.round(workplaceSubCategories.reduce((sum, cat) => sum + (cat.percentage || 0), 0) / workplaceSubCategories.length)
    : 0;

  const displayIntellectual = intellectualSubCategories.length > 0
    ? Math.round(intellectualSubCategories.reduce((sum, cat) => sum + (cat.percentage || 0), 0) / intellectualSubCategories.length)
    : 0;

  const allCategories = [...workplaceSubCategories, ...intellectualSubCategories];
  const displayOverall = allCategories.length > 0
    ? Math.round(allCategories.reduce((sum, cat) => sum + (cat.percentage || 0), 0) / allCategories.length)
    : 0;

  let recommendationLevel = 'Not Recommended';
  if (displayWorkplace >= 90 && displayIntellectual >= 75 && displayOverall >= 80) recommendationLevel = 'Highly Recommended';
  else if (displayWorkplace >= 75 && displayIntellectual >= 70 && displayOverall >= 70) recommendationLevel = 'Recommended';
  else if (displayWorkplace >= 65 && displayIntellectual >= 65 && displayOverall >= 65) recommendationLevel = 'Reserve Pool';
  else if (displayWorkplace >= 50 || displayIntellectual >= 50 || displayOverall >= 50) recommendationLevel = 'Consider for Development';
  else recommendationLevel = 'Not Recommended';

  const getRecommendationDetails = (level, workplace, intellectual, overall) => {
    const details = {
      'Highly Recommended': { label: 'Highly Recommended', color: '#2e7d32', bg: '#e8f5e9', icon: '★', narrative: `This candidate demonstrates exceptional workplace readiness (${workplace}%) and strong intellectual capability (${intellectual}%). With an overall score of ${overall}%, they are strongly recommended for immediate placement.` },
      'Recommended': { label: 'Recommended', color: '#1565c0', bg: '#e3f2fd', icon: '✓', narrative: `This candidate demonstrates strong workplace readiness (${workplace}%) and solid intellectual capability (${intellectual}%). With an overall score of ${overall}%, they are recommended for placement with standard supervision.` },
      'Reserve Pool': { label: 'Reserve Pool', color: '#f57c00', bg: '#fff3e0', icon: '●', narrative: `This candidate demonstrates adequate workplace readiness (${workplace}%) and intellectual capability (${intellectual}%). With an overall score of ${overall}%, they may be considered for the reserve pool.` },
      'Consider for Development': { label: 'Consider for Development', color: '#ea580c', bg: '#fff8e1', icon: '○', narrative: `This candidate shows potential with ${workplace}% workplace readiness and ${intellectual}% intellectual capability. The candidate could benefit from structured development programs.` },
      'Not Recommended': { label: 'Not Recommended', color: '#c62828', bg: '#ffebee', icon: '⚠', narrative: `This candidate does not currently meet the required thresholds for placement. Targeted development is recommended before reconsideration.` }
    };
    return details[level] || { label: 'Review Required', color: '#64748b', bg: '#f1f5f9', icon: '?', narrative: `Assessment results indicate that the candidate's profile should be reviewed by the hiring team.` };
  };

  const recommendationDetails = getRecommendationDetails(recommendationLevel, displayWorkplace, displayIntellectual, displayOverall);

  const getCategoryComment = (percentage) => {
    if (percentage >= 90) return { text: 'Exceptional', color: '#2e7d32' };
    if (percentage >= 80) return { text: 'Strong', color: '#2e7d32' };
    if (percentage >= 70) return { text: 'Competent', color: '#1565c0' };
    if (percentage >= 60) return { text: 'Adequate', color: '#f57c00' };
    if (percentage >= 50) return { text: 'Development Required', color: '#ea580c' };
    return { text: 'Critical Gap', color: '#c62828' };
  };

  const sortedWorkplace = [...workplaceSubCategories].sort((a, b) => (b.percentage || 0) - (a.percentage || 0));
  const sortedIntellectual = [...intellectualSubCategories].sort((a, b) => (b.percentage || 0) - (a.percentage || 0));

  const allSubCategories = [...workplaceSubCategories, ...intellectualSubCategories];
  const topStrengths = [...allSubCategories].filter(c => (c.percentage || 0) > 0).sort((a, b) => (b.percentage || 0) - (a.percentage || 0)).slice(0, 3);
  const developmentAreas = [...allSubCategories].filter(c => (c.percentage || 0) > 0 && (c.percentage || 0) < 60).sort((a, b) => (a.percentage || 0) - (b.percentage || 0));

  const getSuggestedPlacements = () => {
    if (report.suggestedPlacement && report.suggestedPlacement.length > 0) return report.suggestedPlacement;
    if (reportData.suggestedDepartments && reportData.suggestedDepartments.length > 0) return reportData.suggestedDepartments;
    const workplace = displayWorkplace;
    const intellectual = displayIntellectual;
    const overall = (workplace + intellectual) / 2;
    if (workplace >= 85 && intellectual >= 85) return ['Operations & Production Management', 'Quality Assurance & Control', 'Supply Chain & Logistics', 'Technical Services'];
    if (workplace >= 75 && intellectual >= 75) return ['Production Support', 'Maintenance & Engineering', 'Quality Control', 'Warehouse & Distribution'];
    if (workplace >= 65 && intellectual >= 65) return ['General Operations', 'Administrative Support', 'Entry-Level Technical Roles'];
    if (overall >= 50) return ['Structured Training Programs', 'Supervised Development Roles'];
    return ['Foundation Training', 'Supervised Onboarding'];
  };

  const suggestedPlacements = getSuggestedPlacements();
  const hasBehavioralData = behavioralMatrix !== null && behavioralMatrix !== undefined;

  const dedupeExternalUrlsByDomain = (urlList) => {
    if (!Array.isArray(urlList) || urlList.length === 0) return [];
    const map = new Map();
    urlList.forEach((item) => {
      const domain = item?.domain || item?.url || 'unknown';
      const key = String(domain).toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          domain,
          category: item?.category || 'unknown',
          count: 0,
          firstVisit: item?.timestamp || null
        });
      }
      map.get(key).count += 1;
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  };

  const renderCategoryCard = (cat, index) => {
    const percentage = cat.percentage || 0;
    const comment = getCategoryComment(percentage);
    const categoryName = cat.category || cat.name || 'Unknown';
    const score = cat.score || cat.earned || 0;
    const maxScore = cat.maxScore || cat.max || 100;
    return (
      <div key={index} style={styles.categoryCard}>
        <div style={styles.categoryHeader}>
          <span style={styles.categoryName}>{categoryName}</span>
          <span style={{ ...styles.categoryScore, color: comment.color }}>{Math.round(percentage)}%</span>
        </div>
        <div style={styles.categoryBar}>
          <div style={{ ...styles.categoryBarFill, width: Math.min(percentage, 100) + '%', background: comment.color }} />
        </div>
        <div style={styles.categoryDetail}>{Math.round(score)} / {Math.round(maxScore)} points</div>
        <div style={{ ...styles.categoryComment, color: comment.color }}>{comment.text}</div>
      </div>
    );
  };

  const renderBehavioralSection = () => {
    if (loadingBehavioral) return <div style={styles.loadingBehavioral}><p>Loading behavioral data...</p></div>;
    if (!behavioralMatrix || !hasBehavioralData) {
      return (
        <div style={styles.noBehavioralData}>
          <p>No behavioral data is available for this assessment.</p>
          <p style={styles.noBehavioralSubtext}>
            Behavioral data (tab switches, violations, answer changes, etc.)
            is only tracked for assessments completed after the behavioral tracking feature was implemented.
          </p>
        </div>
      );
    }

    const riskLevelStr = String(behavioralMatrix.riskLevel || 'Low Risk');
    const isHigh = riskLevelStr === 'High Risk' || riskLevelStr === 'high';
    const isMedium = riskLevelStr === 'Medium Risk' || riskLevelStr === 'medium';
    const violations = behavioralMatrix.violations || 0;
    const tabSwitches = behavioralMatrix.tabSwitches || 0;
    const answerChanges = behavioralMatrix.answerChanges || 0;
    const copyPasteAttempts = behavioralMatrix.copyPasteAttempts || 0;

    // Thresholds aligned with StratavaxReport.js
    const needsReview = violations > 10 || tabSwitches > 20 || answerChanges > 15 || copyPasteAttempts > 3;

    return (
      <>
        <div style={styles.behavioralStats}>
          <div style={styles.behavioralStat}>
            <span style={styles.behavioralLabel}>Total Time</span>
            <span style={styles.behavioralValue}>{behavioralMatrix.totalTime || '00:00:00'}</span>
          </div>
          <div style={styles.behavioralStat}>
            <span style={styles.behavioralLabel}>Avg Time / Question</span>
            <span style={styles.behavioralValue}>{behavioralMatrix.avgTimePerQuestion || '0s'}</span>
          </div>
          <div style={styles.behavioralStat}>
            <span style={styles.behavioralLabel}>Answer Changes</span>
            <span style={styles.behavioralValue}>{answerChanges}</span>
          </div>
          <div style={styles.behavioralStat}>
            <span style={styles.behavioralLabel}>Tab Switches</span>
            <span style={styles.behavioralValue}>{tabSwitches}</span>
          </div>
          <div style={styles.behavioralStat}>
            <span style={styles.behavioralLabel}>Violations</span>
            <span style={styles.behavioralValue}>{violations}</span>
          </div>
          <div style={styles.behavioralStat}>
            <span style={styles.behavioralLabel}>Copy/Paste</span>
            <span style={styles.behavioralValue}>{copyPasteAttempts}</span>
          </div>
          <div style={styles.behavioralStat}>
            <span style={styles.behavioralLabel}>Right-Click</span>
            <span style={styles.behavioralValue}>{behavioralMatrix.rightClickAttempts || 0}</span>
          </div>
        </div>

        <div style={styles.riskSummary}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13px', color: '#64748b' }}>Risk Level:</span>
            <span style={{
              ...styles.riskBadge,
              background: isHigh ? '#fee2e2' : isMedium ? '#fef3c7' : '#dcfce7',
              color: isHigh ? '#991b1b' : isMedium ? '#92400e' : '#166534'
            }}>
              {riskLevelStr.charAt(0).toUpperCase() + riskLevelStr.slice(1)}
            </span>
            <span style={{ fontSize: '13px', color: '#475569' }}>
              · {violations} violation(s), {tabSwitches} tab switch(es), {answerChanges} answer change(s).
            </span>
            {(behavioralMatrix.externalUrlsVisited || 0) > 0 && (
              <span style={{ fontSize: '13px', color: '#dc2626', fontWeight: 600 }}>
                · {behavioralMatrix.externalUrlsVisited} external site(s) visited
              </span>
            )}
          </div>
        </div>

        {Array.isArray(behavioralMatrix.externalUrls) && behavioralMatrix.externalUrls.length > 0 && (
          <div style={styles.evidenceBlock}>
            <h4 style={styles.evidenceBlockTitle}>
              <span>🔴</span>
              External Sites Visited ({behavioralMatrix.externalUrls.length})
            </h4>
            {dedupeExternalUrlsByDomain(behavioralMatrix.externalUrls).map((item, idx) => {
              const catStyle = getUrlCategoryStyle(item.category);
              return (
                <div key={idx} style={styles.evidenceRow}>
                  <span style={styles.evidenceDomain}>{item.domain}</span>
                  <span style={{ ...styles.evidenceCategoryTag, background: catStyle.bg, color: catStyle.fg }}>
                    {catStyle.label}
                  </span>
                  {item.count > 1 && <span style={styles.evidenceMeta}>{item.count}× visits</span>}
                </div>
              );
            })}
          </div>
        )}

        {Array.isArray(behavioralMatrix.riskFactors) && behavioralMatrix.riskFactors.length > 0 && (
          <div style={styles.evidenceBlock}>
            <h4 style={styles.evidenceBlockTitle}>
              <span>⚠️</span>
              Risk Factors
            </h4>
            {behavioralMatrix.riskFactors.map((factor, idx) => (
              <div key={idx} style={styles.riskFactorItem}>
                <span style={styles.riskFactorBullet}>•</span>
                <span>{factor}</span>
              </div>
            ))}
          </div>
        )}

        <div style={styles.behavioralCommentary}>
          <h4 style={styles.commentaryTitle}>Assessment Integrity Analysis</h4>
          <div style={styles.commentaryMetrics}>
            <div style={styles.commentaryItem}>
              <span style={styles.commentaryLabel}>Tab Switches:</span>
              <span style={styles.commentaryText}>
                {tabSwitches === 0
                  ? '✅ No tab switching detected. Candidate maintained focus on the assessment.'
                  : tabSwitches <= 5
                    ? `⚠️ Minimal tab switching (${tabSwitches}). Consistent with brief distraction; unlikely to affect validity.`
                    : tabSwitches <= 20
                      ? `⚠️ Moderate tab switching (${tabSwitches}). Worth noting, but not automatically concerning.`
                      : `❌ High tab switching (${tabSwitches}). This may indicate repeated external reference.`}
              </span>
            </div>
            <div style={styles.commentaryItem}>
              <span style={styles.commentaryLabel}>Violations:</span>
              <span style={styles.commentaryText}>
                {violations === 0
                  ? '✅ No rule violations detected. Candidate followed all assessment guidelines.'
                  : violations <= 10
                    ? `⚠️ Minor violations (${violations}). Typically corresponds to right-click attempts or accidental keystrokes.`
                    : violations <= 30
                      ? `⚠️ Moderate violations (${violations}). Review recommended before treating the score as authoritative.`
                      : `❌ High violations (${violations}). Assessment validity should be reviewed.`}
              </span>
            </div>
            <div style={styles.commentaryItem}>
              <span style={styles.commentaryLabel}>Answer Changes:</span>
              <span style={styles.commentaryText}>
                {answerChanges === 0
                  ? '✅ No answer changes. Candidate was confident in their responses.'
                  : answerChanges <= 5
                    ? `⚠️ Few answer changes (${answerChanges}). Normal deliberation behaviour.`
                    : answerChanges <= 15
                      ? `⚠️ Several answer changes (${answerChanges}). May indicate uncertainty on those questions.`
                      : `❌ Many answer changes (${answerChanges}). May indicate guessing or low confidence.`}
              </span>
            </div>
            <div style={styles.commentaryItem}>
              <span style={styles.commentaryLabel}>Copy/Paste:</span>
              <span style={styles.commentaryText}>
                {copyPasteAttempts === 0
                  ? '✅ No copy/paste attempts detected.'
                  : copyPasteAttempts <= 3
                    ? `⚠️ Few copy/paste attempts (${copyPasteAttempts}). Likely accidental.`
                    : `❌ Repeated copy/paste attempts (${copyPasteAttempts}). Review recommended.`}
              </span>
            </div>
            <div style={styles.commentaryItem}>
              <span style={styles.commentaryLabel}>Right-Click:</span>
              <span style={styles.commentaryText}>
                {(behavioralMatrix.rightClickAttempts || 0) === 0
                  ? '✅ No right-click attempts detected.'
                  : (behavioralMatrix.rightClickAttempts || 0) <= 10
                    ? `⚠️ Some right-click attempts (${behavioralMatrix.rightClickAttempts}). Typically habitual rather than intentional.`
                    : `❌ Frequent right-click attempts (${behavioralMatrix.rightClickAttempts}). Habitual or intentional — worth noting.`}
              </span>
            </div>
            <div style={styles.commentaryItem}>
              <span style={styles.commentaryLabel}>Risk Level:</span>
              <span style={styles.commentaryText}>
                {riskLevelStr === 'Low Risk' || riskLevelStr === 'low'
                  ? "✅ Low risk assessment. The candidate's score can be considered genuine and reliable."
                  : riskLevelStr === 'Medium Risk' || riskLevelStr === 'medium'
                    ? "⚠️ Medium risk assessment. The candidate's score should be reviewed with caution."
                    : "❌ High risk assessment. The candidate's score may not accurately reflect their abilities."}
              </span>
            </div>
          </div>
          {needsReview ? (
            <div style={{
              marginTop: '12px', padding: '12px 16px', background: '#fef3c7',
              borderRadius: '8px', border: '1px solid #fcd34d',
              fontSize: '13px', color: '#78350f'
            }}>
              <strong>Review recommended:</strong> Behavioural indicators exceed thresholds for automatic acceptance. Review specific events before treating the score as authoritative.
            </div>
          ) : (
            <div style={styles.cleanCommentary}>
              No concerning behavioural patterns detected at the threshold required for review. The candidate completed the assessment within expected behavioural norms.
            </div>
          )}
        </div>
      </>
    );
  };

  const renderOverviewPanel = () => (
    <div>
      {(topStrengths.length > 0 || developmentAreas.length > 0) && (
        topStrengths.length > 0 && developmentAreas.length > 0 ? (
          <div style={styles.splitGrid}>
            <div style={styles.splitCard}>
              <p style={styles.splitCardTitle}>Top Strengths</p>
              <p style={styles.splitCardSub}>Highest-scoring sub-categories</p>
              <ul style={styles.splitList}>
                {topStrengths.map((s, i) => (
                  <li key={i} style={styles.splitItem}>
                    <span style={styles.splitItemName}>{s.category || s.name || 'Unknown'}</span>
                    <span style={{ ...styles.splitItemScore, color: '#2e7d32' }}>{Math.round(s.percentage || 0)}%</span>
                  </li>
                ))}
              </ul>
            </div>
            <div style={styles.splitCard}>
              <p style={styles.splitCardTitle}>Development Areas</p>
              <p style={styles.splitCardSub}>Sub-categories below 60%</p>
              <ul style={styles.splitList}>
                {developmentAreas.map((d, i) => (
                  <li key={i} style={styles.splitItem}>
                    <span style={styles.splitItemName}>{d.category || d.name || 'Unknown'}</span>
                    <span style={{ ...styles.splitItemScore, color: '#c62828' }}>{Math.round(d.percentage || 0)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <>
            {topStrengths.length > 0 && (
              <div style={styles.splitCard}>
                <p style={styles.splitCardTitle}>Top Strengths</p>
                <p style={styles.splitCardSub}>Highest-scoring sub-categories</p>
                <ul style={styles.splitList}>
                  {topStrengths.map((s, i) => (
                    <li key={i} style={styles.splitItem}>
                      <span style={styles.splitItemName}>{s.category || s.name || 'Unknown'}</span>
                      <span style={{ ...styles.splitItemScore, color: '#2e7d32' }}>{Math.round(s.percentage || 0)}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {developmentAreas.length > 0 && (
              <div style={{ ...styles.splitCard, marginTop: topStrengths.length > 0 ? '16px' : 0 }}>
                <p style={styles.splitCardTitle}>Development Areas</p>
                <p style={styles.splitCardSub}>Sub-categories below 60%</p>
                <ul style={styles.splitList}>
                  {developmentAreas.map((d, i) => (
                    <li key={i} style={styles.splitItem}>
                      <span style={styles.splitItemName}>{d.category || d.name || 'Unknown'}</span>
                      <span style={{ ...styles.splitItemScore, color: '#c62828' }}>{Math.round(d.percentage || 0)}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )
      )}

      <div style={{ ...styles.section, marginTop: '24px' }}>
        <h3 style={{ ...styles.sectionTitle, fontSize: '16px', marginBottom: '8px' }}>Suggested Placement</h3>
        <div style={styles.placementContainer}>
          <p style={styles.placementDescription}>
            Based on the candidate's performance profile, the following placement areas are suggested:
          </p>
          <div style={styles.placementGrid}>
            {suggestedPlacements.map((dept, index) => (
              <div key={index} style={styles.placementCard}>
                <span>•</span>
                <span>{dept}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  const renderCompetenciesPanel = () => (
    <div>
      <div style={styles.section}>
        <h3 style={{ ...styles.sectionTitle, fontSize: '16px', marginBottom: '12px' }}>
          Workplace Readiness — Sub-Categories ({displayWorkplace}%)
        </h3>
        {sortedWorkplace.length > 0 ? (
          <div style={styles.categoryGrid}>
            {sortedWorkplace.map((cat, i) => renderCategoryCard(cat, i))}
          </div>
        ) : (
          <div style={styles.emptyState}><p>No sub-category data available for Workplace Readiness.</p></div>
        )}
      </div>

      <div style={styles.section}>
        <h3 style={{ ...styles.sectionTitle, fontSize: '16px', marginBottom: '12px' }}>
          Intellectual Capability — Sub-Categories ({displayIntellectual}%)
        </h3>
        {sortedIntellectual.length > 0 ? (
          <div style={styles.categoryGrid}>
            {sortedIntellectual.map((cat, i) => renderCategoryCard(cat, i))}
          </div>
        ) : (
          <div style={styles.emptyState}><p>No sub-category data available for Intellectual Capability.</p></div>
        )}
      </div>
    </div>
  );

  const renderBehaviourPanel = () => (
    <div style={styles.behavioralSection}>
      <h3 style={{ fontSize: '18px', fontWeight: '600', color: '#0a1929', margin: '0 0 16px 0', paddingBottom: '12px', borderBottom: '2px solid #e2e8f0' }}>
        Behavioral Matrix
      </h3>
      {renderBehavioralSection()}
    </div>
  );

  const renderHowToReadContent = () => {
    const bandDefs = getBandDefinitions();
    return (
      <div>
        <p style={{ ...styles.sectionSubtitle, margin: '0 0 12px' }}>
          Scores are <strong>criterion-referenced</strong> — they represent the proportion of available points the candidate earned. They are not normed against a reference population, so a score of 65% means the candidate demonstrated 65% of the assessed criteria, not that they outperformed 65% of a group.
        </p>
        <div style={styles.bandPanel}>
          <p style={styles.bandPanelTitle}>Performance Bands</p>
          <p style={styles.bandPanelSub}>Bands are applied consistently across every assessment on this platform.</p>
          <div style={styles.bandGrid}>
            {bandDefs.map((band) => (
              <div key={band.key} style={styles.bandRow}>
                <span style={{
                  ...styles.bandChip,
                  background: band.bg,
                  color: band.color,
                  border: `1px solid ${band.color}`
                }}>
                  {band.label}
                </span>
                <div style={styles.bandText}>
                  <div style={styles.bandRange}>{band.range}</div>
                  {band.description}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const TABS = [
    { id: 'overview', label: 'Overview' },
    { id: 'competencies', label: 'Competencies' },
    { id: 'behaviour', label: 'Behaviour' },
  ];

  return (
    <div style={styles.container}>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          .print-only { display: block !important; }
          .screen-only { display: none !important; }
          .section-card-print, [data-print-card] { break-inside: avoid; page-break-inside: avoid; }
          body { background: white; }
        }
        @media screen { .print-only { display: none !important; } }
      `}</style>

      <div className="screen-only">
        <div style={styles.header}>
          <h1 style={styles.title}>National Service Recruitment Assessment</h1>
          <div style={styles.candidateInfo}>
            <div style={styles.candidateInfoGrid}>
              <div><span style={styles.infoLabel}>Candidate:</span><span style={styles.infoValue}>{candidateName}</span></div>
              <div><span style={styles.infoLabel}>University:</span><span style={styles.infoValue}>{university}</span></div>
              <div><span style={styles.infoLabel}>Programme:</span><span style={styles.infoValue}>{programme}</span></div>
              <div><span style={styles.infoLabel}>Graduation Year:</span><span style={styles.infoValue}>{graduationYear}</span></div>
              <div><span style={styles.infoLabel}>Preferred Department:</span><span style={styles.infoValue}>{preferredDepartment}</span></div>
              <div><span style={styles.infoLabel}>Assessment Date:</span><span style={styles.infoValue}>{assessmentDate}</span></div>
            </div>
          </div>
        </div>

        <div style={styles.statsGrid}>
          <div style={styles.statCard}>
            <div style={styles.statValue}>{displayOverall}%</div>
            <div style={styles.statLabel}>Overall Score</div>
            <div style={{ ...styles.statBadge, background: recommendationDetails.bg, color: recommendationDetails.color, border: `1px solid ${recommendationDetails.color}` }}>
              {recommendationDetails.label}
            </div>
          </div>
          <div style={styles.statCard}>
            <div style={{ ...styles.statValue, color: displayWorkplace >= 70 ? '#2e7d32' : displayWorkplace >= 50 ? '#f57c00' : '#c62828' }}>
              {displayWorkplace}%
            </div>
            <div style={styles.statLabel}>Workplace Readiness</div>
            <div style={styles.statSub}>{sortedWorkplace.length} sub-categories assessed</div>
          </div>
          <div style={styles.statCard}>
            <div style={{ ...styles.statValue, color: displayIntellectual >= 70 ? '#2e7d32' : displayIntellectual >= 50 ? '#f57c00' : '#c62828' }}>
              {displayIntellectual}%
            </div>
            <div style={styles.statLabel}>Intellectual Capability</div>
            <div style={styles.statSub}>{sortedIntellectual.length} sub-categories assessed</div>
          </div>
          <div style={styles.statCard}>
            <div style={styles.statValueSmall}>{allSubCategories.length || 0}</div>
            <div style={styles.statLabel}>Sub-Categories</div>
            <div style={styles.statSub}>Assessed</div>
          </div>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Executive Summary</h2>
          <div style={styles.summaryBox}>
            <div style={{ ...styles.recBanner, background: recommendationDetails.bg, border: `1px solid ${recommendationDetails.color}`, marginBottom: '16px' }}>
              <div style={{ ...styles.recIcon, color: recommendationDetails.color }}>{recommendationDetails.icon}</div>
              <div>
                <div style={{ ...styles.recTitle, color: recommendationDetails.color }}>{recommendationDetails.label}</div>
                <div style={styles.recNarrative}>{recommendationDetails.narrative}</div>
              </div>
            </div>
            <p style={styles.criterionNote}>
              Criterion-referenced. Scores reflect the proportion of assessed criteria the candidate demonstrated — not a percentile against a reference population.
            </p>
          </div>
        </div>

        <div style={styles.section}>
          <div style={styles.tabBar} role="tablist" className="no-print">
            {TABS.map(t => (
              <button
                key={t.id}
                role="tab"
                aria-selected={activeTab === t.id}
                onClick={() => setActiveTab(t.id)}
                style={styles.tabButton(activeTab === t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === 'overview' && renderOverviewPanel()}
          {activeTab === 'competencies' && renderCompetenciesPanel()}
          {activeTab === 'behaviour' && renderBehaviourPanel()}
        </div>

        <div style={styles.collapsible}>
          <button
            type="button"
            onClick={() => setShowHowToRead(v => !v)}
            style={styles.collapsibleHeader}
            aria-expanded={showHowToRead}
            className="no-print"
          >
            <span>How to Read This Report</span>
            <span>{showHowToRead ? '▲' : '▼'}</span>
          </button>
          {showHowToRead && (
            <div style={styles.collapsibleBody}>
              {renderHowToReadContent()}
            </div>
          )}
        </div>
      </div>

      <div className="print-only" aria-hidden="true">
        <div style={styles.header}>
          <h1 style={styles.title}>National Service Recruitment Assessment</h1>
          <div style={styles.candidateInfo}>
            <div style={styles.candidateInfoGrid}>
              <div><span style={styles.infoLabel}>Candidate:</span><span style={styles.infoValue}>{candidateName}</span></div>
              <div><span style={styles.infoLabel}>University:</span><span style={styles.infoValue}>{university}</span></div>
              <div><span style={styles.infoLabel}>Programme:</span><span style={styles.infoValue}>{programme}</span></div>
              <div><span style={styles.infoLabel}>Graduation Year:</span><span style={styles.infoValue}>{graduationYear}</span></div>
              <div><span style={styles.infoLabel}>Preferred Department:</span><span style={styles.infoValue}>{preferredDepartment}</span></div>
              <div><span style={styles.infoLabel}>Assessment Date:</span><span style={styles.infoValue}>{assessmentDate}</span></div>
            </div>
          </div>
        </div>

        <div style={styles.statsGrid}>
          <div style={styles.statCard}>
            <div style={styles.statValue}>{displayOverall}%</div>
            <div style={styles.statLabel}>Overall Score</div>
            <div style={{ ...styles.statBadge, background: recommendationDetails.bg, color: recommendationDetails.color, border: `1px solid ${recommendationDetails.color}` }}>
              {recommendationDetails.label}
            </div>
          </div>
          <div style={styles.statCard}>
            <div style={styles.statValue}>{displayWorkplace}%</div>
            <div style={styles.statLabel}>Workplace Readiness</div>
          </div>
          <div style={styles.statCard}>
            <div style={styles.statValue}>{displayIntellectual}%</div>
            <div style={styles.statLabel}>Intellectual Capability</div>
          </div>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Executive Summary</h2>
          <div style={styles.summaryBox}>
            <div style={{ ...styles.recBanner, background: recommendationDetails.bg, border: `1px solid ${recommendationDetails.color}` }}>
              <div style={{ ...styles.recIcon, color: recommendationDetails.color }}>{recommendationDetails.icon}</div>
              <div>
                <div style={{ ...styles.recTitle, color: recommendationDetails.color }}>{recommendationDetails.label}</div>
                <div style={styles.recNarrative}>{recommendationDetails.narrative}</div>
              </div>
            </div>
            <p style={styles.criterionNote}>
              Criterion-referenced. Scores reflect the proportion of assessed criteria the candidate demonstrated — not a percentile against a reference population.
            </p>
          </div>
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Overview</h2>
          {renderOverviewPanel()}
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Competencies</h2>
          {renderCompetenciesPanel()}
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Behaviour</h2>
          {renderBehaviourPanel()}
        </div>

        <div style={styles.collapsible}>
          <div style={styles.collapsibleHeader}>
            <span>How to Read This Report</span>
          </div>
          <div style={styles.collapsibleBody}>
            {renderHowToReadContent()}
          </div>
        </div>
      </div>
    </div>
  );
}
