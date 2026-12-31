// components/reports/CompetencyReport.js
// Phase 6 — Competency Reports
// 2026-12-31: Implements reliability gating and 68% confidence intervals.

import React from 'react';

const CLASSIFICATION_COLORS = {
  'Exceptional':          { bg: '#ecfdf5', fg: '#0f766e', bar: '#0f766e' },
  'Strong Performer':     { bg: '#eff6ff', fg: '#2563eb', bar: '#2563eb' },
  'Capable Contributor':  { bg: '#eef2ff', fg: '#4f46e5', bar: '#4f46e5' },
  'Developing':           { bg: '#fff7ed', fg: '#d97706', bar: '#d97706' },
  'At Risk':              { bg: '#fff7ed', fg: '#ea580c', bar: '#ea580c' },
  'High Risk':            { bg: '#fef3f2', fg: '#b42318', bar: '#b42318' },
};

const DISCRIMINATION_UI = {
  low:      { label: 'Low discrimination',      bg: '#fef3c7', fg: '#92400e', tip: 'Not separating candidates reliably — rankings suppressed.' },
  moderate: { label: 'Moderate discrimination', bg: '#e0f2fe', fg: '#075985', tip: 'Some spread across candidates.' },
  good:     { label: 'Good discrimination',     bg: '#dcfce7', fg: '#166534', tip: 'Clearly separates candidates.' },
};

