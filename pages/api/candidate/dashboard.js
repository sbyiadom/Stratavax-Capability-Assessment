// pages/api/candidate/dashboard.js - DYNAMIC SECTIONS + self-assessment KPI exclusion
// Adds a `sections` array per assessment card, queried from unique_questions.
// Self-assessment template rows are excluded from the supervised KPI / card list
// (they live in the separate Self-Assessments section on the dashboard).

import { createClient } from '@supabase/supabase-js';

const PRACTICAL_ASSESSMENT_IDS = [
  'c2bc4994-1c4a-4094-a763-8d9d560b759e',
  '243275ec-9bb5-43ce-9f02-1111b2ca66e0',
  'a6000077-095d-4115-bc4e-5936fce953e9',
  '928f81fc-35ea-40ac-83cb-7c3a0c1c18dc'
];

const NATIONAL_SERVICE_ASSESSMENT_ID = 'bdb9d46e-9fac-4d00-8478-1f649e7ac600';

// Self-assessment template type id (Career Readiness Reflection) — excluded from KPI
// and the supervised card list. The dashboard's Self-Assessments section lists
// these separately via /api/candidate/self-assessments.
const SELF_ASSESSMENT_TYPE_ID = 29;

const ASSESSMENT_TYPE_CODE_MAP = {
  '17003efb-923f-49a5-bdeb-e4996c864a87': 'general',
  'd09953bf-59cd-40ed-a9bb-308c3b5cfb7d': 'leadership',
  '42c1cb06-4574-4d31-8463-0147ff2a0737': 'cognitive',
  'b9a372a1-28b4-440f-bf9a-bfb9211395aa': 'technical',
  '24cd4e02-e43d-4228-beec-513886035c7f': 'personality',
  'ab4bb0b3-011e-4d37-9c08-60c60b15e88f': 'performance',
  '671bf00f-46cc-46f5-a217-d5a90dafb9b6': 'behavioral',
  '192996c5-2ff4-4767-80c9-4af03aaf1b7e': 'manufacturing_technical',
  '9f138960-671d-4edd-8044-c7d0a95cbbe9': 'cultural',
  '49980cc1-eb63-432b-895c-951722cfcc24': 'strategic_leadership',
  '232f7ff8-60b8-4223-81c6-4917a5fb12a3': 'manufacturing_baseline',
  'bdb9d46e-9fac-4d00-8478-1f649e7ac600': 'national_service',
  'c2bc4994-1c4a-4094-a763-8d9d560b759e': 'practical_mechanical',
  '243275ec-9bb5-43ce-9f02-1111b2ca66e0': 'practical_electrical',
  'a6000077-095d-4115-bc4e-5936fce953e9': 'practical_quality',
  '928f81fc-35ea-40ac-83cb-7c3a0c1c18dc': 'practical_logistics'
};

const ASSESSMENT_TITLE_MAP = {
  '17003efb-923f-49a5-bdeb-e4996c864a87': 'General Assessment',
  'd09953bf-59cd-40ed-a9bb-308c3b5cfb7d': 'Leadership Assessment',
  '42c1cb06-4574-4d31-8463-0147ff2a0737': 'Cognitive Ability Assessment',
  'b9a372a1-28b4-440f-bf9a-bfb9211395aa': 'Technical Competence Assessment',
  '24cd4e02-e43d-4228-beec-513886035c7f': 'Personality Assessment',
  'ab4bb0b3-011e-4d37-9c08-60c60b15e88f': 'Performance Assessment',
  '671bf00f-46cc-46f5-a217-d5a90dafb9b6': 'Behavioral & Soft Skills Assessment',
  '192996c5-2ff4-4767-80c9-4af03aaf1b7e': 'Manufacturing Technical Skills Assessment',
  '9f138960-671d-4edd-8044-c7d0a95cbbe9': 'Cultural & Attitudinal Fit Assessment',
  '49980cc1-eb63-432b-895c-951722cfcc24': 'Strategic Leadership Assessment',
  '232f7ff8-60b8-4223-81c6-4917a5fb12a3': 'Manufacturing Baseline Assessment',
  'bdb9d46e-9fac-4d00-8478-1f649e7ac600': 'National Service Recruitment Assessment',
  'c2bc4994-1c4a-4094-a763-8d9d560b759e': 'Mechanical Technical Assessment',
  '243275ec-9bb5-43ce-9f02-1111b2ca66e0': 'Electrical Technical Assessment',
  'a6000077-095d-4115-bc4e-5936fce953e9': 'Quality Assurance Assessment',
  '928f81fc-35ea-40ac-83cb-7c3a0c1c18dc': 'Logistics & Supply Chain Assessment'
};

