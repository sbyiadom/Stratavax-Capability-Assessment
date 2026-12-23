// components/SelfAssessmentRunner.js
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../supabase/client';

export default function SelfAssessmentRunner({
  sessionId,
  assessmentId,
  assessmentTypeId,
  onSubmitted,
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!assessmentId) {
      console.warn('[SelfAssessmentRunner] assessmentId is missing:', {
        sessionId,
        assessmentId,
        assessmentTypeId,
      });
      setLoading(false);
      setError('Missing assessmentId — the session is missing an assessment link.');
      return;
    }

    async function load() {
      try {
        setLoading(true);
        setError(null);

        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        if (!token) throw new Error('Not authenticated');

        const resp = await fetch(
          `/api/candidate/self-assessment/questions/${assessmentId}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const data = await resp.json();
        if (!resp.ok || !data.success) {
          throw new Error(data.error || 'Failed to load questions');
        }

        const list = data.questions || [];
        setQuestions(list);

        if (list[0]) {
          setAnswers((prev) => ({
            ...prev,
            [list[0].id]: { ...(prev[list[0].id] || {}), startedAt: Date.now() },
          }));
        }
      } catch (e) {
        setError(e.message || 'Failed to load questions');
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [assessmentId, assessmentTypeId, sessionId]);

  const current = questions[currentIdx];
  const progress = questions.length
    ? Math.round((currentIdx / questions.length) * 100)
    : 0;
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
        const correctOption =
          q.options?.find((o) => Number(o.score) > 0)?.id ?? null;
        const timeSpentSec = a.startedAt
          ? Math.round((Date.now() - a.startedAt) / 1000)
          : 0;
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
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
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

      // After a successful submit, hand off to the dashboard.
      // The reflection report is rendered inside the existing
      // supervisor reports flow (StratavaxReport → mode === 'self').
      if (onSubmitted) {
        onSubmitted(result);
      } else {
        router.push(`/candidate/dashboard`);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div style={{ padding: 24 }}>Loading self-assessment…</div>;
  if (error) return <div style={{ padding: 24, color: '#b91c1c' }}>{error}</div>;
  if (!questions.length) {
    return (
      <div style={{ padding: 24 }}>
        No self-assessment questions configured yet.
      </div>
    );
  }

  const competencyLabel = (code) =>
    (code || '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div style={{ maxWidth: 820, margin: '0 auto', padding: 24 }}>
      {/* Progress */}
      <div
        style={{
          height: 6,
          background: '#e2e8f0',
          borderRadius: 4,
          marginBottom: 20,
        }}
      >
        <div
          style={{
            width: `${progress}%`,
            height: '100%',
            background: 'linear-gradient(90deg,#6366f1,#4f46e5)',
            borderRadius: 4,
          }}
        />
      </div>

      {/* Competency + phase header */}
      <div
        style={{
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: '0.1em',
          color: '#6366f1',
          textTransform: 'uppercase',
          marginBottom: 6,
        }}
      >
        {current.phase === 'A_predict' ? 'Self-Reflection' : 'Evidence'} ·{' '}
        {competencyLabel(current.competency)}
      </div>

      <h2
        style={{
          fontSize: 22,
          fontWeight: 700,
          color: '#0a1929',
          margin: '0 0 20px',
        }}
      >
        {current.question_text}
      </h2>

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
                <span
                  style={{
                    fontWeight: 700,
                    color: active ? '#4f46e5' : '#94a3b8',
                  }}
                >
                  {opt.score}
                </span>
              </button>
            );
          })}
        </div>
      )}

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
                <strong style={{ marginRight: 8 }}>{letter}.</strong>{' '}
                {opt.answer_text}
              </button>
            );
          })}
        </div>
      )}

      {/* Nav */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginTop: 32,
        }}
      >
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
