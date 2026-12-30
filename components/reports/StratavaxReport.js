// components/reports/StratavaxReport.js
// Zones: Header · Snapshot · Executive Summary · Tabbed Findings · How to Read
// 2026-12-30: validity banner, duration-scaled behavioural commentary,
//             personalised executive summary, profile commentary block.

import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabase/client';
import CompetencyReport from './CompetencyReport';
import SelfAssessmentReflectionView from './SelfAssessmentReflectionView';
import {
  getBandKey,
  pickNarrative,
  getSectionDefinition,
} from '../../utils/sectionNarratives';
import { resolveRiskLevel } from '../../utils/resolveRiskLevel';
import { generateProfileCommentary } from '../../utils/profileCommentary';
import {
  getClassificationDetailsFromPercentage,
  calculateResultScore,
  PERFORMANCE_BANDS,
  toNumber,
} from '../../utils/scoring';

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
  return {
    totalTime: totalDurationFormatted,
    totalSeconds,
    avgTimePerQuestion,
    answerChanges: summary.answerChanges || 0,
    tabSwitches: summary.tabSwitches || 0,
    violations: summary.totalViolations || 0,
    copyPasteAttempts: summary.copyPasteAttempts || 0,
    rightClickAttempts: summary.rightClickAttempts || 0,
    riskLevel: summary.riskLevel || 'Low Risk',
    riskScore: summary.riskScore || 0,
    externalUrlsVisited: summary.externalUrlsVisited || 0,
    externalUrls: Array.isArray(proctoringData.externalUrls) ? proctoringData.externalUrls : [],
    riskFactors: proctoringData.riskFactors || [],
    flags: {
      violations: summary.totalViolations || 0,
      tabSwitches: summary.tabSwitches || 0,
      answerChanges: summary.answerChanges || 0
    },
    _raw: proctoringData
  };
}

function safeNumber(value, fallback = 0) {
  return toNumber(value, fallback);
}

