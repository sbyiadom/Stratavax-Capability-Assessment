// pages/api/candidate/self-assessment/session/[sessionId].js
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const token = authHeader.split(' ')[1];

    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    const { sessionId } = req.query;
    if (!sessionId) {
      return res.status(400).json({ error: 'sessionId required' });
    }

    const { data, error } = await supabaseAdmin
      .from('assessment_sessions')
      .select('id, assessment_id, assessment_type_id, mode, status, started_at')
      .eq('id', sessionId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Session not found' });

    return res.status(200).json({ success: true, session: data });
  } catch (err) {
    console.error('[self-assessment session fetch] error:', err);
    return res.status(500).json({ error: err.message || 'Internal error' });
  }
}
