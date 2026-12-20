// pages/api/candidate/self-assessments/start.js
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
    const token = authHeader.split(' ')[1];

    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) return res.status(401).json({ error: 'Invalid token' });

    const { assessmentTypeId } = req.body || {};
    if (!assessmentTypeId) return res.status(400).json({ error: 'assessmentTypeId is required' });

    // Verify template is a self-assessment
    const { data: type } = await supabaseAdmin
      .from('assessment_types')
      .select('id, is_self_assessment, retake_cooldown_days')
      .eq('id', assessmentTypeId)
      .maybeSingle();

    if (!type || !type.is_self_assessment) {
      return res.status(400).json({ error: 'Not a self-assessment template' });
    }

    // Cooldown check
    const { data: lastSession } = await supabaseAdmin
      .from('assessment_sessions')
      .select('completed_at')
      .eq('user_id', user.id)
      .eq('assessment_type_id', assessmentTypeId)
      .eq('mode', 'self')
      .eq('status', 'completed')
      .order('completed_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (lastSession?.completed_at) {
      const cooldown = type.retake_cooldown_days ?? 90;
      const next = new Date(new Date(lastSession.completed_at).getTime() + cooldown * 86400000);
      if (new Date() < next) {
        return res.status(429).json({
          error: 'Retake cooldown active',
          nextRetakeAt: next.toISOString(),
        });
      }
    }

    // Find the assessment uuid
    const { data: assessment } = await supabaseAdmin
      .from('assessments')
      .select('id, duration_minutes')
      .eq('assessment_type_id', assessmentTypeId)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!assessment) {
      return res.status(404).json({ error: 'No active assessment found for this template' });
    }

    // Count questions for total_questions
    const { count: totalQuestions } = await supabaseAdmin
      .from('questions')
      .select('id', { count: 'exact', head: true })
      .eq('assessment_id', assessment.id)
      .eq('is_active', true);

    // Create session
    const { data: session, error: sessionErr } = await supabaseAdmin
      .from('assessment_sessions')
      .insert({
        user_id: user.id,
        assessment_id: assessment.id,
        assessment_type_id: assessmentTypeId,
        mode: 'self',
        self_assessment_version: 1,
        status: 'in_progress',
        started_at: new Date().toISOString(),
        total_questions: totalQuestions || 0,
        answered_questions: 0,
        current_question_index: 0,
      })
      .select('id')
      .single();

    if (sessionErr) throw sessionErr;

    return res.status(200).json({
      success: true,
      sessionId: session.id,
      assessmentId: assessment.id,
      totalQuestions: totalQuestions || 0,
    });
  } catch (err) {
    console.error('self-assessment start error', err);
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
}
