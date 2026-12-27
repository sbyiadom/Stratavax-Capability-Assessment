// components/AppLayout.js
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { supabase } from "../supabase/client";
import AdminSidebar from "./AdminSidebar";
import CandidateSidebar, { MobileMenuButton } from "./CandidateSidebar";
import SupervisorNotificationsBell from "./SupervisorNotificationsBell";

const Icons = {
  Menu: () => (<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>),
  Close: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>),
};

// ============================================================
// SUPERVISOR SIDEBAR — built into AppLayout so no new file needed
// ============================================================
const SUPERVISOR_COLORS = {
  accent: '#2563EB',
  sidebarBg: '#0F2747',
  sidebarHover: '#1a3a6b',
};

const SUPERVISOR_MENU_GROUPS = [
  {
    id: 'main',
    label: 'Main',
    items: [
      { id: 'dashboard', label: 'Dashboard', href: '/supervisor', icon: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>) },
    ],
  },
  {
    id: 'my-candidates',
    label: 'My Candidates',
    items: [
      { id: 'manage-candidate', label: 'View Candidates', href: '/supervisor/manage-candidate', icon: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>) },
      { id: 'add-candidate', label: 'Add Candidate', href: '/supervisor/add-candidate', icon: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="8" r="4"/><path d="M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="16" y1="11" x2="22" y2="11"/></svg>) },
      { id: 'assign-assessment', label: 'Assign Assessment', href: '/supervisor/assign-assessment', icon: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>) },
      { id: 'batch-manage', label: 'Batch Manage', href: '/supervisor/batch-manage', icon: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>) },
      { id: 'reset-password', label: 'Reset Password', href: '/supervisor/reset-password', icon: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>) },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    items: [
      { id: 'reports-ns', label: 'National Service Reports', href: '/supervisor/reports?tab=national', icon: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>) },
      { id: 'reports-other', label: 'Other Reports', href: '/supervisor/reports?tab=other', icon: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>) },
      { id: 'export-dashboard', label: 'Export Dashboard', href: '/supervisor/export-dashboard', icon: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>) },
    ],
  },
  {
    id: 'support',
    label: 'Support',
    items: [
      { id: 'support-inbox', label: 'Support Inbox', href: '/supervisor/support-inbox', icon: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16v12H4z"/><path d="M4 8h16"/></svg>) },
    ],
  },
];

function flattenSupervisorItems() {
  const flat = [];
  for (const group of SUPERVISOR_MENU_GROUPS) {
    for (const item of group.items) flat.push(item);
  }
  return flat;
}
const FLAT_SUPERVISOR_ITEMS = flattenSupervisorItems();

function normalizeSupervisorPath(href) {
  if (!href) return '';
  const qIdx = href.indexOf('?');
  return qIdx === -1 ? href : href.slice(0, qIdx);
}

function getActiveSupervisorId(pathname) {
  if (!pathname) return null;
  const exact = FLAT_SUPERVISOR_ITEMS.find((m) => normalizeSupervisorPath(m.href) === pathname);
  if (exact) return exact.id;
  let best = null;
  let bestLen = 0;
  for (const m of FLAT_SUPERVISOR_ITEMS) {
    const p = normalizeSupervisorPath(m.href);
    if (p === '/supervisor') continue;
    if (pathname === p || pathname.startsWith(p + '/')) {
      if (p.length > bestLen) { best = m; bestLen = p.length; }
    }
  }
  return best ? best.id : null;
}

