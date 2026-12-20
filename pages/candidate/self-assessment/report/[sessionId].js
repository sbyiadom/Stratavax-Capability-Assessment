// pages/candidate/self-assessment/report/[sessionId].js
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { supabase } from '../../../../supabase/client';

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
  aligned_strength: { label: 'Aligned Strength', color: '#16a34a', bg: 'rgba(34,197,94,0.12)', desc: 'You and the evidence agree — this is a confirmed strength.' },
  blind_spot:       { label: 'Blind Spot',       color: '#dc2626', bg: 'rgba(220,38,38,0.12)', desc: 'You rated yourself high, but the evidence suggests gaps to validate.' },
  hidden_strength:  { label: 'Hidden Strength',  color: '#2563eb', bg: 'rgba(59,130,246,0.12)', desc: 'Your evidence is strong — you may be underestimating yourself.' },
  development_area: { label: 'Development Area', color: '#d97706', bg: 'rgba(245,158,11,0.12)', desc: 'Both self-view and evidence point to room to grow.' },
};

function formatDate(iso) {
  if (!iso) return 'N/A';
  try {
    return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch { return iso; }
}

function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export default function SelfAssessmentReportPage() {
  const router = useRouter();
  const { sessionId } = router.query;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [results, setResults] = useState([]);
  const [guidance, setGuidance] = useState(null);
  const [session, setSession] = useState(null);

  useEffect(() => {
    async function load() {
      if (!sessionId) return;
      try {
        setLoading(true);
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { router.push('/login'); return; }

        const { data: sessionRow, error: sErr } = await supabase
          .from('assessment_sessions')
          .select('id, assessment_id, assessment_type_id, started_at, completed_at, time_spent_seconds, mode, status')
          .eq('id', sessionId)
          .eq('user_id', user.id)
          .maybeSingle();
        if (sErr || !sessionRow) throw new Error('Session not found');
        setSession(sessionRow);

        const { data: resRows, error: rErr } = await supabase
          .from('self_assessment_results')
          .select('competency, self_rating_avg, evidence_score, self_vs_evidence_gap, pattern, question_count')
          .eq('session_id', sessionId);
        if (rErr) throw rErr;
        setResults(resRows || []);

        const { data: guideRow, error: gErr } = await supabase
          .from('self_assessment_guidance')
          .select('*')
          .eq('session_id', sessionId)
          .maybeSingle();
        if (gErr) throw gErr;
        setGuidance(guideRow || null);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [sessionId, router]);

  const grouped = useMemo(() => {
    const out = { blind_spot: [], hidden_strength: [], development_area: [], aligned_strength: [] };
    for (const r of results) {
      if (out[r.pattern]) out[r.pattern].push(r);
    }
    return out;
  }, [results]);

  const priorities = useMemo(() => {
    const order = ['blind_spot', 'development_area', 'hidden_strength', 'aligned_strength'];
    const flat = [];
    for (const key of order) {
      for (const r of grouped[key]) flat.push({ ...r, _patternLabel: PATTERN_META[key]?.label || key });
    }
    return flat.slice(0, 3);
  }, [grouped]);

  const overallAlignmentPct = guidance?.overall_alignment != null
    ? Math.round(guidance.overall_alignment * 100)
    : null;

  if (loading) return <div style={{ padding: 40, textAlign: 'center' }}>Loading your reflection…</div>;
  if (error) return <div style={{ padding: 40, color: '#b91c1c' }}>{error}</div>;
  if (!session) return null;

  const duration = session.time_spent_seconds || 0;

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', padding: '32px 20px' }}>
      <div style={{ maxWidth: 980, margin: '0 auto' }}>
        {/* Back link */}
        <Link href="/candidate/dashboard" style={{ fontSize: 13, color: '#4f46e5', textDecoration: 'none', fontWeight: 600 }}>
          ← Back to dashboard
        </Link>

        {/* Header card */}
        <div style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: '#6366f1', marginBottom: 8 }}>
                SELF-ASSESSMENT REFLECTION
              </div>
              <h1 style={{ fontSize: 26, fontWeight: 800, color: '#0a1929', margin: 0 }}>Your Reflection Report</h1>
              <p style={{ fontSize: 14, color: '#64748b', margin: '6px 0 0' }}>
                Completed {formatDate(session.completed_at)} · Time spent {formatDuration(duration)}
              </p>
            </div>
            {overallAlignmentPct != null && (
              <div style={{ textAlign: 'center' }}>
                <div style={{
                  width: 110, height: 110, borderRadius: '50%',
                  border: `10px solid ${overallAlignmentPct >= 70 ? '#16a34a' : overallAlignmentPct >= 50 ? '#f59e0b' : '#dc2626'}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexDirection: 'column',
                }}>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#0a1929' }}>{overallAlignmentPct}%</div>
                  <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>ALIGNMENT</div>
                </div>
              </div>
            )}
          </div>
          {guidance?.summary && (
            <p style={{ fontSize: 14, color: '#334155', lineHeight: 1.65, marginTop: 16 }}>
              {guidance.summary}
            </p>
          )}
        </div>

        {/* Contrast view */}
        <div style={card}>
          <h2 style={cardTitle}>How you see yourself vs. the evidence</h2>
          <p style={cardSub}>Each competency has a self-rating (1–5) and an evidence score (0–100%). The gap is the insight.</p>

          <div style={{ marginTop: 20 }}>
            {results.map((r) => {
              const selfPct = r.self_rating_avg != null ? Math.round((r.self_rating_avg / 5) * 100) : null;
              const evidencePct = r.evidence_score != null ? Math.round(r.evidence_score * 100) : null;
              const meta = PATTERN_META[r.pattern] || PATTERN_META.aligned_strength;

              return (
                <div key={r.competency} style={row}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#0a1929' }}>
                      {labelFor(r.competency)}
                    </div>
                    <span style={{
                      fontSize: 10.5, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase',
                      padding: '3px 9px', borderRadius: 50, background: meta.bg, color: meta.color,
                    }}>
                      {meta.label}
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <BarRow label="How you see yourself" value={selfPct} suffix={r.self_rating_avg != null ? `${r.self_rating_avg.toFixed(1)}/5` : '—'} color="#6366f1" />
                    <BarRow label="What the evidence suggests" value={evidencePct} suffix={evidencePct != null ? `${evidencePct}%` : '—'} color="#0a1929" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Patterns */}
        <div style={card}>
          <h2 style={cardTitle}>What the patterns mean</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginTop: 16 }}>
            {Object.entries(PATTERN_META).map(([key, meta]) => {
              const count = grouped[key]?.length || 0;
              return (
                <div key={key} style={{
                  padding: 14, borderRadius: 12, border: '1px solid #e2e8f0',
                  background: count > 0 ? meta.bg : '#f8fafc',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: meta.color, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{meta.label}</span>
                    <span style={{ fontSize: 18, fontWeight: 800, color: meta.color }}>{count}</span>
                  </div>
                  <p style={{ fontSize: 12.5, color: '#475569', margin: 0, lineHeight: 1.5 }}>{meta.desc}</p>
                  {count > 0 && (
                    <ul style={{ margin: '8px 0 0', paddingLeft: 16, fontSize: 12.5, color: '#334155' }}>
                      {grouped[key].map((r) => (
                        <li key={r.competency}>{labelFor(r.competency)}</li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Priorities */}
        {priorities.length > 0 && (
          <div style={card}>
            <h2 style={cardTitle}>Your top {priorities.length} focus {priorities.length === 1 ? 'area' : 'areas'}</h2>
            <p style={cardSub}>These are the areas most worth a conversation with your supervisor.</p>
            <ol style={{ margin: '16px 0 0', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {priorities.map((r) => {
                const meta = PATTERN_META[r.pattern] || PATTERN_META.aligned_strength;
                return (
                  <li key={r.competency} style={{ fontSize: 14, color: '#0a1929', lineHeight: 1.6 }}>
                    <strong>{labelFor(r.competency)}</strong>{' '}
                    <span style={{ fontSize: 12, fontWeight: 600, color: meta.color }}>
                      — {meta.label}
                    </span>
                    <div style={{ fontSize: 13, color: '#475569', marginTop: 4 }}>
                      {r.pattern === 'blind_spot' && 'Bring a recent work sample to your next 1:1 so you and your supervisor can validate this together.'}
                      {r.pattern === 'development_area' && 'Ask your supervisor for a short foundation plan and a practice session before formal assessment.'}
                      {r.pattern === 'hidden_strength' && 'Volunteer to lead a short task in this area — the evidence is stronger than you may feel.'}
                      {r.pattern === 'aligned_strength' && 'Ask for a stretch assignment here and share what makes this feel natural to you.'}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {/* Share note */}
        <div style={{ ...card, background: 'rgba(219,234,254,0.75)', border: '1px solid rgba(59,130,246,0.2)' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <span style={{
              width: 20, height: 20, borderRadius: '50%', background: '#3b82f6', color: 'white',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, flexShrink: 0,
            }}>i</span>
            <div style={{ fontSize: 13, color: '#1e40af', lineHeight: 1.6 }}>
              Your supervisor can see a <strong>coaching guide</strong> derived from this reflection — including the approach, questions to ask, and suggested next steps. This is <strong>not a pass/fail result</strong>; it is a tool to help you grow.
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginTop: 24 }}>
          <Link href="/candidate/dashboard" style={{
            display: 'inline-block', padding: '10px 22px', background: '#0a1929', color: 'white',
            borderRadius: 10, textDecoration: 'none', fontSize: 13.5, fontWeight: 700,
          }}>
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

function BarRow({ label, value, suffix, color }) {
  const v = value == null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{ width: 180, fontSize: 12, color: '#64748b', fontWeight: 600, flexShrink: 0 }}>{label}</div>
      <div style={{ flex: 1, height: 10, background: '#e2e8f0', borderRadius: 6, overflow: 'hidden' }}>
        <div style={{ width: `${v}%`, height: '100%', background: color, borderRadius: 6, transition: 'width 400ms ease' }} />
      </div>
      <div style={{ width: 56, textAlign: 'right', fontSize: 12, fontWeight: 700, color: '#0a1929' }}>{suffix}</div>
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
const row = { padding: '16px 0', borderBottom: '1px solid #f1f5f9' };
