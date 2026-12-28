// pages/api/candidate/training-assignments.js
// GET   — list the authenticated candidate's training assignments
// PATCH — mark an assignment 'in_progress' or 'completed' (with optional notes)
//
// Candidate can only act on their own rows.

import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'PATCH') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      return res.status(500).json({ success: false, error: 'Server configuration error' });
    }
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: userData, error: userError } = await serviceClient.auth.getUser(token);
    if (userError || !userData?.user) {
      return res.status(401).json({ success: false, error: 'Invalid token' });
    }
    const candidateId = userData.user.id;

    if (req.method === 'GET') {
      const { data, error } = await serviceClient
        .from('training_assignments')
        .select('*')
        .eq('candidate_id', candidateId)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) return res.status(500).json({ success: false, error: error.message });
      const assignments = data || [];
      const openCount = assignments.filter((a) => a.status !== 'completed' && a.status !== 'cancelled').length;
      return res.status(200).json({ success: true, assignments, openCount });
    }

    // PATCH
    const { id, action, notes } = req.body || {};
    if (!id || !action) {
      return res.status(400).json({ success: false, error: 'Missing id or action' });
    }
    if (!['start', 'complete'].includes(action)) {
      return res.status(400).json({ success: false, error: 'Unsupported action' });
    }

    const { data: existing, error: fetchError } = await serviceClient
      .from('training_assignments')
      .select('id, candidate_id, status')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) return res.status(500).json({ success: false, error: fetchError.message });
    if (!existing) return res.status(404).json({ success: false, error: 'Assignment not found' });
    if (existing.candidate_id !== candidateId) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const now = new Date().toISOString();
    const update = { updated_at: now };

    if (action === 'start') {
      if (existing.status === 'completed' || existing.status === 'cancelled') {
        return res.status(409).json({ success: false, error: `Cannot start a ${existing.status} assignment` });
      }
      update.status = 'in_progress';
    } else {
      if (existing.status === 'cancelled') {
        return res.status(409).json({ success: false, error: 'Cannot complete a cancelled assignment' });
      }
      update.status = 'completed';
      update.completed_at = now;
      update.completion_notes = notes !== undefined && notes !== null ? String(notes) : null;
    }

    const { data: updated, error: updateError } = await serviceClient
      .from('training_assignments')
      .update(update)
      .eq('id', id)
      .select('*')
      .single();

    if (updateError) return res.status(500).json({ success: false, error: updateError.message });
    return res.status(200).json({ success: true, assignment: updated });
  } catch (err) {
    console.error('[candidate training-assignments] fatal:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Internal server error' });
  }
}
