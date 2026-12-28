// pages/supervisor/reports/[resultId].js - COMPLETE
// Phase 9: Added "Email Report to Candidate" button.
// UX polish: replaced native alert()/confirm() with custom modal + toast;
// added Print Report button next to Email CTA.
// Phase 10 (2026-12-28): Retest request workflow —
//   banner on flagged results (riskLevel high / is_valid false),
//   "Request Retest" button, modal (reason + notes),
//   list of existing retest requests, approve/cancel actions.
//   Approve executes reset + email + candidate notification via
//   /api/supervisor/retest-request PATCH.

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../../../supabase/client';
import NationalServiceReport from '../../../components/reports/NationalServiceReport';
import StratavaxReport from '../../../components/reports/StratavaxReport';
import AppLayout from '../../../components/AppLayout';
import { resolveRiskLevel } from '../../../utils/resolveRiskLevel';
import {
  calculateResultScore,
  calculateRecommendation,
  toNumber,
} from '../../../utils/scoring';

const NATIONAL_SERVICE_ASSESSMENT_ID = 'bdb9d46e-9fac-4d00-8478-1f649e7ac600';

const RETEST_REASONS = [
  { value: 'integrity_flag', label: 'Integrity flag (high-risk proctoring result)' },
  { value: 'technical_issue', label: 'Technical issue during assessment' },
  { value: 'supervisor_discretion', label: 'Supervisor discretion' },
  { value: 'other', label: 'Other' },
];

function safeNumber(value, fallback = 0) {
  return toNumber(value, fallback);
}

function getReportDataObject(rawReportData) {
  if (!rawReportData) return {};
  if (typeof rawReportData === 'object') return rawReportData;
  if (typeof rawReportData === 'string') {
    try {
      const parsed = JSON.parse(rawReportData);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch { return {}; }
  }
  return {};
}

function extractBehavioralMatrix(reportData) {
  if (!reportData) return null;
  const proctoring = reportData.proctoring || reportData.behavioral || {};
  if (Object.keys(proctoring).length === 0) return null;
  return {
    totalTime: proctoring.totalTime || '00:00:00',
    avgTimePerQuestion: proctoring.avgTimePerQuestion || 0,
    answerChanges: proctoring.answerChanges || 0,
    tabSwitches: proctoring.tabSwitches || 0,
    violations: proctoring.totalViolations || 0,
    copyPasteAttempts: proctoring.copyPasteAttempts || 0,
    rightClickAttempts: proctoring.rightClickAttempts || 0,
    riskLevel: proctoring.riskLevel || 'Low Risk',
    riskScore: proctoring.riskScore || 0,
    riskFactors: proctoring.riskFactors || [],
    externalUrlsVisited: proctoring.externalUrlsVisited || 0,
    flags: {
      violations: proctoring.totalViolations || 0,
      tabSwitches: proctoring.tabSwitches || 0,
      answerChanges: proctoring.answerChanges || 0
    }
  };
}

function isValidUUID(uuid) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid);
}

function ensureArray(value) {
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined || value === false) return [];
  return [value];
}

function formatDateTime(dateString) {
  if (!dateString) return '—';
  try {
    const d = new Date(dateString);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
      + ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  } catch { return '—'; }
}

function statusBadgeStyle(status) {
  switch (status) {
    case 'pending': return { background: '#fef3c7', color: '#92400e' };
    case 'approved': return { background: '#dcfce7', color: '#166534' };
    case 'completed': return { background: '#e0f2fe', color: '#075985' };
    case 'cancelled': return { background: '#f1f5f9', color: '#64748b' };
    default: return { background: '#f1f5f9', color: '#64748b' };
  }
}

