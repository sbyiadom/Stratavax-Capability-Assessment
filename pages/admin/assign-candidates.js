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

function formatDate(value) {
  if (!value) return "N/A";
  try {
    return new Date(value).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  } catch (error) {
    return "N/A";
  }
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

        {/* Filter Bar with flex-wrap to prevent cutoff */}
        <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", marginBottom: "20px", background: "white", padding: "20px", borderRadius: "12px", boxShadow: "0 4px 12px rgba(0,0,0,0.08)", alignItems: "center" }}>
          <div style={{ flex: "1 1 250px" }}>
            <input type="text" placeholder="Search candidates by name, email, or phone..." value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} style={styles.searchInput} />
          </div>
          <div style={{ flex: "1 1 200px" }}>
            <select value={filterSupervisor} onChange={(event) => setFilterSupervisor(event.target.value)} style={styles.filterSelect}>
              <option value="all">All Candidates</option>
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
              <p style={styles.emailPanelHint}>Paste emails of registered candidates
