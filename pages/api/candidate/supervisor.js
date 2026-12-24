// pages/api/candidate/supervisor.js
// Returns the authenticated candidate's linked supervisor (name + email).
// Service-role so it bypasses RLS on supervisor_profiles.

import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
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
    const userId = userData.user.id;

    // Candidate profile → supervisor_id
    const { data: profile, error: profileError } = await serviceClient
      .from('candidate_profiles')
      .select('supervisor_id')
      .eq('id', userId)
      .maybeSingle();

    if (profileError) {
      console.error('[API] supervisor profile error:', profileError);
      return res.status(500).json({ success: false, error: 'Failed to load profile' });
    }

    const supervisorId = profile?.supervisor_id || null;
    if (!supervisorId) {
      return res.status(200).json({ success: true, supervisor: null });
    }

    const { data: sup, error: supError } = await serviceClient
      .from('supervisor_profiles')
      .select('id, full_name, email')
      .eq('id', supervisorId)
      .maybeSingle();

    if (supError) {
      console.error('[API] supervisor lookup error:', supError);
      return res.status(200).json({ success: true, supervisor: null });
    }

    return res.status(200).json({
      success: true,
      supervisor: sup
        ? { id: sup.id, full_name: sup.full_name || 'Your supervisor', email: sup.email || null }
        : null,
    });
  } catch (err) {
    console.error('[API] supervisor error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Internal server error' });
  }
}
