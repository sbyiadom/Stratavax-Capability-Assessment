// pages/candidate/self-assessment/run/[sessionId].js
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../../../../supabase/client';
import SelfAssessmentRunner from '../../../../components/SelfAssessmentRunner';

export default function SelfAssessmentRunPage() {
  const router = useRouter();
  const { sessionId } = router.query;
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!router.isReady || !sessionId) return;

    async function load() {
      try {
        const { data: { session: authSession } } = await supabase.auth.getSession();
        const token = authSession?.access_token;
        if (!token) { router.push('/login'); return; }

        const resp = await fetch(`/api/candidate/self-assessment/session/${sessionId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await resp.json();
        if (!resp.ok || !data.success) {
          throw new Error(data.error || 'Session not found');
        }

        if (data.session.status === 'completed') {
          router.replace(`/candidate/self-assessment/report/${sessionId}`);
          return;
        }

        setSession(data.session);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [router.isReady, sessionId, router]);

  if (loading) return <div style={{ padding: 24 }}>Loading…</div>;
  if (error) return <div style={{ padding: 24, color: '#b91c1c' }}>{error}</div>;
  if (!session) return null;

  return (
    <SelfAssessmentRunner
      sessionId={session.id}
      assessmentId={session.assessment_id}
      assessmentTypeId={session.assessment_type_id}
      onSubmitted={() => router.replace(`/candidate/self-assessment/report/${session.id}`)}
    />
  );
}