export default function SupervisorReportView() {
  const router = useRouter();
  const { resultId, returnTo } = router.query;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reportData, setReportData] = useState(null);
  const [isNationalService, setIsNationalService] = useState(false);
  const [behavioralMatrix, setBehavioralMatrix] = useState(null);

  // Email State
  const [sharing, setSharing] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // Retest State
  const [retestRequests, setRetestRequests] = useState([]);
  const [loadingRetest, setLoadingRetest] = useState(false);
  const [showRetestModal, setShowRetestModal] = useState(false);
  const [retestReason, setRetestReason] = useState('integrity_flag');
  const [retestNotes, setRetestNotes] = useState('');
  const [submittingRetest, setSubmittingRetest] = useState(false);
  const [processingRequestId, setProcessingRequestId] = useState(null);

  // Toast state
  const [toast, setToast] = useState(null); // { type: 'success' | 'error' | 'info', message: string }

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    if (typeof window !== 'undefined') {
      window.clearTimeout(window.__reportToastTimer);
      window.__reportToastTimer = window.setTimeout(() => {
        setToast(null);
      }, 4000);
    }
  }, []);

  useEffect(() => {
    if (!router.isReady || !resultId) return;
    if (!isValidUUID(resultId)) {
      setError('Invalid report ID format.');
      setLoading(false);
      return;
    }
    fetchReport();
  }, [router.isReady, resultId]);

  useEffect(() => {
    if (!reportData?.result) return;
    const candidateId = reportData.result.user_id || reportData.result.candidate_profiles?.id;
    const assessmentId = reportData.result.assessment_id || reportData.result.assessments?.id;
    if (candidateId && assessmentId) {
      fetchRetestRequests(candidateId, assessmentId);
    }
  }, [reportData]);

  const fetchRetestRequests = async (candidateId, assessmentId) => {
    try {
      setLoadingRetest(true);
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) return;

      const res = await fetch(
        `/api/supervisor/retest-request?candidateId=${candidateId}&assessmentId=${assessmentId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (data.success) {
        setRetestRequests(data.requests || []);
      }
    } catch (err) {
      console.error('[Retest] fetch error:', err);
    } finally {
      setLoadingRetest(false);
    }
  };

  const fetchReport = async () => {
    try {
      setLoading(true);
      setError(null);

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      if (!token) {
        setError('Please sign in to view this report.');
        setLoading(false);
        return;
      }

      const response = await fetch(`/api/assessment-report/${resultId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      let data;
      try {
        data = await response.json();
      } catch (parseError) {
        throw new Error('Invalid response from server');
      }

      if (!response.ok || !data.success) {
        throw new Error(data?.error || 'Failed to load report');
      }

      const result = data.result || {};
      const parsedResultReportData = getReportDataObject(result.report_data);
      let report = data.report || {};

      if (parsedResultReportData && Object.keys(parsedResultReportData).length > 0) {
        report = { ...parsedResultReportData, ...report, report_data: parsedResultReportData };
      }

      const assessmentId = result?.assessment_id || data?.assessment_id || '';
      const assessmentTitle = result?.assessments?.title || report?.assessmentName || data?.assessmentTitle || '';

      const isNS = assessmentId === NATIONAL_SERVICE_ASSESSMENT_ID ||
                   assessmentTitle === 'National Service Recruitment Assessment';

      const profile = result?.candidate_profiles || {};
      const candidateInfo = {
        fullName: profile?.full_name || result?.candidate_name || data?.candidateName || 'Candidate',
        email: profile?.email || '',
        university: profile?.university || 'Not Specified',
        programme: profile?.programme || 'Not Specified',
        assessmentDate: result?.completed_at ? new Date(result?.completed_at).toLocaleDateString() : 'N/A'
      };

      const categoryScores = ensureArray(result?.category_scores || report?.category_scores || report?.categoryScores);
      const strengths = ensureArray(result?.strengths || report?.strengths);
      const weaknesses = ensureArray(result?.weaknesses || report?.weaknesses);
      const recommendations = ensureArray(result?.recommendations || report?.recommendations);
      const riskFactors = ensureArray(result?.risk_factors || report?.riskFactors);

      const scoreInfo = calculateResultScore(result);
      const displayScore = scoreInfo.percentage;

      const recommendation = isNS
        ? calculateRecommendation(displayScore, { assessmentType: 'national_service' })
        : (result?.recommendation || report?.recommendation || calculateRecommendation(displayScore, {
            assessmentType: result?.assessment_type_code || report?.assessment_type_code || '',
          }));

      const matrix = extractBehavioralMatrix(parsedResultReportData || report);

      const reportObject = {
        ...report,
        reportType: isNS ? 'national_service' : 'stratavax',
        candidateName: candidateInfo.fullName,
        candidateInfo: candidateInfo,
        category_scores: categoryScores,
        categoryScores: categoryScores,
        overallScore: displayScore,
        percentage_score: displayScore,
        score: displayScore,
        recommendation: recommendation,
        status: result?.completed_at ? 'Completed' : (result?.status || 'Pending'),
        completed_at: result?.completed_at,
        created_at: result?.created_at,
        total_questions: result?.total_questions || 0,
        answered_questions: result?.answered_questions || 0,
        behavioralMatrix: matrix,
        proctoring: parsedResultReportData?.proctoring || null,
        strengths: strengths,
        weaknesses: weaknesses,
        recommendations: recommendations,
        riskFactors: riskFactors,
        classification: result?.classification || report?.classification || scoreInfo.classification || 'Standard Profile',
        riskLevel: resolveRiskLevel(result, report, parsedResultReportData?.proctoring),
        executiveSummary: report?.executiveSummary || '',
        supervisorImplication: report?.supervisorImplication || ''
      };

      const stratavaxResult = {
        ...result,
        candidate_profiles: {
          full_name: candidateInfo.fullName,
          email: candidateInfo.email,
          university: candidateInfo.university,
          programme: candidateInfo.programme
        },
        assessments: {
          title: assessmentTitle || 'Assessment'
        },
        percentage_score: displayScore,
        classification: reportObject.classification,
        riskLevel: reportObject.riskLevel,
        categoryScores: categoryScores,
        strengths: strengths,
        weaknesses: weaknesses,
        recommendations: recommendations,
        riskFactors: riskFactors,
        executiveSummary: reportObject.executiveSummary,
        supervisorImplication: reportObject.supervisorImplication,
        total_questions: reportObject.total_questions,
        answered_questions: reportObject.answered_questions,
        completed_at: result?.completed_at,
        candidateName: candidateInfo.fullName,
        behavioralMatrix: matrix,
        competencySummary: data.competencySummary || null
      };

      setReportData({
        report: reportObject,
        result: stratavaxResult,
        candidateName: candidateInfo.fullName,
        behavioralMatrix: matrix
      });
      setIsNationalService(isNS);
      setBehavioralMatrix(matrix);
      setLoading(false);

    } catch (err) {
      console.error('[Report View] Error:', err);
      setError(err.message || 'Failed to load report');
      setLoading(false);
    }
  };

  const handleEmailReportClick = () => {
    if (!reportData?.result) return;

    const candidateId = reportData.result.user_id || reportData.result.candidate_profiles?.id;
    const assessmentId = reportData.result.assessment_id || reportData.result.assessments?.id;

    if (!candidateId || !assessmentId) {
      showToast('error', "Could not find candidate or assessment ID. Cannot share report.");
      return;
    }

    setShowConfirm(true);
  };

  const confirmEmailReport = async () => {
    setShowConfirm(false);
    if (!reportData?.result) return;

    const candidateId = reportData.result.user_id || reportData.result.candidate_profiles?.id;
    const assessmentId = reportData.result.assessment_id || reportData.result.assessments?.id;

    if (!candidateId || !assessmentId) {
      showToast('error', "Could not find candidate or assessment ID. Cannot share report.");
      return;
    }

    setSharing(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      const res = await fetch('/api/supervisor/share-report', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ candidateId, assessmentId })
      });

      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      showToast('success', 'Report emailed to candidate successfully!');
    } catch (err) {
      showToast('error', 'Failed to share report: ' + err.message);
    } finally {
      setSharing(false);
    }
  };

  const handleOpenRetestModal = () => {
    const highRisk = String(reportData?.result?.riskLevel || '').toLowerCase().includes('high');
    setRetestReason(highRisk ? 'integrity_flag' : 'technical_issue');
    setRetestNotes('');
    setShowRetestModal(true);
  };

  const submitRetestRequest = async () => {
    if (!reportData?.result) return;
    const candidateId = reportData.result.user_id || reportData.result.candidate_profiles?.id;
    const assessmentId = reportData.result.assessment_id || reportData.result.assessments?.id;
    const resultIdForRequest = reportData.result.id || reportData.result.result_id || null;

    if (!candidateId || !assessmentId) {
      showToast('error', 'Could not find candidate or assessment ID.');
      return;
    }

    setSubmittingRetest(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      const res = await fetch('/api/supervisor/retest-request', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateId,
          assessmentId,
          resultId: resultIdForRequest,
          reason: retestReason,
          notes: retestNotes || null,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to create retest request');

      setShowRetestModal(false);
      showToast('success', 'Retest request created. Approve it below to reset the assessment.');
      await fetchRetestRequests(candidateId, assessmentId);
    } catch (err) {
      showToast('error', err.message || 'Failed to create retest request');
    } finally {
      setSubmittingRetest(false);
    }
  };

  const handleRetestAction = async (requestId, action) => {
    setProcessingRequestId(requestId);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      const res = await fetch('/api/supervisor/retest-request', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: requestId, action }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || `Failed to ${action} request`);

      if (action === 'approve') {
        const parts = ['Assessment reset.'];
        if (data.emailSent) parts.push('Reset email sent.');
        if (data.notificationWritten) parts.push('Candidate notification added.');
        showToast('success', parts.join(' '));
        // The report/result row is now deleted server-side; offer to go back.
        setTimeout(() => router.push('/supervisor/reports'), 2500);
      } else {
        showToast('success', `Request ${action === 'cancel' ? 'cancelled' : 'completed'}.`);
        const candidateId = reportData?.result?.user_id || reportData?.result?.candidate_profiles?.id;
        const assessmentId = reportData?.result?.assessment_id || reportData?.result?.assessments?.id;
        if (candidateId && assessmentId) await fetchRetestRequests(candidateId, assessmentId);
      }
    } catch (err) {
      showToast('error', err.message || 'Action failed');
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleBack = () => {
    if (returnTo) {
      router.push(returnTo);
    } else {
      router.push('/supervisor/reports');
    }
  };

  const handleRetry = () => {
    fetchReport();
  };

  const isFlaggedResult = () => {
    const rl = String(reportData?.result?.riskLevel || '').toLowerCase();
    const isInvalid = reportData?.result?.is_valid === false;
    return rl.includes('high') || isInvalid;
  };

  const hasPendingRequest = retestRequests.some(r => r.status === 'pending');

  if (loading) {
    return (
      <AppLayout>
        <div style={styles.loadingContainer}>
          <div style={styles.loadingSpinner}></div>
          <p>Loading report...</p>
        </div>
      </AppLayout>
    );
  }

  if (error) {
    return (
      <AppLayout>
        <div style={styles.errorContainer}>
          <div style={styles.errorIcon}>⚠️</div>
          <h2>Error Loading Report</h2>
          <p style={styles.errorMessage}>{error}</p>
          <div style={styles.errorButtonGroup}>
            <button onClick={handleBack} style={styles.errorButton}>Go Back</button>
            <button onClick={handleRetry} style={styles.retryButton}>Retry</button>
          </div>
        </div>
      </AppLayout>
    );
  }

  const renderRetestBanner = () => {
    if (!isFlaggedResult()) return null;
    return (
      <div style={styles.flaggedBanner} className="no-print">
        <span style={{ fontSize: '18px' }}>⚠️</span>
        <div style={{ flex: 1 }}>
          <strong>This result is flagged (high risk / invalid).</strong>{' '}
          Consider requesting a retest. Approving a retest will reset the candidate's attempt and email them a new link.
        </div>
      </div>
    );
  };

  const renderRetestList = () => {
    if (loadingRetest) return <div style={styles.retestLoading}>Loading retest requests…</div>;
    if (!retestRequests || retestRequests.length === 0) return null;
    return (
      <div style={styles.retestList} className="no-print">
        <div style={styles.retestListTitle}>Retest requests</div>
        {retestRequests.map(req => (
          <div key={req.id} style={styles.retestRow}>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ ...styles.statusBadge, ...statusBadgeStyle(req.status) }}>
                  {String(req.status).toUpperCase()}
                </span>
                <span style={styles.retestReason}>
                  {RETEST_REASONS.find(r => r.value === req.reason)?.label || req.reason}
                </span>
                <span style={styles.retestMeta}>· {formatDateTime(req.created_at)}</span>
                {req.requested_by_email && <span style={styles.retestMeta}>· by {req.requested_by_email}</span>}
              </div>
              {req.notes && <div style={styles.retestNotes}>“{req.notes}”</div>}
            </div>
            <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
              {req.status === 'pending' && (
                <>
                  <button
                    onClick={() => handleRetestAction(req.id, 'approve')}
                    disabled={processingRequestId === req.id}
                    style={styles.approveButton}
                  >
                    {processingRequestId === req.id ? 'Approving…' : 'Approve & Reset'}
                  </button>
                  <button
                    onClick={() => handleRetestAction(req.id, 'cancel')}
                    disabled={processingRequestId === req.id}
                    style={styles.cancelButton}
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderActionBar = () => (
    <div style={{ marginLeft: 'auto', display: 'flex', gap: '10px', alignItems: 'center' }} className="no-print">
      <button onClick={() => window.print()} style={styles.secondaryButton}>
        🖨️ Print Report
      </button>
      <button
        onClick={handleEmailReportClick}
        disabled={sharing}
        style={sharing ? styles.disabledButton : styles.emailButton}
      >
        {sharing ? 'Sending...' : '✉️ Email Report to Candidate'}
      </button>
      <button
        onClick={handleOpenRetestModal}
        disabled={hasPendingRequest}
        style={hasPendingRequest ? styles.disabledButton : styles.retestButton}
        title={hasPendingRequest ? 'A pending retest request already exists' : 'Request a retest'}
      >
        🔄 Request Retest
      </button>
    </div>
  );

  if (isNationalService && reportData?.report) {
    return (
      <AppLayout>
        <div style={styles.breadcrumb}>
          <button onClick={handleBack} style={styles.breadcrumbButton}>← Back to Reports</button>
          <span style={styles.breadcrumbSeparator}>|</span>
          <span style={styles.breadcrumbText}>National Service Report</span>
          {renderActionBar()}
        </div>
        {renderRetestBanner()}
        {renderRetestList()}
        <NationalServiceReport
          report={{ ...reportData.report, proctoring: reportData.report.proctoring, behavioralMatrix: behavioralMatrix }}
          onBack={handleBack}
          behavioralMatrix={behavioralMatrix}
          loadingBehavioral={false}
        />
        {renderModals()}
      </AppLayout>
    );
  }

  if (!isNationalService && reportData?.result) {
    return (
      <AppLayout>
        <div style={styles.breadcrumb}>
          <button onClick={handleBack} style={styles.breadcrumbButton}>← Back to Reports</button>
          <span style={styles.breadcrumbSeparator}>|</span>
          <span style={styles.breadcrumbText}>Assessment Report</span>
          {renderActionBar()}
        </div>
        {renderRetestBanner()}
        {renderRetestList()}
        <StratavaxReport
          result={reportData.result}
          candidate={reportData.result.candidate_profiles || null}
          assessment={reportData.result.assessments || null}
          onBack={handleBack}
          behavioralMatrix={behavioralMatrix}
        />
        {renderModals()}
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div style={styles.fallbackContainer}>
        <button onClick={handleBack} style={styles.backButton}>← Back to Reports</button>
        <div style={styles.fallbackContent}>
          <h2>Report Not Available</h2>
          <p>Unable to determine the report type.</p>
        </div>
      </div>
    </AppLayout>
  );

  function renderModals() {
    return (
      <>
        {showConfirm && (
          <div style={styles.modalOverlay} onClick={() => setShowConfirm(false)} className="no-print">
            <div style={styles.modalCard} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <h3 style={styles.modalTitle}>Email Report to Candidate</h3>
              <p style={styles.modalBody}>
                Send this report to <strong>{reportData?.result?.candidate_profiles?.email || 'the candidate'}</strong>?
              </p>
              <div style={styles.modalActions}>
                <button onClick={() => setShowConfirm(false)} style={styles.modalCancel}>Cancel</button>
                <button onClick={confirmEmailReport} style={styles.modalConfirm}>Send Report</button>
              </div>
            </div>
          </div>
        )}

        {showRetestModal && (
          <div style={styles.modalOverlay} onClick={() => !submittingRetest && setShowRetestModal(false)} className="no-print">
            <div style={styles.modalCard} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <h3 style={styles.modalTitle}>Request Retest</h3>
              <p style={styles.modalBody}>
                This records a retest request and captures an evidence snapshot of the current result
                (risk level, violations, score). Nothing is deleted yet — you or an admin will
                <strong> Approve &amp; Reset</strong> to execute.
              </p>
              <div style={{ marginBottom: '14px' }}>
                <label style={styles.fieldLabel}>Reason</label>
                <select
                  value={retestReason}
                  onChange={(e) => setRetestReason(e.target.value)}
                  style={styles.select}
                  disabled={submittingRetest}
                >
                  {RETEST_REASONS.map(r => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div style={{ marginBottom: '18px' }}>
                <label style={styles.fieldLabel}>Notes (optional)</label>
                <textarea
                  value={retestNotes}
                  onChange={(e) => setRetestNotes(e.target.value)}
                  rows={3}
                  style={styles.textarea}
                  placeholder="Context for the retest decision…"
                  disabled={submittingRetest}
                />
              </div>
              <div style={styles.modalActions}>
                <button onClick={() => setShowRetestModal(false)} style={styles.modalCancel} disabled={submittingRetest}>
                  Cancel
                </button>
                <button onClick={submitRetestRequest} style={styles.modalConfirm} disabled={submittingRetest}>
                  {submittingRetest ? 'Creating…' : 'Create Retest Request'}
                </button>
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div style={{
            ...styles.toast,
            background: toast.type === 'success' ? '#dcfce7' : toast.type === 'error' ? '#fee2e2' : '#eff6ff',
            color: toast.type === 'success' ? '#166534' : toast.type === 'error' ? '#991b1b' : '#1e40af',
            borderColor: toast.type === 'success' ? '#bbf7d0' : toast.type === 'error' ? '#fecaca' : '#bfdbfe'
          }} className="no-print" role="status">
            <span>{toast.message}</span>
            <button onClick={() => setToast(null)} style={styles.toastClose}>×</button>
          </div>
        )}
      </>
    );
  }
}

const styles = {
  loadingContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '400px',
    gap: '16px'
  },
  loadingSpinner: {
    width: '40px',
    height: '40px',
    border: '4px solid #e2e8f0',
    borderTop: '4px solid #1a237e',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite'
  },
  errorContainer: {
    maxWidth: '500px',
    margin: '40px auto',
    textAlign: 'center',
    padding: '40px',
    background: 'white',
    borderRadius: '12px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
  },
  errorIcon: { fontSize: '48px', marginBottom: '16px' },
  errorMessage: { color: '#dc2626', marginBottom: '20px' },
  errorButtonGroup: { display: 'flex', gap: '8px', justifyContent: 'center', marginTop: '16px' },
  errorButton: { padding: '10px 24px', background: '#1a237e', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: '500' },
  retryButton: { padding: '10px 24px', background: '#e2e8f0', color: '#1a202c', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: '500' },

  breadcrumb: { display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 24px', background: 'white', borderBottom: '1px solid #e2e8f0', maxWidth: '1200px', margin: '0 auto', flexWrap: 'wrap' },
  breadcrumbButton: { padding: '8px 16px', background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '14px', color: '#1a237e', fontWeight: '500' },
  breadcrumbSeparator: { color: '#94a3b8' },
  breadcrumbText: { fontSize: '14px', color: '#475569' },

  secondaryButton: {
    padding: '8px 18px',
    background: 'white',
    color: '#1a237e',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: '600'
  },
  emailButton: {
    padding: '8px 20px',
    background: '#2563EB',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: '600',
    boxShadow: '0 2px 8px rgba(37, 99, 235, 0.25)'
  },
  retestButton: {
    padding: '8px 20px',
    background: '#f59e0b',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: '600',
    boxShadow: '0 2px 8px rgba(245, 158, 11, 0.25)'
  },
  disabledButton: {
    padding: '8px 20px',
    background: '#94a3b8',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'not-allowed',
    fontSize: '13px',
    fontWeight: '600',
  },

  flaggedBanner: {
    maxWidth: '1200px',
    margin: '16px auto 0 auto',
    padding: '14px 20px',
    background: '#fef3c7',
    border: '1px solid #fcd34d',
    borderRadius: '10px',
    display: 'flex',
    alignItems: 'flex-start',
    gap: '12px',
    fontSize: '14px',
    color: '#92400e',
    lineHeight: 1.5,
  },

  retestList: {
    maxWidth: '1200px',
    margin: '12px auto 0 auto',
    padding: '14px 20px',
    background: 'white',
    border: '1px solid #e2e8f0',
    borderRadius: '10px',
  },
  retestListTitle: {
    fontSize: '12px',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: '#64748b',
    marginBottom: '10px',
  },
  retestRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '10px 0',
    borderBottom: '1px solid #f1f5f9',
    flexWrap: 'wrap',
  },
  statusBadge: {
    display: 'inline-block',
    padding: '2px 10px',
    borderRadius: '10px',
    fontSize: '10px',
    fontWeight: 700,
    letterSpacing: '0.04em',
  },
  retestReason: { fontSize: '13px', fontWeight: 600, color: '#1e293b' },
  retestMeta: { fontSize: '12px', color: '#94a3b8' },
  retestNotes: { fontSize: '13px', color: '#475569', marginTop: '6px', fontStyle: 'italic' },
  retestLoading: { maxWidth: '1200px', margin: '12px auto', fontSize: '13px', color: '#64748b' },
  approveButton: {
    padding: '7px 14px',
    background: '#16a34a',
    color: 'white',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 600,
  },
  cancelButton: {
    padding: '7px 14px',
    background: 'white',
    color: '#475569',
    border: '1px solid #cbd5e1',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 600,
  },

  fallbackContainer: { maxWidth: '1200px', margin: '0 auto', padding: '20px' },
  backButton: { padding: '8px 16px', background: 'transparent', border: '1px solid #e2e8f0', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', color: '#475569', marginBottom: '20px' },
  fallbackContent: { background: 'white', padding: '24px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' },

  modalOverlay: {
    position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.45)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 2000, padding: '20px',
  },
  modalCard: {
    background: 'white', borderRadius: '12px', padding: '24px',
    maxWidth: '460px', width: '100%',
    boxShadow: '0 10px 30px rgba(0, 0, 0, 0.2)',
  },
  modalTitle: { margin: '0 0 8px', fontSize: '17px', fontWeight: 700, color: '#0b2a4e' },
  modalBody: { margin: '0 0 16px', fontSize: '13px', color: '#475569', lineHeight: 1.6 },
  fieldLabel: { display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: '6px' },
  select: {
    width: '100%', padding: '9px 12px', fontSize: '13px',
    border: '1px solid #cbd5e1', borderRadius: '8px', background: 'white', color: '#1e293b',
  },
  textarea: {
    width: '100%', padding: '9px 12px', fontSize: '13px',
    border: '1px solid #cbd5e1', borderRadius: '8px', resize: 'vertical',
    fontFamily: 'inherit', color: '#1e293b', boxSizing: 'border-box',
  },
  modalActions: { display: 'flex', justifyContent: 'flex-end', gap: '10px' },
  modalCancel: {
    padding: '8px 16px', background: 'white', color: '#475569',
    border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer',
    fontSize: '13px', fontWeight: 600,
  },
  modalConfirm: {
    padding: '8px 18px', background: '#2563EB', color: 'white',
    border: 'none', borderRadius: '8px', cursor: 'pointer',
    fontSize: '13px', fontWeight: 600,
  },

  toast: {
    position: 'fixed', bottom: '24px', right: '24px',
    padding: '12px 16px', borderRadius: '10px',
    border: '1px solid', fontSize: '14px', fontWeight: 500,
    display: 'flex', alignItems: 'center', gap: '12px',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.12)',
    zIndex: 2100, maxWidth: '420px',
  },
  toastClose: {
    background: 'transparent', border: 'none',
    cursor: 'pointer', fontSize: '18px', lineHeight: 1,
    color: 'inherit', opacity: 0.6, padding: '0 2px',
  },
};

if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = `@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`;
  document.head.appendChild(style);
}