function SupervisorSidebar({ isOpen, toggleSidebar, handleLogout, userRole }) {
  const router = useRouter();
  if (userRole !== 'supervisor') return null;
  const activeId = getActiveSupervisorId(router.pathname);

  const handleNavigation = (href) => {
    if (typeof window !== 'undefined' && window.innerWidth < 768 && toggleSidebar) toggleSidebar();
    router.push(href);
  };

  return (
    <div
      style={{ ...stylesSupervisorSidebar.sidebar, transform: isOpen ? 'translateX(0)' : 'translateX(-100%)' }}
      className="app-sidebar no-print"
    >
      <div style={stylesSupervisorSidebar.logoArea}>
        <div style={stylesSupervisorSidebar.logoIcon}>S</div>
        <span style={stylesSupervisorSidebar.logoText}>Stratavax</span>
        {typeof window !== 'undefined' && window.innerWidth < 768 && (
          <button
            onClick={toggleSidebar}
            style={stylesSupervisorSidebar.closeBtn}
            aria-label="Close menu"
          >
            <Icons.Close />
          </button>
        )}
      </div>

      <nav style={stylesSupervisorSidebar.nav}>
        {SUPERVISOR_MENU_GROUPS.map((group) => (
          <div key={group.id} style={stylesSupervisorSidebar.group}>
            <div style={stylesSupervisorSidebar.groupLabel}>{group.label}</div>
            {group.items.map((item) => {
              const isActive = activeId === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavigation(item.href)}
                  style={{
                    ...stylesSupervisorSidebar.navItem,
                    backgroundColor: isActive ? SUPERVISOR_COLORS.sidebarHover : 'transparent',
                    borderLeft: isActive ? `3px solid ${SUPERVISOR_COLORS.accent}` : '3px solid transparent',
                  }}
                >
                  <span style={stylesSupervisorSidebar.navIcon}>{item.icon}</span>
                  <span style={stylesSupervisorSidebar.navLabel}>{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div style={stylesSupervisorSidebar.bottomNav}>
        <button onClick={handleLogout} style={stylesSupervisorSidebar.navItem}>
          <span style={stylesSupervisorSidebar.navIcon}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg></span>
          <span style={stylesSupervisorSidebar.navLabel}>Logout</span>
        </button>
      </div>
    </div>
  );
}

const stylesSupervisorSidebar = {
  sidebar: { position: 'fixed', top: 0, left: 0, width: '260px', height: '100vh', background: SUPERVISOR_COLORS.sidebarBg, color: 'white', zIndex: 1000, transition: 'transform 0.3s ease', display: 'flex', flexDirection: 'column', overflowY: 'auto' },
  logoArea: { padding: '20px 20px 10px 20px', display: 'flex', alignItems: 'center', gap: '12px', borderBottom: '1px solid rgba(255,255,255,0.1)' },
  logoIcon: { width: '36px', height: '36px', background: SUPERVISOR_COLORS.accent, borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', fontWeight: 700 },
  logoText: { fontSize: '18px', fontWeight: 700, letterSpacing: '-0.5px', flex: 1 },
  closeBtn: { background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.75)', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  nav: { flex: 1, padding: '12px 12px 20px', display: 'flex', flexDirection: 'column', gap: '14px', overflowY: 'auto' },
  group: { display: 'flex', flexDirection: 'column', gap: '2px' },
  groupLabel: { fontSize: '10px', fontWeight: 700, color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase', letterSpacing: '0.1em', padding: '8px 16px 4px' },
  navItem: { display: 'flex', alignItems: 'center', gap: '12px', padding: '9px 16px', borderRadius: '8px', border: 'none', background: 'transparent', color: 'rgba(255,255,255,0.75)', cursor: 'pointer', fontSize: '13.5px', fontWeight: 500, width: '100%', transition: 'all 0.15s', fontFamily: 'inherit', textAlign: 'left' },
  navIcon: { display: 'flex', alignItems: 'center', justifyContent: 'center', width: '18px', flexShrink: 0, opacity: 0.9 },
  navLabel: { flex: 1, textAlign: 'left' },
  bottomNav: { padding: '12px', borderTop: '1px solid rgba(255,255,255,0.1)' },
};

// ============================================================
// ROLE HELPERS
// ============================================================
function getStoredRole() {
  if (typeof window === "undefined") return null;
  try {
    const stored = localStorage.getItem("userSession");
    if (!stored) return null;
    return JSON.parse(stored)?.role || null;
  } catch (error) { return null; }
}

function getDashboardHref(role) {
  if (role === "admin") return "/admin";
  if (role === "supervisor") return "/supervisor";
  if (role === "candidate") return "/candidate/dashboard";
  return "/login";
}

function getRoleLabel(role) {
  if (role === "admin") return "Admin";
  if (role === "supervisor") return "Supervisor";
  if (role === "candidate") return "Candidate";
  return "Account";
}

export default function AppLayout({ children, background, showNavigation = true }) {
  const router = useRouter();
  const [userRole, setUserRole] = useState(null);
  const [loading, setLoading] = useState(showNavigation);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [userName, setUserName] = useState("User");
  const [userEmail, setUserEmail] = useState("");

  useEffect(() => {
    let mounted = true;
    async function resolveRole() {
      try {
        const storedRole = getStoredRole();
        if (storedRole && mounted) setUserRole(storedRole);
        const { data } = await supabase.auth.getSession();
        const sessionUser = data?.session?.user;
        const sessionRole = sessionUser?.user_metadata?.role || storedRole || null;
        if (mounted) {
          setUserRole(sessionRole);
          setLoading(false);
          if (sessionUser) {
            setUserName(sessionUser.user_metadata?.full_name || "User");
            setUserEmail(sessionUser.email || "");
          }
        }
      } catch (error) {
        if (mounted) { setUserRole(getStoredRole()); setLoading(false); }
      }
    }

    if (!showNavigation) { setLoading(false); return () => { mounted = false; }; }
    resolveRole();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "SIGNED_OUT") setUserRole(null);
      if (session?.user) {
        setUserRole(session.user.user_metadata?.role || getStoredRole());
        setUserName(session.user.user_metadata?.full_name || "User");
        setUserEmail(session.user.email || "");
      }
    });

    return () => { mounted = false; if (authListener?.subscription) authListener.subscription.unsubscribe(); };
  }, [showNavigation]);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (!mobile) setSidebarOpen(true);
      else setSidebarOpen(false);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const handleRouteChange = () => { if (isMobile) setSidebarOpen(false); };
    router.events.on('routeChangeComplete', handleRouteChange);
    return () => router.events.off('routeChangeComplete', handleRouteChange);
  }, [router, isMobile]);

  async function handleLogout() {
    await supabase.auth.signOut();
    if (typeof window !== "undefined") localStorage.removeItem("userSession");
    router.push("/login");
  }

  const toggleSidebar = () => setSidebarOpen(prev => !prev);
  const closeSidebar = () => setSidebarOpen(false);

  if (!showNavigation) return (
    <div style={{ minHeight: "100vh", background: background ? `url(${background}) center/cover no-repeat` : "#F1F5F9" }}>
      {children}
    </div>
  );
  if (loading) return <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>Loading...</div>;

  const showSidebar = userRole === "admin" || userRole === "supervisor" || userRole === "candidate";
  const sidebarWidth = userRole === "admin" ? 250 : 260;
  const homeHref = getDashboardHref(userRole);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#F1F5F9' }}>

      {/* Global print + UI rules */}
      <style jsx global>{`
        @media print {
          .app-sidebar, .app-topbar, .no-print { display: none !important; }
          body { background: white !important; }
          main { padding: 0 !important; margin: 0 !important; }
        }
      `}</style>

      {/* Mobile Backdrop */}
      {isMobile && sidebarOpen && (
        <div onClick={closeSidebar} className="no-print" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 998 }} />
      )}

      {/* Sidebar Wrapper */}
      {showSidebar && (
        <div className="app-sidebar no-print" style={{
          position: isMobile ? 'fixed' : 'relative',
          zIndex: 1000,
          height: '100vh',
          top: 0,
          left: 0,
          width: `${sidebarWidth}px`,
          flexShrink: 0,
          transform: isMobile ? (sidebarOpen ? 'translateX(0)' : 'translateX(-100%)') : 'none',
          transition: 'transform 220ms cubic-bezier(0.4, 0, 0.2, 1)'
        }}>
          {userRole === "admin" && <AdminSidebar isOpen={sidebarOpen} toggleSidebar={closeSidebar} handleLogout={handleLogout} userRole={userRole} />}
          {userRole === "supervisor" && <SupervisorSidebar isOpen={sidebarOpen} toggleSidebar={closeSidebar} handleLogout={handleLogout} userRole={userRole} />}
          {userRole === "candidate" && (
            <CandidateSidebar
              userName={userName}
              userEmail={userEmail}
              onSignOut={handleLogout}
              activePath={router.pathname}
              onCloseMobile={closeSidebar}
            />
          )}
        </div>
      )}

      {/* Main Content Area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflowX: 'hidden' }}>
        {userRole === "candidate" && (
          <header className="app-topbar no-print" style={styles.navBar}>
            <div style={styles.navContainer}>
              <div style={styles.navLeft}>
                {isMobile && (
                  <button onClick={toggleSidebar} style={styles.menuButton}><Icons.Menu /></button>
                )}
              </div>
              <div style={styles.navRight}>
                <span style={styles.userRole}>{getRoleLabel(userRole)}</span>
              </div>
            </div>
          </header>
        )}

        {userRole === "supervisor" && (
          <header className="app-topbar no-print" style={styles.navBar}>
            <div style={styles.navContainer}>
              <div style={styles.navLeft}>
                {isMobile && (
                  <button onClick={toggleSidebar} style={styles.menuButton}><Icons.Menu /></button>
                )}
              </div>
              <div style={styles.navRight}>
                <SupervisorNotificationsBell />
                <span style={styles.userRole}>{getRoleLabel(userRole)}</span>
              </div>
            </div>
          </header>
        )}

        <main style={{ flex: 1, position: 'relative' }}>{children}</main>
      </div>
    </div>
  );
}

const styles = {
  navBar: { background: "rgba(255,255,255,0.95)", backdropFilter: "blur(10px)", borderBottom: "1px solid rgba(0,0,0,0.05)", position: "sticky", top: 0, zIndex: 50, minHeight: "56px" },
  navContainer: { maxWidth: "1400px", margin: "0 auto", padding: "6px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" },
  navLeft: { display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" },
  menuButton: { background: "none", border: "none", cursor: "pointer", color: "#1a202c", padding: "4px", display: "flex", alignItems: "center" },
  navRight: { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" },
  userRole: { fontSize: "12px", padding: "4px 10px", background: "#e2e8f0", borderRadius: "16px", color: "#475569", fontWeight: 600 },
};
