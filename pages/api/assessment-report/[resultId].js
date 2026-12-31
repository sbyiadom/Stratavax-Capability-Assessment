// pages/api/assessment-report/[resultId].js
// FINAL PRODUCTION CLEAN VERSION — with Phase 6 competency summary embedded.
// 2026-12-31: Adds confidence interval (68% range) and reliability gating flags.

import { createClient } from '@supabase/supabase-js';
import {
  generateCompetencyNarrative,
  generateSupervisorImplication as generateCompetencySupervisorImplication,
} from '../../../utils/competencyNarrative';

function getReportData(result) {
  const raw = result?.report_data;
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
  }
  return {};
}

function normalizeCategoryScores(result) {
  const reportData = getReportData(result);
  const rawCategories = result?.category_scores || reportData?.category_scores || reportData?.categoryScores || reportData?.categoryBreakdown || [];

  if (rawCategories && typeof rawCategories === 'object' && !Array.isArray(rawCategories)) {
    return Object.entries(rawCategories).map(([category, data]) => ({
      category, name: category,
      percentage: Math.round(Number(data?.percentage || data?.score || 0)),
      score: Number(data?.score || data?.earned || 0),
      maxScore: Number(data?.maxScore || data?.maxPossible || data?.total || data?.max || 100)
    }));
  }
  if (Array.isArray(rawCategories)) {
    return rawCategories.map((cat) => ({
      category: cat.category || cat.name || '',
      name: cat.name || cat.category || '',
      percentage: Math.round(Number(cat.percentage || cat.score || 0)),
      score: Number(cat.score || cat.earned || 0),
      maxScore: Number(cat.maxScore || cat.maxPossible || cat.total || cat.max || 100)
    }));
  }
  return [];
}

const DISCRIMINATION_THRESHOLDS = { LOW: 5, MODERATE: 10 };

