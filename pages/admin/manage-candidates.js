// pages/admin/manage-candidates.js
import { useEffect, useState, useMemo, Fragment } from "react";
import { useRouter } from "next/router";
import AppLayout from "../../components/AppLayout";
import { fetchWithAuth } from "../../utils/fetchWithAuth";
import { supabase } from "../../supabase/client";
import ResetAssessmentButton from "../../components/ResetAssessmentButton";

// (Keep all your helper functions: formatDate, toNumber, getScoreStyle, ABBREVIATIONS, normalizeProgramName, getProgramGroups, getMasterProgramName, and FilterBar exactly as they are)
// (Keep filterStyles exactly as they are)

export default function ManageCandidates() {
  const router = useRouter();
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedCandidate, setExpandedCandidate] = useState(null);
  const [error, setError] = useState("");
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailCandidate, setEmailCandidate] = useState(null);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUniversity, setSelectedUniversity] = useState("");
  const [selectedProgram, setSelectedProgram] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("all");

  // (Keep all your useEffect, fetchCandidates, handleSendEmail, universityOptions, programGroups, filteredCandidates, clearFilters, toggleExpand, openLatestReport, openSpecificReport exactly as they are)

  return (
    <AppLayout background="/images/admin-bg.jpg">
      <div style={{ padding: "24px", maxWidth: "1400px", margin: "0 auto" }}>
        
        <div style={styles.header}>
          <div>
            <h1 style={styles.title}>Manage Candidates</h1>
            <p style={styles.subtitle}>View candidate performance, expand assessment history, and open any report directly</p>
          </div>
          <button style={styles.refreshButton} onClick={fetchCandidates}>Refresh</button>
        </div>

        {error ? <div style={styles.errorMessage}>⚠️ {error}</div> : null}

        {loading ? (
          <div style={styles.loading}>Loading candidates...</div>
        ) : (
          <>
            <FilterBar
              universityOptions={universityOptions}
              programGroups={programGroups}
              selectedUniversity={selectedUniversity}
              setSelectedUniversity={setSelectedUniversity}
              selectedProgram={selectedProgram}
              setSelectedProgram={setSelectedProgram}
              selectedStatus={selectedStatus}
              setSelectedStatus={setSelectedStatus}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              clearFilters={clearFilters}
              totalFiltered={filteredCandidates.length}
              totalCandidates={candidates.length}
            />

            <div style={styles.tableWrapper}>
              <div style={styles.tableContainer}>
                <table style={styles.table}>
                  {/* (Keep your exact table headers and body mapping here. 
                       No changes needed to the table logic itself, just the container padding above.) */}
                  {/* ... */}
                </table>
              </div>
            </div>
          </>
        )}

        {/* (Keep your exact email modal here) */}
      </div>
    </AppLayout>
  );
}

const styles = {
  // Updated container padding to match the global layout
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px", flexWrap: "wrap", gap: "12px" },
  title: { fontSize: "28px", fontWeight: "700", color: "#0A1929", margin: "0 0 8px 0" },
  subtitle: { fontSize: "14px", color: "#64748B", margin: 0 },
  refreshButton: { padding: "10px 24px", background: "#0A1929", color: "white", border: "none", borderRadius: "8px", fontSize: "14px", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" },
  tableWrapper: { width: "100%", overflow: "hidden", borderRadius: "16px" },
  tableContainer: { background: "white", borderRadius: "16px", boxShadow: "0 4px 12px rgba(0,0,0,0.05)", overflowX: "auto", width: "100%" },
  table: { width: "100%", minWidth: "1100px", borderCollapse: "collapse", fontSize: "14px", tableLayout: "fixed" },
  th: { textAlign: "left", padding: "16px 14px", background: "#F8FAFC", borderBottom: "2px solid #0A1929", fontWeight: 600, color: "#0A1929", fontSize: "12px", whiteSpace: "nowrap" },
  td: { padding: "16px 14px", borderBottom: "1px solid #E2E8F0", color: "#2D3748", verticalAlign: "top", fontSize: "13px", wordBreak: "break-word" },
  // ... (Keep the rest of your styles exactly as they are)
};
