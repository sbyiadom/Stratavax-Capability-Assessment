// pages/api/admin/candidates/resolve-emails.js
// Maps a list of emails to EXISTING registered candidate IDs.
// Does NOT create candidates. Unmatched emails are returned in notFound.
// Read-only. Safe to call repeatedly.

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false }
    });

    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData?.user) {
      return res.status(401).json({ success: false, error: 'Invalid token' });
    }

    // Admin gate
    const { data: profile } = await supabase
      .from('supervisor_profiles')
      .select('id, role, is_active')
      .eq('id', userData.user.id)
      .maybeSingle();

    const role = profile?.role || userData.user.user_metadata?.role || null;
    if (role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Admin access required' });
    }
    if (profile?.is_active === false) {
      return res.status(403).json({ success: false, error: 'Admin account is inactive' });
    }

    const { emails } = req.body || {};
    if (!Array.isArray(emails) || emails.length === 0) {
      return res.status(400).json({ success: false, error: 'emails array is required' });
    }

    const normalized = [...new Set(
      emails.map((e) => String(e || '').trim().toLowerCase()).filter(Boolean)
    )];

    if (normalized.length === 0) {
      return res.status(400).json({ success: false, error: 'No valid emails provided' });
    }
    if (normalized.length > 1000) {
      return res.status(400).json({ success: false, error: 'Maximum 1000 emails per request' });
    }

    // Case-insensitive lookup. Works regardless of stored casing.
    const orClause = normalized.map((e) => `email.ilike.${e}`).join(',');
    const { data: rows, error: queryError } = await supabase
      .from('candidate_profiles')
      .select('id, email, full_name')
      .or(orClause);

    if (queryError) {
      console.error('[Resolve Emails API] Query error:', queryError);
      return res.status(500).json({ success: false, error: queryError.message });
    }

    const found = [];
    const foundEmailSet = new Set();
    for (const row of rows || []) {
      const key = String(row.email || '').trim().toLowerCase();
      if (key && normalized.includes(key)) {
        found.push({ candidateId: row.id, email: row.email, fullName: row.full_name || null });
        foundEmailSet.add(key);
      }
    }

    const notFound = normalized.filter((e) => !foundEmailSet.has(e));

    return res.status(200).json({
      success: true,
      found,
      notFound,
      totalRequested: normalized.length
    });
  } catch (error) {
    console.error('[Resolve Emails API] Error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server error'
    });
  }
}
