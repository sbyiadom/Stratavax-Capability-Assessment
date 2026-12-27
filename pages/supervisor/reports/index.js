// pages/supervisor/reports/index.js - COMPLETE
// Phase 8 preserved: shared scoring + recommendation.
// P2 Dashboard polish: debounced search, Risk/Validity column, bulk actions,
// copy-filter-URL, unified palette (#0b2a4e / #2563EB).

import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/router';
import { supabase } from '../../../supabase/client';
import AppLayout from '../../../components/AppLayout';
import {
  calculateResultScore,
  calculateRecommendation,
  toNumber,
} from '../../../utils/scoring';

const NATIONAL_SERVICE_ASSESSMENT_ID = 'bdb9d46e-9fac-4d00-8478-1f649e7ac600';

function safeNumber(value, fallback = 0) {
  return toNumber(value, fallback);
}

function getStatus(report) {
  if (report.completed_at) return 'Completed';
  return report.status || 'Pending';
}

function getRiskLevel(report) {
  const raw = report?.risk_level || report?.riskLevel || report?.proctoring?.riskLevel || report?.proctoring_data?.riskLevel || report?.report_data?.proctoring?.riskLevel || null;
  if (!raw) return 'Unknown';
  const s = String(raw).toLowerCase();
  if (s.includes('high')) return 'High';
  if (s.includes('medium') || s.includes('moderate')) return 'Medium';
  if (s.includes('low')) return 'Low';
  return 'Unknown';
}