const PRACTICAL_DEFAULTS = {
  questionCount: 40,
  timeLimitMinutes: 90,
  attemptsAllowed: 1
};

// ============================================================
// Load all section names per assessment_type_id from unique_questions.
// Returns a map: { [assessment_type_id]: [{ name, category, questionCount }] }
// ============================================================
async function loadSectionsByAssessmentType(serviceClient, typeIds) {
  const uniqueTypeIds = [...new Set((typeIds || []).filter(Boolean))];
  if (uniqueTypeIds.length === 0) return {};

  const { data, error } = await serviceClient
    .from('unique_questions')
    .select('assessment_type_id, section, category')
    .in('assessment_type_id', uniqueTypeIds);

  if (error) {
    console.error('[API] Section load error:', error);
    return {};
  }

  const sectionsByType = {};
  (data || []).forEach((row) => {
    const tid = row.assessment_type_id;
    if (!sectionsByType[tid]) sectionsByType[tid] = new Map();
    const key = row.section || 'General';
    const existing = sectionsByType[tid].get(key);
    if (existing) {
      existing.questionCount += 1;
    } else {
      sectionsByType[tid].set(key, {
        name: key,
        category: row.category || null,
        questionCount: 1,
      });
    }
  });

  const result = {};
  for (const tid of Object.keys(sectionsByType)) {
    result[tid] = Array.from(sectionsByType[tid].values())
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  return result;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      console.error('[API] Missing environment variables');
      return res.status(500).json({ success: false, error: 'Server configuration error' });
    }

    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false }
    });

    const { data: userData, error: userError } = await serviceClient.auth.getUser(token);
    if (userError || !userData?.user) {
      console.error('[API] Auth error:', userError);
      return res.status(401).json({ success: false, error: 'Invalid token' });
    }

    const userId = userData.user.id;

    // STEP 1: Candidate profile
    const { data: profile } = await serviceClient
      .from('candidate_profiles')
      .select('full_name')
      .eq('id', userId)
      .maybeSingle();

    const candidateName = profile?.full_name || userData.user.user_metadata?.full_name || 'Candidate';

    // STEP 2: Candidate assessments — SUPERVISED ONLY (exclude self-assessment type)
    let { data: candidateAssessments, error: caError } = await serviceClient
      .from('candidate_assessments')
      .select('*')
      .eq('user_id', userId)
      .neq('assessment_type_id', SELF_ASSESSMENT_TYPE_ID);

    if (caError) {
      console.error('[API] Candidate assessments error:', caError);
      return res.status(500).json({
        success: false,
        error: 'Failed to load assessments',
        details: caError.message
      });
    }

    // Ensure practical assessments exist
    const existingAssessmentIds = new Set((candidateAssessments || []).map(ca => ca.assessment_id));
    const missingPracticalIds = PRACTICAL_ASSESSMENT_IDS.filter(id => !existingAssessmentIds.has(id));

    if (missingPracticalIds.length > 0) {
      console.log('[API] Adding missing practical assessments for user:', userId);

      const { data: assessmentsData } = await serviceClient
        .from('assessments')
        .select('id, assessment_type_id')
        .in('id', missingPracticalIds);

      const assessmentTypeMap = {};
      (assessmentsData || []).forEach(a => {
        assessmentTypeMap[a.id] = a.assessment_type_id;
      });

      const insertData = missingPracticalIds.map(assessmentId => ({
        user_id: userId,
        assessment_id: assessmentId,
        assessment_type_id: assessmentTypeMap[assessmentId] || null,
        status: 'blocked',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }));

      if (insertData.length > 0) {
        const { error: insertError } = await serviceClient
          .from('candidate_assessments')
          .insert(insertData);

        if (insertError) {
          console.error('[API] Error inserting practical assessments:', insertError);
        } else {
          const { data: refreshedData } = await serviceClient
            .from('candidate_assessments')
            .select('*')
            .eq('user_id', userId)
            .neq('assessment_type_id', SELF_ASSESSMENT_TYPE_ID);

          candidateAssessments = refreshedData || [];
        }
      }
    }

    if (!candidateAssessments || candidateAssessments.length === 0) {
      return res.status(200).json({
        success: true,
        candidateName,
        assessmentTypes: [],
        assessmentCards: [],
        stats: { total: 0, completed: 0, ready: 0, inProgress: 0, blocked: 0 }
      });
    }

    // STEP 3: Assessment details
    const assessmentIds = candidateAssessments.map(ca => ca.assessment_id).filter(Boolean);

    let assessmentDataMap = {};

    if (assessmentIds.length > 0) {
      const { data: assessments, error: aError } = await serviceClient
        .from('assessments')
        .select('id, title, description, assessment_type_id, expires_at')
        .in('id', assessmentIds);

      if (!aError && assessments) {
        assessments.forEach(a => {
          assessmentDataMap[a.id] = a;
        });
      } else if (aError) {
        console.error('[API] Error fetching assessments:', aError);
      }
    }

    const missingAssessmentIds = assessmentIds.filter(
      assessmentId => !assessmentDataMap[assessmentId]
    );

    if (missingAssessmentIds.length > 0) {
      console.warn('[Candidate Dashboard API] Assessment IDs not found:', missingAssessmentIds);
    }

    // STEP 4: Assessment types
    let typeMap = {};
    const typeIds = Object.values(assessmentDataMap).map(a => a.assessment_type_id).filter(Boolean);

    if (typeIds.length > 0) {
      const { data: types, error: tError } = await serviceClient
        .from('assessment_types')
        .select('id, code, name, question_count, time_limit_minutes')
        .in('id', typeIds);

      if (!tError && types) {
        types.forEach(t => {
          typeMap[t.id] = t;
        });
      }
    }

    // STEP 4.5: Load sections dynamically for all assessment types in play
    const sectionsByType = await loadSectionsByAssessmentType(serviceClient, typeIds);

    // STEP 5: Build cards
    const cards = candidateAssessments.map(ca => {
      const assessmentData = assessmentDataMap[ca.assessment_id] || {};
      const type = typeMap[assessmentData.assessment_type_id] || {};

      const typeCode = ASSESSMENT_TYPE_CODE_MAP[ca.assessment_id] || type.code || 'general';

      const databaseTitle = typeof assessmentData?.title === 'string'
        ? assessmentData.title.trim()
        : '';

      const mappedTitle = ASSESSMENT_TITLE_MAP[ca.assessment_id] || '';

      const resolvedTypeName = typeof type?.name === 'string'
        ? type.name.trim()
        : '';

      const title = databaseTitle || mappedTitle || resolvedTypeName || 'Assessment';

      let status = ca.status || 'blocked';
      if (ca.status === 'completed' || ca.result_id) {
        status = 'completed';
      }

      const isNationalService = typeCode === 'national_service' || ca.assessment_id === NATIONAL_SERVICE_ASSESSMENT_ID;
      const isPractical = typeCode && typeCode.startsWith('practical_');

      let questionCount;
      let timeLimitMinutes;
      let attemptsAllowed;

      if (isNationalService) {
        questionCount = 80;
        timeLimitMinutes = 90;
        attemptsAllowed = 1;
      } else if (isPractical) {
        questionCount = type.question_count || PRACTICAL_DEFAULTS.questionCount;
        timeLimitMinutes = type.time_limit_minutes || PRACTICAL_DEFAULTS.timeLimitMinutes;
        attemptsAllowed = 1;
      } else {
        questionCount = type.question_count || 100;
        timeLimitMinutes = type.time_limit_minutes || 120;
        attemptsAllowed = 1;
      }

      const fallbackTypeName = typeCode
        .replace(/^practical_/, '')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, char => char.toUpperCase());

      const typeName = resolvedTypeName || mappedTitle || fallbackTypeName;

      const sections = sectionsByType[assessmentData.assessment_type_id] || [];

      return {
        id: ca.assessment_id,
        title: title,
        description: assessmentData.description || 'Complete this assessment to demonstrate your capabilities.',
        typeCode: typeCode,
        typeName: typeName,
        status: status,
        questionCount: questionCount,
        timeLimitMinutes: timeLimitMinutes,
        attemptsAllowed: attemptsAllowed,
        isNationalService: isNationalService,
        expires_at: assessmentData.expires_at || null,
        completedAt: ca.completed_at || null,
        unblockedAt: ca.unblocked_at || null,
        resultId: ca.result_id || null,
        sections: sections
      };
    });

    const sortOrder = { 'unblocked': 0, 'in_progress': 1, 'blocked': 2, 'completed': 3 };
    cards.sort((a, b) => {
      const orderA = sortOrder[a.status] !== undefined ? sortOrder[a.status] : 99;
      const orderB = sortOrder[b.status] !== undefined ? sortOrder[b.status] : 99;
      return orderA - orderB;
    });

    const stats = {
      total: cards.length,
      completed: cards.filter(c => c.status === 'completed').length,
      ready: cards.filter(c => c.status === 'unblocked').length,
      inProgress: cards.filter(c => c.status === 'in_progress').length,
      blocked: cards.filter(c => c.status === 'blocked').length
    };

    return res.status(200).json({
      success: true,
      candidateName,
      assessmentCards: cards,
      stats
    });

  } catch (error) {
    console.error('[API] Error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server error',
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
}
