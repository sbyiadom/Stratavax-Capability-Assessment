// components/SelfAssessmentSection.js
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../supabase/client';

export default function SelfAssessmentSection() {
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [startingId, setStartingId] = useState(null);

  async function load() {
    try {
      setLoading(true);
      setError(null);
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Not authenticated');
      const resp = await fetch('/api/candidate/self-assessments', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) throw new Error(data.error || 'Failed to load');
      setItems(data.items || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleStart(item) {
    try {
      setStartingId(item.typeId);
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Not authenticated');

      const resp = await fetch('/api/candidate/self-assessments/start', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ assessmentTypeId: item.typeId }),
      });
      const data = await resp.json();

      if (!resp.ok || !data.success) {
        if (resp.status === 429) {
          const days = Math.ceil((new Date(data.nextRetakeAt) - new Date()) / 86400000);
          alert(`You can retake this in ${days} day(s).`);
          return;
        }
        throw new Error(data.error || 'Could not start');
      }

      // Direct route to the self-assessment runner with the sessionId.
      router.push(`/candidate/self-assessment/run/${data.sessionId}`);
    } catch (e) {
      alert(e.message);
    } finally {
      setStartingId(null);
    }
  }

  if (loading) return null;

  if (error) {
    return (
      <section style={sectionStyles.wrap}>
        <div style={sectionStyles.errorBox}>
          <span>Self-assessments unavailable: {error}</span>
          <button onClick={load} style={sectionStyles.retry}>Retry</button>
        </div>
      </section>
    );
  }

  if (!items.length) return null;

  return (
    <section style={sectionStyles.wrap}>
      <div style={sectionStyles.header}>
        <div>
          <h3 style={sectionStyles.title}>Self-Assessments</h3>
          <p style={sectionStyles.subtitle}>
            Reflect on how you see yourself, compare with evidence, and get a coaching plan. Not graded.
          </p>
        </div>
      </div>

      <div style={sectionStyles.grid}>
        {items.map((item) => {
          const completed = item.status === 'completed';
          const inProgress = item.status === 'in_progress';
          const canRetake = item.canRetake;
          const isStarting = startingId === item.typeId;

          return (
            <div key={item.typeId} style={sectionStyles.card}>
              <div style={sectionStyles.cardTop}>
                <span style={sectionStyles.badge}>Self-assessment</span>
                <span style={sectionStyles.time}>{item.estimatedMinutes} min</span>
              </div>
              <h4 style={sectionStyles.cardTitle}>{item.name}</h4>
              <p style={sectionStyles.cardDesc}>{item.description}</p>

              <div style={sectionStyles.cardFooter}>
                {completed ? (
                  <>
                    <div style={sectionStyles.completedState}>
                      <span style={sectionStyles.completedIcon}>✓</span>
                      <div>
                        <div style={sectionStyles.completedTitle}>Reflection completed</div>
                        <div style={sectionStyles.completedNote}>
                          Your supervisor can share the report with you.
                        </div>
                      </div>
                    </div>
                    {canRetake && (
                      <button
                        onClick={() => handleStart(item)}
                        disabled={isStarting}
                        style={sectionStyles.secondaryBtn}
                      >
                        {isStarting ? 'Starting…' : 'Retake'}
                      </button>
                    )}
                  </>
                ) : inProgress ? (
                  <button
                    onClick={() => handleStart(item)}
                    disabled={isStarting}
                    style={{ ...sectionStyles.primaryBtn, background: 'linear-gradient(135deg,#d97706,#f59e0b)' }}
                  >
                    {isStarting ? 'Resuming…' : 'Resume self-assessment'}
                  </button>
                ) : (
                  <button
                    onClick={() => handleStart(item)}
                    disabled={isStarting || !item.assessmentId}
                    style={{ ...sectionStyles.primaryBtn, opacity: isStarting || !item.assessmentId ? 0.6 : 1 }}
                  >
                    {isStarting ? 'Starting…' : 'Start self-assessment'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const sectionStyles = {
  wrap: { marginBottom: 24 },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 14, flexWrap: 'wrap', gap: 12 },
  title: { fontSize: 18, fontWeight: 700, color: '#0a1929', margin: 0, letterSpacing: '-0.01em' },
  subtitle: { fontSize: 13, color: '#475569', margin: '3px 0 0 0', maxWidth: 640, lineHeight: 1.5 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 },
  card: { background: 'rgba(255,255,255,0.96)', backdropFilter: 'blur(20px)', borderRadius: 14, border: '1px solid rgba(255,255,255,0.6)', boxShadow: '0 4px 24px rgba(10,25,41,0.08)', padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 10 },
  cardTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  badge: { fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#4f46e5', background: 'rgba(99,102,241,0.12)', padding: '3px 9px', borderRadius: 50 },
  time: { fontSize: 12, color: '#64748b', fontWeight: 600 },
  cardTitle: { fontSize: 16, fontWeight: 700, color: '#0a1929', margin: 0 },
  cardDesc: { fontSize: 13, color: '#475569', margin: 0, lineHeight: 1.55, flex: 1 },
  cardFooter: { display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' },
  primaryBtn: { padding: '10px 18px', background: 'linear-gradient(135deg,#6366f1,#4f46e5)', color: 'white', border: 'none', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  secondaryBtn: { padding: '10px 16px', background: 'white', color: '#334155', border: '1px solid #e2e8f0', borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' },
  completedState: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)', borderRadius: 10, flex: 1, minWidth: 200 },
  completedIcon: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: '50%', background: '#16a34a', color: 'white', fontWeight: 700, fontSize: 13, flexShrink: 0 },
  completedTitle: { fontSize: 13, fontWeight: 700, color: '#166534' },
  completedNote: { fontSize: 11.5, color: '#15803d', marginTop: 1 },
  errorBox: { padding: '12px 16px', borderRadius: 12, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#b91c1c', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13.5, gap: 12 },
  retry: { padding: '6px 14px', background: '#ef4444', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600 },
};