function safeNumber(value, fallback = 0) { const n = Number(value); return Number.isFinite(n) ? n : fallback; }
function fmtPct(value) { if (value === null || value === undefined) return '—'; const n = Number(value); if (!Number.isFinite(n)) return '—'; const rounded = Math.round(n * 10) / 10; return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`; }
function ordinal(n) { const v = Number(n); if (!Number.isFinite(v)) return ''; const s = ['th', 'st', 'nd', 'rd']; const mod = v % 100; return v + (s[(mod - 20) % 10] || s[mod] || s[0]); }
function classificationStyle(classification) { return CLASSIFICATION_COLORS[classification] || { bg: '#f1f5f9', fg: '#475569', bar: '#94a3b8' }; }

const styles = {
  wrapper: { background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px 24px', marginTop: '24px', fontFamily: 'system-ui, -apple-system, sans-serif' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', marginBottom: '16px', paddingBottom: '12px', borderBottom: '2px solid #e2e8f0', flexWrap: 'wrap' },
  title: { fontSize: '18px', fontWeight: 700, color: '#0b2a4e', margin: 0 },
  subtitle: { fontSize: '13px', color: '#64748b', marginTop: '4px' },
  headerMeta: { fontSize: '12px', color: '#64748b', textAlign: 'right', lineHeight: 1.5 },
  singleRow: { padding: '14px 0', borderBottom: '1px solid #f1f5f9' },
  singleRowLast: { padding: '14px 0 0 0' },
  singleRowHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '8px', flexWrap: 'wrap' },
  singleName: { fontSize: '14px', fontWeight: 600, color: '#0f172a' },
  singleCategory: { fontSize: '11px', color: '#94a3b8', marginLeft: '8px', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em' },
  singleRight: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' },
  singleScore: { fontSize: '16px', fontWeight: 700, color: '#0f172a', minWidth: '56px', textAlign: 'right' },
  classificationBadge: { display: 'inline-block', padding: '3px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: 600, letterSpacing: '0.02em' },
  bandTrack: { position: 'relative', height: '14px', background: '#f1f5f9', borderRadius: '6px', overflow: 'hidden', marginTop: '4px' },
  bandFill: { position: 'absolute', top: 0, bottom: 0, borderRadius: '6px', background: '#e0f2fe', border: '1px solid #bae6fd' },
  bandFillLow: { background: 'repeating-linear-gradient(45deg, #fef3c7, #fef3c7 6px, #fde68a 6px, #fde68a 12px)', border: '1px solid #fcd34d' },
  bandMarkerDot: { position: 'absolute', top: '50%', width: '10px', height: '10px', borderRadius: '50%', background: '#0b2a4e', transform: 'translate(-50%, -50%)', border: '2px solid #ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', zIndex: 3 },
  bandLabels: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#94a3b8', marginTop: '2px' },
  bandMeta: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: '#64748b', marginTop: '6px', flexWrap: 'wrap', gap: '8px' },
  discriminationTag: { display: 'inline-block', padding: '2px 8px', borderRadius: '10px', fontSize: '10px', fontWeight: 600, letterSpacing: '0.02em' },
  cohortMetaText: { fontSize: '11px', color: '#94a3b8' },
  percentileTag: { display: 'inline-block', padding: '2px 8px', borderRadius: '10px', fontSize: '10px', fontWeight: 700, background: '#eef2ff', color: '#4f46e5', marginLeft: '8px' },
  ciTag: { fontSize: '11px', color: '#64748b', background: '#f8fafc', padding: '2px 6px', borderRadius: '4px', border: '1px solid #e2e8f0', marginLeft: '6px' },
  wordOnlyBadge: { display: 'inline-block', padding: '2px 8px', borderRadius: '10px', fontSize: '10px', fontWeight: 600, background: '#fef3c7', color: '#92400e', marginLeft: '8px' },
};

function SingleCompetencyRow({ competency, isLast, compact = false }) {
  const name = competency?.name || 'Unknown competency';
  const category = competency?.category || null;
  const pct = safeNumber(competency?.percentage, 0);
  const classification = competency?.classification || null;
  const rawScore = safeNumber(competency?.rawScore, 0);
  const maxPossible = safeNumber(competency?.maxPossible, 0);
  const questionCount = safeNumber(competency?.questionCount, 0);
  const cohort = competency?.cohort || {};
  const cohortN = safeNumber(cohort?.n, 0);
  const cohortMin = cohort?.min;
  const cohortMax = cohort?.max;
  const discrimination = cohort?.discrimination || null;
  const percentile = cohort?.percentile;
  const reliable = cohort?.reliable !== false;
  const ci68Low = cohort?.ci68Low;
  const ci68High = cohort?.ci68High;

  const clsStyle = classificationStyle(classification);
  const discStyle = DISCRIMINATION_UI[discrimination];
  const hasBand = reliable && cohortN >= 2 && Number.isFinite(Number(cohortMin)) && Number.isFinite(Number(cohortMax)) && Number(cohortMax) > Number(cohortMin);
  const bandLeft = hasBand ? Math.max(0, Math.min(100, Number(cohortMin))) : 0;
  const bandRight = hasBand ? Math.max(0, Math.min(100, Number(cohortMax))) : 0;
  const bandWidth = hasBand ? Math.max(0.5, bandRight - bandLeft) : 0;
  const markerLeft = Math.max(1, Math.min(99, pct));

  return (
    <div style={isLast ? styles.singleRowLast : styles.singleRow}>
      <div style={styles.singleRowHeader}>
        <div>
          <span style={styles.singleName}>{name}</span>
          {category && <span style={styles.singleCategory}>{category}</span>}
        </div>
        <div style={styles.singleRight}>
          <span style={styles.singleScore}>{fmtPct(pct)}</span>
          {reliable && Number.isFinite(Number(percentile)) && (
            <span style={styles.percentileTag}>{ordinal(percentile)} percentile</span>
          )}
          {!reliable && (
            <span style={styles.wordOnlyBadge}>Word only (unreliable)</span>
          )}
          {classification && (
            <span style={{ ...styles.classificationBadge, background: clsStyle.bg, color: clsStyle.fg }}>{classification}</span>
          )}
        </div>
      </div>

      {hasBand ? (
        <>
          <div style={styles.bandTrack}>
            <div style={{ ...styles.bandFill, ...(discrimination === 'low' ? styles.bandFillLow : null), left: `${bandLeft}%`, width: `${bandWidth}%` }} />
            <div style={{ ...styles.bandMarkerDot, left: `${markerLeft}%` }} />
          </div>
          <div style={styles.bandLabels}><span>0%</span><span>100%</span></div>
        </>
      ) : (
        <div style={styles.cohortMetaText}>
          {reliable ? `Cohort comparison unavailable (n=${cohortN}).` : `Measured less precisely: not reliable enough to rank (n=${cohortN}).`}
        </div>
      )}

      <div style={styles.bandMeta}>
        <div>
          <span style={styles.cohortMetaText}>
            {rawScore} / {maxPossible} pts
            {questionCount > 0 ? ` · ${questionCount} questions` : ''}
            {hasBand && !compact ? ` · cohort ${Math.round(bandLeft)}%–${Math.round(bandRight)}% (n=${cohortN})` : ''}
            {Number.isFinite(Number(ci68Low)) && Number.isFinite(Number(ci68High)) && (
              <span style={styles.ciTag} title="There is about a two in three chance the true position lies inside this range.">
                68% range {Math.round(ci68Low)}–{Math.round(ci68High)}
              </span>
            )}
          </span>
        </div>
        {!compact && discStyle && (
          <span style={{ ...styles.discriminationTag, background: discStyle.bg, color: discStyle.fg }} title={discStyle.tip}>
            {discStyle.label}
          </span>
        )}
      </div>
    </div>
  );
}

export default function CompetencyReport({ mode = 'single', data, title, subtitle, compact = false }) {
  if (!data) return <div style={styles.wrapper}><div style={styles.header}><h3 style={styles.title}>{title || 'Competency Report'}</h3></div></div>;

  const competencies = Array.isArray(data.competencies) ? data.competencies : [];
  const hasCompetencies = data.hasCompetencies !== false && competencies.length > 0;

  if (!hasCompetencies) return <div style={styles.wrapper}><div style={styles.header}><h3 style={styles.title}>{title}</h3></div><p style={styles.cohortMetaText}>{data.message || 'No competency scores.'}</p></div>;

  const headerMetaSingle = mode === 'single' ? `n = ${competencies[0]?.cohort?.n ?? '—'}` : `n = ${data.candidateCount ?? '—'}`;

  return (
    <div style={styles.wrapper}>
      <div style={styles.header}>
        <div><h3 style={styles.title}>{title || 'Competency Profile'}</h3>{subtitle && <p style={styles.subtitle}>{subtitle}</p>}</div>
        <div style={styles.headerMeta}><div>{mode === 'single' ? 'Competency profile' : 'Rollup'}</div><div>{headerMetaSingle} · cohort</div></div>
      </div>
      {mode === 'single' && competencies.map((c, idx) => (
        <SingleCompetencyRow key={c.competencyId ?? idx} competency={c} isLast={idx === competencies.length - 1} compact={compact} />
      ))}
    </div>
  );
}
