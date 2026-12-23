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
        setLoading(true);
        setError(null);

        const { data: { session: authSession } } = await supabase.auth.getSession();
        const token = authSession?.access_token;
        if (!token) {
          router.push('/login');
          return;
        }

        const resp = await fetch(`/api/candidate/self-assessment/session/${sessionId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const contentType = resp.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          const text = await resp.text();
          console.error('Non-JSON response from session API:', resp.status, text.slice(0, 300));
          throw new Error(
            resp.status === 404
              ? 'Session API not found (404). The self-assessment endpoint may not be deployed.'
              : `Unexpected response (${resp.status}) from session API.`
          );
        }

        const data = await resp.json();
        if (!resp.ok || !data.success) {
          throw new Error(data.error || 'Session not found');
        }

        if (data.session.status === 'completed') {
          // Session is already finished — no reflection page exists any more;
          // the reflection report renders inside the supervisor reports flow.
          router.replace(`/candidate/dashboard`);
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
      onSubmitted={() => router.replace(`/candidate/dashboard`)}
    />
  );
}
