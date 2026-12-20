// components/SelfAssessmentRunner.js
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../supabase/client';

export default function SelfAssessmentRunner({ sessionId, assessmentId, assessmentTypeId, onSubmitted }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [questions, setQuestions] = useState([]); // [{ id, question_text, section, competency, phase, question_type, self_rating_scale, evidence_weight, options: [{ id, text, score, display_order }] }]
  const [answers, setAnswers] = useState({}); // qid -> { optionId, selfRating, startedAt }
  const [currentIdx, setCurrentIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setError(null);

        // Questions
        const { data: qData, error: qErr } = await supabase
          .from('questions')
          .select('id, question_text, section, competency, phase, question_type, self_rating_scale, evidence_weight, question_order')
          .eq('assessment_id', assessmentId)
          .eq('is_active', true)
          .eq('suitable_for_self_assessment', true);
        if (qErr) throw qErr;

        // Options
        const ids = (qData || []).map((q) => q.id);
        let optData = [];
        if (ids.length) {
          const { data: oData, error: oErr } = await supabase
            .from('answers')
            .select('id, question_id, answer_text, score, display_order, is_active')
            .in('question_id', ids)
            .eq('is_active', true)
            .order('display_order', { ascending: true });
          if (oErr) throw oErr;
          optData = oData || [];
        }

        const byQ = new Map();
        for (const o of optData) {
          if (!byQ.has(o.question_id)) byQ.set(o.question_id, []);
          byQ.get(o.question_id).push(o);
        }

        const enriched = (qData || []).map((q) => ({
          ...q,
          options: byQ.get(q.id) || [],
        }));

        // Sort: competency, then phase A before B, then question_order
        enriched.sort((a, b) => {
          const ca = a.competency || '';
          const cb = b.competency || '';
          if (ca !== cb) return ca.localeCompare(cb);
          if (a.phase !== b.phase) return a.phase === 'A_predict' ? -1 : 1;
          return (a.question_order || 0) - (b.question_order || 0);
        });

        setQuestions(enriched);
        // mark start time for first question
        if (enriched[0]) {
          setAnswers((prev) => ({
            ...prev,
            [enriched[0].id]: { ...(prev[enriched[0].id] || {}), startedAt: Date.now() },
          }));
        }
      } catch (e) {
        setError(e.message || 'Failed to load questions');
      } finally {
        setLoading(false);
      }
    }
    if (assessmentId) load();
  }, [assessmentId]);

  const current = questions[currentIdx];
  const progress = questions.length ? Math.round((currentIdx / questions.length) * 100) : 0;

  const currentAnswer = current ? answers[current.id] : null;

  const canAdvance = useMemo(() => {
    if (!current) return false;
    const a = answers[current.id];
    if (!a) return false;
    if (current.phase === 'A_predict') return typeof a.selfRating === 'number';
    return a.optionId != null;
  }, [current, answers]);

  function setSelfRating(v) {
    if (!current) return;
    setAnswers((prev) => ({
      ...prev,
      [current.id]: { ...(prev[current.id] || {}), selfRating: v },
    }));
  }

  function setOption(optId) {
    if (!current) return;
    setAnswers((prev) => ({
      ...prev,
      [current.id]: { ...(prev[current.id] || {}), optionId: optId },
    }));
  }

  function moveTo(idx) {
    setCurrentIdx(idx);
    const nextQ = questions[idx];
    if (nextQ && !answers[nextQ.id]?.startedAt) {
      setAnswers((prev) => ({
        ...prev,
        [nextQ.id]: { ...(prev[nextQ.id] || {}), startedAt: Date.now() },
      }));
    }
  }

  async function handleSubmit() {
    try {
      setSubmitting(true);
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Not authenticated');

      const payloadAnswers = questions.map((q) => {
        const a = answers[q.id] || {};
        const correctOption = q.options.find((o) => Number(o.score) > 0)?.id ?? null;
        const timeSpentSec = a.startedAt ? Math.round((Date.now() - a.startedAt) / 1000) : 0;
        return {
          questionId: q.id,
          competency: q.competency,
          phase: q.phase,
          questionType: q.question_type,
          selfRating: q.phase === 'A_predict' ? a.selfRating ?? null : null,
          rawAnswer: q.phase === 'B_evidence' ? a.optionId ?? null : null,
          correctOption,
          evidenceWeight: Number(q.evidence_weight) || 1,
          timeSpentSec,
        };
      });

      const resp = await fetch('/api/assessment/submit', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          mode: 'self',
          assessmentTypeId,
          answers: payloadAnswers,
        }),
      });

      const result = await resp.json();
      if (!resp.ok || !result.success) {
        throw new Error(result.error || 'Submit failed');
      }
      if (onSubmitted) onSubmitted(result);
      else router.push(`/candidate/self-assessment/report/${sessionId}`);
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div style={{ padding: 24 }}>Loading self-assessment…</div>;
  if (error) return <div style={{ padding: 24, color: '#b91c1c' }}>{error}</div>;
  if (!questions.length) return <div style={{ padding: 24 }}>No self-assessment questions configured yet.</div>;

  const competencyLabel = (code) =>
    (code || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div style={{ maxWidth: 820, margin: '0 auto', padding: 24 }}>
      {/* Progress */}
      <div style={{ height: 6, background: '#e2e8f0', borderRadius: 4, marginBottom: 20 }}>
        <div style={{ width: `${progress}%`, height: '100%', background: 'linear-gradient(90deg,#6366f1,#4f46e5)', borderRadius: 4 }} />
      </div>

      {/* Competency header */}
      <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', color: '#6366f1', textTransform: 'uppercase', marginBottom: 6 }}>
        {current.phase === 'A_predict' ? 'Self-Reflection' : 'Evidence'} · {competencyLabel(current.competency)}
      </div>

      <h2 style={{ fontSize: 22, fontWeight: 700, color: '#0a1929', margin: '0 0 20px' }}>{current.question_text}</h2>

      {/* Phase A — Likert scale */}
      {current.phase === 'A_predict' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {current.options.map((opt) => {
            const active = currentAnswer?.selfRating === Number(opt.score);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelfRating(Number(opt.score))}
                style={{
                  textAlign: 'left',
                  padding: '14px 16px',
                  borderRadius: 10,
                  border: active ? '2px solid #4f46e5' : '1px solid #e2e8f0',
                  background: active ? 'rgba(99,102,241,0.1)' : 'white',
                  fontSize: 14,
                  color: '#0a1929',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>{opt.answer_text}</span>
                <span style={{ fontWeight: 700, color: active ? '#4f46e5' : '#94a3b8' }}>{opt.score}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Phase B — scenario MCQ */}
      {current.phase === 'B_evidence' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {current.options.map((opt, i) => {
            const active = currentAnswer?.optionId === opt.id;
            const letter = String.fromCharCode(65 + i);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOption(opt.id)}
                style={{
                  textAlign: 'left',
                  padding: '14px 16px',
                  borderRadius: 10,
                  border: active ? '2px solid #4f46e5' : '1px solid #e2e8f0',
                  background: active ? 'rgba(99,102,241,0.1)' : 'white',
                  fontSize: 14,
                  color: '#0a1929',
                  cursor: 'pointer',
                }}
              >
                <strong style={{ marginRight: 8 }}>{letter}.</strong> {opt.answer_text}
              </button>
            );
          })}
        </div>
      )}

      {/* Nav */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 32 }}>
        <button
          type="button"
          disabled={currentIdx === 0}
          onClick={() => moveTo(Math.max(0, currentIdx - 1))}
          style={{
            padding: '10px 18px',
            borderRadius: 8,
            border: '1px solid #e2e8f0',
            background: 'white',
            cursor: currentIdx === 0 ? 'not-allowed' : 'pointer',
            opacity: currentIdx === 0 ? 0.5 : 1,
          }}
        >
          Back
        </button>

        {currentIdx < questions.length - 1 ? (
          <button
            type="button"
            disabled={!canAdvance}
            onClick={() => moveTo(currentIdx + 1)}
            style={{
              padding: '10px 22px',
              borderRadius: 8,
              border: 'none',
              background: 'linear-gradient(135deg,#6366f1,#4f46e5)',
              color: 'white',
              fontWeight: 700,
              cursor: canAdvance ? 'pointer' : 'not-allowed',
              opacity: canAdvance ? 1 : 0.5,
            }}
          >
            Next
          </button>
        ) : (
          <button
            type="button"
            disabled={!canAdvance || submitting}
            onClick={handleSubmit}
            style={{
              padding: '10px 22px',
              borderRadius: 8,
              border: 'none',
              background: 'linear-gradient(135deg,#6366f1,#4f46e5)',
              color: 'white',
              fontWeight: 700,
              cursor: submitting ? 'wait' : 'pointer',
              opacity: submitting ? 0.6 : 1,
            }}
          >
            {submitting ? 'Submitting…' : 'Finish self-assessment'}
          </button>
        )}
      </div>
    </div>
  );
}