export default function ReportsIndex() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('national');
  const [allReports, setAllReports] = useState([]);
  const [currentSupervisor, setCurrentSupervisor] = useState(null);
  const [error, setError] = useState(null);

  // FILTER STATES
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedUniversity, setSelectedUniversity] = useState('');
  const [selectedProgram, setSelectedProgram] = useState('');
  const [selectedAssessmentType, setSelectedAssessmentType] = useState('');
  const [minScore, setMinScore] = useState(0);
  const [maxScore, setMaxScore] = useState(100);
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedRisk, setSelectedRisk] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // OPTIONS FOR FILTERS
  const [universityOptions, setUniversityOptions] = useState([]);
  const [programOptions, setProgramOptions] = useState([]);
  const [assessmentTypeOptions, setAssessmentTypeOptions] = useState([]);
  const [statusOptions] = useState(['Completed', 'Pending', 'In Progress', 'Failed']);

  // SELECTION (bulk actions)
  const [selectedIds, setSelectedIds] = useState(() => new Set());

  // TOAST
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const showToast = (type, message) => {
    setToast({ type, message });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  };

  // Debounce search (250ms)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm), 250);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    const tab = router.query.tab;
    if (tab === 'other') setActiveTab('other');
    else if (tab === 'national') setActiveTab('national');
  }, [router.query.tab]);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    try {
      setLoading(true);
      setError(null);

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) { router.push('/login'); return; }

      const response = await fetch('/api/supervisor/reports', {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Failed to load reports');

      const { data: profile } = await supabase
        .from('supervisor_profiles')
        .select('full_name, email')
        .eq('id', sessionData.session.user.id)
        .maybeSingle();
      if (profile) setCurrentSupervisor(profile);

      const reportsData = data.reports || [];
      const processedReports = reportsData.map(report => {
        const isNationalService =
          report.assessment_id === NATIONAL_SERVICE_ASSESSMENT_ID ||
          report.is_national_service === true ||
          report.assessment_title === 'National Service Recruitment Assessment';

        const scoreInfo = calculateResultScore(report);
        const displayScore = scoreInfo.percentage;

        const recommendation = isNationalService
          ? calculateRecommendation(displayScore, { assessmentType: 'national_service' })
          : (report.recommendation || calculateRecommendation(displayScore, {
              assessmentType: report.assessment_type || report.assessment_code || '',
            }));

        const status = getStatus(report);
        const risk = getRiskLevel(report);

        return {
          id: report.result_id || report.id,
          candidate_name: report.candidate_name || 'Unknown',
          candidate_email: report.candidate_email || '',
          candidate_university: report.university || 'Not Specified',
          candidate_programme: report.programme || 'Not Specified',
          assessment_id: report.assessment_id,
          assessment_title: report.assessment_title || 'Untitled Assessment',
          assessment_type: report.assessment_type || 'general',
          displayScore,
          recommendation,
          status,
          risk,
          completed_at: report.completed_at,
          created_at: report.created_at,
          isNationalService,
          total_score: report.total_score,
          max_score: report.max_score,
          percentage_score: report.percentage_score,
          category_scores: report.category_scores || report.report_data?.categoryScores || []
        };
      });

      setAllReports(processedReports);

      const universities = [...new Set(processedReports.map(r => r.candidate_university).filter(u => u && u !== 'Not Specified'))];
      const programs = [...new Set(processedReports.map(r => r.candidate_programme).filter(p => p && p !== 'Not Specified'))];
      const assessmentTypes = [...new Set(processedReports
        .filter(r => !r.isNationalService)
        .map(r => r.assessment_title)
        .filter(t => t && t !== 'Untitled Assessment')
      )];

      setUniversityOptions(universities.sort());
      setProgramOptions(programs.sort());
      setAssessmentTypeOptions(assessmentTypes.sort());
    } catch (error) {
      console.error('Error loading reports:', error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  const getFilteredReportsInternal = (reports, tab) => {
    let filtered = tab === 'national'
      ? reports.filter(r => r.isNationalService === true)
      : reports.filter(r => r.isNationalService === false);

    if (debouncedSearch) {
      const term = debouncedSearch.toLowerCase();
      filtered = filtered.filter(r =>
        r.candidate_name.toLowerCase().includes(term) ||
        r.candidate_email.toLowerCase().includes(term) ||
        r.assessment_title.toLowerCase().includes(term) ||
        r.candidate_university.toLowerCase().includes(term) ||
        r.candidate_programme.toLowerCase().includes(term)
      );
    }

    if (selectedUniversity) filtered = filtered.filter(r => r.candidate_university === selectedUniversity);
    if (selectedProgram) filtered = filtered.filter(r => r.candidate_programme === selectedProgram);
    if (selectedAssessmentType && tab === 'other') filtered = filtered.filter(r => r.assessment_title === selectedAssessmentType);

    filtered = filtered.filter(r => {
      const score = r.displayScore || 0;
      return score >= minScore && score <= maxScore;
    });

    if (selectedStatus) filtered = filtered.filter(r => r.status === selectedStatus);
    if (selectedRisk) filtered = filtered.filter(r => r.risk === selectedRisk);
    if (dateFrom) filtered = filtered.filter(r => r.completed_at && new Date(r.completed_at) >= new Date(dateFrom));
    if (dateTo) filtered = filtered.filter(r => r.completed_at && new Date(r.completed_at) <= new Date(dateTo));

    return filtered;
  };

  const filteredReports = useMemo(() => {
    return getFilteredReportsInternal(allReports, activeTab);
  }, [allReports, activeTab, debouncedSearch, selectedUniversity, selectedProgram, selectedAssessmentType, minScore, maxScore, selectedStatus, selectedRisk, dateFrom, dateTo]);

  const resetFilters = () => {
    setSearchTerm('');
    setDebouncedSearch('');
    setSelectedUniversity('');
    setSelectedProgram('');
    setSelectedAssessmentType('');
    setMinScore(0);
    setMaxScore(100);
    setSelectedStatus('');
    setSelectedRisk('');
    setDateFrom('');
    setDateTo('');
  };

  const getStatusColor = (status) => {
    switch(status) {
      case 'Completed': return '#16a34a';
      case 'Pending': return '#d97706';
      case 'In Progress': return '#2563EB';
      case 'Failed': return '#dc2626';
      default: return '#94a3b8';
    }
  };

  const getScoreColor = (score) => {
    if (score >= 75) return '#16a34a';
    if (score >= 65) return '#2563EB';
    if (score >= 55) return '#d97706';
    return '#dc2626';
  };

  const getRecommendationBadge = (recommendation) => {
    return {
      background: recommendation === 'Highly Recommended' ? '#dcfce7' :
                 recommendation === 'Recommended' ? '#dbeafe' :
                 recommendation === 'Reserve Pool' ? '#fef3c7' : '#fee2e2',
      color: recommendation === 'Highly Recommended' ? '#166534' :
             recommendation === 'Recommended' ? '#1e40af' :
             recommendation === 'Reserve Pool' ? '#92400e' : '#991b1b'
    };
  };

  const getRiskBadge = (risk) => {
    if (risk === 'Low') return { bg: '#dcfce7', fg: '#166534' };
    if (risk === 'Medium') return { bg: '#fef3c7', fg: '#92400e' };
    if (risk === 'High') return { bg: '#fee2e2', fg: '#991b1b' };
    return { bg: '#f1f5f9', fg: '#64748b' };
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    resetFilters();
    setSelectedIds(new Set());
    router.push(`/supervisor/reports?tab=${tab}`, undefined, { shallow: true });
  };

  const activeFilterCount = [
    searchTerm, selectedUniversity, selectedProgram, selectedAssessmentType,
    (minScore > 0 || maxScore < 100), selectedStatus, selectedRisk, dateFrom, dateTo
  ].filter(Boolean).length;

  // ============================================================
  // BULK ACTIONS
  // ============================================================
  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredReports.length && filteredReports.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredReports.map(r => r.id)));
    }
  };

  const bulkExportCSV = () => {
    const rows = filteredReports.filter(r => selectedIds.has(r.id));
    if (rows.length === 0) return;
    const header = ['Candidate', 'Email', 'University', 'Programme', 'Assessment', 'Score', 'Risk', 'Status', 'Completed'];
    const lines = [header.join(',')].concat(rows.map(r => [
      r.candidate_name, r.candidate_email, r.candidate_university, r.candidate_programme,
      r.assessment_title, r.displayScore, r.risk, r.status,
      r.completed_at ? new Date(r.completed_at).toISOString().split('T')[0] : ''
    ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reports-export-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('success', `Exported ${rows.length} report${rows.length === 1 ? '' : 's'} to CSV.`);
  };

  const bulkEmail = () => {
    showToast('info', `Bulk email is not wired yet — ${selectedIds.size} report(s) selected. Open each report to email the candidate.`);
  };

  const copyFilterURL = () => {
    const params = new URLSearchParams();
    if (activeTab) params.set('tab', activeTab);
    if (searchTerm) params.set('q', searchTerm);
    if (selectedUniversity) params.set('uni', selectedUniversity);
    if (selectedProgram) params.set('prog', selectedProgram);
    if (selectedAssessmentType) params.set('type', selectedAssessmentType);
    if (minScore > 0) params.set('min', minScore);
    if (maxScore < 100) params.set('max', maxScore);
    if (selectedStatus) params.set('status', selectedStatus);
    if (selectedRisk) params.set('risk', selectedRisk);
    if (dateFrom) params.set('from', dateFrom);
    if (dateTo) params.set('to', dateTo);
    const url = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    navigator.clipboard.writeText(url).then(() => showToast('success', 'Filter URL copied to clipboard.'));
  };

  const avgScore = useMemo(() => {
    const scored = filteredReports.filter(r => r.displayScore > 0);
    return scored.length > 0 ? Math.round(scored.reduce((a, b) => a + b.displayScore, 0) / scored.length) : 0;
  }, [filteredReports]);

  return (
    <AppLayout>
      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <div style={styles.headerLeft}>
            <h1 style={styles.title}>
              {activeTab === 'national' ? '📋 National Service Reports' : '📊 Other Assessment Reports'}
            </h1>
            <p style={styles.subtitle}>
              View and manage {activeTab === 'national' ? 'National Service' : 'other'} assessment reports
              {currentSupervisor && ` — ${currentSupervisor.full_name || currentSupervisor.email}`}
            </p>
          </div>
          <div style={styles.headerActions}>
            {selectedIds.size > 0 && (
              <>
                <button onClick={bulkEmail} style={styles.bulkButton}>✉️ Email Selected ({selectedIds.size})</button>
                <button onClick={bulkExportCSV} style={styles.bulkButton}>📥 Export Selected</button>
              </>
            )}
            <button onClick={() => window.print()} style={styles.secondaryButton}>🖨️ Print</button>
          </div>
        </div>

        {error && (
          <div style={styles.errorBox}>
            <strong>Error:</strong> {error}
            <button onClick={loadData} style={styles.retryButton}>Retry</button>
          </div>
        )}

        {/* Filters */}
        <div style={styles.filtersBar}>
          <div style={styles.filtersRow}>
            <div style={styles.filterGroup}>
              <label style={styles.filterLabel}>🔍 Search</label>
              <input
                type="text"
                placeholder="Search by name, email, assessment..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={styles.searchInput}
              />
            </div>
            <div style={styles.filterGroup}>
              <label style={styles.filterLabel}>🏫 University</label>
              <select value={selectedUniversity} onChange={(e) => setSelectedUniversity(e.target.value)} style={styles.select}>
                <option value="">All Universities</option>
                {universityOptions.map(uni => <option key={uni} value={uni}>{uni}</option>)}
              </select>
            </div>
            <div style={styles.filterGroup}>
              <label style={styles.filterLabel}>📚 Program</label>
              <select value={selectedProgram} onChange={(e) => setSelectedProgram(e.target.value)} style={styles.select}>
                <option value="">All Programs</option>
                {programOptions.map(prog => <option key={prog} value={prog}>{prog}</option>)}
              </select>
            </div>
            {activeTab === 'other' && assessmentTypeOptions.length > 0 && (
              <div style={styles.filterGroup}>
                <label style={styles.filterLabel}>📋 Assessment Type</label>
                <select value={selectedAssessmentType} onChange={(e) => setSelectedAssessmentType(e.target.value)} style={styles.select}>
                  <option value="">All Types</option>
                  {assessmentTypeOptions.map(type => <option key={type} value={type}>{type}</option>)}
                </select>
              </div>
            )}
            <div style={styles.filterGroupScore}>
              <label style={styles.filterLabel}>📊 Score</label>
              <div style={styles.scoreRange}>
                <input type="number" min="0" max="100" placeholder="Min" value={minScore}
                  onChange={(e) => setMinScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} style={styles.scoreInputSmall} />
                <span style={styles.scoreSeparator}>to</span>
                <input type="number" min="0" max="100" placeholder="Max" value={maxScore}
                  onChange={(e) => setMaxScore(Math.max(0, Math.min(100, Number(e.target.value) || 100)))} style={styles.scoreInputSmall} />
              </div>
            </div>
            <div style={styles.filterGroup}>
              <label style={styles.filterLabel}>📌 Status</label>
              <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} style={styles.select}>
                <option value="">All Statuses</option>
                {statusOptions.map(status => <option key={status} value={status}>{status}</option>)}
              </select>
            </div>
            <div style={styles.filterGroup}>
              <label style={styles.filterLabel}>🛡 Risk</label>
              <select value={selectedRisk} onChange={(e) => setSelectedRisk(e.target.value)} style={styles.select}>
                <option value="">All Risk Levels</option>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Unknown">Unknown</option>
              </select>
            </div>
            <div style={styles.filterGroupDate}>
              <label style={styles.filterLabel}>📅 Date Range</label>
              <div style={styles.dateRange}>
                <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} style={styles.dateInput} />
                <span style={styles.dateSeparator}>to</span>
                <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} style={styles.dateInput} />
              </div>
            </div>
            <div style={styles.filterActions}>
              <button onClick={copyFilterURL} style={styles.copyButton} title="Copy current filter URL">
                🔗 Copy URL
              </button>
              <button
                onClick={resetFilters}
                style={{
                  ...styles.resetButton,
                  background: activeFilterCount > 0 ? '#2563EB' : '#f1f5f9',
                  color: activeFilterCount > 0 ? 'white' : '#475569'
                }}
              >
                Reset {activeFilterCount > 0 && `(${activeFilterCount})`}
              </button>
            </div>
          </div>

          {activeFilterCount > 0 && (
            <div style={styles.activeFilters}>
              <span style={styles.activeFiltersLabel}>Active Filters:</span>
              {searchTerm && <span style={styles.filterTag}>🔍 {searchTerm}</span>}
              {selectedUniversity && <span style={styles.filterTag}>🏫 {selectedUniversity}</span>}
              {selectedProgram && <span style={styles.filterTag}>📚 {selectedProgram}</span>}
              {selectedAssessmentType && <span style={styles.filterTag}>📋 {selectedAssessmentType}</span>}
              {(minScore > 0 || maxScore < 100) && <span style={styles.filterTag}>📊 {minScore}% - {maxScore}%</span>}
              {selectedStatus && <span style={styles.filterTag}>📌 {selectedStatus}</span>}
              {selectedRisk && <span style={styles.filterTag}>🛡 {selectedRisk}</span>}
              {dateFrom && <span style={styles.filterTag}>📅 From {new Date(dateFrom).toLocaleDateString()}</span>}
              {dateTo && <span style={styles.filterTag}>📅 To {new Date(dateTo).toLocaleDateString()}</span>}
            </div>
          )}
        </div>

        {/* Stats */}
        <div style={styles.statsGrid}>
          <div style={styles.statsCard}>
            <div style={styles.statsIcon}>📋</div>
            <div>
              <div style={styles.statsValue}>{filteredReports.length}</div>
              <div style={styles.statsLabel}>Showing {filteredReports.length} of {allReports.filter(r => activeTab === 'national' ? r.isNationalService : !r.isNationalService).length}</div>
            </div>
          </div>
          <div style={styles.statsCard}>
            <div style={styles.statsIcon}>📈</div>
            <div>
              <div style={styles.statsValue}>{avgScore}%</div>
              <div style={styles.statsLabel}>Average Score</div>
            </div>
          </div>
          <div style={styles.statsCard}>
            <div style={styles.statsIcon}>✅</div>
            <div>
              <div style={styles.statsValue}>{filteredReports.filter(r => r.status === 'Completed').length}</div>
              <div style={styles.statsLabel}>Completed</div>
            </div>
          </div>
          <div style={styles.statsCard}>
            <div style={styles.statsIcon}>⚠️</div>
            <div>
              <div style={styles.statsValue}>{filteredReports.filter(r => r.risk === 'High' || r.risk === 'Medium').length}</div>
              <div style={styles.statsLabel}>Risk Flagged</div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div style={styles.tabContainer}>
          <button
            onClick={() => handleTabChange('national')}
            style={{
              ...styles.tabButton,
              background: activeTab === 'national' ? '#0b2a4e' : 'white',
              color: activeTab === 'national' ? 'white' : '#475569',
              borderBottom: activeTab === 'national' ? '3px solid #2563EB' : '3px solid transparent'
            }}
          >
            📋 National Service ({allReports.filter(r => r.isNationalService).length})
          </button>
          <button
            onClick={() => handleTabChange('other')}
            style={{
              ...styles.tabButton,
              background: activeTab === 'other' ? '#0b2a4e' : 'white',
              color: activeTab === 'other' ? 'white' : '#475569',
              borderBottom: activeTab === 'other' ? '3px solid #2563EB' : '3px solid transparent'
            }}
          >
            📊 Other Reports ({allReports.filter(r => !r.isNationalService).length})
          </button>
        </div>

        {/* Table */}
        <div style={styles.tableContainer}>
          {loading ? (
            <div style={styles.loadingState}>
              <div style={styles.spinner} />
              <p>Loading reports...</p>
            </div>
          ) : filteredReports.length === 0 ? (
            <div style={styles.emptyState}>
              <div style={styles.emptyIcon}>📭</div>
              <h3 style={styles.emptyTitle}>
                No {activeTab === 'national' ? 'National Service' : 'Other Assessment'} Reports Found
              </h3>
              <p style={styles.emptyText}>
                {activeFilterCount > 0
                  ? 'No reports match your current filters. Try adjusting your search criteria.'
                  : `There are no ${activeTab === 'national' ? 'National Service' : 'other assessment'} reports available for your candidates yet.`
                }
              </p>
              {activeFilterCount > 0 && (
                <button onClick={resetFilters} style={styles.emptyButton}>Clear All Filters</button>
              )}
            </div>
          ) : (
            <table style={styles.table}>
              <thead>
                <tr style={styles.tableHeadRow}>
                  <th style={{ ...styles.tableHeadCell, width: 36 }}>
                    <input
                      type="checkbox"
                      checked={selectedIds.size === filteredReports.length && filteredReports.length > 0}
                      onChange={toggleSelectAll}
                      aria-label="Select all"
                    />
                  </th>
                  <th style={styles.tableHeadCell}>Candidate</th>
                  <th style={styles.tableHeadCell}>University</th>
                  <th style={styles.tableHeadCell}>Program</th>
                  <th style={styles.tableHeadCell}>Assessment</th>
                  <th style={styles.tableHeadCell}>Score</th>
                  {activeTab === 'national' && <th style={styles.tableHeadCell}>Recommendation</th>}
                  <th style={styles.tableHeadCell}>Risk</th>
                  <th style={styles.tableHeadCell}>Status</th>
                  <th style={styles.tableHeadCell}>Date</th>
                  <th style={styles.tableHeadCell}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredReports.map((report) => {
                  const riskBadge = getRiskBadge(report.risk);
                  return (
                    <tr key={report.id} style={styles.tableRow}>
                      <td style={styles.tableCell}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(report.id)}
                          onChange={() => toggleSelect(report.id)}
                          aria-label={`Select ${report.candidate_name}`}
                        />
                      </td>
                      <td style={styles.tableCell}>
                        <div style={styles.candidateName}>{report.candidate_name}</div>
                        <div style={styles.candidateEmail}>{report.candidate_email}</div>
                      </td>
                      <td style={styles.tableCell}>{report.candidate_university}</td>
                      <td style={styles.tableCell}>{report.candidate_programme}</td>
                      <td style={styles.tableCell}>{report.assessment_title}</td>
                      <td style={styles.tableCell}>
                        {report.displayScore > 0 ? (
                          <span style={{ ...styles.scoreBadge, background: getScoreColor(report.displayScore) }}>
                            {report.displayScore}%
                          </span>
                        ) : (
                          <span style={styles.noScoreBadge}>Pending</span>
                        )}
                      </td>
                      {activeTab === 'national' && (
                        <td style={styles.tableCell}>
                          <span style={{ ...styles.recommendationBadge, ...getRecommendationBadge(report.recommendation || 'Not Recommended') }}>
                            {report.recommendation || 'Not Recommended'}
                          </span>
                        </td>
                      )}
                      <td style={styles.tableCell}>
                        <span style={{ ...styles.riskPill, background: riskBadge.bg, color: riskBadge.fg }}>
                          {report.risk}
                        </span>
                      </td>
                      <td style={styles.tableCell}>
                        <span style={{ ...styles.statusBadge, background: getStatusColor(report.status) }}>
                          {report.status}
                        </span>
                      </td>
                      <td style={styles.tableCell}>
                        {report.completed_at ? new Date(report.completed_at).toISOString().split('T')[0] :
                         report.created_at ? new Date(report.created_at).toISOString().split('T')[0] : 'N/A'}
                      </td>
                      <td style={styles.tableCell}>
                        <button onClick={() => router.push(`/supervisor/reports/${report.id}`)} style={styles.viewButton}>
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {toast && (
        <div style={{
          ...styles.toast,
          background: toast.type === 'success' ? '#dcfce7' : toast.type === 'error' ? '#fee2e2' : '#eff6ff',
          color: toast.type === 'success' ? '#166534' : toast.type === 'error' ? '#991b1b' : '#1e40af',
          borderColor: toast.type === 'success' ? '#bbf7d0' : toast.type === 'error' ? '#fecaca' : '#bfdbfe'
        }} role="status">
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} style={styles.toastClose}>×</button>
        </div>
      )}

      <style jsx>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      `}</style>
    </AppLayout>
  );
}

const styles = {
  container: { padding: '24px', maxWidth: '1400px', margin: '0 auto' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' },
  headerLeft: { flex: 1 },
  headerActions: { display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' },
  title: { fontSize: '26px', fontWeight: 700, color: '#0b2a4e', margin: '0 0 6px 0' },
  subtitle: { fontSize: '14px', color: '#64748b', margin: 0 },
  bulkButton: {
    padding: '8px 16px', background: '#f8fafc', color: '#0b2a4e',
    border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer',
    fontSize: '13px', fontWeight: 600,
  },
  secondaryButton: {
    padding: '8px 18px', background: 'white', color: '#0b2a4e',
    border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer',
    fontSize: '13px', fontWeight: 600,
  },
  errorBox: {
    background: '#fee2e2', border: '1px solid #fecaca', borderRadius: '8px',
    padding: '12px 16px', marginBottom: '16px', display: 'flex',
    alignItems: 'center', justifyContent: 'space-between', color: '#991b1b',
  },
  retryButton: { padding: '4px 12px', background: '#991b1b', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' },

  filtersBar: { background: 'white', borderRadius: '12px', padding: '16px 20px', marginBottom: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', border: '1px solid #eef2f7' },
  filtersRow: { display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-end' },
  filterGroup: { display: 'flex', flexDirection: 'column', flex: '1 1 180px', minWidth: '150px' },
  filterGroupScore: { display: 'flex', flexDirection: 'column', flex: '1 1 160px', minWidth: '140px' },
  filterGroupDate: { display: 'flex', flexDirection: 'column', flex: '1 1 220px', minWidth: '200px' },
  filterLabel: { fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.04em' },
  searchInput: { padding: '8px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '13px', background: 'white', width: '100%' },
  select: { padding: '8px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '13px', background: 'white', width: '100%', cursor: 'pointer' },
  scoreRange: { display: 'flex', alignItems: 'center', gap: '6px' },
  scoreInputSmall: { padding: '8px 8px', borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '13px', background: 'white', width: '60px', textAlign: 'center' },
  scoreSeparator: { fontSize: '12px', color: '#94a3b8' },
  dateRange: { display: 'flex', alignItems: 'center', gap: '6px' },
  dateInput: { padding: '8px 10px', borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '13px', background: 'white', width: '130px' },
  dateSeparator: { fontSize: '12px', color: '#94a3b8' },
  filterActions: { display: 'flex', alignItems: 'flex-end', gap: '8px' },
  copyButton: { padding: '8px 14px', background: 'white', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', color: '#475569', whiteSpace: 'nowrap', height: '38px' },
  resetButton: { padding: '8px 16px', background: '#f1f5f9', border: '1px solid #e2e8f0', borderRadius: '6px', fontSize: '13px', fontWeight: 500, cursor: 'pointer', color: '#475569', whiteSpace: 'nowrap', height: '38px' },
  activeFilters: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' },
  activeFiltersLabel: { fontSize: '12px', fontWeight: 600, color: '#475569', marginRight: '4px' },
  filterTag: { display: 'inline-block', padding: '2px 10px', background: '#eef2ff', borderRadius: '12px', fontSize: '12px', color: '#2563EB', fontWeight: 500 },

  statsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '24px' },
  statsCard: { background: 'white', padding: '16px 20px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '14px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', border: '1px solid #eef2f7' },
  statsIcon: { fontSize: '26px' },
  statsValue: { fontSize: '20px', fontWeight: 700, color: '#0b2a4e' },
  statsLabel: { fontSize: '11px', color: '#64748b' },

  tabContainer: { display: 'flex', gap: '8px', marginBottom: '20px', background: 'white', padding: '8px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' },
  tabButton: { padding: '10px 24px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600, flex: 1 },

  tableContainer: { background: 'white', borderRadius: '12px', overflow: 'auto', boxShadow: '0 2px 8px rgba(0,0,0,0.05)', border: '1px solid #eef2f7' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px', minWidth: '1000px' },
  tableHeadRow: { background: '#f8fafc' },
  tableHeadCell: { padding: '12px 16px', textAlign: 'left', borderBottom: '2px solid #e2e8f0', fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' },
  tableRow: { transition: 'background 0.15s ease' },
  tableCell: { padding: '12px 16px', borderBottom: '1px solid #e2e8f0', fontSize: '13px', color: '#334155', verticalAlign: 'middle' },
  candidateName: { fontWeight: 500, color: '#1a202c' },
  candidateEmail: { fontSize: '11px', color: '#94a3b8' },
  scoreBadge: { display: 'inline-block', padding: '2px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 600, color: 'white' },
  noScoreBadge: { display: 'inline-block', padding: '2px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 500, color: '#94a3b8', background: '#f1f5f9' },
  statusBadge: { display: 'inline-block', padding: '4px 12px', borderRadius: '20px', fontSize: '11px', fontWeight: 600, color: 'white' },
  recommendationBadge: { padding: '2px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: 600, display: 'inline-block' },
  riskPill: { padding: '2px 10px', borderRadius: '10px', fontSize: '11px', fontWeight: 600, display: 'inline-block' },
  viewButton: { padding: '6px 14px', background: '#2563EB', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600 },
  emptyState: { padding: '60px 20px', textAlign: 'center' },
  emptyIcon: { fontSize: '48px', display: 'block', marginBottom: '16px' },
  emptyTitle: { fontSize: '18px', fontWeight: 600, color: '#0b2a4e', margin: '0 0 8px 0' },
  emptyText: { fontSize: '14px', color: '#64748b', margin: '0 0 16px 0' },
  emptyButton: { padding: '8px 20px', background: '#0b2a4e', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 500 },
  loadingState: { padding: '60px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' },
  spinner: { width: '40px', height: '40px', border: '4px solid #e2e8f0', borderTop: '4px solid #0b2a4e', borderRadius: '50%', animation: 'spin 1s linear infinite' },

  toast: { position: 'fixed', bottom: '24px', right: '24px', padding: '12px 16px', borderRadius: '10px', border: '1px solid', fontSize: '14px', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.12)', zIndex: 2100, maxWidth: '420px' },
  toastClose: { background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '18px', lineHeight: 1, color: 'inherit', opacity: 0.6, padding: '0 2px' },
};
