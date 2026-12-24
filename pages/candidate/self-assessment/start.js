// pages/candidate/self-assessment/start.js
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../../../supabase/client';

export default function SelfAssessmentStartPage() {
  const router = useRouter();
  const [error, setError] = useState(null);
  const [message, setMessage] = useState('Preparing your self-assessment…');

  useEffect(() => {
    let cancelled = false;

    async function go() {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (!token) {
          router.push('/login');
          return;
        }

        // 1. Get the list of self-assessment templates
        const listResp = await fetch('/api/candidate/self-assessments', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const listData = await listResp.json();
        if (!listResp.ok || !listData.success) {
          throw new Error(listData.error || 'Could not load self-assessments');
        }

        const items = listData.items || [];
        if (items.length === 0) {
          throw new Error('No self-assessment templates are configured yet.');
        }

        // Prefer an in-progress or not-started one, otherwise the first.
        const target =
          items.find((i) => i.status === 'in_progress') ||
          items.find((i) => i.status !== 'completed') ||
          items[0];

        // 2. If in-progress with a session, go straight to the run page
        if (target.status === 'in_progress' && target.sessionId) {
          router.replace(`/candidate/self-assessment/run/${target.sessionId}`);
          return;
        }

        // 3. Otherwise start a new session
        setMessage('Starting a new session…');
        const startResp = await fetch('/api/candidate/self-assessments/start', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ assessmentTypeId: target.typeId }),
        });
        const startData = await startResp.json();

        if (!startResp.ok || !startData.success) {
          if (startResp.status === 429) {
            const days = Math.ceil((new Date(startData.nextRetakeAt) - new Date()) / 86400000);
            throw new Error(`You can retake this in ${days} day(s).`);
          }
          throw new Error(startData.error || 'Could not start');
        }

        router.replace(`/candidate/self-assessment/run/${startData.sessionId}`);
      } catch (e) {
        if (!cancelled) setError(e.message || 'Something went wrong');
      }
    }

    go();
    return () => { cancelled = true; };
  }, [router]);

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #0a1929 0%, #1a237e 100%)',
      color: 'white',
      padding: 24,
    }}>
      <div style={{
        background: 'white', color: '#0a1929', padding: '28px 36px',
        borderRadius: 16, textAlign: 'center', maxWidth: 420,
        boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
      }}>
        {error ? (
          <>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#b91c1c', marginBottom: 8 }}>
              Could not start self-assessment
            </div>
            <div style={{ fontSize: 13, color: '#475569', marginBottom: 16 }}>{error}</div>
            <button
              onClick={() => router.push('/candidate/dashboard')}
              style={{
                padding: '10px 20px', background: '#0a1929', color: 'white',
                border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
              }}
            >
              Back to dashboard
            </button>
          </>
        ) : (
          <>
            <div style={{
              width: 36, height: 36, border: '4px solid #e2e8f0', borderTop: '4px solid #4f46e5',
              borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 16px',
            }} />
            <div style={{ fontSize: 14, color: '#475569' }}>{message}</div>
            <style jsx>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </>
        )}
      </div>
    </div>
  );
}
