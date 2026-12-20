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
    async function load() {
      if (!sessionId) return;
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { router.push('/login'); return; }

        const { data, error } = await supabase
          .from('assessment_sessions')
          .select('id, assessment_id, assessment_type_id, mode, status')
          .eq('id', sessionId)
          .eq('user_id', user.id)
          .maybeSingle();

        if (error || !data) throw new Error('Session not found');
        if (data.status === 'completed') {
          router.replace(`/candidate/self-assessment/report/${sessionId}`);
          return;
        }
        setSession(data);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [sessionId, router]);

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
