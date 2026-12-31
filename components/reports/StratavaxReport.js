// components/reports/StratavaxReport.js
// Zones: Header · Snapshot · Executive Summary · Tabbed Findings · How to Read
// 2026-12-31: Adds algorithm transparency block, adverse impact rule, and honest tone adjustments.

import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabase/client';
import CompetencyReport from './CompetencyReport';
import SelfAssessmentReflectionView from './SelfAssessmentReflectionView';
import { getBandKey, pickNarrative, getSectionDefinition } from '../../utils/sectionNarratives';
import { resolveRiskLevel } from '../../utils/resolveRiskLevel';
import { generateProfileCommentary } from '../../utils/profileCommentary';
import { getClassificationDetailsFromPercentage, calculateResultScore, PERFORMANCE_BANDS, toNumber } from '../../utils/scoring';

function formatTime(seconds) { if (!seconds || seconds <= 0) return '00:00:00'; const hours = Math.floor(seconds / 3600); const minutes = Math.floor((seconds % 3600) / 60); const secs = seconds % 60; return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`; }
function formatAvgTime(seconds) { if (!seconds || seconds <= 0) return '0s'; if (seconds < 60) return `${Math.round(seconds)}s`; const minutes = Math.floor(seconds / 60); const secs = Math.round(seconds % 60); return `${minutes}m ${secs}s`; }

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
    totalTime: totalDurationFormatted, totalSeconds, avgTimePerQuestion,
    answerChanges: summary.answerChanges || 0, tabSwitches: summary.tabSwitches || 0,
    violations: summary.totalViolations || 0, copyPasteAttempts: summary.copyPasteAttempts || 0,
    rightClickAttempts: summary.rightClickAttempts || 0, riskLevel: summary.riskLevel || 'Low Risk',
    riskScore: summary.riskScore || 0, externalUrlsVisited: summary.externalUrlsVisited || 0,
    externalUrls: Array.isArray(proctoringData.externalUrls) ? proctoringData.externalUrls : [],
    riskFactors: proctoringData.riskFactors || [],
    flags: { violations: summary.totalViolations || 0, tabSwitches: summary.tabSwitches || 0, answerChanges: summary.answerChanges || 0 }
  };
}

function safeNumber(value, fallback = 0) { return toNumber(value, fallback); }
function safeText(value, fallback = '') { return (value === null || value === undefined) ? fallback : String(value); }
function safeArray(value) { return Array.isArray(value) ? value : []; }
function getLevelLabel(score) { return getClassificationDetailsFromPercentage(score).label; }
function getLevelColor(score) { return getClassificationDetailsFromPercentage(score).color; }
function formatDate(dateString) { if (!dateString) return 'N/A'; try { return new Date(dateString).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return 'N/A'; } }
function formatDateTime(dateString) { if (!dateString) return 'N/A'; try { const d = new Date(dateString); return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) + ' at ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }); } catch { return 'N/A'; } }
function getBandDefinitions() { return PERFORMANCE_BANDS.map((band) => ({ key: band.key, label: band.label, range: band.max >= 100 ? `${band.min}% and above` : `${band.min}–${Math.floor(band.max)}%`, description: band.description, color: band.color, bg: band.bg })).reverse(); }

function detectReportType(result, assessment) {
  const typeCode = assessment?.assessment_type?.code || assessment?.assessmentType?.code || assessment?.type_code || result?.assessment_type_code || result?.assessmentTypeCode || null;
  if (typeCode) { if (typeCode === 'cognitive') return 'cognitive'; if (typeCode === 'performance') return 'performance'; if (typeCode === 'behavioral' || typeCode === 'cultural') return 'behavioral'; return 'behavioral'; }
  const title = String(assessment?.title || result?.assessmentName || '').toLowerCase();
  if (title.includes('cognitive')) return 'cognitive'; if (title.includes('performance')) return 'performance'; if (title.includes('behavioral') || title.includes('cultural')) return 'behavioral'; return 'behavioral';
}

const styles = {
  container: { maxWidth: '1200px', margin: '0 auto', padding: '20px', fontFamily: 'system-ui, -apple-system, sans-serif' },
  loadingContainer: { textAlign: 'center', padding: '40px', color: '#64748b' },
  header: { background: 'linear-gradient(135deg, #0b2a4e 0%, #1b4a7a 100%)', borderRadius: '12px', padding: '24px 30px', color: 'white', marginBottom: '24px' },
  title: { fontSize: '24px', fontWeight: '700', margin: '0 0 16px 0' },
  headerGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px 20px', fontSize: '14px' },
  headerMetaRow: { gridColumn: '1 / -1', display: 'flex', gap: '24px', flexWrap: 'wrap', fontSize: '12px', color: 'rgba(255,255,255,0.65)', marginTop: '8px', borderTop: '1px solid rgba(255,255,255,0.15)', paddingTop: '12px' },
  label: { opacity: 0.7, marginRight: '4px' }, value: { fontWeight: '500' },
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
  nextStepsCard: { background: 'white', padding: '18px 22px', borderRadius: '12px', border: '1px solid #eef2f7', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', marginTop: '16px' },
  nextStepsTitle: { fontSize: '13px', fontWeight: '700', color: '#0b2a4e', margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.04em' },
  nextStepsList: { margin: 0, paddingLeft: '18px', color: '#334155', fontSize: '14px', lineHeight: 1.7 },
  profileCommentaryCard: { background: '#f0f7ff', padding: '18px 22px', borderRadius: '12px', border: '1px solid #bfdbfe', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', marginTop: '16px' },
  profileCommentaryTitle: { fontSize: '13px', fontWeight: '700', color: '#1d4ed8', margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.04em' },
  profileCommentaryText: { fontSize: '14px', lineHeight: 1.7, color: '#1e293b', margin: 0 },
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
  tabBar: { display: 'flex', gap: '4px', borderBottom: '1px solid #e2e8f0', marginBottom: '20px', flexWrap: 'wrap' },
  tabButton: (active) => ({ padding: '10px 20px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '14px', fontWeight: active ? 700 : 500, color: active ? '#2563EB' : '#64748b', borderBottom: active ? '3px solid #2563EB' : '3px solid transparent', marginBottom: '-1px' }),
  collapsible: { background: 'white', border: '1px solid #eef2f7', borderRadius: '12px', padding: '0', marginTop: '8px', overflow: 'hidden' },
  collapsibleHeader: { width: '100%', textAlign: 'left', padding: '18px 24px', background: 'white', border: 'none', cursor: 'pointer', fontSize: '16px', fontWeight: 600, color: '#0b2a4e', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  collapsibleBody: { padding: '0 24px 24px 24px' },
  cohortLegend: { display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap', fontSize: '11px', color: '#64748b', marginBottom: '10px' },
  legendSwatch: { display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', background: '#0b2a4e', marginRight: '4px', verticalAlign: 'middle' },
  legendBandSwatch: { display: 'inline-block', width: '16px', height: '8px', borderRadius: '4px', background: '#e0f2fe', border: '1px solid #bae6fd', marginRight: '4px', verticalAlign: 'middle' },
};

export default function StratavaxReport({ result, candidate, assessment, onBack, behavioralMatrix: propBehavioralMatrix, loadingBehavioral: propLoadingBehavioral }) {
  const [localBehavioralMatrix, setLocalBehavioralMatrix] = useState(null);
  const [localLoadingBehavioral, setLocalLoadingBehavioral] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [showHowToRead, setShowHowToRead] = useState(false);
  const [expandedSections, setExpandedSections] = useState({});
  const [hasFetched, setHasFetched] = useState(false);
  const reportData = result?.report_data || result || {};

  if (reportData?.mode === 'self') return <SelfAssessmentReflectionView reportData={reportData} candidate={candidate} assessment={assessment} onBack={onBack} />;

  const extractedMatrix = extractBehavioralMatrix(result || reportData);
  const behavioralMatrix = extractedMatrix ?? propBehavioralMatrix ?? localBehavioralMatrix ?? null;
  const loadingBehavioral = propLoadingBehavioral ?? localLoadingBehavioral ?? false;
  const hasBehavioralData = behavioralMatrix !== null && behavioralMatrix !== undefined && typeof behavioralMatrix === 'object' && Object.keys(behavioralMatrix).length > 0;
  const getBehavioralValue = (key, fallback = '0') => { if (!hasBehavioralData) return fallback; const value = behavioralMatrix[key]; return (value === null || value === undefined) ? fallback : value; };

  useEffect(() => {
    if (extractedMatrix || propBehavioralMatrix || hasFetched) return;
    const resultId = result?.id || result?.result_id;
    if (resultId) fetchBehavioralMatrix(resultId);
  }, [result?.id, result?.result_id, extractedMatrix, propBehavioralMatrix, hasFetched]);

  const fetchBehavioralMatrix = async (id) => {
    try {
      setLocalLoadingBehavioral(true);
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) { setLocalLoadingBehavioral(false); return; }
      const response = await fetch(`/api/assessment/behavioral-matrix?resultId=${id}`, { headers: { 'Authorization': `Bearer ${token}` } });
      const data = await response.json();
      if (data.success) { const matrix = data.behavioralMatrix || data.matrixData || data.data || data.result; if (matrix) setLocalBehavioralMatrix(matrix); }
    } catch (error) { console.error('Error fetching behavioral matrix:', error); } finally { setLocalLoadingBehavioral(false); setHasFetched(true); }
  };

  if (!result) return <div style={styles.loadingContainer}><p>No report data available.</p></div>;

  const rawCategoryScores = reportData.categoryScores ?? reportData.category_scores ?? [];
  const categoryScoresArray = Array.isArray(rawCategoryScores) ? rawCategoryScores : rawCategoryScores && typeof rawCategoryScores === 'object' ? Object.entries(rawCategoryScores).map(([category, value]) => ({ category, ...(value && typeof value === 'object' ? value : { percentage: value }) })) : [];
  const getCategoryName = (item) => item ? String(item.category ?? item.name ?? item.categoryName ?? item.category_name ?? item.label ?? item.title ?? item.area ?? item.dimension ?? '').trim() : '';
  const getCategoryPercentage = (item) => { if (!item) return 0; if (item.percentage !== undefined && item.percentage !== null) return Math.round(Number(item.percentage)); const earned = safeNumber(item.score ?? item.earned, NaN); const maximum = safeNumber(item.maxScore ?? item.max_score ?? item.max ?? item.maxPossible ?? item.total, NaN); if (Number.isFinite(earned) && Number.isFinite(maximum) && maximum > 0) return Math.round((earned / maximum) * 100); return 0; };
  const normalizedCategoryScores = categoryScoresArray.map((item) => ({ ...item, category: getCategoryName(item), name: getCategoryName(item), percentage: getCategoryPercentage(item) })).filter((item) => item.category && item.category !== '');
  const sortedSections = [...normalizedCategoryScores].sort((a, b) => (a.percentage || 0) - (b.percentage || 0));
  const strengths = normalizedCategoryScores.filter(item => item.percentage >= 75).sort((a, b) => b.percentage - a.percentage);
  const weaknesses = normalizedCategoryScores.filter(item => item.percentage < 65).sort((a, b) => a.percentage - b.percentage);
  const recommendations = safeArray(result.recommendations || []);
  const scoreInfo = calculateResultScore(result);
  const overallScore = scoreInfo.percentage;
  const riskLevel = safeText(resolveRiskLevel(result, reportData, reportData?.proctoring || result?.proctoring_data), 'Not available');
  const isFlaggedResult = result?.is_valid === false || String(riskLevel || '').toLowerCase().includes('high');
  const candidateName = safeText(candidate?.full_name || result.candidateName || 'Candidate');
  const candidateEmail = safeText(candidate?.email || result.candidateEmail || '');
  const assessmentName = safeText(assessment?.title || result.assessmentName || 'Assessment');
  const completedAt = result.completed_at || result.completedAt || null;
  const reportType = detectReportType(result, assessment);
  const isCognitive = reportType === 'cognitive';
  const isPerformance = reportType === 'performance';
  const narrativeSeed = `${candidate?.id || candidate?.user_id || result?.user_id || 'candidate'}:${result?.id || result?.result_id || 'result'}`;
  const profileCommentary = generateProfileCommentary({ normalizedCategoryScores, competencySummary: result?.competencySummary || null, overallScore, candidateName });

  const getSectionNarratives = (sectionName, percentage) => { const band = getBandKey(percentage); const summary = pickNarrative(sectionName, band, narrativeSeed, 'summary'); const implication = pickNarrative(sectionName, band, narrativeSeed, 'implication'); const definition = getSectionDefinition(sectionName); return { band, summary, implication, definition }; };

  const generateExecutiveSummary = () => {
    const strengthNames = strengths.slice(0, 3).map(s => s.category || s.name || '');
    const weaknessNames = weaknesses.slice(0, 2).map(w => w.category || w.name || '');
    let summary = '';
    if (isCognitive) { const sorted = [...normalizedCategoryScores].sort((a, b) => b.percentage - a.percentage); const top = sorted[0]; const bottom = sorted[sorted.length - 1]; summary = `${candidateName} completed the ${assessmentName} with an overall score of ${Math.round(overallScore)}%. `; if (top) summary += `Highest section: ${top.category} at ${Math.round(top.percentage)}%. `; if (bottom && bottom !== top) summary += `Lowest section: ${bottom.category} at ${Math.round(bottom.percentage)}%. `; summary += `This assessment measures reasoning capacity across verbal, numerical, abstract, and logical domains. Results reflect relative performance at a point in time.`; return summary; }
    if (overallScore >= 75) summary = `${candidateName} completed the ${assessmentName} with a score of ${Math.round(overallScore)}%, indicating strong overall performance. `;
    else if (overallScore >= 65) summary = `${candidateName} completed the ${assessmentName} with a score of ${Math.round(overallScore)}%, indicating adequate overall performance with room for growth. `;
    else if (overallScore >= 55) summary = `${candidateName} completed the ${assessmentName} with a score of ${Math.round(overallScore)}%, indicating developing capability with clear opportunities for improvement. `;
    else summary = `${candidateName} completed the ${assessmentName} with a score of ${Math.round(overallScore)}%, indicating significant development opportunities. `;
    if (strengthNames.length > 0 && strengthNames[0]) summary += `Key strengths include ${strengthNames.filter(n => n && n !== 'Unknown').join(', ')}. `; else summary += `No dominant strength areas were identified above the current threshold. `;
    if (weaknessNames.length > 0 && weaknessNames[0]) summary += `Development opportunities include ${weaknessNames.filter(n => n && n !== 'Unknown').join(' and ')}. `; else summary += `No major development areas were identified below the current threshold. `;
    if (strengths[0]) { const { implication } = getSectionNarratives(strengths[0].category, strengths[0].percentage); if (implication) summary += `In ${strengths[0].category}, ${implication} `; }
    if (weaknesses[0] && (!strengths[0] || weaknesses[0].category !== strengths[0].category)) { const { implication } = getSectionNarratives(weaknesses[0].category, weaknesses[0].percentage); if (implication) summary += `For ${weaknesses[0].category}, ${implication} `; }
    if (overallScore >= 75) summary += `This profile suggests strong potential for professional growth and increased responsibility.`; else if (overallScore >= 65) summary += `With targeted development and practical application, the candidate can strengthen their overall capability.`; else if (overallScore >= 55) summary += `Structured development and focused practice will help build a stronger foundation for professional growth.`; else summary += `Immediate intervention and comprehensive development are recommended in the identified areas.`;
    return summary;
  };

  const bandDefs = getBandDefinitions();
  const competencyList = result?.competencySummary?.competencies || [];
  const lowDiscriminationCompetencies = competencyList.filter(c => (c?.cohort?.discrimination || '').toLowerCase() === 'low');
  const hasLowDiscriminationNotice = lowDiscriminationCompetencies.length >= 2;
  const weakestForNextSteps = [...sortedSections].slice(0, 2);
  const synthesizedNextSteps = weakestForNextSteps.map(sec => { const { implication } = getSectionNarratives(sec.category, sec.percentage); return { section: sec.category, percentage: sec.percentage, implication }; });
  const toggleSectionExpand = (index) => setExpandedSections(prev => ({ ...prev, [index]: !prev[index] }));

  const renderBehavioralSection = () => {
    if (loadingBehavioral) return <div style={styles.loadingBehavioral}><p>Loading behavioral data...</p></div>;
    if (!hasBehavioralData) return <div style={styles.noBehavioralData}><p>No behavioral data is available for this assessment.</p></div>;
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

    let tabCommentary = 'No tab switching detected.';
    if (tabSwitches > 0) tabCommentary = tabSwitchesPerHour < 2 ? `Minimal tab switching (${tabSwitches} over ${durationHours.toFixed(1)}h = ${tabSwitchesPerHour.toFixed(1)}/h).` : tabSwitchesPerHour < 10 ? `Moderate tab switching (${tabSwitches} over ${durationHours.toFixed(1)}h = ${tabSwitchesPerHour.toFixed(1)}/h).` : `High tab switching (${tabSwitches} over ${durationHours.toFixed(1)}h = ${tabSwitchesPerHour.toFixed(1)}/h).`;

    let rightClickCommentary = 'No right-click attempts detected.';
    if (rightClickAttempts > 0) rightClickCommentary = rightClicksPerHour < 5 ? `Some right-click attempts (${rightClickAttempts}).` : `Frequent right-click attempts (${rightClickAttempts}).`;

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
            <span style={{ ...styles.riskBadge, background: isHighRisk ? '#fee2e2' : isMediumRisk ? '#fef3c7' : '#dcfce7', color: isHighRisk ? '#991b1b' : isMediumRisk ? '#92400e' : '#166534' }}>{String(riskLevelValue)}</span>
          </div>
        </div>
        <div style={styles.behavioralCommentary}>
          <h4 style={styles.commentaryTitle}>Assessment Integrity Analysis</h4>
          <div style={styles.commentaryMetrics}>
            <div style={styles.commentaryItem}><span style={styles.commentaryLabel}>Tab Switches:</span><span style={styles.commentaryText}>{tabCommentary}</span></div>
            <div style={styles.commentaryItem}><span style={styles.commentaryLabel}>Violations:</span><span style={styles.commentaryText}>{violations === 0 ? 'No rule violations.' : `${violations} violation(s).`}</span></div>
            <div style={styles.commentaryItem}><span style={styles.commentaryLabel}>Answer Changes:</span><span style={styles.commentaryText}>{answerChanges === 0 ? 'No answer changes.' : `${answerChanges} change(s).`}</span></div>
            <div style={styles.commentaryItem}><span style={styles.commentaryLabel}>Copy/Paste:</span><span style={styles.commentaryText}>{copyPasteAttempts === 0 ? 'None.' : `${copyPasteAttempts} attempt(s).`}</span></div>
            <div style={styles.commentaryItem}><span style={styles.commentaryLabel}>Right-Click:</span><span style={styles.commentaryText}>{rightClickCommentary}</span></div>
          </div>
        </div>
      </>
    );
  };

  const renderHeader = () => (
    <div style={styles.header}>
      <h1 style={styles.title}>Assessment Report</h1>
      <div style={styles.headerGrid}>
        <div><span style={styles.label}>Candidate:</span> <span style={styles.value}>{candidateName}</span></div>
        {candidateEmail && <div><span style={styles.label}>Email:</span> <span style={styles.value}>{candidateEmail}</span></div>}
        <div><span style={styles.label}>Assessment:</span> <span style={styles.value}>{assessmentName}</span></div>
        <div><span style={styles.label}>Completed:</span> <span style={styles.value}>{formatDate(completedAt)}</span></div>
        <div><span style={styles.label}>Risk Level:</span> <span style={styles.value}>{riskLevel}</span></div>
      </div>
    </div>
  );

  const renderOverviewPanel = () => (
    <div>
      {strengths.length > 0 && <div style={styles.splitCard}><p style={styles.splitCardTitle}>Strengths</p><ul style={styles.splitList}>{strengths.map((s, i) => <li key={i} style={styles.splitItem}><span>{s.category}</span><span style={{ color: getLevelColor(s.percentage) }}>{Math.round(s.percentage)}%</span></li>)}</ul></div>}
      {weaknesses.length > 0 && <div style={styles.splitCard}><p style={styles.splitCardTitle}>Development Areas</p><ul style={styles.splitList}>{weaknesses.map((w, i) => <li key={i} style={styles.splitItem}><span>{w.category}</span><span style={{ color: getLevelColor(w.percentage) }}>{Math.round(w.percentage)}%</span></li>)}</ul></div>}
      {profileCommentary && <div style={styles.profileCommentaryCard}><p style={styles.profileCommentaryTitle}>Profile commentary</p><p style={styles.profileCommentaryText}>{profileCommentary}</p></div>}
      {synthesizedNextSteps.length > 0 && <div style={styles.nextStepsCard}><p style={styles.nextStepsTitle}>Suggested Next Steps</p><ul style={styles.nextStepsList}>{synthesizedNextSteps.map((step, i) => <li key={i}><strong>{step.section}:</strong> {step.implication}</li>)}</ul></div>}
    </div>
  );

  const renderCompetenciesPanel = () => (
    <div>
      {result?.competencySummary ? <CompetencyReport data={result.competencySummary} mode="single" compact title="Competency Profile" subtitle="Each competency is scored against the full cohort." /> : <div style={styles.emptyState}><p>No competency cohort data available.</p></div>}
    </div>
  );

  const renderSectionsPanel = () => (
    <div>
      {sortedSections.length > 0 ? (
        <>
          <div style={styles.sectionCardGrid}>
            {sortedSections.map((section, index) => {
              const { summary, implication, definition } = getSectionNarratives(section.category, section.percentage);
              const isExpanded = !!expandedSections[index];
              return (
                <div key={index} style={styles.sectionCard}>
                  <div style={styles.sectionCardHeader}>
                    <div style={styles.sectionCardTopRow}>
                      <h3 style={styles.sectionCardName}>{section.category}</h3>
                      <div style={{ color: getLevelColor(section.percentage) }}>{Math.round(section.percentage)}%</div>
                    </div>
                  </div>
                  <div style={styles.sectionCardBody}>
                    <span style={styles.sectionCardLabel}>Supervisor implication</span>
                    <p style={styles.sectionCardImplication}>{implication}</p>
                    <button onClick={() => toggleSectionExpand(index)} style={styles.sectionExpandToggle}>{isExpanded ? 'Hide details' : 'What this measures & what the score suggests'}</button>
                    {isExpanded && <div style={styles.sectionExpandBody}><p><strong>What this measures:</strong> {definition}</p><p><strong>What the score suggests:</strong> {summary}</p></div>}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : <div style={styles.emptyState}><p>No section data.</p></div>}
    </div>
  );

  const renderBehaviourPanel = () => (
    <div style={styles.behavioralSection}>
      <h3 style={{ fontSize: '18px', fontWeight: '600', color: '#0a1929', margin: '0 0 16px 0', paddingBottom: '12px', borderBottom: '2px solid #e2e8f0' }}>Behavioral Matrix</h3>
      <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '16px' }}>These are <strong>signals to look at, not findings</strong>. Do not decide on them alone; ask the candidate.</p>
      {renderBehavioralSection()}
    </div>
  );

  const renderHowToReadContent = () => (
    <div>
      <p style={{ ...styles.sectionSubtitle, margin: '0 0 12px' }}>Scores are <strong>criterion-referenced</strong>. They are not normed against a reference population.</p>

      <div style={styles.bandPanel}>
        <p style={styles.bandPanelTitle}>How this is worked out</p>
        <div style={{ fontSize: '13px', color: '#334155', lineHeight: 1.6 }}>
          <p style={{ margin: '0 0 8px' }}><strong>Percentiles:</strong> Where a competency is measured reliably (stddev ≥ 5), the percentile shows the candidate's position among peers. If reliability is low, percentile is suppressed and only the word band is shown.</p>
          <p style={{ margin: '0 0 8px' }}><strong>68% Range:</strong> The range shown next to a score is a confidence interval (mean ± 1 standard error). There is a 2-in-3 chance the true position lies inside it.</p>
          <p style={{ margin: '0 0 8px' }}><strong>Match Calculation:</strong> Recommendations blend scores with integrity signals. Signals are prompts to review, not findings of misconduct.</p>
        </div>
      </div>

      <div style={{ ...styles.warningDisclaimer, marginTop: '16px' }}>
        <strong>Fairness rule:</strong> Use the same test, the same role, and the same reading rules for every candidate for a role. Do not treat this single report as a hiring decision or diagnosis. It supports a conversation.
      </div>

      <div style={styles.bandPanel}>
        <p style={styles.bandPanelTitle}>Performance Bands</p>
        <div style={styles.bandGrid}>
          {bandDefs.map((band) => (
            <div key={band.key} style={styles.bandRow}>
              <span style={{ ...styles.bandChip, background: band.bg, color: band.color, border: `1px solid ${band.color}` }}>{band.label}</span>
              <div style={styles.bandText}><div style={styles.bandRange}>{band.range}</div>{band.description}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div style={styles.container}>
      <div className="screen-only">
        {isFlaggedResult && <div style={styles.validityBanner}><strong>Integrity review required.</strong> Risk level: {String(riskLevel)}. Treat with caution and consider a retest.</div>}
        {renderHeader()}
        <div style={styles.statsGrid}><div style={styles.statCard}><div style={styles.statValue}>{Math.round(overallScore)}%</div><div style={styles.statLabel}>Overall Score</div></div></div>
        <div style={styles.section}><h2 style={styles.sectionTitle}>Executive Summary</h2><div style={styles.summaryBox}><p style={styles.summaryText}>{generateExecutiveSummary()}</p></div>{hasLowDiscriminationNotice && <div style={styles.warningDisclaimer}>Low-discrimination notice: {lowDiscriminationCompetencies.length} competencies show low discrimination.</div>}</div>
        <div style={styles.section}>
          <div style={styles.tabBar}>
            {['overview', 'competencies', 'sections', 'behaviour'].map(tab => <button key={tab} onClick={() => setActiveTab(tab)} style={styles.tabButton(activeTab === tab)}>{tab.charAt(0).toUpperCase() + tab.slice(1)}</button>)}
          </div>
          {activeTab === 'overview' && renderOverviewPanel()}
          {activeTab === 'competencies' && renderCompetenciesPanel()}
          {activeTab === 'sections' && renderSectionsPanel()}
          {activeTab === 'behaviour' && renderBehaviourPanel()}
        </div>
        <div style={styles.collapsible}>
          <button onClick={() => setShowHowToRead(v => !v)} style={styles.collapsibleHeader}><span>How to Read This Report</span><span>{showHowToRead ? '▲' : '▼'}</span></button>
          {showHowToRead && <div style={styles.collapsibleBody}>{renderHowToReadContent()}</div>}
        </div>
      </div>
      <div className="print-only" aria-hidden="true">
        {isFlaggedResult && <div style={styles.validityBanner}><strong>Integrity review required.</strong> Risk level: {String(riskLevel)}.</div>}
        {renderHeader()}
        <div style={styles.section}>{renderOverviewPanel()}</div>
        <div style={styles.section}>{renderCompetenciesPanel()}</div>
        <div style={styles.section}>{renderSectionsPanel()}</div>
        <div style={styles.section}>{renderBehaviourPanel()}</div>
        <div style={styles.collapsible}><div style={styles.collapsibleBody}>{renderHowToReadContent()}</div></div>
      </div>
    </div>
  );
}
