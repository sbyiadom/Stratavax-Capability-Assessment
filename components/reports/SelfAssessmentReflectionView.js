// components/reports/SelfAssessmentReflectionView.js
import React from 'react';

const COMPETENCY_LABELS = {
  ownership:     'Ownership & Reliability',
  adaptability:  'Learning & Adaptability',
  collaboration: 'Collaboration & Communication',
  resilience:    'Resilience & Problem-Solving',
  // legacy codes for backwards compatibility
  cultural_fit:      'Cultural & Attitudinal Fit',
  mechanical:        'Mechanical Aptitude',
  electrical:        'Electrical Aptitude',
  quality_assurance: 'Quality Assurance',
  logistics:         'Logistics & Supply Chain',
  safety:            'Workplace Safety',
  problem_solving:   'Problem Solving',
  communication:     'Communication',
  leadership:        'Leadership & Ownership',
  national_service:  'National Service Readiness',
};

function labelFor(code) {
  if (!code) return 'General';
  return COMPETENCY_LABELS[code] || String(code).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const PATTERN_META = {
  aligned_strength: { label: 'Aligned Strength', color: '#16a34a', bg: 'rgba(34,197,94,0.12)', desc: 'Self-view and behavioural pattern agree — a confirmed strength.' },
  blind_spot:       { label: 'Blind Spot',       color: '#dc2626', bg: 'rgba(220,38,38,0.12)', desc: 'High self-rating, lower evidence — validate with real work samples.' },
  hidden_strength:  { label: 'Hidden Strength',  color: '#2563eb', bg: 'rgba(59,130,246,0.12)', desc: 'Strong evidence, low self-rating — the candidate may be underestimating themselves.' },
  development_area: { label: 'Development Area', color: '#d97706', bg: 'rgba(245,158,11,0.12)', desc: 'Low self-rating and low evidence — build foundations first.' },
};

function formatDate(iso) {
  if (!iso) return 'N/A';
  try { return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }); }
  catch { return iso; }
}

