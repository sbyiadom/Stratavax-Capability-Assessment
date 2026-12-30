// utils/profileCommentary.js
// Generates a profile-level commentary paragraph for a report.
// Uses the existing section narrative banks (utils/sectionNarratives) so the
// commentary names the actual sections and uses their definitions and
// implications — not generic "strongest / weakest" labels.
//
// Produces:
//   1. Shape lead-in (flat / varied / spiky) with the spread
//   2. Strength sentence — top section's name + its sectionSummaries entry
//   3. Development sentence — weakest section's name + its sectionSummaries entry
//   4. Decision sentence — genericImplications[weakBand]
//   5. Reliability note — cohort n + discrimination (when available)

import {
  getBandKey,
  pickNarrative,
  getSectionDefinition,
} from './sectionNarratives';

function bandToImplicationKey(band) {
  // sectionNarratives uses 'capable' for the mid band; scoring may use 'adequate'.
  if (band === 'adequate') return 'capable';
  if (band === 'priority_development') return 'high_risk';
  return band || 'capable';
}

export function generateProfileCommentary({
  normalizedCategoryScores = [],
  competencySummary = null,
  overallScore = 0,
  candidateName = 'The candidate',
  seed = 'profile',
} = {}) {
  if (!Array.isArray(normalizedCategoryScores) || normalizedCategoryScores.length === 0) {
    return null;
  }

  const validScores = normalizedCategoryScores.filter(
    (s) => s && Number.isFinite(Number(s.percentage))
  );
  if (validScores.length === 0) return null;

  const sorted = [...validScores].sort(
    (a, b) => Number(b.percentage) - Number(a.percentage)
  );
  const top = sorted[0];
  const bottom = sorted[sorted.length - 1];

  const topPct = Math.round(Number(top.percentage));
  const bottomPct = Math.round(Number(bottom.percentage));
  const spread = Math.max(0, topPct - bottomPct);

  const shapeLabel =
    spread <= 8 ? 'flat' : spread <= 20 ? 'moderately varied' : 'spiky';
  const shapeClause =
    shapeLabel === 'flat'
      ? `This is a flat profile — performance is consistent across sections (${spread}-point spread).`
      : shapeLabel === 'moderately varied'
      ? `This is a moderately varied profile (${spread}-point spread, ${bottomPct}% to ${topPct}%).`
      : `This is a spiky profile — a ${spread}-point spread, from ${bottomPct}% to ${topPct}%.`;

  // --- Strength sentence, section-specific ---
  const topBand = getBandKey(top.percentage);
  const topDefinition = getSectionDefinition(top.category);
  const topSummary = pickNarrative(top.category, topBand, seed, 'summary');
  const strengthClause = [
    `Strongest area: ${top.category} at ${topPct}%${topBand ? ` (${topBand.replace('_', ' ')})` : ''}.`,
    topDefinition ? `${topDefinition}` : '',
    topSummary ? `${topSummary}` : '',
  ].filter(Boolean).join(' ');

  // --- Development sentence, section-specific ---
  const bottomBand = getBandKey(bottom.percentage);
  const bottomDefinition = getSectionDefinition(bottom.category);
  const bottomSummary = pickNarrative(bottom.category, bottomBand, seed, 'summary');
  const devClause = [
    `Development priority: ${bottom.category} at ${bottomPct}%${bottomBand ? ` (${bottomBand.replace('_', ' ')})` : ''}.`,
    bottomDefinition ? `${bottomDefinition}` : '',
    bottomSummary ? `${bottomSummary}` : '',
  ].filter(Boolean).join(' ');

  // --- Decision sentence from genericImplications ---
  const implicationKey = bandToImplicationKey(bottomBand);
  const decisionText = pickNarrative(bottom.category, implicationKey, seed, 'implication');
  const decisionClause = decisionText
    ? `Recommended action: ${decisionText}`
    : '';

  // --- Reliability clause ---
  const comps = competencySummary?.competencies || [];
  const cohortN = comps[0]?.cohort?.n ?? null;
  const lowDisc = comps.filter(
    (c) => String(c?.cohort?.discrimination || '').toLowerCase() === 'low'
  ).length;

  let reliabilityClause = '';
  if (cohortN !== null && cohortN > 0) {
    reliabilityClause = lowDisc >= 2
      ? `Cohort n=${cohortN}; ${lowDisc} of ${comps.length} competencies show low discrimination — treat top-end rankings with caution.`
      : `Cohort n=${cohortN} with adequate discrimination across ${comps.length - lowDisc} of ${comps.length} competencies.`;
  }

  const overallNote =
    Number.isFinite(Number(overallScore)) && Number(overallScore) > 0
      ? `Overall score: ${Math.round(Number(overallScore))}%.`
      : '';

  return [
    shapeClause,
    strengthClause,
    devClause,
    decisionClause,
    overallNote,
    reliabilityClause,
  ]
    .filter(Boolean)
    .join(' ');
}

export default { generateProfileCommentary };