function safeText(value, fallback = '') {
  return (value === null || value === undefined) ? fallback : String(value);
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function getLevelLabel(score) {
  return getClassificationDetailsFromPercentage(score).label;
}

function getLevelColor(score) {
  return getClassificationDetailsFromPercentage(score).color;
}

function formatDate(dateString) {
  if (!dateString) return 'N/A';
  try {
    return new Date(dateString).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch { return 'N/A'; }
}

function formatDateTime(dateString) {
  if (!dateString) return 'N/A';
  try {
    const d = new Date(dateString);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
      + ' at '
      + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  } catch { return 'N/A'; }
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

function detectReportType(result, assessment) {
  const typeCode = assessment?.assessment_type?.code || assessment?.assessmentType?.code || assessment?.type_code || result?.assessment_type_code || result?.assessmentTypeCode || null;
  if (typeCode) {
    if (typeCode === 'cognitive') return 'cognitive';
    if (typeCode === 'performance') return 'performance';
    if (typeCode === 'behavioral' || typeCode === 'cultural') return 'behavioral';
    return 'behavioral';
  }
  const title = String(assessment?.title || result?.assessmentName || '').toLowerCase();
  if (title.includes('cognitive')) return 'cognitive';
  if (title.includes('performance')) return 'performance';
  if (title.includes('behavioral') || title.includes('cultural')) return 'behavioral';
  return 'behavioral';
}

const styles = {
  container: { maxWidth: '1200px', margin: '0 auto', padding: '20px', fontFamily: 'system-ui, -apple-system, sans-serif' },
  loadingContainer: { textAlign: 'center', padding: '40px', color: '#64748b' },
  header: { background: 'linear-gradient(135deg, #0b2a4e 0%, #1b4a7a 100%)', borderRadius: '12px', padding: '24px 30px', color: 'white', marginBottom: '24px' },
  title: { fontSize: '24px', fontWeight: '700', margin: '0 0 16px 0' },
  headerGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px 20px', fontSize: '14px' },
  headerMetaRow: { gridColumn: '1 / -1', display: 'flex', gap: '24px', flexWrap: 'wrap', fontSize: '12px', color: 'rgba(255,255,255,0.65)', marginTop: '8px', borderTop: '1px solid rgba(255,255,255,0.15)', paddingTop: '12px' },
  label: { opacity: 0.7, marginRight: '4px' },
  value: { fontWeight: '500' },
  validityBanner: { background: '#fee2e2', border: '1px solid #fca5a5', color: '#991b1b', borderRadius: '12px', padding: '14px 20px', marginBottom: '16px', fontSize: '14px', lineHeight: 1.6 },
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
  summaryText: { fontSize: '15px', lineHeight: '1.7', color: '#1a202c', margin: 0 },
  criterionNote: { fontSize: '12px', color: '#64748b', fontStyle: 'italic', marginTop: '10px', lineHeight: 1.5 },
  disclaimer: { background: '#eff6ff', padding: '14px 20px', borderRadius: '10px', border: '1px solid #bfdbfe', fontSize: '13px', color: '#1e40af', lineHeight: 1.6, marginTop: '12px' },
  warningDisclaimer: { background: '#fffbeb', padding: '14px 20px', borderRadius: '10px', border: '1px solid #fde68a', fontSize: '13px', color: '#92400e', lineHeight: 1.6, marginTop: '12px' },
  bandPanel: { background: '#f8fafc', padding: '20px 24px', borderRadius: '12px', border: '1px solid #eef2f7', marginTop: '16px' },
  bandPanelTitle: { fontSize: '14px', fontWeight: '700', color: '#0b2a4e', margin: '0 0 4px 0', textTransform: 'uppercase', letterSpacing: '0.04em' },
  bandPanelSub: { fontSize: '13px', color: '#64748b', margin: '0 0 14px 0' },
  bandGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px' },
  bandRow: { display: 'flex', alignItems: 'flex-start', gap: '12px', padding: '10px 12px', borderRadius: '8px', background: 'white', border: '1px solid #eef2f7' },
  bandChip: { display: 'inline-block', padding: '3px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: '700', whiteSpace: 'nowrap', flexShrink: 0 },
  bandText: { fontSize: '13px', color: '#334155', lineHeight: 1.5 },
  bandRange: { fontSize: '12px', color: '#94a3b8', fontWeight: '500' },
  splitGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' },
  splitCard: { background: 'white', padding: '18px 22px', borderRadius: '12px', border: '1px solid #eef2f7', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' },
  splitCardTitle: { fontSize: '13px', fontWeight: '700', color: '#0b2a4e', margin: '0 0 4px 0', textTransform: 'uppercase', letterSpacing: '0.04em' },
  splitCardSub: { fontSize: '12px', color: '#64748b', margin: '0 0 12px 0' },
  splitList: { margin: 0, padding: 0, listStyle: 'none' },
  splitItem: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f1f5f9', fontSize: '14px' },
  splitItemName: { color: '#1e293b', fontWeight: '500' },
  splitItemScore: { fontWeight: '700', fontSize: '15px' },
  splitEmpty: { fontSize: '13px', color: '#94a3b8', fontStyle: 'italic', margin: 0 },
  sectionCardGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '18px' },
  sectionCard: { background: 'white', borderRadius: '12px', border: '1px solid #eef2f7', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', overflow: 'hidden', display: 'flex', flexDirection: 'column' },
  sectionCardHeader: { padding: '18px 22px 14px 22px', borderBottom: '1px solid #f1f5f9' },
  sectionCardTopRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '10px' },
  sectionCardName: { fontSize: '16px', fontWeight: '700', color: '#0f172a', margin: 0 },
  sectionCardScore: { fontSize: '24px', fontWeight: '800', lineHeight: 1 },
  sectionCardBand: { fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', marginTop: '4px' },
  sectionCardBar: { height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden', marginTop: '12px' },
  sectionCardBarFill: { height: '100%', borderRadius: '4px', transition: 'width 0.5s ease' },
  sectionCardMeta: { fontSize: '12px', color: '#94a3b8', marginTop: '8px', fontFamily: 'monospace' },
  sectionCardBody: { padding: '16px 22px 20px 22px', display: 'flex', flexDirection: 'column', flex: 1 },
  sectionCardLabel: { fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8', marginBottom: '6px', marginTop: 0, display: 'block' },
  sectionCardDefinition: { fontSize: '13px', color: '#64748b', lineHeight: 1.6, margin: '0 0 14px 0', fontStyle: 'italic' },
  sectionCardSummary: { fontSize: '14px', color: '#1e293b', lineHeight: 1.65, margin: '0 0 14px 0' },
  sectionCardImplication: { fontSize: '13px', color: '#334155', lineHeight: 1.6, margin: 0, padding: '12px 14px', background: '#f8fafc', borderRadius: '8px', borderLeft: '3px solid #6366f1' },
  sectionExpandToggle: { width: '100%', textAlign: 'left', padding: '10px 14px', margin: 'auto 0 0 0', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 600, color: '#475569', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  sectionExpandBody: { marginTop: '12px', paddingTop: '12px', borderTop: '1px dashed #e2e8f0' },
  lowestBadge: { display: 'inline-block', padding: '2px 8px', borderRadius: '10px', fontSize: '10px', fontWeight: 700, background: '#fee2e2', color: '#991b1b', marginLeft: '8px', verticalAlign: 'middle' },
  recommendationGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px' },
  recommendationCard: { background: 'white', padding: '16px 20px', borderRadius: '12px', border: '1px solid #eef2f7', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' },
  recommendationHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' },
  recommendationNumber: { fontSize: '14px', fontWeight: '600', color: '#1a202c' },
  recommendationPriority: { fontSize: '12px', fontWeight: '600', padding: '2px 12px', borderRadius: '12px', backgroundColor: '#f1f5f9', color: '#475569' },
  recommendationText: { fontSize: '14px', lineHeight: '1.6', color: '#334155', margin: '0 0 6px 0' },
  recommendationAction: { fontSize: '13px', color: '#475569', margin: '0 0 4px 0' },
  recommendationImpact: { fontSize: '13px', color: '#475569', margin: 0 },
  nextStepsCard: { background: 'white', padding: '18px 22px', borderRadius: '12px', border: '1px solid #eef2f7', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', marginTop: '16px' },
  nextStepsTitle: { fontSize: '13px', fontWeight: '700', color: '#0b2a4e', margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.04em' },
  nextStepsList: { margin: 0, paddingLeft: '18px', color: '#334155', fontSize: '14px', lineHeight: 1.7 },
  profileCommentaryCard: { background: '#f0f7ff', padding: '18px 22px', borderRadius: '12px', border: '1px solid #bfdbfe', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', marginTop: '16px' },
  profileCommentaryTitle: { fontSize: '13px', fontWeight: '700', color: '#1d4ed8', margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.04em' },
  profileCommentaryText: { fontSize: '14px', lineHeight: 1.7, color: '#1e293b', margin: 0 },
  emptyState: { background: '#f8fafc', padding: '30px', borderRadius: '12px', textAlign: 'center', border: '1px solid #eef2f7' },
  emptyStateSub: { fontSize: '14px', color: '#64748b', marginTop: '8px' },
  behavioralSection: { marginTop: '24px', padding: '20px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' },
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
  commentaryText: { fontSize: '13px', color: '#1a202c', lineHeight: '1.5' },
  recommendationBox: { marginTop: '12px', padding: '12px 16px', background: '#fef3c7', borderRadius: '8px', border: '1px solid #fcd34d' },
  recommendationTitle2: { fontSize: '13px', fontWeight: '600', color: '#92400e', margin: '0 0 6px 0' },
  recommendationList: { margin: '0', paddingLeft: '20px', fontSize: '13px', color: '#78350f' },
  cleanCommentary: { marginTop: '12px', padding: '12px 16px', background: '#dcfce7', borderRadius: '8px', border: '1px solid #bbf7d0', fontSize: '13px', color: '#166534' },
  noBehavioralData: { textAlign: 'center', padding: '30px 20px', color: '#64748b' },
  noBehavioralSubtext: { fontSize: '13px', color: '#94a3b8', marginTop: '8px' },
  loadingBehavioral: { textAlign: 'center', padding: '20px', color: '#64748b' },
  performanceSplit: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' },
  performanceBlock: { background: 'white', padding: '20px 24px', borderRadius: '12px', border: '1px solid #eef2f7', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' },
  performanceBlockTitle: { fontSize: '15px', fontWeight: '700', color: '#0b2a4e', margin: '0 0 6px 0', textTransform: 'uppercase', letterSpacing: '0.04em' },
  performanceBlockSub: { fontSize: '13px', color: '#64748b', margin: '0 0 14px 0', lineHeight: 1.5 },
  performanceBlockValue: { fontSize: '32px', fontWeight: '800', color: '#0b2a4e', lineHeight: 1.1, marginBottom: '4px' },
  performanceBlockCaption: { fontSize: '13px', color: '#64748b', marginBottom: '10px' },
  performanceBlockBar: { height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden', marginBottom: '10px' },
  performanceBlockBarFill: { height: '100%', borderRadius: '4px', transition: 'width 0.5s ease' },
  tabBar: { display: 'flex', gap: '4px', borderBottom: '1px solid #e2e8f0', marginBottom: '20px', flexWrap: 'wrap' },
  tabButton: (active) => ({
    padding: '10px 20px', border: 'none', background: 'transparent', cursor: 'pointer',
    fontSize: '14px', fontWeight: active ? 700 : 500,
    color: active ? '#2563EB' : '#64748b',
    borderBottom: active ? '3px solid #2563EB' : '3px solid transparent',
    marginBottom: '-1px',
  }),
  collapsible: { background: 'white', border: '1px solid #eef2f7', borderRadius: '12px', padding: '0', marginTop: '8px', overflow: 'hidden' },
  collapsibleHeader: { width: '100%', textAlign: 'left', padding: '18px 24px', background: 'white', border: 'none', cursor: 'pointer', fontSize: '16px', fontWeight: 600, color: '#0b2a4e', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  collapsibleBody: { padding: '0 24px 24px 24px' },
  cohortLegend: { display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap', fontSize: '11px', color: '#64748b', marginBottom: '10px' },
  legendSwatch: { display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', background: '#0b2a4e', marginRight: '4px', verticalAlign: 'middle' },
  legendBandSwatch: { display: 'inline-block', width: '16px', height: '8px', borderRadius: '4px', background: '#e0f2fe', border: '1px solid #bae6fd', marginRight: '4px', verticalAlign: 'middle' },
};

export default function StratavaxReport({
  result,
  candidate,
  assessment,
  onBack,
  behavioralMatrix: propBehavioralMatrix,
  loadingBehavioral: propLoadingBehavioral
}) {
  const [localBehavioralMatrix, setLocalBehavioralMatrix] = useState(null);
  const [localLoadingBehavioral, setLocalLoadingBehavioral] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [showHowToRead, setShowHowToRead] = useState(false);
  const [expandedSections, setExpandedSections] = useState({});
  const [hasFetched, setHasFetched] = useState(false);

  const reportData = result?.report_data || result || {};

  if (reportData?.mode === 'self') {
    return (
      <SelfAssessmentReflectionView
        reportData={reportData}
        candidate={candidate}
        assessment={assessment}
        onBack={onBack}
      />
    );
  }

  const extractedMatrix = extractBehavioralMatrix(result || reportData);
  const behavioralMatrix = extractedMatrix ?? propBehavioralMatrix ?? localBehavioralMatrix ?? null;
  const loadingBehavioral = propLoadingBehavioral ?? localLoadingBehavioral ?? false;
  const hasBehavioralData = behavioralMatrix !== null && behavioralMatrix !== undefined && typeof behavioralMatrix === 'object' && Object.keys(behavioralMatrix).length > 0;

  const getBehavioralValue = (key, fallback = '0') => {
    if (!hasBehavioralData) return fallback;
    const value = behavioralMatrix[key];
    if (value === null || value === undefined) return fallback;
    return value;
  };

  useEffect(() => {
    if (extractedMatrix || propBehavioralMatrix) return;
    if (hasFetched) return;
    const resultId = result?.id || result?.result_id;
    if (resultId) fetchBehavioralMatrix(resultId);
  }, [result?.id, result?.result_id, extractedMatrix, propBehavioralMatrix, hasFetched]);

  const fetchBehavioralMatrix = async (id) => {
    try {
      setLocalLoadingBehavioral(true);
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) { setLocalLoadingBehavioral(false); return; }
      const response = await fetch(`/api/assessment/behavioral-matrix?resultId=${id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      if (data.success) {
        const matrix = data.behavioralMatrix || data.matrixData || data.data || data.result;
        if (matrix) setLocalBehavioralMatrix(matrix);
      }
    } catch (error) {
      console.error('Error fetching behavioral matrix:', error);
    } finally {
      setLocalLoadingBehavioral(false);
      setHasFetched(true);
    }
  };

  if (!result) {
    return (
      <div style={styles.loadingContainer}>
        <p>No report data available.</p>
      </div>
    );
  }

  const rawCategoryScores = reportData.categoryScores ?? reportData.category_scores ?? [];

  const categoryScoresArray = Array.isArray(rawCategoryScores)
    ? rawCategoryScores
    : rawCategoryScores && typeof rawCategoryScores === 'object'
      ? Object.entries(rawCategoryScores).map(([category, value]) => ({
          category,
          ...(value && typeof value === 'object' ? value : { percentage: value })
        }))
      : [];

  const getCategoryName = (item) => {
    if (!item) return '';
    return String(
      item.category ?? item.name ?? item.categoryName ?? item.category_name ??
      item.label ?? item.title ?? item.area ?? item.dimension ?? ''
    ).trim();
  };

  const getCategoryPercentage = (item) => {
    if (!item) return 0;
    if (item.percentage !== undefined && item.percentage !== null) {
      return Math.round(Number(item.percentage));
    }
    const earned = safeNumber(item.score ?? item.earned, NaN);
    const maximum = safeNumber(item.maxScore ?? item.max_score ?? item.max ?? item.maxPossible ?? item.total, NaN);
    if (Number.isFinite(earned) && Number.isFinite(maximum) && maximum > 0) {
      return Math.round((earned / maximum) * 100);
    }
    return 0;
  };

  const normalizedCategoryScores = categoryScoresArray
    .map((item) => ({
      ...item,
      category: getCategoryName(item),
      name: getCategoryName(item),
      percentage: getCategoryPercentage(item)
    }))
    .filter((item) => item.category && item.category !== '');

  const sortedSections = [...normalizedCategoryScores].sort((a, b) => (a.percentage || 0) - (b.percentage || 0));

  const strengths = normalizedCategoryScores
    .filter(item => item.percentage >= 75)
    .sort((a, b) => b.percentage - a.percentage);

  const weaknesses = normalizedCategoryScores
    .filter(item => item.percentage < 65)
    .sort((a, b) => a.percentage - b.percentage);

  const recommendations = safeArray(result.recommendations || []);
  const scoreInfo = calculateResultScore(result);
  const overallScore = scoreInfo.percentage;

  const riskLevel = safeText(resolveRiskLevel(result, reportData, reportData?.proctoring || result?.proctoring_data), 'Not available');

  const isFlaggedResult =
    result?.is_valid === false ||
    String(riskLevel || '').toLowerCase().includes('high');

  const candidateName = safeText(candidate?.full_name || result.candidateName || 'Candidate');
  const candidateEmail = safeText(candidate?.email || result.candidateEmail || '');
  const assessmentName = safeText(assessment?.title || result.assessmentName || 'Assessment');
  const completedAt = result.completed_at || result.completedAt || null;

  const reportType = detectReportType(result, assessment);
  const isCognitive = reportType === 'cognitive';
  const isPerformance = reportType === 'performance';

  const narrativeSeed = `${candidate?.id || candidate?.user_id || result?.user_id || 'candidate'}:${result?.id || result?.result_id || 'result'}`;

  // 2026-12-30: profile-level commentary
  const profileCommentary = generateProfileCommentary({
    normalizedCategoryScores,
    competencySummary: result?.competencySummary || null,
    overallScore,
    candidateName,
  });

  const getSectionNarratives = (sectionName, percentage) => {
    const band = getBandKey(percentage);
    const summary = pickNarrative(sectionName, band, narrativeSeed, 'summary');
    const implication = pickNarrative(sectionName, band, narrativeSeed, 'implication');
    const definition = getSectionDefinition(sectionName);
    return { band, summary, implication, definition };
  };

  const generateExecutiveSummary = () => {
    const strengthNames = strengths.slice(0, 3).map(s => s.category || s.name || '');
    const weaknessNames = weaknesses.slice(0, 2).map(w => w.category || w.name || '');
    let summary = '';

    if (isCognitive) {
      const sorted = [...normalizedCategoryScores].sort((a, b) => b.percentage - a.percentage);
      const top = sorted[0];
      const bottom = sorted[sorted.length - 1];
      summary = `${candidateName} completed the ${assessmentName} with an overall score of ${Math.round(overallScore)}%. `;
      if (top) summary += `Highest section: ${top.category} at ${Math.round(top.percentage)}%. `;
      if (bottom && bottom !== top) summary += `Lowest section: ${bottom.category} at ${Math.round(bottom.percentage)}%. `;
      summary += `This assessment measures reasoning capacity across verbal, numerical, abstract, and logical domains. Results reflect relative performance at a point in time.`;
      return summary;
    }

    if (overallScore >= 75) summary = `${candidateName} completed the ${assessmentName} with a score of ${Math.round(overallScore)}%, indicating strong overall performance. `;
    else if (overallScore >= 65) summary = `${candidateName} completed the ${assessmentName} with a score of ${Math.round(overallScore)}%, indicating adequate overall performance with room for growth. `;
    else if (overallScore >= 55) summary = `${candidateName} completed the ${assessmentName} with a score of ${Math.round(overallScore)}%, indicating developing capability with clear opportunities for improvement. `;
    else summary = `${candidateName} completed the ${assessmentName} with a score of ${Math.round(overallScore)}%, indicating significant development opportunities. `;

    if (strengthNames.length > 0 && strengthNames[0]) {
      const topStrengths = strengthNames.filter(n => n && n !== 'Unknown').join(', ');
      if (topStrengths) summary += `Key strengths include ${topStrengths}. `;
    } else summary += `No dominant strength areas were identified above the current threshold. `;

    if (weaknessNames.length > 0 && weaknessNames[0]) {
      const topWeaknesses = weaknessNames.filter(n => n && n !== 'Unknown').join(' and ');
      if (topWeaknesses) summary += `Development opportunities include ${topWeaknesses}. `;
    } else summary += `No major development areas were identified below the current threshold. `;

    if (strengths[0]) {
      const { implication } = getSectionNarratives(strengths[0].category, strengths[0].percentage);
      if (implication) summary += `In ${strengths[0].category}, ${implication} `;
    }
    if (weaknesses[0] && (!strengths[0] || weaknesses[0].category !== strengths[0].category)) {
      const { implication } = getSectionNarratives(weaknesses[0].category, weaknesses[0].percentage);
      if (implication) summary += `For ${weaknesses[0].category}, ${implication} `;
    }

    if (overallScore >= 75) summary += `This profile suggests strong potential for professional growth and increased responsibility.`;
    else if (overallScore >= 65) summary += `With targeted development and practical application, the candidate can strengthen their overall capability.`;
    else if (overallScore >= 55) summary += `Structured development and focused practice will help build a stronger foundation for professional growth.`;
    else summary += `Immediate intervention and comprehensive development are recommended in the identified areas.`;

    return summary;
  };

  const getProfileShape = () => {
    if (normalizedCategoryScores.length < 2) return null;
    const percentages = normalizedCategoryScores.map(s => s.percentage);
    const max = Math.max(...percentages);
    const min = Math.min(...percentages);
    const spread = max - min;

    if (spread <= 8) return { label: 'Flat profile', note: 'performance is consistent across sections' };
    if (spread <= 20) return { label: 'Moderately varied profile', note: 'some sections are stronger than others' };
    return { label: 'Spiky profile', note: 'performance varies significantly across sections' };
  };

  const bandDefs = getBandDefinitions();
  const profileShape = getProfileShape();
  const hasBothStrengthsAndDev = strengths.length > 0 && weaknesses.length > 0;

  const competencyList = result?.competencySummary?.competencies || [];
  const lowDiscriminationCompetencies = competencyList.filter(c => (c?.cohort?.discrimination || '').toLowerCase() === 'low');
  const hasLowDiscriminationNotice = lowDiscriminationCompetencies.length >= 2;

  const weakestForNextSteps = [...sortedSections].slice(0, 2);
  const synthesizedNextSteps = weakestForNextSteps.map(sec => {
    const { implication } = getSectionNarratives(sec.category, sec.percentage);
    return { section: sec.category, percentage: sec.percentage, implication };
  });

  const toggleSectionExpand = (index) => {
    setExpandedSections(prev => ({ ...prev, [index]: !prev[index] }));
  };

  const renderBehavioralSection = () => {
    if (loadingBehavioral) return <div style={styles.loadingBehavioral}><p>Loading behavioral data...</p></div>;
    if (!hasBehavioralData) {
      return (
        <div style={styles.noBehavioralData}>
          <p>No behavioral data is available for this assessment.</p>
          <p style={styles.noBehavioralSubtext}>Behavioral data (tab switches, violations, answer changes, etc.) is only tracked for assessments completed after the behavioral tracking feature was implemented.</p>
        </div>
      );
    }
    const totalTime = getBehavioralValue('totalTime', '00:00:00');
    const totalSecondsRaw = Number(behavioralMatrix?.totalSeconds || 0);
    const avgTimePerQuestion = getBehavioralValue('avgTimePerQuestion', '0s');
    const answerChanges = getBehavioralValue('answerChanges', 0);
    const tabSwitches = getBehavioralValue('tabSwitches', 0);
    const violations = getBehavioralValue('violations', 0);
    const copyPasteAttempts = getBehavioralValue('copyPasteAttempts', 0);
    const rightClickAttempts = getBehavioralValue('rightClickAttempts', 0);
    const riskLevelValue = getBehavioralValue('riskLevel', 'Low Risk');
    const riskFactors = getBehavioralValue('riskFactors', []);
    const normalizedRisk = String(riskLevelValue || '').toLowerCase();
    const isHighRisk = normalizedRisk === 'high' || normalizedRisk === 'high risk';
    const isMediumRisk = normalizedRisk === 'medium' || normalizedRisk === 'medium risk';

    const durationHours = Math.max(totalSecondsRaw / 3600, 0.25);
    const tabSwitchesPerHour = tabSwitches / durationHours;
    const rightClicksPerHour = rightClickAttempts / durationHours;

    let tabCommentary;
    if (tabSwitches === 0) {
      tabCommentary = 'No tab switching detected. Candidate maintained focus on the assessment.';
    } else if (tabSwitchesPerHour < 2) {
      tabCommentary = `Minimal tab switching (${tabSwitches} over ${durationHours.toFixed(1)}h = ${tabSwitchesPerHour.toFixed(1)}/h). Consistent with brief distraction.`;
    } else if (tabSwitchesPerHour < 10) {
      tabCommentary = `Moderate tab switching (${tabSwitches} over ${durationHours.toFixed(1)}h = ${tabSwitchesPerHour.toFixed(1)}/h). Worth noting.`;
    } else {
      tabCommentary = `High tab switching (${tabSwitches} over ${durationHours.toFixed(1)}h = ${tabSwitchesPerHour.toFixed(1)}/h). May indicate repeated external reference.`;
    }

    let rightClickCommentary;
    if (rightClickAttempts === 0) {
      rightClickCommentary = 'No right-click attempts detected.';
    } else if (rightClicksPerHour < 5) {
      rightClickCommentary = `Some right-click attempts (${rightClickAttempts}). Typically habitual rather than intentional.`;
    } else {
      rightClickCommentary = `Frequent right-click attempts (${rightClickAttempts}, ${rightClicksPerHour.toFixed(1)}/h). Habitual or intentional.`;
    }

    return (
      <>
        <div style={styles.behavioralStats}>
          <div style={styles.behavioralStat}><span style={styles.behavioralLabel}>Total Time</span><span style={styles.behavioralValue}>{totalTime}</span></div>
          <div style={styles.behavioralStat}><span style={styles.behavioralLabel}>Avg Time / Question</span><span style={styles.behavioralValue}>{avgTimePerQuestion}</span></div>
          <div style={styles.behavioralStat}><span style={styles.behavioralLabel}>Answer Changes</span><span style={styles.behavioralValue}>{answerChanges}</span></div>
          <div style={styles.behavioralStat}><span style={styles.behavioralLabel}>Tab Switches</span><span style={styles.behavioralValue}>{tabSwitches}</span></div>
          <div style={styles.behavioralStat}><span style={styles.behavioralLabel}>Violations</span><span style={styles.behavioralValue}>{violations}</span></div>
          <div style={styles.behavioralStat}><span style={styles.behavioralLabel}>Copy/Paste</span><span style={styles.behavioralValue}>{copyPasteAttempts}</span></div>
          <div style={styles.behavioralStat}><span style={styles.behavioralLabel}>Right-Click</span><span style={styles.behavioralValue}>{rightClickAttempts}</span></div>
        </div>

        <div style={styles.riskSummary}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13px', color: '#64748b' }}>Risk Level:</span>
            <span style={{
              ...styles.riskBadge,
              background: isHighRisk ? '#fee2e2' : isMediumRisk ? '#fef3c7' : '#dcfce7',
              color: isHighRisk ? '#991b1b' : isMediumRisk ? '#92400e' : '#166534'
            }}>
              {typeof riskLevelValue === 'string' ? riskLevelValue.charAt(0).toUpperCase() + riskLevelValue.slice(1) : 'Low Risk'}
            </span>
            <span style={{ fontSize: '13px', color: '#475569' }}>
              · {violations} violation(s), {tabSwitches} tab switch(es), {answerChanges} answer change(s).
            </span>
          </div>
          {Array.isArray(riskFactors) && riskFactors.length > 0 && (
            <p style={{ fontSize: '13px', color: '#64748b', margin: '8px 0 0 0' }}>Risk factors: {riskFactors.join(', ')}</p>
          )}
        </div>

        <div style={styles.behavioralCommentary}>
          <h4 style={styles.commentaryTitle}>Assessment Integrity Analysis</h4>
          <div style={styles.commentaryMetrics}>
            <div style={styles.commentaryItem}>
              <span style={styles.commentaryLabel}>Tab Switches:</span>
              <span style={styles.commentaryText}>{tabCommentary}</span>
            </div>
            <div style={styles.commentaryItem}>
              <span style={styles.commentaryLabel}>Violations:</span>
              <span style={styles.commentaryText}>
                {violations === 0
                  ? 'No rule violations detected. Candidate followed all assessment guidelines.'
                  : violations <= 10
                    ? `Minor violations (${violations}). Typically corresponds to right-click attempts or accidental keystrokes.`
                    : violations <= 30
                      ? `Moderate violations (${violations}). Review recommended before treating the score as authoritative.`
                      : `High violations (${violations}). Assessment validity should be reviewed.`}
              </span>
            </div>
            <div style={styles.commentaryItem}>
              <span style={styles.commentaryLabel}>Answer Changes:</span>
              <span style={styles.commentaryText}>
                {answerChanges === 0
                  ? 'No answer changes. Candidate was confident in their responses.'
                  : answerChanges <= 5
                    ? `Few answer changes (${answerChanges}). Normal deliberation behaviour.`
                    : answerChanges <= 15
                      ? `Several answer changes (${answerChanges}). May indicate uncertainty on those questions.`
                      : `Many answer changes (${answerChanges}). May indicate guessing or low confidence.`}
              </span>
            </div>
            <div style={styles.commentaryItem}>
              <span style={styles.commentaryLabel}>Copy/Paste:</span>
              <span style={styles.commentaryText}>
                {copyPasteAttempts === 0
                  ? 'No copy/paste attempts detected.'
                  : copyPasteAttempts <= 3
                    ? `Few copy/paste attempts (${copyPasteAttempts}). Likely accidental.`
                    : `Repeated copy/paste attempts (${copyPasteAttempts}). Review recommended.`}
              </span>
            </div>
            <div style={styles.commentaryItem}>
              <span style={styles.commentaryLabel}>Right-Click:</span>
              <span style={styles.commentaryText}>{rightClickCommentary}</span>
            </div>
          </div>

          {(violations > 10 || tabSwitches > 20 || answerChanges > 15 || copyPasteAttempts > 3) ? (
            <div style={styles.recommendationBox}>
              <h5 style={styles.recommendationTitle2}>Recommendations</h5>
              <ul style={styles.recommendationList}>
                {tabSwitches > 50 && <li>Consider invalidating the assessment due to excessive tab switching.</li>}
                {violations > 30 && <li>Assessment validity should be reviewed before relying on the score.</li>}
                {tabSwitches > 20 && tabSwitches <= 50 && <li>Follow-up interview recommended to discuss potential external reference use.</li>}
                {violations > 10 && violations <= 30 && <li>Review specific flagged behaviours with the candidate before treating the score as authoritative.</li>}
                {answerChanges > 15 && <li>Review questions with multiple changes for potential ambiguity.</li>}
                {copyPasteAttempts > 3 && <li>Review copy/paste events — may indicate attempted external sourcing.</li>}
              </ul>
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

  const renderPerformanceSplit = () => {
    const poSections = [
      'Achievement Orientation', 'Initiative', 'Persistence', 'Self-Management',
      'Goal Setting', 'Quality Standards', 'Learning Orientation', 'Professional Reliability'
    ];
    const baSections = [
      'Productivity & Efficiency', 'Quality & Effectiveness', 'Goal Achievement',
      'Employee Engagement', 'Financial & Operational Performance'
    ];

    const poScores = normalizedCategoryScores.filter(c => poSections.includes(c.category));
    const baScores = normalizedCategoryScores.filter(c => baSections.includes(c.category));

    const poEarned = poScores.reduce((s, c) => s + safeNumber(c.score ?? c.earned ?? 0), 0);
    const poMax = poScores.reduce((s, c) => s + safeNumber(c.maxScore ?? c.max ?? 0), 0);
    const poPct = poMax > 0 ? Math.round((poEarned / poMax) * 100) : 0;

    const baEarned = baScores.reduce((s, c) => s + safeNumber(c.score ?? c.earned ?? 0), 0);
    const baMax = baScores.reduce((s, c) => s + safeNumber(c.maxScore ?? c.max ?? 0), 0);
    const baPct = baMax > 0 ? Math.round((baEarned / baMax) * 100) : 0;

    return (
      <div style={styles.performanceSplit}>
        <div style={styles.performanceBlock}>
          <div style={styles.performanceBlockTitle}>Performance Orientation</div>
          <p style={styles.performanceBlockSub}>
            Behavioural disposition — how the candidate approaches goals, work, and self-management. Scenario-based.
          </p>
          <div style={{ ...styles.performanceBlockValue, color: getLevelColor(poPct) }}>{poPct}%</div>
          <div style={styles.performanceBlockCaption}>
            {poScores.length} sections · {poMax > 0 ? `${Math.round(poEarned)} / ${Math.round(poMax)} points` : 'no data'}
          </div>
          <div style={styles.performanceBlockBar}>
            <div style={{ ...styles.performanceBlockBarFill, width: poPct + '%', backgroundColor: getLevelColor(poPct) }} />
          </div>
          <div style={{ fontSize: '12px', color: '#64748b' }}>{getLevelLabel(poPct)}</div>
        </div>

        <div style={styles.performanceBlock}>
          <div style={styles.performanceBlockTitle}>Business Acumen</div>
          <p style={styles.performanceBlockSub}>
            Operational knowledge — understanding of business metrics, quality, engagement, and financial performance.
          </p>
          <div style={{ ...styles.performanceBlockValue, color: getLevelColor(baPct) }}>{baPct}%</div>
          <div style={styles.performanceBlockCaption}>
            {baScores.length} sections · {baMax > 0 ? `${Math.round(baEarned)} / ${Math.round(baMax)} points` : 'no data'}
          </div>
          <div style={styles.performanceBlockBar}>
            <div style={{ ...styles.performanceBlockBarFill, width: baPct + '%', backgroundColor: getLevelColor(baPct) }} />
          </div>
          <div style={{ fontSize: '12px', color: '#64748b' }}>{getLevelLabel(baPct)}</div>
        </div>
      </div>
    );
  };

  const renderSectionCard = (section, index, isFirst = false) => {
    const name = section.category;
    const percentage = section.percentage;
    const maxScore = safeNumber(section.maxScore || section.max || 0);
    const earnedScore = safeNumber(section.score || section.earned || 0);
    const { summary, implication, definition } = getSectionNarratives(name, percentage);
    const bandLabel = getLevelLabel(percentage);
    const color = getLevelColor(percentage);
    const isExpanded = !!expandedSections[index];

    return (
      <div key={index} style={styles.sectionCard} data-print-card>
        <div style={styles.sectionCardHeader}>
          <div style={styles.sectionCardTopRow}>
            <h3 style={styles.sectionCardName}>
              {name}
              {isFirst && <span style={styles.lowestBadge}>LOWEST SCORING</span>}
            </h3>
            <div style={{ textAlign: 'right' }}>
              <div style={{ ...styles.sectionCardScore, color }}>{Math.round(percentage)}%</div>
              <div style={{ ...styles.sectionCardBand, color }}>{bandLabel}</div>
            </div>
          </div>
          <div style={styles.sectionCardBar}>
            <div style={{ ...styles.sectionCardBarFill, width: Math.min(percentage, 100) + '%', backgroundColor: color }} />
          </div>
          {maxScore > 0 && (
            <div style={styles.sectionCardMeta}>
              {Math.round(earnedScore)} of {Math.round(maxScore)} points
            </div>
          )}
        </div>
        <div style={styles.sectionCardBody}>
          <span style={styles.sectionCardLabel}>Supervisor implication</span>
          <p style={styles.sectionCardImplication}>{implication}</p>

          <button
            type="button"
            onClick={() => toggleSectionExpand(index)}
            style={styles.sectionExpandToggle}
            aria-expanded={isExpanded}
            className="no-print"
          >
            <span>{isExpanded ? 'Hide details' : 'What this measures & what the score suggests'}</span>
            <span>{isExpanded ? '▲' : '▼'}</span>
          </button>

          {isExpanded && (
            <div style={styles.sectionExpandBody}>
              <span style={styles.sectionCardLabel}>What this measures</span>
              <p style={styles.sectionCardDefinition}>{definition}</p>
              <span style={styles.sectionCardLabel}>What the score suggests</span>
              <p style={{ ...styles.sectionCardSummary, marginBottom: 0 }}>{summary}</p>
            </div>
          )}
        </div>
      </div>
    );
  };

  const TABS = [
    { id: 'overview', label: 'Overview' },
    { id: 'competencies', label: 'Competencies' },
    { id: 'sections', label: 'Sections' },
    { id: 'behaviour', label: 'Behaviour' },
  ];

  const renderHeader = () => (
    <div style={styles.header}>
      <h1 style={styles.title}>Assessment Report</h1>
      <div style={styles.headerGrid}>
        <div><span style={styles.label}>Candidate:</span> <span style={styles.value}>{candidateName}</span></div>
        {candidateEmail && <div><span style={styles.label}>Email:</span> <span style={styles.value}>{candidateEmail}</span></div>}
        <div><span style={styles.label}>Assessment:</span> <span style={styles.value}>{assessmentName}</span></div>
        <div><span style={styles.label}>Completed:</span> <span style={styles.value}>{formatDate(completedAt)}</span></div>
        <div><span style={styles.label}>{isCognitive ? 'Proctoring Risk:' : 'Risk Level:'}</span> <span style={styles.value}>{riskLevel}</span></div>
        <div style={styles.headerMetaRow}>
          <span>Report ID: {safeText(result?.id || result?.result_id || 'Not available')}</span>
          <span>Generated: {formatDateTime(new Date().toISOString())}</span>
        </div>
      </div>
    </div>
  );

  const renderSnapshot = () => (
    <div style={styles.statsGrid}>
      <div style={styles.statCard}>
        <div style={styles.statValue}>{Math.round(overallScore)}%</div>
        <div style={styles.statLabel}>Overall Score</div>
        <div style={{ ...styles.statBadge, backgroundColor: getLevelColor(overallScore), color: '#fff' }}>
          {getLevelLabel(overallScore)}
        </div>
      </div>

      {isCognitive && (
        <>
          <div style={styles.statCard}>
            <div style={styles.statValueSmall}>{normalizedCategoryScores.length}</div>
            <div style={styles.statLabel}>Sections Assessed</div>
            <div style={styles.statSub}>Across cognitive factors</div>
          </div>
          <div style={styles.statCard}>
            <div style={{ ...styles.statValueSmall, color: '#0b2a4e' }}>
              {normalizedCategoryScores.length > 0
                ? `${Math.round(Math.max(...normalizedCategoryScores.map(c => c.percentage)))}%`
                : '—'}
            </div>
            <div style={styles.statLabel}>Highest Section</div>
            <div style={styles.statSub}>
              {normalizedCategoryScores.length > 0
                ? normalizedCategoryScores.reduce((a, b) => a.percentage > b.percentage ? a : b).category
                : '—'}
            </div>
          </div>
          <div style={styles.statCard}>
            <div style={{ ...styles.statValueSmall, color: '#0b2a4e' }}>
              {normalizedCategoryScores.length > 0
                ? `${Math.round(Math.min(...normalizedCategoryScores.map(c => c.percentage)))}%`
                : '—'}
            </div>
            <div style={styles.statLabel}>Lowest Section</div>
            <div style={styles.statSub}>
              {normalizedCategoryScores.length > 0
                ? normalizedCategoryScores.reduce((a, b) => a.percentage < b.percentage ? a : b).category
                : '—'}
            </div>
          </div>
        </>
      )}

      {!isCognitive && !isPerformance && (
        <>
          <div style={styles.statCard}>
            <div style={styles.statValueSmall}>{normalizedCategoryScores.length}</div>
            <div style={styles.statLabel}>Sections Assessed</div>
            <div style={styles.statSub}>Across competencies</div>
          </div>
          <div style={styles.statCard}>
            <div style={{ ...styles.statValueSmall, color: '#2e7d32' }}>
              {strengths.length}
            </div>
            <div style={styles.statLabel}>Strengths</div>
            <div style={styles.statSub}>Sections at 75%+</div>
          </div>
          <div style={styles.statCard}>
            <div style={{ ...styles.statValueSmall, color: weaknesses.length > 0 ? '#c62828' : '#64748b' }}>
              {weaknesses.length}
            </div>
            <div style={styles.statLabel}>Development Areas</div>
            <div style={styles.statSub}>Sections below 65%</div>
          </div>
        </>
      )}

      {isPerformance && (
        <>
          <div style={styles.statCard}>
            <div style={styles.statValueSmall}>13</div>
            <div style={styles.statLabel}>Sections</div>
            <div style={styles.statSub}>8 orientation + 5 acumen</div>
          </div>
          <div style={styles.statCard}>
            <div style={styles.statValueSmall}>Mixed</div>
            <div style={styles.statLabel}>Scoring</div>
            <div style={styles.statSub}>Forced-choice + single-select</div>
          </div>
        </>
      )}
    </div>
  );

  const renderExecutiveSummaryBlock = () => (
    <div style={styles.section}>
      <h2 style={styles.sectionTitle}>Executive Summary</h2>
      <div style={styles.summaryBox}>
        <p style={styles.summaryText}>{generateExecutiveSummary()}</p>
        <p style={styles.criterionNote}>
          Criterion-referenced. Scores reflect the proportion of assessed criteria the candidate demonstrated — not a percentile against a reference population.
        </p>
      </div>
      {hasLowDiscriminationNotice && (
        <div style={styles.warningDisclaimer}>
          <strong>Low-discrimination notice:</strong> {lowDiscriminationCompetencies.length} of {competencyList.length} competencies show low discrimination in this cohort. At high overall scores, the assessment may not separate top performers reliably. Interpret rankings between high scorers with caution.
        </div>
      )}
    </div>
  );

  const renderOverviewPanel = () => (
    <div>
      {hasBothStrengthsAndDev ? (
        <div style={styles.splitGrid}>
          <div style={styles.splitCard}>
            <p style={styles.splitCardTitle}>Strengths</p>
            <p style={styles.splitCardSub}>Sections at or above 75%</p>
            <ul style={styles.splitList}>
              {strengths.map((s, i) => (
                <li key={i} style={styles.splitItem}>
                  <span style={styles.splitItemName}>{s.category}</span>
                  <span style={{ ...styles.splitItemScore, color: getLevelColor(s.percentage) }}>{Math.round(s.percentage)}%</span>
                </li>
              ))}
            </ul>
          </div>
          <div style={styles.splitCard}>
            <p style={styles.splitCardTitle}>Development Areas</p>
            <p style={styles.splitCardSub}>Sections below 65%</p>
            <ul style={styles.splitList}>
              {weaknesses.map((w, i) => (
                <li key={i} style={styles.splitItem}>
                  <span style={styles.splitItemName}>{w.category}</span>
                  <span style={{ ...styles.splitItemScore, color: getLevelColor(w.percentage) }}>{Math.round(w.percentage)}%</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <>
          {strengths.length > 0 && (
            <div style={styles.splitCard}>
              <p style={styles.splitCardTitle}>Strengths</p>
              <p style={styles.splitCardSub}>Sections at or above 75%</p>
              <ul style={styles.splitList}>
                {strengths.map((s, i) => (
                  <li key={i} style={styles.splitItem}>
                    <span style={styles.splitItemName}>{s.category}</span>
                    <span style={{ ...styles.splitItemScore, color: getLevelColor(s.percentage) }}>{Math.round(s.percentage)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {weaknesses.length > 0 && (
            <div style={{ ...styles.splitCard, marginTop: strengths.length > 0 ? '16px' : 0 }}>
              <p style={styles.splitCardTitle}>Development Areas</p>
              <p style={styles.splitCardSub}>Sections below 65%</p>
              <ul style={styles.splitList}>
                {weaknesses.map((w, i) => (
                  <li key={i} style={styles.splitItem}>
                    <span style={styles.splitItemName}>{w.category}</span>
                    <span style={{ ...styles.splitItemScore, color: getLevelColor(w.percentage) }}>{Math.round(w.percentage)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {profileShape && (
        <div style={{ ...styles.disclaimer, marginTop: '16px' }}>
          <strong>Profile shape:</strong> {profileShape.label} — {profileShape.note}. {normalizedCategoryScores.length > 0 ? `Spread of ${Math.round(Math.max(...normalizedCategoryScores.map(c => c.percentage)) - Math.min(...normalizedCategoryScores.map(c => c.percentage)))} points between highest and lowest section.` : ''}
        </div>
      )}

      {profileCommentary && (
        <div style={styles.profileCommentaryCard}>
          <p style={styles.profileCommentaryTitle}>Profile commentary</p>
          <p style={styles.profileCommentaryText}>{profileCommentary}</p>
        </div>
      )}

      {synthesizedNextSteps.length > 0 && (
        <div style={styles.nextStepsCard}>
          <p style={styles.nextStepsTitle}>Suggested Next Steps</p>
          <ul style={styles.nextStepsList}>
            {synthesizedNextSteps.map((step, i) => (
              <li key={i} style={{ marginBottom: '6px' }}>
                <strong>{step.section} ({Math.round(step.percentage)}%):</strong> {step.implication}
              </li>
            ))}
          </ul>
        </div>
      )}

      {recommendations.length > 0 && (
        <div style={{ marginTop: '20px' }}>
          <h3 style={{ ...styles.sectionTitle, fontSize: '16px', marginBottom: '12px' }}>Recommendations</h3>
          <div style={styles.recommendationGrid}>
            {recommendations.map((rec, index) => (
              <div key={index} style={styles.recommendationCard}>
                <div style={styles.recommendationHeader}>
                  <span style={styles.recommendationNumber}>{index + 1}</span>
                  <span style={styles.recommendationPriority}>{rec.priority || 'Medium'} Priority</span>
                </div>
                <p style={styles.recommendationText}>{rec.recommendation || rec.text || rec.description || ''}</p>
                {rec.action && <p style={styles.recommendationAction}><strong>Action:</strong> {rec.action}</p>}
                {rec.impact && <p style={styles.recommendationImpact}><strong>Impact:</strong> {rec.impact}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderCompetenciesPanel = () => (
    <div>
      {result?.competencySummary ? (
        <>
          <div style={styles.cohortLegend}>
            <span><span style={styles.legendSwatch} />Candidate score</span>
            <span><span style={styles.legendBandSwatch} />Cohort range (min–max)</span>
          </div>
          <CompetencyReport
            data={result.competencySummary}
            mode="single"
            compact
            title="Competency Profile"
            subtitle="Item-level competency breakdown. Each competency is scored against the full cohort that has taken this assessment."
          />
        </>
      ) : (
        <div style={styles.emptyState}>
          <p style={styles.emptyStateSub}>No competency cohort data is available for this attempt.</p>
        </div>
      )}
    </div>
  );

  const renderSectionsPanel = () => (
    <div>
      {sortedSections.length > 0 ? (
        <>
          <h3 style={{ ...styles.sectionTitle, fontSize: '16px', margin: '0 0 8px' }}>Section Analysis</h3>
          <p style={styles.sectionSubtitle}>
            Ordered weakest-first so the most actionable areas are at the top. Supervisor implication is shown by default; expand for definition and narrative.
          </p>
          <div style={styles.sectionCardGrid}>
            {sortedSections.map((section, index) => renderSectionCard(section, index, index === 0))}
          </div>
        </>
      ) : (
        <div style={styles.emptyState}>
          <p style={styles.emptyStateSub}>No section-level data available for this report.</p>
        </div>
      )}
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

  const renderHowToReadContent = () => (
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
      {isCognitive && (
        <div style={{ ...styles.disclaimer, marginTop: '12px' }}>
          <strong>About this report:</strong> Cognitive ability assessment measures reasoning capacity at a point in time. It is a directional signal, not a diagnostic. Scores should be used alongside other evidence of capability (performance, portfolio, interviews), not in isolation.
        </div>
      )}
    </div>
  );

  return (
    <div style={styles.container}>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          .print-only { display: block !important; }
          .screen-only { display: none !important; }
          .section-card-print, [data-print-card] {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .print-only-inline { display: block !important; }
          body { background: white; }
        }
        @media screen {
          .print-only { display: none !important; }
        }
      `}</style>

      <div className="screen-only">
        {isFlaggedResult && (
          <div style={styles.validityBanner}>
            <strong>Integrity review required.</strong> This result was flagged by proctoring (risk level: {String(riskLevel)}). Treat the score with caution and consider a retest or verification conversation before making a decision.
          </div>
        )}

        {renderHeader()}
        {renderSnapshot()}

        {isPerformance && (
          <div style={styles.section}>
            <h2 style={styles.sectionTitle}>Performance Profile</h2>
            <p style={styles.sectionSubtitle}>
              This assessment combines two distinct measures. The scores below are separated so they can be interpreted independently.
            </p>
            {renderPerformanceSplit()}
          </div>
        )}

        {renderExecutiveSummaryBlock()}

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
          {activeTab === 'sections' && renderSectionsPanel()}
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
        {isFlaggedResult && (
          <div style={styles.validityBanner}>
            <strong>Integrity review required.</strong> This result was flagged by proctoring (risk level: {String(riskLevel)}). Treat the score with caution and consider a retest or verification conversation before making a decision.
          </div>
        )}

        {renderHeader()}
        {renderSnapshot()}
        {isPerformance && (
          <div style={styles.section}>
            <h2 style={styles.sectionTitle}>Performance Profile</h2>
            {renderPerformanceSplit()}
          </div>
        )}
        {renderExecutiveSummaryBlock()}

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Overview</h2>
          {renderOverviewPanel()}
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Competencies</h2>
          {renderCompetenciesPanel()}
        </div>

        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Sections</h2>
          {renderSectionsPanel()}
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