const styles = {
  container: { maxWidth: 1200, margin: '0 auto', padding: 20, fontFamily: 'system-ui, -apple-system, sans-serif' },
  backButton: { padding: '8px 16px', background: 'transparent', border: '1px solid #e2e8f0', borderRadius: 8, cursor: 'pointer', fontSize: 14, color: '#475569', marginBottom: 20 },
  header: { background: 'linear-gradient(135deg, #0b2a4e 0%, #1b4a7a 100%)', borderRadius: 12, padding: '24px 30px', color: 'white', marginBottom: 24 },
  title: { fontSize: 24, fontWeight: 700, margin: '0 0 8px 0' },
  subtitle: { fontSize: 14, color: 'rgba(255,255,255,0.75)', margin: 0 },
  metaRow: { display: 'flex', gap: 24, flexWrap: 'wrap', fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 12, borderTop: '1px solid rgba(255,255,255,0.15)', paddingTop: 12 },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 18, fontWeight: 700, color: '#0b2a4e', margin: '0 0 12px 0' },
  card: { background: 'white', borderRadius: 14, padding: '20px 24px', border: '1px solid #eef2f7', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', marginBottom: 16 },
  cardTitle: { fontSize: 16, fontWeight: 700, color: '#0b2a4e', margin: '0 0 4px 0' },
  cardSub: { fontSize: 13, color: '#64748b', margin: '0 0 14px 0', lineHeight: 1.5 },
  summaryText: { fontSize: 14, color: '#1e293b', lineHeight: 1.7, margin: 0 },
  compRow: { padding: '14px 0', borderBottom: '1px solid #f1f5f9' },
  compHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 },
  compName: { fontSize: 14, fontWeight: 700, color: '#0a1929' },
  patternBadge: { fontSize: 10.5, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '3px 9px', borderRadius: 50 },
  barRow: { display: 'flex', alignItems: 'center', gap: 12, marginTop: 6 },
  barLabel: { width: 180, fontSize: 12, color: '#64748b', fontWeight: 600, flexShrink: 0 },
  barTrack: { flex: 1, height: 10, background: '#e2e8f0', borderRadius: 6, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 6, transition: 'width 400ms ease' },
  barValue: { width: 56, textAlign: 'right', fontSize: 12, fontWeight: 700, color: '#0a1929' },
  patternGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginTop: 14 },
  patternCard: { padding: 14, borderRadius: 12, border: '1px solid #e2e8f0' },
  patternCardHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  patternCardName: { fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' },
  patternCardCount: { fontSize: 18, fontWeight: 800 },
  patternCardDesc: { fontSize: 12.5, color: '#475569', margin: 0, lineHeight: 1.5 },
  priorityList: { margin: '14px 0 0', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 12 },
  priorityItem: { fontSize: 14, color: '#0a1929', lineHeight: 1.6 },
  priorityNote: { fontSize: 13, color: '#475569', marginTop: 4 },
  coachingCard: { background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0', padding: '16px 20px', marginBottom: 12 },
  coachingHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 10 },
  coachingName: { fontSize: 15, fontWeight: 700, color: '#0a1929' },
  coachingScore: { fontSize: 12, color: '#64748b', marginTop: 3 },
  coachingApproach: { padding: '10px 14px', background: 'white', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 13.5, color: '#334155', lineHeight: 1.55, marginBottom: 12 },
  coachingLabel: { fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8', marginBottom: 4 },
  coachingList: { margin: '4px 0 0', paddingLeft: 18, fontSize: 13.5, color: '#334155', lineHeight: 1.65 },
  cadence: { fontSize: 12.5, color: '#475569', marginTop: 10 },
  disclaimer: { background: '#eff6ff', padding: '14px 20px', borderRadius: 10, border: '1px solid #bfdbfe', fontSize: 13, color: '#1e40af', lineHeight: 1.6, marginTop: 12 },
  actions: { textAlign: 'center', marginTop: 30, paddingTop: 20, borderTop: '1px solid #eef2f7' },
  printButton: { padding: '12px 32px', background: '#0b2a4e', color: 'white', border: 'none', borderRadius: 8, fontSize: 15, fontWeight: 600, cursor: 'pointer' },
};

export default function SelfAssessmentReflectionView({ reportData, candidate, assessment, onBack }) {
  const results = Array.isArray(reportData?.competencyResults) ? reportData.competencyResults : [];
  const approach = Array.isArray(reportData?.supervisorApproach) ? reportData.supervisorApproach : [];
  const overallAlignmentPct = reportData?.overallAlignment != null ? Math.round(reportData.overallAlignment * 100) : null;

  const grouped = {
    blind_spot:       results.filter((r) => r.pattern === 'blind_spot'),
    development_area: results.filter((r) => r.pattern === 'development_area'),
    hidden_strength:  results.filter((r) => r.pattern === 'hidden_strength'),
    aligned_strength: results.filter((r) => r.pattern === 'aligned_strength'),
  };

  const candidateName = candidate?.full_name || reportData?.candidateName || 'Candidate';
  const assessmentName = assessment?.title || 'Self-Assessment Reflection';
  const completedAt = reportData?.completed_at || null;

  const priorities = [
    ...grouped.blind_spot,
    ...grouped.development_area,
    ...grouped.hidden_strength,
    ...grouped.aligned_strength,
  ].slice(0, 3);

  return (
    <div style={styles.container}>
      <style>{`@media print { .no-print { display: none !important; } body { background: white; } }`}</style>

      {onBack && <button onClick={onBack} style={styles.backButton} className="no-print">← Back</button>}

      <div style={styles.header}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: 'rgba(255,255,255,0.7)', marginBottom: 6 }}>
          SELF-ASSESSMENT REFLECTION
        </div>
        <h1 style={styles.title}>{assessmentName}</h1>
        <p style={styles.subtitle}>A reflection on how the candidate sees themselves compared with behavioural evidence.</p>
        <div style={styles.metaRow}>
          <span>Candidate: <strong>{candidateName}</strong></span>
          <span>Completed: <strong>{formatDate(completedAt)}</strong></span>
          {overallAlignmentPct != null && (<span>Alignment: <strong>{overallAlignmentPct}%</strong></span>)}
        </div>
      </div>

      {reportData?.summary && (
        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Summary</h2>
          <div style={styles.card}><p style={styles.summaryText}>{reportData.summary}</p></div>
        </div>
      )}

      <div style={styles.section}>
        <h2 style={styles.sectionTitle}>Self-perception vs. Behavioural evidence</h2>
        <div style={styles.card}>
          <p style={styles.cardSub}>Each competency has a self-rating (1–5) and a behavioural evidence score (0–100%). The gap between them is the insight.</p>
          {results.map((r) => {
            const selfPct = r.self_rating_avg != null ? Math.round((r.self_rating_avg / 5) * 100) : null;
            const evidencePct = r.evidence_score != null ? Math.round(r.evidence_score * 100) : null;
            const meta = PATTERN_META[r.pattern] || PATTERN_META.aligned_strength;
            return (
              <div key={r.competency} style={styles.compRow}>
                <div style={styles.compHeader}>
                  <span style={styles.compName}>{labelFor(r.competency)}</span>
                  <span style={{ ...styles.patternBadge, background: meta.bg, color: meta.color }}>{meta.label}</span>
                </div>
                <div style={styles.barRow}>
                  <div style={styles.barLabel}>How they see themselves</div>
                  <div style={styles.barTrack}><div style={{ ...styles.barFill, width: `${selfPct ?? 0}%`, background: '#6366f1' }} /></div>
                  <div style={styles.barValue}>{r.self_rating_avg != null ? `${r.self_rating_avg.toFixed(1)}/5` : '—'}</div>
                </div>
                <div style={styles.barRow}>
                  <div style={styles.barLabel}>Behavioural evidence</div>
                  <div style={styles.barTrack}><div style={{ ...styles.barFill, width: `${evidencePct ?? 0}%`, background: '#0a1929' }} /></div>
                  <div style={styles.barValue}>{evidencePct != null ? `${evidencePct}%` : '—'}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div style={styles.section}>
        <h2 style={styles.sectionTitle}>Patterns</h2>
        <div style={styles.card}>
          <div style={styles.patternGrid}>
            {Object.entries(PATTERN_META).map(([key, meta]) => {
              const count = grouped[key].length;
              return (
                <div key={key} style={{ ...styles.patternCard, background: count > 0 ? meta.bg : '#f8fafc' }}>
                  <div style={styles.patternCardHead}>
                    <span style={{ ...styles.patternCardName, color: meta.color }}>{meta.label}</span>
                    <span style={{ ...styles.patternCardCount, color: meta.color }}>{count}</span>
                  </div>
                  <p style={styles.patternCardDesc}>{meta.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {priorities.length > 0 && (
        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Top focus areas</h2>
          <div style={styles.card}>
            <ol style={styles.priorityList}>
              {priorities.map((r) => {
                const meta = PATTERN_META[r.pattern] || PATTERN_META.aligned_strength;
                return (
                  <li key={r.competency} style={styles.priorityItem}>
                    <strong>{labelFor(r.competency)}</strong>{' '}
                    <span style={{ fontSize: 12, fontWeight: 600, color: meta.color }}>— {meta.label}</span>
                    <div style={styles.priorityNote}>
                      {r.pattern === 'blind_spot' && 'Validate with a real work sample in the next 1:1 before high-risk delegation.'}
                      {r.pattern === 'development_area' && 'Assign foundational learning and a supervised practice session.'}
                      {r.pattern === 'hidden_strength' && 'Encourage a stretch task — the evidence is stronger than the self-view.'}
                      {r.pattern === 'aligned_strength' && 'Give a stretch assignment and ask the candidate to mentor a peer.'}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      )}

      {approach.length > 0 && (
        <div style={styles.section}>
          <h2 style={styles.sectionTitle}>Supervisor coaching guide</h2>
          <p style={styles.cardSub}>Recommended approach, questions, and next actions for each competency. Use this as a 1:1 coaching structure — not a prescription.</p>
          {approach.map((plan) => {
            const meta = PATTERN_META[plan.pattern] || PATTERN_META.aligned_strength;
            const questions = Array.isArray(plan.questions_to_ask) ? plan.questions_to_ask : [];
            const actions = Array.isArray(plan.suggested_actions) ? plan.suggested_actions : [];
            return (
              <div key={plan.competency} style={styles.coachingCard}>
                <div style={styles.coachingHeader}>
                  <div>
                    <div style={styles.coachingName}>{labelFor(plan.competency)}</div>
                    <div style={styles.coachingScore}>
                      Self {plan.self_rating?.toFixed ? plan.self_rating.toFixed(1) : (plan.self_rating ?? '—')}/5 · Evidence {plan.evidence_score != null ? `${Math.round(plan.evidence_score * 100)}%` : '—'}
                    </div>
                  </div>
                  <span style={{ ...styles.patternBadge, background: meta.bg, color: meta.color }}>{meta.label}</span>
                </div>
                <div style={styles.coachingApproach}><strong>Approach:</strong> {plan.approach}</div>
                {questions.length > 0 && (
                  <div style={{ marginBottom: 10 }}>
                    <div style={styles.coachingLabel}>Questions to ask in your 1:1</div>
                    <ul style={styles.coachingList}>{questions.map((q, i) => <li key={i}>{q}</li>)}</ul>
                  </div>
                )}
                {actions.length > 0 && (
                  <div>
                    <div style={styles.coachingLabel}>Suggested actions</div>
                    <ul style={styles.coachingList}>{actions.map((a, i) => <li key={i}>{a}</li>)}</ul>
                  </div>
                )}
                {plan.review_cadence && (<div style={styles.cadence}><strong>Review cadence:</strong> {plan.review_cadence}</div>)}
              </div>
            );
          })}
        </div>
      )}

      <div style={styles.disclaimer}>
        <strong>How to read this report:</strong> This is a <em>self-reflection</em>, not a pass/fail assessment. There are no correct answers — the value comes from comparing the candidate's self-perception with their behavioural responses and using the differences as the basis for a coaching conversation. Use it to <em>support</em> development, not to judge capability in isolation.
      </div>

      <div style={styles.actions} className="no-print">
        <button onClick={() => window.print()} style={styles.printButton}>🖨️ Print Reflection</button>
      </div>
    </div>
  );
}
