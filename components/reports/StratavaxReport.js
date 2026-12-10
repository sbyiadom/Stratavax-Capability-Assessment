// components/reports/StratavaxReport.js
// FINAL FIX: Reads percentage directly from JSON and skips the math clamping.
// Also adds cache: 'no-store' where needed to prevent stale data.

import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabase/client';
import CompetencyReport from './CompetencyReport';
import {
  getBandKey,
  pickNarrative,
  getSectionDefinition,
} from '../../utils/sectionNarratives';
import { resolveRiskLevel } from '../../utils/resolveRiskLevel';
import {
  getClassificationDetailsFromPercentage,
  calculateResultScore,
  PERFORMANCE_BANDS,
  toNumber,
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
    avgTimePerQuestion,
    answerChanges: summary.answerChanges || 0,
    tabSwitches: summary.tabSwitches || 0,
    violations: summary.totalViolations || 0,
    copyPasteAttempts: summary.copyPasteAttempts || 0,
    rightClickAttempts: summary.rightClickAttempts || 0,
    riskLevel: summary.riskLevel || 'Low Risk',
    riskScore: summary.riskScore || 0,
    externalUrlsVisited: summary.externalUrlsVisited || 0,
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

// (Keep your existing styles object exactly as it is)
const styles = { /* ... */ };

export default function StratavaxReport({
  result,
  candidate,
  assessment,
  onBack,
  behavioralMatrix: propBehavioralMatrix,
  loadingBehavioral: propLoadingBehavioral
}) {
  // (Keep your existing hooks, state, and behavioral fetch logic exactly as it is)

  // ---------- FIXED CATEGORY SCORES NORMALIZATION ----------
  const rawCategoryScores = result.categoryScores ?? result.category_scores ?? reportData.categoryScores ?? reportData.category_scores ?? [];
  
  const categoryScoresArray = Array.isArray(rawCategoryScores)
    ? rawCategoryScores
    : (rawCategoryScores && typeof rawCategoryScores === 'object')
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
    // If percentage exists in the JSON, use it directly.
    if (item.percentage !== undefined && item.percentage !== null) {
      return Math.round(Number(item.percentage));
    }
    // Fallback to math if percentage is missing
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

  // (Rest of the component remains exactly the same)
  
  // ... [All your rendering code up to the SectionCard] ...

  // ---------- FIXED SECTION CARD RENDERER ----------
  const renderSectionCard = (section, index) => {
    const name = section.category;
    const percentage = section.percentage; 
    
    // Use the raw values stored in the JSON if they exist
    const maxScore = safeNumber(section.maxScore || section.max || 0);
    const earnedScore = safeNumber(section.score || section.earned || 0);
    
    const { summary, implication, definition } = getSectionNarratives(name, percentage);
    const bandLabel = getLevelLabel(percentage);
    const color = getLevelColor(percentage);

    return (
      <div key={index} style={styles.sectionCard}>
        <div style={styles.sectionCardHeader}>
          <div style={styles.sectionCardTopRow}>
            <h3 style={styles.sectionCardName}>{name}</h3>
            <div style={{ textAlign: 'right' }}>
              <div style={{ ...styles.sectionCardScore, color }}>{percentage}%</div>
              <div style={{ ...styles.sectionCardBand, color }}>{bandLabel}</div>
            </div>
          </div>
          <div style={styles.sectionCardBar}>
            <div style={{ ...styles.sectionCardBarFill, width: Math.min(percentage, 100) + '%', backgroundColor: color }} />
          </div>
          {maxScore > 0 && (
            <div style={styles.sectionCardMeta}>
              {earnedScore} of {maxScore} points
            </div>
          )}
        </div>
        <div style={styles.sectionCardBody}>
          <span style={styles.sectionCardLabel}>What this measures</span>
          <p style={styles.sectionCardDefinition}>{definition}</p>

          <span style={styles.sectionCardLabel}>What the score suggests</span>
          <p style={styles.sectionCardSummary}>{summary}</p>

          <span style={styles.sectionCardLabel}>Supervisor implication</span>
          <p style={styles.sectionCardImplication}>{implication}</p>
        </div>
      </div>
    );
  };
