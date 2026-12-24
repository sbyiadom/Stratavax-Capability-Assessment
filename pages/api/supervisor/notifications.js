// pages/api/supervisor/notifications.js
// GET   → { notifications: [...], unreadCount }
// PATCH → { id } or { all: true } to mark read
//
// Reads supervisor_notifications for the authenticated supervisor.
// Service-role so it bypasses RLS.
//
// Table shape notes:
//  - recipient column is supervisor_id (not user_id; user_id = the candidate)
//  - unread state is status = 'unread' (varchar), not is_read boolean
//  - no title column — the bell derives a heading from message / linked ids
//  - result_id → report deep-link; assessment_id → assessment deep-link;
//    user_id → candidate detail page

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
    const supervisorId = userData.user.id;

    if (req.method === 'GET') {
      const { data, error } = await serviceClient
        .from('supervisor_notifications')
        .select('id, user_id, assessment_id, result_id, message, status, created_at, read_at')
        .eq('supervisor_id', supervisorId)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) {
        console.error('[API] supervisor notifications select error:', error);
        return res.status(500).json({ success: false, error: 'Failed to load notifications' });
      }

      const rows = data || [];

      // Enrich with candidate name (user_id → candidate_profiles.full_name)
      // so the bell can show "Alice completed …" without a second client call.
      const candidateIds = [...new Set(rows.map((r) => r.user_id).filter(Boolean))];
      let candidateNames = {};
      if (candidateIds.length > 0) {
        const { data: profs } = await serviceClient
          .from('candidate_profiles')
          .select('id, full_name')
          .in('id', candidateIds);
        (profs || []).forEach((p) => { candidateNames[p.id] = p.full_name; });
      }

      const notifications = rows.map((r) => ({
        ...r,
        is_read: r.status !== 'unread',
        candidate_name: r.user_id ? candidateNames[r.user_id] || null : null,
      }));

      const unreadCount = notifications.filter((n) => !n.is_read).length;
      return res.status(200).json({ success: true, notifications, unreadCount });
    }

    // PATCH — mark one or all read
    const { id, all } = req.body || {};
    const now = new Date().toISOString();

    if (all) {
      const { error } = await serviceClient
        .from('supervisor_notifications')
        .update({ status: 'read', read_at: now })
        .eq('supervisor_id', supervisorId)
        .eq('status', 'unread');

      if (error) {
        console.error('[API] supervisor notifications mark-all error:', error);
        return res.status(500).json({ success: false, error: 'Failed to update notifications' });
      }
      return res.status(200).json({ success: true });
    }

    if (!id) {
      return res.status(400).json({ success: false, error: 'Missing id' });
    }

    const { error } = await serviceClient
      .from('supervisor_notifications')
      .update({ status: 'read', read_at: now })
      .eq('id', id)
      .eq('supervisor_id', supervisorId);

    if (error) {
      console.error('[API] supervisor notifications mark-one error:', error);
      return res.status(500).json({ success: false, error: 'Failed to update notification' });
    }

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('[API] supervisor notifications error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Internal server error' });
  }
}
