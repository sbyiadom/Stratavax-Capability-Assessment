// pages/api/admin/supervisors/assign-multiple.js
// FINAL WORKING VERSION (Includes Email Notifications)

import { createClient } from '@supabase/supabase-js';
import {
  sendSupervisorAssignedToCandidateNotification,
  sendCandidateAssignedToSupervisorNotification
} from '../../../../utils/emailService';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed. Use POST.' });
  }

  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ success: false, error: 'Authorization token required' });
    }

    // ============================================================
    // CREATE SUPABASE CLIENT WITH SERVICE ROLE KEY
    // ============================================================
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      console.error('[Assign API] Missing environment variables');
      return res.status(500).json({
        success: false,
        error: 'Server configuration error: Missing Supabase credentials'
      });
    }

    console.log('[Assign API] Service role key present, creating admin client');

    // Create admin client with service role key
    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false }
    });

    // Verify user (using the admin client)
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData?.user) {
      console.error('[Assign API] Auth error:', userError);
      return res.status(401).json({ success: false, error: 'Invalid or expired token' });
    }

    const { candidateId, candidateIds, supervisorIds, isBulk } = req.body;

    console.log('[Assign API] Request:', {
      candidateId,
      candidateIds,
      supervisorIds,
      isBulk,
      userId: userData.user.id
    });

    // Validate supervisorIds
    const cleanedSupervisorIds = [...new Set((supervisorIds || []).filter(Boolean))];
    if (cleanedSupervisorIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'At least one valid supervisor ID is required'
      });
    }

    // Determine candidates
    let candidateIdList = [];
    if (isBulk && candidateIds) {
      candidateIdList = Array.isArray(candidateIds) ? candidateIds : [candidateIds];
    } else if (candidateId) {
      candidateIdList = [candidateId];
    } else {
      return res.status(400).json({
        success: false,
        error: 'candidateId or candidateIds is required'
      });
    }

    candidateIdList = [...new Set(candidateIdList.filter(Boolean))];

    if (candidateIdList.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No valid candidate IDs provided'
      });
    }

    console.log('[Assign API] Processing candidates:', candidateIdList);
    console.log('[Assign API] Supervisors to assign:', cleanedSupervisorIds);

    // ---- Pre-fetch names once for notifications ----
    const { data: candidateRows } = await supabase
      .from('candidate_profiles')
      .select('id, email, full_name, phone')
      .in('id', candidateIdList);

    const candidateById = new Map();
    for (const row of candidateRows || []) candidateById.set(row.id, row);

    const { data: supervisorRows } = await supabase
      .from('supervisor_profiles')
      .select('id, email, full_name')
      .in('id', cleanedSupervisorIds);

    const supervisorById = new Map();
    for (const row of supervisorRows || []) supervisorById.set(row.id, row);

    const results = [];

    for (const id of candidateIdList) {
      try {
        // Step 1: Delete existing assignments
        const { error: deleteError } = await supabase
          .from('candidate_supervisors')
          .delete()
          .eq('candidate_id', id);

        if (deleteError) {
          console.error('[Assign API] Delete error:', deleteError);
          results.push({ candidateId: id, success: false, error: deleteError.message });
          continue;
        }

        // Step 2: Insert new assignments
        const assignments = cleanedSupervisorIds.map(sid => ({
          candidate_id: id,
          supervisor_id: sid
        }));

        const { error: insertError } = await supabase
          .from('candidate_supervisors')
          .insert(assignments);

        if (insertError) {
          console.error('[Assign API] Insert error:', insertError);
          results.push({ candidateId: id, success: false, error: insertError.message });
          continue;
        }

        // Step 3: Update candidate_profiles with primary supervisor
        const primarySupervisor = cleanedSupervisorIds[0];
        const { error: updateError } = await supabase
          .from('candidate_profiles')
          .update({
            supervisor_id: primarySupervisor,
            updated_at: new Date().toISOString()
          })
          .eq('id', id);

        if (updateError) {
          console.error('[Assign API] Update error:', updateError);
        }

        // === Phase 7C: send notifications ===
        try {
          const candidate = candidateById.get(id);
          const primarySup = supervisorById.get(primarySupervisor);
          const supervisorNames = cleanedSupervisorIds
            .map((sid) => supervisorById.get(sid)?.full_name || supervisorById.get(sid)?.email || sid)
            .filter(Boolean);

          // To candidate
          if (candidate?.email) {
            await sendSupervisorAssignedToCandidateNotification({
              candidateEmail: candidate.email,
              candidateName: candidate.full_name || candidate.email,
              supervisorNames,
              primarySupervisorName: primarySup?.full_name || primarySup?.email || null
            });
          }

          // To each supervisor
          for (const sid of cleanedSupervisorIds) {
            const sup = supervisorById.get(sid);
            if (!sup?.email) continue;
            await sendCandidateAssignedToSupervisorNotification({
              supervisorEmail: sup.email,
              supervisorName: sup.full_name || sup.email,
              candidateName: candidate?.full_name || candidate?.email || 'Candidate',
              candidateEmail: candidate?.email || null,
              candidatePhone: candidate?.phone || null,
              isPrimary: sid === primarySupervisor
            });
          }
        } catch (notifyErr) {
          console.error('[Assign API] Notification error (non-fatal):', id, notifyErr.message);
          console.error(notifyErr.stack);
        }
        // === end Phase 7C ===

        console.log('[Assign API] Success for candidate:', id);
        results.push({ candidateId: id, success: true });

      } catch (err) {
        console.error('[Assign API] Error for', id, ':', err);
        results.push({ candidateId: id, success: false, error: err.message });
      }
    }

    const failedCount = results.filter(r => !r.success).length;

    return res.status(200).json({
      success: failedCount === 0,
      message: failedCount === 0 ? 'All assignments completed successfully' : `${failedCount} failed`,
      results,
      failedCount
    });

  } catch (error) {
    console.error('[Assign API] Fatal error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server error'
    });
  }
}
