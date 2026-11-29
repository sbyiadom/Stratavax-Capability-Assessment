// pages/api/admin/supervisors/clear-assignments.js
// FINAL WORKING VERSION (with batch support)

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Clear one candidate's assignments. Throws on failure so the caller can
// record per-candidate results.
async function clearOne(supabase, candidateId) {
  // Delete from candidate_supervisors
  const { error: deleteError } = await supabase
    .from('candidate_supervisors')
    .delete()
    .eq('candidate_id', candidateId);

  if (deleteError) throw deleteError;

  // Update candidate_profiles
  const { error: updateError } = await supabase
    .from('candidate_profiles')
    .update({ supervisor_id: null, updated_at: new Date().toISOString() })
    .eq('id', candidateId);

  if (updateError) throw updateError;
}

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
      console.error('[Clear Assignments API] Auth error:', userError);
      return res.status(401).json({ success: false, error: 'Invalid token' });
    }

    const { candidateId, candidateIds } = req.body || {};

    // Resolve target list + batch flag
    let ids = [];
    let isBatch = false;
    if (Array.isArray(candidateIds) && candidateIds.length > 0) {
      ids = [...new Set(candidateIds.filter(Boolean))];
      isBatch = true;
    } else if (candidateId) {
      ids = [candidateId];
    }

    if (ids.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'candidateId or candidateIds is required'
      });
    }

    // ---- Single-candidate path (unchanged response shape) ----
    if (!isBatch) {
      console.log('[Clear Assignments API] Clearing for candidate:', ids[0]);
      try {
        await clearOne(supabase, ids[0]);
        console.log('[Clear Assignments API] Successfully cleared for candidate:', ids[0]);
        return res.status(200).json({
          success: true,
          message: 'All supervisor assignments cleared successfully'
        });
      } catch (err) {
        console.error('[Clear Assignments API] Clear error:', err);
        return res.status(500).json({
          success: false,
          error: err.message || 'Failed to clear assignments'
        });
      }
    }

    // ---- Batch path: per-candidate results ----
    console.log('[Clear Assignments API] Batch clearing for', ids.length, 'candidate(s)');

    const results = [];
    for (const id of ids) {
      try {
        await clearOne(supabase, id);
        results.push({ candidateId: id, success: true });
      } catch (err) {
        console.error('[Clear Assignments API] Batch item failed:', id, err);
        results.push({
          candidateId: id,
          success: false,
          error: err.message || 'Unknown error'
        });
      }
    }

    const failed = results.filter((r) => !r.success);
    console.log(
      '[Clear Assignments API] Batch complete:',
      results.length - failed.length,
      'succeeded,',
      failed.length,
      'failed'
    );

    return res.status(failed.length ? 207 : 200).json({
      success: failed.length === 0,
      results
    });

  } catch (error) {
    console.error('[Clear Assignments API] Error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server error'
    });
  }
}
