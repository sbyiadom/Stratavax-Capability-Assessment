// pages/api/candidate/notifications.js
// GET   → { notifications: [...], unreadCount }
// PATCH → { id } or { all: true } to mark read
//
// Reads candidate_notifications for the authenticated candidate.
// Service-role so it bypasses RLS.
//
// Resolves assessment_id on the fly: when a notification row has
// assessment_id = NULL (the email helpers don't pass it), we match
// the row's message/title against the assessments table and fill it in.
// This makes the bell's click deep-link to /assessment/<id> without
// changing any email caller.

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
        .from('candidate_notifications')
        .select('id, assessment_id, type, title, message, is_read, created_at, read_at')
        .eq('candidate_id', candidateId)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) {
        console.error('[API] notifications select error:', error);
        return res.status(500).json({ success: false, error: 'Failed to load notifications' });
      }

      let notifications = data || [];

      // --- Resolve assessment_id where it's null -------------------
      // Load all assessment titles once, then match against each
      // notification's message (and fallback: title).
      const needsResolve = notifications.some((n) => !n.assessment_id);
      if (needsResolve) {
        const { data: assessments, error: aErr } = await serviceClient
          .from('assessments')
          .select('id, title');

        if (!aErr && assessments?.length) {
          // Longest titles first so "General Judgment Assessment"
          // matches before "General Assessment".
          const titles = assessments
            .filter((a) => a.title)
            .sort((a, b) => b.title.length - a.title.length);

          notifications = notifications.map((n) => {
            if (n.assessment_id) return n;
            const haystack = `${n.message || ''} ${n.title || ''}`;
            const hit = titles.find((a) => haystack.includes(a.title));
            return hit ? { ...n, assessment_id: hit.id } : n;
          });
        }
      }

      const unreadCount = notifications.filter((n) => !n.is_read).length;
      return res.status(200).json({ success: true, notifications, unreadCount });
    }

    // PATCH — mark one or all read
    const { id, all } = req.body || {};
    const now = new Date().toISOString();

    if (all) {
      const { error } = await serviceClient
        .from('candidate_notifications')
        .update({ is_read: true, read_at: now })
        .eq('candidate_id', candidateId)
        .eq('is_read', false);

      if (error) {
        console.error('[API] notifications mark-all error:', error);
        return res.status(500).json({ success: false, error: 'Failed to update notifications' });
      }
      return res.status(200).json({ success: true });
    }

    if (!id) {
      return res.status(400).json({ success: false, error: 'Missing id' });
    }

    const { error } = await serviceClient
      .from('candidate_notifications')
      .update({ is_read: true, read_at: now })
      .eq('id', id)
      .eq('candidate_id', candidateId);

    if (error) {
      console.error('[API] notifications mark-one error:', error);
      return res.status(500).json({ success: false, error: 'Failed to update notification' });
    }

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('[API] notifications error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Internal server error' });
  }
}
