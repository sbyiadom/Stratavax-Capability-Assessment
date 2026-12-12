// pages/admin/assign-candidates.js
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import AppLayout from "../../components/AppLayout";
import { supabase } from "../../supabase/client";

function cleanText(value, fallback = "") {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value);
}

function getInitial(name, email) {
  const source = cleanText(name, cleanText(email, "C"));
  return source.charAt(0).toUpperCase();
}

function getReadableError(error) {
  if (!error) return "Something went wrong.";
  return error.message || String(error) || "Something went wrong.";
}

function parseEmailList(raw) {
  if (!raw) return [];
  const tokens = String(raw).split(/[\s,;]+/).map((t) => t.trim().toLowerCase()).filter((t) => t.length > 0);
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const valid = tokens.filter((t) => emailRegex.test(t));
  return [...new Set(valid)];
}

export default function AssignCandidates() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [selectedSupervisors, setSelectedSupervisors] = useState({});
  const [searchTerm, setSearchTerm] = useState("");
  const [filterSupervisor, setFilterSupervisor] = useState("all");
  const [selectedBulkSupervisors, setSelectedBulkSupervisors] = useState([]);
  const [processingCandidate, setProcessingCandidate] = useState(null);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });
  const [showMultiSelect, setShowMultiSelect] = useState({});
  const [selectedCandidateIds, setSelectedCandidateIds] = useState([]);
  const [bulkUnassigning, setBulkUnassigning] = useState(false);
  
  const [showEmailPanel, setShowEmailPanel] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [emailSupervisors, setEmailSupervisors] = useState([]);
  const [emailProcessing, setEmailProcessing] = useState(false);
  const [emailResult, setEmailResult] = useState(null);

  // 👇 FIX: Move the edit tracking state to the TOP LEVEL
  const [editingCandidates, setEditingCandidates] = useState({});

  useEffect(() => {
    checkAdminAuth();
  }, []);

  async function checkAdminAuth() {
    try {
      setCheckingAuth(true);
      setMessage({ type: "", text: "" });

      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      const activeSession = data?.session || null;

      if (!activeSession?.user) {
        if (typeof window !== "undefined") localStorage.removeItem("userSession");
        router.push("/login");
        return;
      }

      const metadataRole = activeSession.user.user_metadata?.role || null;
      const { data: profile, error: profileError } = await supabase
        .from("supervisor_profiles")
        .select("id, email, full_name, role, is_active")
        .eq("id", activeSession.user.id)
        .maybeSingle();

      if (profileError && profileError.code !== "PGRST116") throw profileError;
      const resolvedRole = profile?.role || metadataRole;

      if (resolvedRole !== "admin") {
        setMessage({ type: "error", text: "Admin access is required." });
        router.push("/supervisor");
        return;
      }

      if (profile?.is_active === false) {
        setMessage({ type: "error", text: "This admin account is inactive." });
        await supabase.auth.signOut();
        if (typeof window !== "undefined") localStorage.removeItem("userSession");
        router.push("/login");
        return;
      }

      setIsAdmin(true);
      await fetchData(activeSession.access_token);
    } catch (error) {
      console.error("Admin auth error:", error);
      setMessage({ type: "error", text: getReadableError(error) });
      router.push("/login");
    } finally {
      setCheckingAuth(false);
    }
  }

  async function fetchData(explicitToken) {
    try {
      setLoading(true);
      setMessage({ type: "", text: "" });

      let token = explicitToken;
      if (!token) {
        const { data: sessionData } = await supabase.auth.getSession();
        token = sessionData?.session?.access_token;
      }
      if (!token) throw new Error("Not authenticated");

      const response = await fetch("/api/admin/assignments/data", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }
      });

      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new Error(`The server returned an invalid response (HTTP ${response.status}).`);
      }

      if (!response.ok || !payload.success) {
        throw new Error(payload.error || `Failed to load data (HTTP ${response.status}).`);
      }

      const candidateRows = Array.isArray(payload.candidates) ? payload.candidates : [];
      const supervisorRows = Array.isArray(payload.supervisors) ? payload.supervisors : [];
      const multipleAssignments = payload.assignments || {};

      setCandidates(candidateRows);
      setSupervisors(supervisorRows);

      const initialSelected = {};
      candidateRows.forEach((candidate) => {
        const multi = multipleAssignments[candidate.id] || [];
        const legacySupervisor = candidate.supervisor_id ? [candidate.supervisor_id] : [];
        initialSelected[candidate.id] = [...new Set([...multi, ...legacySupervisor])];
      });
      setSelectedSupervisors(initialSelected);

      const initialShowMulti = {};
      candidateRows.forEach((candidate) => {
        initialShowMulti[candidate.id] = (initialSelected[candidate.id] || []).length > 1;
      });
      setShowMultiSelect(initialShowMulti);
    } catch (error) {
      console.error("Error fetching assignment data:", error);
      setMessage({ type: "error", text: "Failed to load assignment data: " + getReadableError(error) });
    } finally {
      setLoading(false);
    }
  }

  function filteredCandidates() {
    let filtered = [...candidates];
    if (filterSupervisor === "unassigned") {
      filtered = filtered.filter((candidate) => {
        const multi = selectedSupervisors[candidate.id] || [];
        return !candidate.supervisor_id && multi.length === 0;
      });
    } else if (filterSupervisor !== "all") {
      filtered = filtered.filter((candidate) => {
        const multi = selectedSupervisors[candidate.id] || [];
        return candidate.supervisor_id === filterSupervisor || multi.includes(filterSupervisor);
      });
    }
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      filtered = filtered.filter((candidate) => 
        cleanText(candidate.full_name).toLowerCase().includes(term) ||
        cleanText(candidate.email).toLowerCase().includes(term) ||
        cleanText(candidate.phone).toLowerCase().includes(term)
      );
    }

    filtered.sort((a, b) => {
      const aMulti = selectedSupervisors[a.id] || [];
      const bMulti = selectedSupervisors[b.id] || [];
      const aIsAssigned = !!(a.supervisor_id || aMulti.length > 0);
      const bIsAssigned = !!(b.supervisor_id || bMulti.length > 0);
      if (aIsAssigned && !bIsAssigned) return -1;
      if (!aIsAssigned && bIsAssigned) return 1;
      return cleanText(a.full_name).toLowerCase().localeCompare(cleanText(b.full_name).toLowerCase());
    });

    return filtered;
  }

  function getUnassignedCandidates() {
    return candidates.filter((candidate) => {
      const multi = selectedSupervisors[candidate.id] || [];
      return !candidate.supervisor_id && multi.length === 0;
    });
  }

  function clearMessageAfterDelay() {
    setTimeout(() => setMessage({ type: "", text: "" }), 4500);
  }

  async function syncMultipleAssignments(candidateId, supervisorIds) {
    const { data: session } = await supabase.auth.getSession();
    const token = session?.session?.access_token;
    if (!token) throw new Error("Not authenticated");

    const uniqueSupervisorIds = [...new Set(supervisorIds)];
    const response = await fetch("/api/admin/supervisors/assign-multiple", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ candidateId, supervisorIds: uniqueSupervisorIds })
    });

    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `API returned ${response.status}`);
    if (!result.success) {
      const detailedErrors = result.results?.filter((r) => !r.success)?.map((r) => `${r.candidateId || "candidate"}: ${r.error || "Unknown error"}`)?.join(" | ");
      throw new Error(detailedErrors || result.error || result.message || "Failed to assign supervisors");
    }
    return result;
  }

  async function handleAssign(candidateId) {
    const supervisorIds = selectedSupervisors[candidateId] || [];
    if (supervisorIds.length === 0) {
      setMessage({ type: "error", text: "Please select at least one supervisor before assigning." });
      return;
    }
    try {
      setProcessingCandidate(candidateId);
      setMessage({ type: "", text: "" });
      await syncMultipleAssignments(candidateId, supervisorIds);
      setMessage({ type: "success", text: `Candidate assigned to ${supervisorIds.length} supervisor(s) successfully.` });
      // 👇 Close the edit dropdown after save
      setEditingCandidates((prev) => ({ ...prev, [candidateId]: false }));
      await fetchData();
      clearMessageAfterDelay();
    } catch (error) {
      setMessage({ type: "error", text: "Failed to assign candidate: " + getReadableError(error) });
    } finally {
      setProcessingCandidate(null);
    }
  }

  async function handleClearAssignment(candidateId) {
    if (!window.confirm("Clear all supervisor assignments for this candidate?")) return;
    try {
      setProcessingCandidate(candidateId);
      setMessage({ type: "", text: "" });
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) throw new Error("Not authenticated");

      const response = await fetch("/api/admin/supervisors/clear-assignments", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `API returned ${response.status}`);
      if (!result.success) throw new Error(result.error || "Failed to clear assignments");

      setMessage({ type: "success", text: "All supervisor assignments cleared." });
      setEditingCandidates((prev) => ({ ...prev, [candidateId]: false }));
      await fetchData();
      clearMessageAfterDelay();
    } catch (error) {
      setMessage({ type: "error", text: "Failed to clear assignment: " + getReadableError(error) });
    } finally {
      setProcessingCandidate(null);
    }
  }

  async function handleBulkAssign() {
    const unassigned = getUnassignedCandidates();
    if (unassigned.length === 0) return setMessage({ type: "error", text: "No unassigned candidates found." });
    if (!selectedBulkSupervisors || selectedBulkSupervisors.length === 0) return setMessage({ type: "error", text: "Please select at least one supervisor." });

    const uniqueBulkSupervisors = [...new Set(selectedBulkSupervisors)];
    const supervisorNames = uniqueBulkSupervisors.map((id) => supervisors.find((s) => s.id === id)?.full_name || id).join(", ");

    if (!window.confirm("Assign " + unassigned.length + " unassigned candidate(s) to " + supervisorNames + "?")) return;

    try {
      setBulkProcessing(true);
      setMessage({ type: "", text: "" });
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) throw new Error("Not authenticated");

      const candidateIds = unassigned.map((c) => c.id);
      const response = await fetch("/api/admin/supervisors/assign-multiple", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ candidateIds, supervisorIds: uniqueBulkSupervisors, isBulk: true })
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `API returned ${response.status}`);
      if (!result.success) throw new Error(result.error || "Failed to assign supervisors");

      setSelectedBulkSupervisors([]);
      setMessage({ type: "success", text: `Bulk assignment completed for ${unassigned.length} candidate(s).` });
      await fetchData();
      clearMessageAfterDelay();
    } catch (error) {
      setMessage({ type: "error", text: "Failed to complete bulk assignment: " + getReadableError(error) });
    } finally {
      setBulkProcessing(false);
    }
  }

  async function handleBulkUnassign() {
    if (selectedCandidateIds.length === 0) return setMessage({ type: "error", text: "No candidates selected." });
    
    const assignedSelected = selectedCandidateIds.filter((id) => {
      const candidate = candidates.find((c) => c.id === id);
      const multi = selectedSupervisors[id] || [];
      return candidate && (candidate.supervisor_id || multi.length > 0);
    });

    if (assignedSelected.length === 0) return setMessage({ type: "error", text: "None of the selected candidates have supervisor assignments." });
    if (!window.confirm(`Clear ALL supervisor assignments for ${assignedSelected.length} candidate(s)?`)) return;

    try {
      setBulkUnassigning(true);
      setMessage({ type: "", text: "" });
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) throw new Error("Not authenticated");

      const response = await fetch("/api/admin/supervisors/clear-assignments", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ candidateIds: assignedSelected })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `API returned ${response.status}`);
      if (!result.success) throw new Error(result.error || "Failed to clear assignments");

      setMessage({ type: "success", text: `Cleared assignments for ${assignedSelected.length} candidate(s).` });
      setSelectedCandidateIds([]);
      await fetchData();
      clearMessageAfterDelay();
    } catch (error) {
      setMessage({ type: "error", text: "Failed to bulk unassign: " + getReadableError(error) });
    } finally {
      setBulkUnassigning(false);
    }
  }

  async function handleBulkReset() {
    if (selectedCandidateIds.length === 0) return setMessage({ type: "error", text: "No candidates selected." });

    if (!window.confirm(`Are you sure you want to CLEAR ALL REPORTS AND ASSESSMENTS for ${selectedCandidateIds.length} candidate(s)?\n\nThis will wipe their scores, sessions, and reports. They will need to start from scratch. This cannot be undone.`)) {
      return;
    }

    try {
      setBulkUnassigning(true);
      setMessage({ type: "", text: "" });

      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) throw new Error("Not authenticated");

      const response = await fetch("/api/supervisor/bulk-reset-assessments", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ candidateIds: selectedCandidateIds, confirmBulkReset: true })
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || result.error || "Failed to reset candidates.");
      }

      setMessage({ type: "success", text: `Successfully cleared all reports for ${selectedCandidateIds.length} candidate(s).` });
      setSelectedCandidateIds([]);
      await fetchData();
      clearMessageAfterDelay();
    } catch (error) {
      setMessage({ type: "error", text: "Failed to reset candidates: " + getReadableError(error) });
    } finally {
      setBulkUnassigning(false);
    }
  }

  async function handleEmailBulkAssign() {
    const emails = parseEmailList(emailInput);
    if (emails.length === 0) return setMessage({ type: "error", text: "No valid email addresses found." });
    if (!emailSupervisors || emailSupervisors.length === 0) return setMessage({ type: "error", text: "Please select at least one supervisor." });

    const uniqueSupervisors = [...new Set(emailSupervisors)];
    try {
      setEmailProcessing(true);
      setEmailResult(null);
      setMessage({ type: "", text: "" });
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) throw new Error("Not authenticated");

      const resolveResp = await fetch("/api/admin/candidates/resolve-emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ emails })
      });
      const resolveData = await resolveResp.json();
      if (!resolveResp.ok || !resolveData.success) throw new Error(resolveData.error || `Resolve failed`);

      const found = resolveData.found || [];
      const notFound = resolveData.notFound || [];
      if (found.length === 0) {
        setEmailResult({ found: [], notFound, failed: [], assignedCount: 0 });
        return setMessage({ type: "error", text: `None of the ${emails.length} email(s) matched.` });
      }

      if (!window.confirm(`Assign ${found.length} registered candidate(s) to ${uniqueSupervisors.length} supervisor(s)?\n${notFound.length} email(s) will be skipped.`)) {
        setEmailProcessing(false); return;
      }

      const candidateIds = found.map((f) => f.candidateId);
      const assignResp = await fetch("/api/admin/supervisors/assign-multiple", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ candidateIds, supervisorIds: uniqueSupervisors, isBulk: true })
      });
      const assignData = await assignResp.json();
      
      let failed = [];
      if (!assignResp.ok) throw new Error(assignData.error || `Assign failed`);
      if (Array.isArray(assignData.results)) failed = assignData.results.filter((r) => !r.success);
      else if (!assignData.success) throw new Error(assignData.error || "Failed to assign supervisors");

      const assignedCount = candidateIds.length - failed.length;
      setEmailResult({ found, notFound, failed, assignedCount });
      setMessage({ type: "success", text: `Assigned ${assignedCount} candidate(s). ${notFound.length} skipped, ${failed.length} failed.` });
      await fetchData();
      clearMessageAfterDelay();
    } catch (error) {
      setMessage({ type: "error", text: "Email bulk assign failed: " + getReadableError(error) });
    } finally {
      setEmailProcessing(false);
    }
  }

  const toggleMultiSelect = (candidateId) => {
    setShowMultiSelect((prev) => {
      const newState = !prev[candidateId];
      if (!newState) {
        const current = selectedSupervisors[candidateId] || [];
        if (current.length > 1) setSelectedSupervisors((prevSelected) => ({ ...prevSelected, [candidateId]: current.slice(0, 1) }));
      }
      return { ...prev, [candidateId]: newState };
    });
  };

  const handleSupervisorToggle = (candidateId, supervisorId) => {
    setSelectedSupervisors((prev) => {
      const current = prev[candidateId] || [];
      return { ...prev, [candidateId]: current.includes(supervisorId) ? current.filter((id) => id !== supervisorId) : [...current, supervisorId] };
    });
  };

  const handleSingleSelectChange = (candidateId, supervisorId) => {
    setSelectedSupervisors((prev) => ({ ...prev, [candidateId]: supervisorId ? [supervisorId] : [] }));
  };

  const toggleCandidateSelection = (candidateId) => {
    setSelectedCandidateIds((prev) => prev.includes(candidateId) ? prev.filter((id) => id !== candidateId) : [...prev, candidateId]);
  };

  const toggleSelectAllVisible = (visibleList, checked) => {
    if (checked) setSelectedCandidateIds((prev) => [...new Set([...prev, ...visibleList.map((c) => c.id)])]);
    else {
      const visibleIds = new Set(visibleList.map((c) => c.id));
      setSelectedCandidateIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    }
  };

  const visibleCandidates = filteredCandidates();
  const parsedEmails = parseEmailList(emailInput);

  const assignedCount = candidates.filter((c) => c.supervisor_id || (selectedSupervisors[c.id] || []).length > 0).length;
  const unassignedCount = candidates.length - assignedCount;
  
  const visibleIds = visibleCandidates.map((c) => c.id);
  const visibleSelectedCount = visibleIds.filter((id) => selectedCandidateIds.includes(id)).length;
  const allVisibleSelected = visibleIds.length > 0 && visibleSelectedCount === visibleIds.length;
  const someVisibleSelected = visibleSelectedCount > 0 && visibleSelectedCount < visibleIds.length;

  if (checkingAuth) return <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}><p>Checking authorization...</p></div>;
  if (!isAdmin) return <div>Access Denied</div>;

  return (
    <AppLayout background="/images/admin-bg.jpg">
      <div style={{ padding: "24px", maxWidth: "1400px", margin: "0 auto" }}>
        
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <h1 style={styles.title}>Assign Candidates to Supervisors</h1>
            <p style={styles.subtitle}>Manage candidate ownership and supervisor visibility. Select multiple supervisors per candidate.</p>
          </div>
          <button onClick={() => fetchData()} style={styles.refreshButton}>Refresh</button>
        </div>

        {message.text && (
          <div style={{ ...styles.message, background: message.type === "success" ? "#e8f5e9" : "#ffebee", color: message.type === "success" ? "#2e7d32" : "#c62828", border: "1px solid " + (message.type === "success" ? "#a5d6a7" : "#ffcdd2") }}>
            {message.text}
          </div>
        )}

        <div style={styles.statsGrid}>
          <StatCard icon="👥" label="Total Candidates" value={candidates.length} />
          <StatCard icon="✅" label="Assigned" value={assignedCount} />
          <StatCard icon="⏳" label="Unassigned" value={unassignedCount} />
          <StatCard icon="👑" label="Active Supervisors" value={supervisors.length} />
        </div>

        <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", marginBottom: "20px", background: "white", padding: "20px", borderRadius: "12px", boxShadow: "0 4px 12px rgba(0,0,0,0.08)", alignItems: "center" }}>
          <div style={{ flex: "1 1 250px" }}>
            <input type="text" placeholder="Search candidates by name, email, or phone..." value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} style={styles.searchInput} />
          </div>
          <div style={{ flex: "1 1 200px" }}>
            <select value={filterSupervisor} onChange={(event) => setFilterSupervisor(event.target.value)} style={styles.filterSelect}>
              <option value="all">All Candidates (Assigned First)</option>
              <option value="unassigned">Unassigned Only</option>
              {supervisors.map((supervisor) => (
                <option key={supervisor.id} value={supervisor.id}>Assigned to: {supervisor.full_name || supervisor.email}</option>
              ))}
            </select>
          </div>
          <div>
            <button onClick={() => setShowEmailPanel((v) => !v)} style={styles.emailToggleButton}>
              {showEmailPanel ? "Hide Email Bulk Assign" : "📧 Bulk Assign by Email List"}
            </button>
          </div>
        </div>

        {showEmailPanel && (
          <div style={styles.emailPanel}>
            <div style={styles.emailPanelHeader}>
              <h3 style={styles.emailPanelTitle}>Bulk Assign by Email List</h3>
              <p style={styles.emailPanelHint}>Paste emails of registered candidates, separated by newlines, commas, or semicolons.</p>
            </div>
            <textarea value={emailInput} onChange={(e) => setEmailInput(e.target.value)} placeholder={"alice@example.com\nbob@example.com"} style={styles.emailTextarea} rows={5} />
            <div style={styles.emailCountRow}>
              <span style={styles.emailCountText}>{parsedEmails.length} valid email(s) detected</span>
              {parsedEmails.length > 0 && <button onClick={() => setEmailInput("")} style={styles.multiToggleButton}>Clear</button>}
            </div>
            <div style={styles.emailSupervisorBlock}>
              <label style={styles.emailSupervisorLabel}>Assign to supervisor(s):</label>
              <select multiple value={emailSupervisors} onChange={(event) => {
                const options = event.target.options;
                const values = [];
                for (let i = 0; i < options.length; i++) { if (options[i].selected) values.push(options[i].value); }
                setEmailSupervisors(values);
              }} style={styles.emailSupervisorSelect}>
                {supervisors.map((sup) => <option key={sup.id} value={sup.id}>{sup.full_name || sup.email}</option>)}
              </select>
            </div>
            <div style={styles.emailActionRow}>
              <button onClick={handleEmailBulkAssign} disabled={emailProcessing || parsedEmails.length === 0 || emailSupervisors.length === 0} style={{ ...styles.bulkButton, opacity: (emailProcessing || parsedEmails.length === 0 || emailSupervisors.length === 0) ? 0.5 : 1, padding: "12px 24px", fontSize: "15px" }}>
                {emailProcessing ? "Processing..." : `Assign ${parsedEmails.length} Candidate(s)`}
              </button>
            </div>
            {emailResult && (
              <div style={styles.emailResultBlock}>
                <h4 style={styles.emailResultTitle}>Bulk Assign Summary</h4>
                <ul style={styles.emailResultList}>
                  <li><strong>Assigned:</strong> {emailResult.assignedCount}</li>
                  {emailResult.notFound.length > 0 && <li style={{ color: "#b91c1c" }}><strong>Not registered:</strong> {emailResult.notFound.join(", ")}</li>}
                  {emailResult.failed.length > 0 && <li style={{ color: "#b91c1c" }}><strong>Failed:</strong> {emailResult.failed.map(f => f.candidateId).join(", ")}</li>}
                </ul>
              </div>
            )}
          </div>
        )}

        <div style={styles.tableContainer}>
          {loading ? (
            <div style={styles.loadingState}><div style={styles.spinnerDark} /><p>Loading candidates...</p></div>
          ) : (
            <>
              {unassignedCount > 0 && (
                <div style={styles.bulkActions}>
                  <span style={styles.bulkLabel}>Bulk Assign Unassigned ({unassignedCount}):</span>
                  <div style={styles.bulkMultiSelect}>
                    <select multiple value={selectedBulkSupervisors} onChange={(event) => {
                      const options = event.target.options;
                      const values = [];
                      for (let i = 0; i < options.length; i++) { if (options[i].selected) values.push(options[i].value); }
                      setSelectedBulkSupervisors(values);
                    }} style={styles.bulkMultiSelectInput}>
                      {supervisors.map((supervisor) => <option key={supervisor.id} value={supervisor.id}>{supervisor.full_name || supervisor.email}</option>)}
                    </select>
                  </div>
                  <button onClick={handleBulkAssign} disabled={selectedBulkSupervisors.length === 0 || bulkProcessing} style={{ ...styles.bulkButton, opacity: selectedBulkSupervisors.length === 0 || bulkProcessing ? 0.5 : 1 }}>
                    {bulkProcessing ? "Assigning..." : `Assign All`}
                  </button>
                </div>
              )}

              {selectedCandidateIds.length > 0 && (
                <div style={styles.bulkActions}>
                  <span style={styles.bulkLabel}>{selectedCandidateIds.length} candidate(s) selected</span>
                  <button onClick={() => setSelectedCandidateIds([])} style={styles.multiToggleButton}>Clear Selection</button>
                  <button onClick={handleBulkUnassign} disabled={bulkUnassigning} style={{ ...styles.bulkButton, background: "#b91c1c", opacity: bulkUnassigning ? 0.5 : 1 }}>
                    {bulkUnassigning ? "Unassigning..." : `Unassign All`}
                  </button>
                  <button onClick={handleBulkReset} disabled={bulkUnassigning} style={{ ...styles.bulkButton, background: "#f59e0b", opacity: bulkUnassigning ? 0.5 : 1 }}>
                    {bulkUnassigning ? "Resetting..." : `🔄 Reset Reports`}
                  </button>
                </div>
              )}

              <div style={styles.resultSummary}>Showing {visibleCandidates.length} of {candidates.length} candidates</div>

              <div style={styles.tableWrapper}>
                <table style={styles.table}>
                  <thead>
                    <tr style={styles.tableHeadRow}>
                      <th style={styles.tableHead}>
                        <input type="checkbox" checked={allVisibleSelected} ref={(el) => { if (el) el.indeterminate = someVisibleSelected; }} onChange={(e) => toggleSelectAllVisible(visibleCandidates, e.target.checked)} style={styles.checkbox} />
                      </th>
                      <th style={styles.tableHead}>Candidate</th>
                      <th style={styles.tableHead}>Contact</th>
                      <th style={styles.tableHead}>Current Supervisor(s)</th>
                      <th style={styles.tableHead}>Assign Supervisors</th>
                      <th style={styles.tableHead}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleCandidates.length === 0 ? (
                      <tr><td colSpan="6" style={styles.noData}>No candidates match the current filter.</td></tr>
                    ) : (
                      visibleCandidates.map((candidate) => {
                        const candidateSelectedSupervisors = selectedSupervisors[candidate.id] || [];
                        const isProcessing = processingCandidate === candidate.id;
                        const isAssignDisabled = candidateSelectedSupervisors.length === 0 || isProcessing;
                        const isMultiSelect = showMultiSelect[candidate.id] || false;
                        const supervisorIds = selectedSupervisors[candidate.id] || [];
                        const supervisorNames = [...new Set(supervisorIds.map(id => supervisors.find(s => s.id === id)?.full_name || id))];

                        const isEditing = editingCandidates[candidate.id] || false;
                        const hasAssignments = supervisorNames.length > 0;

                        return (
                          <tr key={candidate.id} style={styles.tableRow}>
                            <td style={styles.tableCell}>
                              <input type="checkbox" checked={selectedCandidateIds.includes(candidate.id)} onChange={() => toggleCandidateSelection(candidate.id)} style={styles.checkbox} />
                            </td>
                            <td style={styles.tableCell}>
                              <div style={styles.candidateInfo}>
                                <div style={styles.candidateAvatar}>{getInitial(candidate.full_name, candidate.email)}</div>
                                <div>
                                  <div style={styles.candidateName}>{candidate.full_name || "Unnamed"}</div>
                                  <div style={styles.candidateId}>ID: {candidate.id ? candidate.id.substring(0, 8) : "N/A"}...</div>
                                </div>
                              </div>
                            </td>
                            <td style={styles.tableCell}>
                              <div style={styles.candidateEmail}>{candidate.email || "No email"}</div>
                              {candidate.phone && <div style={styles.candidatePhone}>{candidate.phone}</div>}
                            </td>
                            <td style={styles.tableCell}>
                              {supervisorNames.length > 0 ? (
                                <div style={styles.assignedBadge}>
                                  <span style={styles.assignedName}>
                                    {supervisorNames.length} {supervisorNames.length === 1 ? 'Supervisor' : 'Supervisors'}
                                  </span>
                                  {supervisorNames.length > 1 && (
                                    <span style={styles.multipleBadge} title={supervisorNames.join(', ')}>
                                      View all {supervisorNames.length}
                                    </span>
                                  )}
                                  {supervisorNames.length === 1 && (
                                    <span style={styles.multipleBadge} title={supervisorNames[0]}>
                                      {supervisorNames[0]}
                                    </span>
                                  )}
                                </div>
                              ) : <span style={styles.unassignedBadge}>Unassigned</span>}
                            </td>
                            <td style={styles.tableCell}>
                              <div style={styles.assignContainer}>
                                {hasAssignments && !isEditing ? (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', height: '36px' }}>
                                    <span style={{ fontSize: '13px', color: '#64748b' }}>Assigned</span>
                                    <button onClick={() => setEditingCandidates(prev => ({ ...prev, [candidate.id]: true }))} style={styles.multiToggleButton}>Edit</button>
                                  </div>
                                ) : (
                                  <>
                                    {!isMultiSelect ? (
                                      <div style={styles.singleSelectMode}>
                                        <select value={candidateSelectedSupervisors[0] || ""} onChange={(e) => handleSingleSelectChange(candidate.id, e.target.value)} style={styles.assignSelect}>
                                          <option value="">Select Supervisor</option>
                                          {supervisors.map((s) => <option key={s.id} value={s.id}>{s.full_name || s.email}</option>)}
                                        </select>
                                        <button onClick={() => toggleMultiSelect(candidate.id)} style={styles.multiToggleButton}>Multiple</button>
                                      </div>
                                    ) : (
                                      <div style={styles.multiSelectMode}>
                                        <div style={styles.checkboxGroup}>
                                          {supervisors.map((s) => (
                                            <label key={s.id} style={styles.checkboxLabel}>
                                              <input type="checkbox" checked={candidateSelectedSupervisors.includes(s.id)} onChange={() => handleSupervisorToggle(candidate.id, s.id)} style={styles.checkbox} />
                                              {s.full_name || s.email}
                                            </label>
                                          ))}
                                        </div>
                                        <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                                          <button onClick={() => toggleMultiSelect(candidate.id)} style={styles.multiToggleButton}>Single</button>
                                          {hasAssignments && <button onClick={() => setEditingCandidates(prev => ({ ...prev, [candidate.id]: false }))} style={styles.multiToggleButton}>Close</button>}
                                        </div>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                            <td style={styles.tableCell}>
                              <div style={styles.actionGroup}>
                                <button onClick={() => handleAssign(candidate.id)} disabled={isAssignDisabled} style={{ ...styles.assignButton, opacity: isAssignDisabled ? 0.5 : 1 }}>
                                  {isProcessing ? "Saving..." : "Assign"}
                                </button>
                                {(candidate.supervisor_id || candidateSelectedSupervisors.length > 0) && (
                                  <button onClick={() => handleClearAssignment(candidate.id)} disabled={isProcessing} style={{ ...styles.clearAssignmentButton, opacity: isProcessing ? 0.5 : 1 }}>
                                    Clear All
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

function StatCard({ icon, label, value }) {
  return (
    <div style={styles.statCard}>
      <div style={styles.statIcon}>{icon}</div>
      <div>
        <div style={styles.statLabel}>{label}</div>
        <div style={styles.statValue}>{value}</div>
      </div>
    </div>
  );
}

const styles = {
  checkingContainer: { minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #0a1929 0%, #1a2a3a 100%)", color: "white", padding: "20px", textAlign: "center" },
  checkingText: { margin: 0, color: "rgba(255,255,255,0.9)", fontSize: "14px" },
  spinner: { width: "40px", height: "40px", border: "4px solid rgba(255,255,255,0.3)", borderTop: "4px solid white", borderRadius: "50%", animation: "spin 1s linear infinite", marginBottom: "20px" },
  spinnerDark: { width: "38px", height: "38px", border: "4px solid #e2e8f0", borderTop: "4px solid #0a1929", borderRadius: "50%", animation: "spin 1s linear infinite", margin: "0 auto 16px" },
  title: { margin: 0, color: "#0a1929", fontSize: "24px", fontWeight: 800 },
  subtitle: { margin: "6px 0 0", color: "#667085", fontSize: "14px" },
  refreshButton: { padding: "10px 18px", background: "#1565c0", color: "white", border: "none", borderRadius: "8px", fontSize: "14px", fontWeight: 700, cursor: "pointer" },
  message: { padding: "13px 18px", borderRadius: "10px", marginBottom: "20px", fontSize: "14px", lineHeight: 1.5 },
  statsGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "18px", marginBottom: "24px" },
  statCard: { background: "white", padding: "20px", borderRadius: "12px", display: "flex", alignItems: "center", gap: "15px", boxShadow: "0 4px 12px rgba(0,0,0,0.08)", border: "1px solid #eef2f7" },
  statIcon: { fontSize: "32px" },
  statLabel: { fontSize: "13px", color: "#718096", marginBottom: "4px", fontWeight: 700 },
  statValue: { fontSize: "24px", fontWeight: 800, color: "#0a1929" },
  searchInput: { width: "100%", padding: "11px 16px", border: "2px solid #e2e8f0", borderRadius: "8px", fontSize: "14px", outline: "none", boxSizing: "border-box" },
  filterSelect: { width: "100%", padding: "11px 16px", border: "2px solid #e2e8f0", borderRadius: "8px", fontSize: "14px", background: "white", cursor: "pointer", boxSizing: "border-box" },
  emailToggleButton: { padding: "11px 20px", background: "#0a1929", color: "white", border: "none", borderRadius: "8px", fontSize: "14px", fontWeight: 700, cursor: "pointer", height: "44px", whiteSpace: "nowrap" },
  emailPanel: { background: "white", padding: "24px", borderRadius: "12px", boxShadow: "0 4px 12px rgba(0,0,0,0.08)", marginBottom: "20px", display: "flex", flexDirection: "column", gap: "16px" },
  emailPanelHeader: { marginBottom: "8px" },
  emailPanelTitle: { margin: "0 0 8px", color: "#0a1929", fontSize: "18px", fontWeight: 800 },
  emailPanelHint: { margin: 0, color: "#667085", fontSize: "13px", lineHeight: 1.5 },
  emailTextarea: { width: "100%", padding: "12px", border: "2px solid #e2e8f0", borderRadius: "8px", fontSize: "14px", fontFamily: "monospace", outline: "none", boxSizing: "border-box", resize: "vertical" },
  emailCountRow: { display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", padding: "10px 16px", borderRadius: "8px", border: "1px solid #e2e8f0" },
  emailCountText: { fontWeight: 700, color: "#1565c0", fontSize: "14px" },
  emailSupervisorBlock: { display: "flex", flexDirection: "column", gap: "8px" },
  emailSupervisorLabel: { fontWeight: 700, color: "#0a1929", fontSize: "14px" },
  emailSupervisorSelect: { padding: "8px", border: "2px solid #e2e8f0", borderRadius: "8px", fontSize: "14px", background: "white", height: "120px" },
  emailActionRow: { display: "flex", justifyContent: "flex-end", marginTop: "8px" },
  emailResultBlock: { background: "#f0fdf4", border: "1px solid #bbf7d0", padding: "16px", borderRadius: "8px", marginTop: "16px" },
  emailResultTitle: { margin: "0 0 12px", color: "#166534", fontSize: "16px", fontWeight: 800 },
  emailResultList: { margin: 0, paddingLeft: "20px", fontSize: "14px", color: "#14532d", display: "flex", flexDirection: "column", gap: "6px" },
  bulkActions: { background: "#f0f9f0", padding: "15px 20px", borderRadius: "10px", marginBottom: "20px", display: "flex", gap: "15px", alignItems: "center", flexWrap: "wrap", border: "1px solid #c6f6d5" },
  bulkLabel: { fontWeight: 800, color: "#0a5c2e" },
  bulkMultiSelect: { display: "flex", flexDirection: "column", gap: "4px" },
  bulkMultiSelectInput: { padding: "8px", border: "2px solid #c6f6d5", borderRadius: "8px", fontSize: "14px", minWidth: "250px", background: "white", height: "80px" },
  multiSelectHint: { fontSize: "11px", color: "#718096" },
  bulkButton: { padding: "9px 20px", background: "#0a5c2e", color: "white", border: "none", borderRadius: "8px", fontSize: "14px", fontWeight: 800, cursor: "pointer" },
  tableContainer: { background: "white", padding: "24px", borderRadius: "16px", boxShadow: "0 4px 12px rgba(0,0,0,0.08)" },
  loadingState: { textAlign: "center", padding: "60px", color: "#667085" },
  resultSummary: { marginBottom: "14px", fontSize: "13px", color: "#667085", fontWeight: 700 },
  tableWrapper: { overflowX: "auto" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: "14px", minWidth: "900px" },
  tableHeadRow: { borderBottom: "2px solid #0a1929", background: "#f8fafc" },
  tableHead: { padding: "15px", fontWeight: 800, color: "#0a1929", textAlign: "left" },
  tableRow: { borderBottom: "1px solid #e2e8f0" },
  tableCell: { padding: "15px", verticalAlign: "top" },
  noData: { padding: "40px", textAlign: "center", color: "#718096", fontStyle: "italic" },
  candidateInfo: { display: "flex", alignItems: "center", gap: "12px" },
  candidateAvatar: { width: "40px", height: "40px", borderRadius: "20px", background: "#0a1929", color: "white", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px", fontWeight: 800 },
  candidateName: { fontWeight: 800, color: "#0a1929", marginBottom: "4px" },
  candidateId: { fontSize: "11px", color: "#718096", fontFamily: "monospace" },
  candidateEmail: { fontSize: "14px", color: "#0a1929", marginBottom: "4px" },
  candidatePhone: { fontSize: "12px", color: "#718096" },
  assignedBadge: { display: "flex", flexDirection: "column", gap: "4px" },
  assignedName: { fontWeight: 800, color: "#0a1929", fontSize: "14px", display: "block" },
  multipleBadge: { display: "inline-block", padding: "2px 10px", background: "#e3f2fd", color: "#1565c0", borderRadius: "12px", fontSize: "11px", fontWeight: 700, cursor: "help" },
  unassignedBadge: { display: "inline-block", padding: "4px 12px", background: "#fef2f2", color: "#b91c1c", borderRadius: "20px", fontSize: "12px", fontWeight: 800 },
  assignContainer: { minWidth: "220px" },
  singleSelectMode: { display: "flex", gap: "6px", alignItems: "center" },
  multiSelectMode: { display: "flex", flexDirection: "column", gap: "6px", maxHeight: "140px", overflow: "hidden" },
  assignSelect: { flex: 1, padding: "8px 12px", border: "2px solid #e2e8f0", borderRadius: "6px", fontSize: "13px", background: "white", cursor: "pointer", minWidth: "160px" },
  checkboxGroup: { display: "flex", flexDirection: "column", gap: "4px", maxHeight: "100px", overflowY: "auto", padding: "4px 8px", border: "1px solid #e2e8f0", borderRadius: "6px" },
  checkboxLabel: { display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", cursor: "pointer" },
  checkbox: { cursor: "pointer" },
  multiToggleButton: { padding: "4px 12px", background: "#e2e8f0", border: "none", borderRadius: "4px", fontSize: "12px", fontWeight: 700, cursor: "pointer", color: "#0a1929", marginTop: "4px", flexShrink: 0 },
  actionGroup: { display: "flex", gap: "8px", flexWrap: "wrap" },
  assignButton: { padding: "8px 16px", background: "#4caf50", color: "white", border: "none", borderRadius: "6px", fontSize: "13px", fontWeight: 800, cursor: "pointer" },
  clearAssignmentButton: { padding: "8px 16px", background: "#f44336", color: "white", border: "none", borderRadius: "6px", fontSize: "13px", fontWeight: 800, cursor: "pointer" },
};
