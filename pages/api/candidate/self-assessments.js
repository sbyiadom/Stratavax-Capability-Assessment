// pages/api/candidate/self-assessments.js
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
    const token = authHeader.split(' ')[1];

    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) return res.status(401).json({ error: 'Invalid token' });

    const { data: types } = await supabaseAdmin
      .from('assessment_types')
      .select('id, code, name, description, self_assessment_category, self_assessment_description, estimated_minutes, retake_cooldown_days')
      .eq('is_self_assessment', true)
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (!types || types.length === 0) {
      return res.status(200).json({ success: true, items: [] });
    }

    const results = [];
    for (const t of types) {
      const { data: assessment } = await supabaseAdmin
        .from('assessments')
        .select('id, title, duration_minutes')
        .eq('assessment_type_id', t.id)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const { data: latestSession } = await supabaseAdmin
        .from('assessment_sessions')
        .select('id, status, completed_at')
        .eq('user_id', user.id)
        .eq('assessment_type_id', t.id)
        .eq('mode', 'self')
        .order('completed_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      let status = 'not_started';
      let sessionId = null;
      let completedAt = null;
      let canRetake = true;
      let nextRetakeAt = null;

      if (latestSession?.status === 'completed' && latestSession?.completed_at) {
        status = 'completed';
        sessionId = latestSession.id;
        completedAt = latestSession.completed_at;
        const cooldown = t.retake_cooldown_days ?? 90;
        const next = new Date(new Date(completedAt).getTime() + cooldown * 86400000);
        nextRetakeAt = next.toISOString();
        canRetake = new Date() >= next;
      } else if (latestSession?.status === 'in_progress') {
        status = 'in_progress';
        sessionId = latestSession.id;
      }

      results.push({
        typeId: t.id,
        code: t.code,
        name: t.name,
        description: t.self_assessment_description || t.description,
        category: t.self_assessment_category,
        estimatedMinutes: t.estimated_minutes || 15,
        assessmentId: assessment?.id || null,
        status,
        sessionId,
        completedAt,
        canRetake,
        nextRetakeAt,
      });
    }

    return res.status(200).json({ success: true, items: results });
  } catch (err) {
    console.error('self-assessments list error', err);
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
}