function safeNum(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function round1(value) { return Math.round(safeNum(value, 0) * 10) / 10; }

function computeStddev(values) {
  if (!Array.isArray(values) || values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
  return Math.sqrt(variance);
}

function classifyDiscrimination(sd) {
  if (sd < DISCRIMINATION_THRESHOLDS.LOW) return 'low';
  if (sd < DISCRIMINATION_THRESHOLDS.MODERATE) return 'moderate';
  return 'good';
}

async function buildCompetencySummary(serviceClient, candidateId, assessmentId, candidateName, assessmentTitle) {
  try {
    const { data: candidateRows, error: candidateError } = await serviceClient
      .from('candidate_competency_scores')
      .select('competency_id, raw_score, max_possible, percentage, classification, question_count')
      .eq('candidate_id', candidateId)
      .eq('assessment_id', assessmentId);

    if (candidateError || !candidateRows || candidateRows.length === 0) {
      return { mode: 'single', hasCompetencies: false, candidateId, assessmentId, competencies: [], narrative: null, message: 'No competency scores are available for this assessment.' };
    }

    const competencyIds = candidateRows.map((r) => r.competency_id);
    const { data: competencyMeta } = await serviceClient
      .from('competencies')
      .select('id, name, category, display_order')
      .in('id', competencyIds);

    const metaMap = {};
    (competencyMeta || []).forEach((c) => { metaMap[c.id] = c; });

    const { data: cohortRows } = await serviceClient
      .from('candidate_competency_scores')
      .select('competency_id, candidate_id, percentage')
      .eq('assessment_id', assessmentId);

    const cohortByCompetency = {};
    (cohortRows || []).forEach((row) => {
      const key = row.competency_id;
      if (!cohortByCompetency[key]) cohortByCompetency[key] = [];
      cohortByCompetency[key].push(safeNum(row.percentage, 0));
    });

    const competencies = candidateRows.map((row) => {
      const meta = metaMap[row.competency_id] || { name: 'Unknown', category: null, display_order: 999 };
      const cohort = cohortByCompetency[row.competency_id] || [];
      const cohortMin = cohort.length > 0 ? Math.min(...cohort) : null;
      const cohortMax = cohort.length > 0 ? Math.max(...cohort) : null;
      const cohortMean = cohort.length > 0 ? round1(cohort.reduce((a, b) => a + b, 0) / cohort.length) : null;
      const cohortSd = cohort.length >= 2 ? round1(computeStddev(cohort)) : null;
      
      const candidatePct = safeNum(row.percentage, 0);
      const discrimination = cohortSd !== null ? classifyDiscrimination(cohortSd) : null;
      const isReliable = discrimination !== 'low' && cohort.length >= 5;

      // 2026-12-31: Confidence Interval (68% range = mean ± 1 SE)
      const se = (cohortSd !== null && cohort.length > 0) ? round1(cohortSd / Math.sqrt(cohort.length)) : null;
      const ci68Low = (cohortMean !== null && se !== null) ? round1(Math.max(0, cohortMean - se)) : null;
      const ci68High = (cohortMean !== null && se !== null) ? round1(Math.min(100, cohortMean + se)) : null;

      const percentile = (cohort.length > 0 && isReliable)
        ? Math.round((cohort.filter((v) => v <= candidatePct).length / cohort.length) * 100)
        : null;

      return {
        competencyId: row.competency_id,
        name: meta.name,
        category: meta.category,
        displayOrder: meta.display_order ?? 999,
        rawScore: safeNum(row.raw_score, 0),
        maxPossible: safeNum(row.max_possible, 0),
        percentage: round1(row.percentage),
        classification: row.classification || null,
        questionCount: safeNum(row.question_count, 0),
        cohort: {
          n: cohort.length,
          min: cohortMin !== null ? round1(cohortMin) : null,
          max: cohortMax !== null ? round1(cohortMax) : null,
          mean: cohortMean,
          stddev: cohortSd,
          se,
          ci68Low,
          ci68High,
          discrimination,
          reliable: isReliable,
          percentile,
        },
      };
    });

    competencies.sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));

    let narrative = null;
    try {
      const narrativeBase = generateCompetencyNarrative({
        competencyScores: competencies.map((c) => ({ name: c.name, percentage: c.percentage, classification: c.classification })),
        candidateName: candidateName || 'This candidate',
        assessmentTitle: assessmentTitle || 'this assessment',
      });
      const supervisorImplication = generateCompetencySupervisorImplication({
        topCompetency: narrativeBase.topCompetency,
        bottomCompetency: narrativeBase.bottomCompetency,
        signal: narrativeBase.signal,
      });
      narrative = { ...narrativeBase, supervisorImplication };
    } catch (e) { narrative = null; }

    return { mode: 'single', hasCompetencies: true, candidateId, assessmentId, competencies, narrative };
  } catch (error) {
    console.error('[Assessment Report] buildCompetencySummary threw:', error);
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ success: false, error: 'Method not allowed' });

  try {
    const { resultId } = req.query;
    const cleanResultId = String(resultId || '').trim();
    if (!cleanResultId) return res.status(400).json({ success: false, error: 'Missing resultId' });

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseKey) return res.status(500).json({ success: false, error: 'Server configuration error' });

    const serviceClient = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.replace('Bearer ', '').trim() : null;
    if (!token) return res.status(401).json({ success: false, error: 'Unauthorized: No token provided' });

    const { data: userData, error: authError } = await serviceClient.auth.getUser(token);
    if (authError || !userData?.user) return res.status(401).json({ success: false, error: 'Unauthorized: Invalid token' });

    const { data: result, error: resultError } = await serviceClient.from('assessment_results').select('*').eq('id', cleanResultId).maybeSingle();
    if (resultError || !result) return res.status(404).json({ success: false, error: 'Result not found' });

    let candidateProfile = null;
    if (result.user_id) {
      const { data } = await serviceClient.from('candidate_profiles').select('id, full_name, email, university, programme, graduation_year, preferred_department').eq('id', result.user_id).maybeSingle();
      candidateProfile = data || null;
    }

    let assessment = null, assessmentType = null;
    if (result.assessment_id) {
      const { data: aRow } = await serviceClient.from('assessments').select('id, title, assessment_type_id').eq('id', result.assessment_id).maybeSingle();
      if (aRow) {
        assessment = aRow;
        if (aRow.assessment_type_id) {
          const { data: tRow } = await serviceClient.from('assessment_types').select('id, code, name').eq('id', aRow.assessment_type_id).maybeSingle();
          assessmentType = tRow || null;
        }
      }
    }

    const assessmentTitle = String(assessment?.title || '').toLowerCase().trim();
    const assessmentCode = String(assessmentType?.code || '').toLowerCase().trim();
    const assessmentTypeName = String(assessmentType?.name || '').toLowerCase().trim();
    const isNationalService = result.assessment_id === 'bdb9d46e-9fac-4d00-8478-1f649e7ac600' || assessmentCode.includes('national') || assessmentTypeName.includes('national service') || assessmentTitle.includes('national service') || assessmentTitle.includes('nationalservice') || assessmentTitle.includes('service recruitment');

    const reportData = getReportData(result);
    const categoryScores = normalizeCategoryScores(result);

    let workplaceSubCategories = [], intellectualSubCategories = [];
    if (isNationalService && Array.isArray(categoryScores)) {
      const workplaceKeywords = ['Safety', 'Technical', 'Communication', 'Teamwork', 'Ownership', 'Integrity', 'Professional', 'Work Ethic', 'Workplace'];
      const intellectualKeywords = ['Learning', 'Problem Solving', 'Troubleshooting', 'Logical', 'Numerical', 'Measurement', 'Engineering', 'Critical', 'Analytical'];
      categoryScores.forEach(cat => {
        const name = cat.category || '';
        if (workplaceKeywords.some(k => name.includes(k))) workplaceSubCategories.push(cat);
        else intellectualSubCategories.push(cat);
      });
    }

    const workplaceReadiness = Number(reportData?.dimensions?.workplaceReadiness ?? reportData?.scores?.workplace ?? result.workplace_readiness ?? 0);
    const intellectualCapability = Number(reportData?.dimensions?.intellectualCapability ?? reportData?.scores?.intellectual ?? result.intellectual_capability ?? 0);
    let overallScore = Number(reportData?.dimensions?.overallScore ?? reportData?.scores?.overall ?? reportData?.overallScore ?? result.percentage_score ?? 0);

    if (overallScore === 0 && categoryScores.length > 0) {
      const valid = categoryScores.map(c => Number(c.percentage || 0)).filter(s => s > 0);
      if (valid.length > 0) overallScore = Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);
    }
    if (overallScore === 0 && (workplaceReadiness > 0 || intellectualCapability > 0)) overallScore = Math.round((workplaceReadiness + intellectualCapability) / 2);

    const candidateInfo = {
      fullName: candidateProfile?.full_name || 'Candidate', email: candidateProfile?.email || '',
      university: candidateProfile?.university || '', programme: candidateProfile?.programme || '',
      graduationYear: candidateProfile?.graduation_year || '', preferredDepartment: candidateProfile?.preferred_department || '',
      assessmentDate: result.completed_at ? new Date(result.completed_at).toLocaleDateString() : 'N/A'
    };

    const finalReport = isNationalService ? {
      ...reportData, reportType: 'national_service', candidateInfo,
      dimensions: { workplaceReadiness, intellectualCapability, overallScore },
      scores: { workplace: workplaceReadiness, intellectual: intellectualCapability, overall: overallScore },
      recommendation: { level: result.recommendation || reportData?.recommendation?.level || 'N/A' },
      statistics: { totalQuestions: result.total_questions || result.max_score || 0, totalAnswered: result.answered_questions || result.max_score || 0 },
      category_scores: categoryScores, categoryScores: categoryScores, categoryBreakdown: categoryScores,
      workplaceSubCategories, intellectualSubCategories,
      suggestedPlacement: reportData?.suggestedPlacement || [],
      assessmentName: assessment?.title || 'National Service Assessment'
    } : {
      ...reportData, reportType: 'stratavax', candidateInfo,
      assessmentName: assessment?.title || 'Assessment',
      assessmentType: assessmentType?.code || 'general',
      overallScore, percentage_score: overallScore, score: overallScore,
      categoryScores, category_scores: categoryScores,
      classification: result.classification || reportData.classification || 'Standard Profile',
      riskLevel: result.risk_level || reportData.riskLevel || 'Low',
      total_questions: result.total_questions || result.max_score || 0,
      answered_questions: result.answered_questions || result.max_score || 0,
      executiveSummary: result.executive_summary || reportData.executiveSummary || '',
      supervisorImplication: result.supervisor_implication || reportData.supervisorImplication || ''
    };

    let competencySummary = null;
    if (result.user_id && result.assessment_id && !isNationalService) {
      competencySummary = await buildCompetencySummary(serviceClient, result.user_id, result.assessment_id, candidateProfile?.full_name || 'Candidate', assessment?.title || 'Assessment');
    }

    return res.status(200).json({
      success: true, candidate: candidateProfile,
      result: { ...result, candidate_profiles: candidateProfile, assessments: assessment, assessment_types: assessmentType, workplaceSubCategories, intellectualSubCategories, categoryScores, category_scores: categoryScores, workplace_readiness: workplaceReadiness, intellectual_capability: intellectualCapability, percentage_score: overallScore, overallScore, score: overallScore },
      report: finalReport, isNationalService, assessmentTypeCode: assessmentType?.code || 'general', categoryScores, competencySummary
    });
  } catch (error) {
    console.error('[Assessment Report] Error:', error);
    return res.status(500).json({ success: false, error: error.message || 'Internal server error' });
  }
}
