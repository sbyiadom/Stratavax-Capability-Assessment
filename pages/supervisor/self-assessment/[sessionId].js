// pages/supervisor/self-assessment/[sessionId].js
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { supabase } from '../../../supabase/client';

const COMPETENCY_LABELS = {
  cultural_fit: 'Cultural & Attitudinal Fit',
  mechanical: 'Mechanical Aptitude',
  electrical: 'Electrical Aptitude',
  quality_assurance: 'Quality Assurance',
  logistics: 'Logistics & Supply Chain',
  safety: 'Workplace Safety',
  problem_solving: 'Problem Solving',
  communication: 'Communication',
  leadership: 'Leadership & Ownership',
  national_service: 'National Service Readiness',
};

function labelFor(code) {
  if (!code) return 'General';
  return COMPETENCY_LABELS[code] || String(code).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const PATTERN_META = {
  aligned_strength: { label: 'Aligned Strength', color: '#16a34a', bg: 'rgba(34,197,94,0.12)' },
  blind_spot:       { label: 'Blind Spot',       color: '#dc2626', bg: 'rgba(220,38,38,0.12)' },
  hidden_strength:  { label: 'Hidden Strength',  color: '#2563eb', bg: 'rgba(59,130,246,0.12)' },
  development_area: { label: 'Development Area', color: '#d97706', bg: 'rgba(245,158,11,0.12)' },
};

function formatDate(iso) {
  if (!iso) return 'N/A';
  try {
    return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch { return iso; }
}

export default function SupervisorSelfAssessmentPage() {
  const router = useRouter();
  const { sessionId } = router.query;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [guidance, setGuidance] = useState(null);
  const [results, setResults] = useState([]);
  const [session, setSession] = useState(null);
  const [candidateName, setCandidateName] = useState('Candidate');
  const [notes, setNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);
  const [checkedActions, setCheckedActions] = useState({});

  useEffect(() => {
    async function load() {
      if (!sessionId) return;
      try {
        setLoading(true);

        const { data: sessionRow, error: sErr } = await supabase
          .from('assessment_sessions')
          .select('id, user_id, assessment_id, assessment_type_id, started_at, completed_at, time_spent_seconds, mode, status')
          .eq('id', sessionId)
          .maybeSingle();
        if (sErr || !sessionRow) throw new Error('Session not found');
        setSession(sessionRow);

        const { data: profile } = await supabase
          .from('supervisor_profiles')
          .select('full_name, email')
          .eq('id', sessionRow.user_id)
          .maybeSingle();
        if (profile?.full_name) setCandidateName(profile.full_name);

        const { data: guide, error: gErr } = await supabase
          .from('self_assessment_guidance')
          .select('*')
          .eq('session_id', sessionId)
          .maybeSingle();
        if (gErr) throw gErr;
        setGuidance(guide || null);
        setNotes(guide?.supervisor_notes || '');

        const { data: resRows, error: rErr } = await supabase
          .from('self_assessment_results')
          .select('competency, self_rating_avg, evidence_score, self_vs_evidence_gap, pattern, question_count')
          .eq('session_id', sessionId);
        if (rErr) throw rErr;
        setResults(resRows || []);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [sessionId]);

  async function saveNotes() {
    try {
      setSavingNotes(true);
      const { error } = await supabase
        .from('self_assessment_guidance')
        .update({ supervisor_notes: notes })
        .eq('session_id', sessionId);
      if (error) throw error;
      setNotesSaved(true);
      setTimeout(() => setNotesSaved(false), 2500);
    } catch (e) {
      alert('Failed to save notes: ' + e.message);
    } finally {
      setSavingNotes(false);
    }
  }

  function toggleAction(key) {
    setCheckedActions((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  if (loading) return <div style={{ padding: 40, textAlign: 'center' }}>Loading candidate reflection…</div>;
  if (error) return <div style={{ padding: 40, color: '#b91c1c' }}>{error}</div>;
  if (!session || !guidance) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        No self-assessment guidance found for this session.
      </div>
    );
  }

  const approach = Array.isArray(guidance.supervisor_approach) ? guidance.supervisor_approach : [];
  const blindSpots = Array.isArray(guidance.blind_spots) ? guidance.blind_spots : [];
  const hiddenStrengths = Array.isArray(guidance.hidden_strengths) ? guidance.hidden_strengths : [];
  const devAreas = Array.isArray(guidance.development_areas) ? guidance.development_areas : [];
  const strengths = Array.isArray(guidance.strengths) ? guidance.strengths : [];
  const overallAlignmentPct = guidance.overall_alignment != null ? Math.round(guidance.overall_alignment * 100) : null;

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', padding: '32px 20px' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <Link href="/supervisor" style={{ fontSize: 13, color: '#4f46e5', textDecoration: 'none', fontWeight: 600 }}>
          ← Back to dashboard
        </Link>

        {/* Header */}
        <div style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: '#6366f1', marginBottom: 8 }}>
                SUPERVISOR COACHING GUIDE
              </div>
              <h1 style={{ fontSize: 26, fontWeight: 800, color: '#0a1929', margin: 0 }}>
                {candidateName} — Self-Assessment Reflection
              </h1>
              <p style={{ fontSize: 14, color: '#64748b', margin: '6px 0 0' }}>
                Completed {formatDate(session.completed_at)}
              </p>
            </div>
            {overallAlignmentPct != null && (
              <div style={{ textAlign: 'center' }}>
                <div style={{
                  width: 100, height: 100, borderRadius: '50%',
                  border: `10px solid ${overallAlignmentPct >= 70 ? '#16a34a' : overallAlignmentPct >= 50 ? '#f59e0b' : '#dc2626'}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column',
                }}>
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#0a1929' }}>{overallAlignmentPct}%</div>
                  <div style={{ fontSize: 9, color: '#64748b', fontWeight: 700 }}>ALIGNMENT</div>
                </div>
              </div>
            )}
          </div>
          {guidance.summary && (
            <p style={{ fontSize: 14, color: '#334155', lineHeight: 1.65, marginTop: 16 }}>
              {guidance.summary}
            </p>
          )}
        </div>

        {/* Pattern summary */}
        <div style={card}>
          <h2 style={cardTitle}>Pattern Overview</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginTop: 14 }}>
            <StatPill label="Blind Spots"        count={blindSpots.length}    color="#dc2626" bg="rgba(220,38,38,0.1)" />
            <StatPill label="Development Areas"  count={devAreas.length}      color="#d97706" bg="rgba(245,158,11,0.1)" />
            <StatPill label="Hidden Strengths"   count={hiddenStrengths.length} color="#2563eb" bg="rgba(59,130,246,0.1)" />
            <StatPill label="Aligned Strengths"  count={strengths.length - hiddenStrengths.length} color="#16a34a" bg="rgba(34,197,94,0.1)" />
          </div>
        </div>

        {/* Coaching plan per competency */}
        <div style={card}>
          <h2 style={cardTitle}>Coaching plan</h2>
          <p style={cardSub}>Use this as a structured 1:1 guide. Tick actions as you agree on them.</p>

          <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {approach.map((plan) => {
              const meta = PATTERN_META[plan.pattern] || PATTERN_META.aligned_strength;
              const actions = Array.isArray(plan.suggested_actions) ? plan.suggested_actions : [];
              const questions = Array.isArray(plan.questions_to_ask) ? plan.questions_to_ask : [];

              return (
                <div key={plan.competency} style={planCard}>
                  {/* competency header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: '#0a1929' }}>
                        {labelFor(plan.competency)}
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>
                        Self {plan.self_rating?.toFixed(1)}/5 · Evidence {plan.evidence_score != null ? Math.round(plan.evidence_score * 100) + '%' : '—'}
                      </div>
                    </div>
                    <span style={{
                      fontSize: 10.5, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase',
                      padding: '3px 9px', borderRadius: 50, background: meta.bg, color: meta.color,
                    }}>
                      {meta.label}
                    </span>
                  </div>

                  {/* approach */}
                  <div style={{ marginTop: 12, padding: '10px 14px', background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 13.5, color: '#334155', lineHeight: 1.55 }}>
                    <strong>Approach:</strong> {plan.approach}
                  </div>

                  {/* questions to ask */}
                  {questions.length > 0 && (
                    <div style={{ marginTop: 14 }}>
                      <div style={sectionLabel}>Questions to ask in your 1:1</div>
                      <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13.5, color: '#334155', lineHeight: 1.65 }}>
                        {questions.map((q, i) => <li key={i}>{q}</li>)}
                      </ul>
                    </div>
                  )}

                  {/* suggested actions */}
                  {actions.length > 0 && (
                    <div style={{ marginTop: 14 }}>
                      <div style={sectionLabel}>Suggested actions</div>
                      <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {actions.map((a, i) => {
                          const key = `${plan.competency}_${i}`;
                          const checked = !!checkedActions[key];
                          return (
                            <label key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13.5, color: checked ? '#94a3b8' : '#334155', cursor: 'pointer', lineHeight: 1.5 }}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleAction(key)}
                                style={{ marginTop: 3, cursor: 'pointer' }}
                              />
                              <span style={{ textDecoration: checked ? 'line-through' : 'none' }}>{a}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* cadence */}
                  {plan.review_cadence && (
                    <div style={{ marginTop: 12, fontSize: 12.5, color: '#475569' }}>
                      <strong>Review cadence:</strong> {plan.review_cadence}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Supervisor notes */}
        <div style={card}>
          <h2 style={cardTitle}>Your notes</h2>
          <p style={cardSub}>Private notes you want to remember about this candidate. Not visible to the candidate.</p>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What was your read on the reflection? What did you notice? What will you follow up on?"
            rows={5}
            style={{
              width: '100%', padding: 12, border: '2px solid #e2e8f0', borderRadius: 10,
              fontSize: 13.5, fontFamily: 'inherit', marginTop: 12, boxSizing: 'border-box', resize: 'vertical',
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 10 }}>
            {notesSaved && <span style={{ fontSize: 12.5, color: '#16a34a', fontWeight: 600 }}>✓ Saved</span>}
            <button
              onClick={saveNotes}
              disabled={savingNotes}
              style={{
                padding: '10px 22px', background: '#0a1929', color: 'white', border: 'none',
                borderRadius: 10, fontSize: 13.5, fontWeight: 700, cursor: savingNotes ? 'wait' : 'pointer',
                opacity: savingNotes ? 0.6 : 1,
              }}
            >
              {savingNotes ? 'Saving…' : 'Save notes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatPill({ label, count, color, bg }) {
  return (
    <div style={{ padding: '12px 14px', borderRadius: 10, background: bg, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span style={{ fontSize: 12.5, fontWeight: 700, color }}>{label}</span>
      <span style={{ fontSize: 20, fontWeight: 800, color }}>{count}</span>
    </div>
  );
}

const card = {
  background: 'white',
  borderRadius: 16,
  padding: '24px 28px',
  boxShadow: '0 4px 24px rgba(10,25,41,0.08)',
  border: '1px solid rgba(226,232,240,1)',
  marginTop: 16,
};
const cardTitle = { fontSize: 18, fontWeight: 700, color: '#0a1929', margin: 0, letterSpacing: '-0.01em' };
const cardSub = { fontSize: 13, color: '#64748b', margin: '6px 0 0', lineHeight: 1.5 };
const planCard = { padding: '18px 20px', border: '1px solid #e2e8f0', borderRadius: 12, background: 'white' };
const sectionLabel = { fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8' };
