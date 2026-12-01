// components/AppLayout.js
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { supabase } from "../supabase/client";
import AdminSidebar from "./AdminSidebar";

const Icons = {
  Dashboard: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>),
  Users: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>),
  UserPlus: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>),
  UserCheck: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg>),
  CheckSquare: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>),
  Layers: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>),
  FileText: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>),
  Reports: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>),
  Logout: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>),
  Menu: () => (<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>),
  Close: () => (<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>),
  ChevronDown: () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"/></svg>),
  ChevronRight: () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6"/></svg>),
  Export: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>),
  Key: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>),
  User: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>),
};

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

function normalizeBackground(background) {
  if (!background) return "linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)";
  if (String(background).startsWith("linear-gradient") || String(background).startsWith("radial-gradient")) return background;
  return "url(" + background + ") center/cover no-repeat";
}

function isActiveRoute(pathname, href) {
  if (!pathname || !href) return false;
  if (href === "/admin" && pathname === "/admin") return true;
  if (href === "/supervisor" && pathname === "/supervisor") return true;
  if (href === "/candidate/dashboard" && pathname === "/candidate/dashboard") return true;
  if (href.startsWith("/supervisor/") && pathname.startsWith(href)) return true;
  if (href.startsWith("/admin/") && pathname.startsWith(href)) return true;
  if (href.startsWith("/candidate/") && pathname.startsWith(href)) return true;
  return pathname === href || pathname.startsWith(href + "/");
}

// ============================================================
// CANDIDATE SIDEBAR MENU
// ============================================================
function getCandidateMenuSections() {
  return [
    { id: 'dashboard', label: 'Dashboard', icon: Icons.Dashboard(), href: '/candidate/dashboard', isMain: true },
    { id: 'assessments', label: 'My Assessments', icon: Icons.CheckSquare(), href: '/candidate/assessments', isMain: true },
    { id: 'profile', label: 'My Profile', icon: Icons.User(), href: '/candidate/profile', isMain: true },
  ];
}

// ============================================================
// CANDIDATE SIDEBAR COMPONENT
// ============================================================
function CandidateSidebar({ isOpen, toggleSidebar, currentPath, handleLogout, userRole }) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const menuSections = getCandidateMenuSections();

  const isActive = (href) => {
    if (!currentPath) return false;
    if (currentPath === href) return true;
    if (href !== '/candidate/dashboard' && currentPath.startsWith(href)) return true;
    if (href === '/candidate/dashboard') return currentPath === '/candidate/dashboard';
    return false;
  };

  return (
    <>
      {isOpen && isMobile && <div onClick={toggleSidebar} style={stylesSidebar.overlay} />}
      <div style={{ ...stylesSidebar.sidebar, transform: isOpen ? 'translateX(0)' : 'translateX(-100%)' }}>
        <div style={stylesSidebar.sidebarHeader}>
          <div style={stylesSidebar.logoArea}>
            <div style={stylesSidebar.logoIcon}>S</div>
            <span style={stylesSidebar.logoText}>Stratavax</span>
          </div>
          <button onClick={toggleSidebar} style={stylesSidebar.closeButton}><Icons.Close /></button>
        </div>

        <nav style={stylesSidebar.nav}>
          {menuSections.map((item) => {
            const active = isActive(item.href);
            return (
              <Link href={item.href} key={item.id} legacyBehavior>
                <a style={{ ...stylesSidebar.navItem, background: active ? 'rgba(255,255,255,0.15)' : 'transparent', borderLeft: active ? '3px solid #2563EB' : '3px solid transparent', marginBottom: '4px' }} onClick={() => { if (window.innerWidth < 768) toggleSidebar(); }}>
                  <span style={stylesSidebar.navIcon}>{item.icon}</span>
                  <span style={stylesSidebar.navLabel}>{item.label}</span>
                </a>
              </Link>
            );
          })}
        </nav>

        <div style={stylesSidebar.sidebarFooter}>
          <div style={stylesSidebar.userInfo}>
            <span style={stylesSidebar.userAvatar}>{userRole ? userRole.charAt(0).toUpperCase() : 'C'}</span>
            <span style={stylesSidebar.userName}>{getRoleLabel(userRole)}</span>
          </div>
          <button onClick={handleLogout} style={stylesSidebar.logoutBtn}>
            <Icons.Logout />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </>
  );
}

// ============================================================
// SUPERVISOR SIDEBAR MENU & COMPONENT
// ============================================================
function getSupervisorMenuSections() {
  return [
    { id: 'dashboard', label: 'Dashboard', icon: Icons.Dashboard(), href: '/supervisor', isMain: true },
    {
      id: 'my-candidates', label: 'My Candidates', icon: Icons.Users(), isSection: true,
      children: [
        { id: 'view-candidates', label: 'View Candidates', icon: Icons.UserCheck(), href: '/supervisor/manage-candidate' },
        { id: 'add-candidate', label: 'Add Candidate', icon: Icons.UserPlus(), href: '/supervisor/add-candidate' },
        { id: 'assign-assessment', label: 'Assign Assessment', icon: Icons.CheckSquare(), href: '/supervisor/assign-assessment' },
        { id: 'batch-manage', label: 'Batch Manage', icon: Icons.Layers(), href: '/supervisor/batch-manage' },
        { id: 'reset-password', label: 'Reset Password', icon: Icons.Key(), href: '/supervisor/reset-password' },
      ]
    },
    {
      id: 'reports', label: 'Reports', icon: Icons.FileText(), isSection: true,
      children: [
        { id: 'national-service', label: 'National Service Reports', icon: Icons.FileText(), href: '/supervisor/reports?tab=national' },
        { id: 'other-assessments', label: 'Other Assessment Reports', icon: Icons.Reports(), href: '/supervisor/reports?tab=other' },
        { id: 'export-dashboard', label: '📊 Export Dashboard', icon: Icons.Export(), href: '/supervisor/export-dashboard' },
      ]
    },
  ];
}

function SupervisorSidebar({ isOpen, toggleSidebar, currentPath, handleLogout, userRole }) {
  const [isMobile, setIsMobile] = useState(false);
  const [expandedSections, setExpandedSections] = useState({ 'my-candidates': true, reports: true });

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('sidebar_expanded_sections');
      if (saved) setExpandedSections(JSON.parse(saved));
    } catch (e) {}
  }, []);

  const toggleSection = (section) => {
    const newState = { ...expandedSections, [section]: !expandedSections[section] };
    setExpandedSections(newState);
    try { localStorage.setItem('sidebar_expanded_sections', JSON.stringify(newState)); } catch (e) {}
  };

  const menuSections = getSupervisorMenuSections();

  const isActive = (href) => {
    if (!currentPath) return false;
    if (currentPath === href) return true;
    if (href !== '/supervisor' && currentPath.startsWith(href)) return true;
    if (href === '/supervisor') return currentPath === '/supervisor';
    if (href.includes('?tab=')) {
      const basePath = href.split('?')[0];
      if (currentPath === basePath) {
        const currentTab = new URLSearchParams(window.location.search).get('tab');
        const targetTab = href.split('=')[1];
        if (currentTab === targetTab) return true;
      }
    }
    return false;
  };

  const isSectionActive = (section) => {
    if (!section.children) return false;
    return section.children.some(child => {
      if (child.href === '/supervisor' && currentPath === '/supervisor') return true;
      if (child.href !== '/supervisor' && currentPath.startsWith(child.href)) return true;
      return isActive(child.href);
    });
  };

  return (
    <>
      {isOpen && isMobile && <div onClick={toggleSidebar} style={stylesSidebar.overlay} />}
      <div style={{ ...stylesSidebar.sidebar, transform: isOpen ? 'translateX(0)' : 'translateX(-100%)' }}>
        <div style={stylesSidebar.sidebarHeader}>
          <div style={stylesSidebar.logoArea}>
            <div style={stylesSidebar.logoIcon}>S</div>
            <span style={stylesSidebar.logoText}>Stratavax</span>
          </div>
          <button onClick={toggleSidebar} style={stylesSidebar.closeButton}><Icons.Close /></button>
        </div>

        <nav style={stylesSidebar.nav}>
          {menuSections.map((item) => {
            if (item.isMain) {
              const active = isActive(item.href);
              return (
                <Link href={item.href} key={item.id} legacyBehavior>
                  <a style={{ ...stylesSidebar.navItem, background: active ? 'rgba(255,255,255,0.15)' : 'transparent', borderLeft: active ? '3px solid #2563EB' : '3px solid transparent', marginBottom: '4px' }} onClick={() => { if (window.innerWidth < 768) toggleSidebar(); }}>
                    <span style={stylesSidebar.navIcon}>{item.icon}</span>
                    <span style={stylesSidebar.navLabel}>{item.label}</span>
                  </a>
                </Link>
              );
            }
            if (item.isSection) {
              const isExpanded = expandedSections[item.id] !== false;
              const sectionActive = isSectionActive(item);
              return (
                <div key={item.id} style={stylesSidebar.sectionContainer}>
                  <button onClick={() => toggleSection(item.id)} style={{ ...stylesSidebar.sectionHeader, background: sectionActive ? 'rgba(255,255,255,0.08)' : 'transparent', borderLeft: sectionActive ? '3px solid #2563EB' : '3px solid transparent' }}>
                    <span style={stylesSidebar.navIcon}>{item.icon}</span>
                    <span style={stylesSidebar.sectionLabel}>{item.label}</span>
                    <span style={stylesSidebar.sectionChevron}>{isExpanded ? <Icons.ChevronDown /> : <Icons.ChevronRight />}</span>
                  </button>
                  {isExpanded && (
                    <div style={stylesSidebar.subNav}>
                      {item.children.map((child) => {
                        const childActive = isActive(child.href);
                        return (
                          <Link href={child.href} key={child.id} legacyBehavior>
                            <a style={{ ...stylesSidebar.subNavItem, background: childActive ? 'rgba(255,255,255,0.1)' : 'transparent', borderLeft: childActive ? '3px solid #2563EB' : '3px solid transparent' }} onClick={() => { if (window.innerWidth < 768) toggleSidebar(); }}>
                              <span style={stylesSidebar.subNavIcon}>{child.icon}</span>
                              <span style={stylesSidebar.subNavLabel}>{child.label}</span>
                            </a>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }
            return null;
          })}
        </nav>

        <div style={stylesSidebar.sidebarFooter}>
          <div style={stylesSidebar.userInfo}>
            <span style={stylesSidebar.userAvatar}>{userRole ? userRole.charAt(0).toUpperCase() : 'U'}</span>
            <span style={stylesSidebar.userName}>{getRoleLabel(userRole)}</span>
          </div>
          <button onClick={handleLogout} style={stylesSidebar.logoutBtn}>
            <Icons.Logout />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </>
  );
}

// ============================================================
// MAIN APP LAYOUT
// ============================================================
export default function AppLayout({ children, background, showNavigation = true }) {
  const router = useRouter();
  const [userRole, setUserRole] = useState(null);
  const [loading, setLoading] = useState(showNavigation);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function resolveRole() {
      try {
        const storedRole = getStoredRole();
        if (storedRole && mounted) setUserRole(storedRole);
        const { data } = await supabase.auth.getSession();
        const sessionRole = data?.session?.user?.user_metadata?.role || storedRole || null;
        if (mounted) { setUserRole(sessionRole); setLoading(false); }
      } catch (error) {
        if (mounted) { setUserRole(getStoredRole()); setLoading(false); }
      }
    }

    if (!showNavigation) { setLoading(false); return () => { mounted = false; }; }
    resolveRole();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "SIGNED_OUT") setUserRole(null);
      if (session?.user) setUserRole(session.user.user_metadata?.role || getStoredRole());
    });

    return () => { mounted = false; if (authListener?.subscription) authListener.subscription.unsubscribe(); };
  }, [showNavigation]);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      setSidebarOpen(!mobile);
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    if (typeof window !== "undefined") localStorage.removeItem("userSession");
    router.push("/login");
  }

  function getNavLinks() {
    if (userRole === "admin") return [{ href: "/admin", label: "Dashboard" }, { href: "/admin/add-candidate", label: "Add Candidate" }];
    if (userRole === "supervisor") return [{ href: "/supervisor", label: "Dashboard" }, { href: "/supervisor/batch-manage", label: "Batch Manage" }, { href: "/supervisor/add-candidate", label: "Add Candidate" }];
    if (userRole === "candidate") return [{ href: "/candidate/dashboard", label: "Dashboard" }, { href: "/candidate/profile", label: "Profile" }];
    return [];
  }

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen);
  const wrapperStyle = { minHeight: "100vh", background: normalizeBackground(background) };

  if (!showNavigation) return <div style={wrapperStyle}>{children}</div>;

  if (loading) {
    return (
      <div style={{ ...wrapperStyle, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={styles.loadingCard}><div style={styles.spinner} /><div style={styles.loadingText}>Loading...</div></div>
      </div>
    );
  }

  const showSidebar = userRole === "admin" || userRole === "supervisor" || userRole === "candidate";
  const sidebarWidth = userRole === "admin" ? 250 : 280;
  const homeHref = getDashboardHref(userRole);
  const navLinks = getNavLinks();
  
  // Ensure Candidate gets 0 margin on the left to fill the screen, or dynamic margin for Admin/Sup
  const mainMarginLeft = !isMobile && showSidebar && sidebarOpen ? `${sidebarWidth}px` : '0';

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#F1F5F9', position: 'relative' }}>
      
      <style jsx global>{`
        html, body { overflow-x: hidden; max-width: 100vw; }
        @media (max-width: 768px) { main { padding: 10px !important; } }
      `}</style>

      {isMobile && sidebarOpen && <div onClick={toggleSidebar} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 999 }} />}

      {userRole === "admin" && <div style={{ position: isMobile ? 'fixed' : 'relative', zIndex: 1000, height: '100vh', top: 0, left: 0 }}><AdminSidebar isOpen={sidebarOpen} toggleSidebar={toggleSidebar} handleLogout={handleLogout} userRole={userRole} /></div>}
      
      {userRole === "supervisor" && <div style={{ position: isMobile ? 'fixed' : 'relative', zIndex: 1000, height: '100vh', top: 0, left: 0 }}><SupervisorSidebar isOpen={sidebarOpen} toggleSidebar={toggleSidebar} currentPath={router.pathname} handleLogout={handleLogout} userRole={userRole} /></div>}

      {userRole === "candidate" && <div style={{ position: isMobile ? 'fixed' : 'relative', zIndex: 1000, height: '100vh', top: 0, left: 0 }}><CandidateSidebar isOpen={sidebarOpen} toggleSidebar={toggleSidebar} currentPath={router.pathname} handleLogout={handleLogout} userRole={userRole} /></div>}

      <div style={{ flex: 1, marginLeft: mainMarginLeft, transition: 'margin-left 0.3s ease', display: 'flex', flexDirection: 'column', width: '100%', maxWidth: '100%', overflowX: 'hidden' }}>
        <header style={styles.navBar}>
          <div style={styles.navContainer}>
            <div style={styles.navLeft}>
              {showSidebar && <button onClick={toggleSidebar} style={styles.menuButton}><Icons.Menu /></button>}
              <Link href={homeHref} legacyBehavior>
                <a style={styles.logoLink}>
                  <img src="/images/stratavax-logo.png" alt="Stratavax" style={styles.logoImage} />
                  <span style={styles.logoText}>Stratavax</span>
                </a>
              </Link>
              {navLinks.length > 0 && (
                <nav style={styles.navLinks}>
                  {navLinks.map((link) => {
                    const active = isActiveRoute(router.pathname, link.href);
                    return <Link key={link.href} href={link.href} legacyBehavior><a style={{ ...styles.navLink, ...(active ? styles.navLinkActive : {}) }}>{link.label}</a></Link>;
                  })}
                </nav>
              )}
            </div>
            <div style={styles.navRight}>
              <span style={styles.userRole}>{getRoleLabel(userRole)}</span>
              <button onClick={handleLogout} style={styles.logoutButton}>Sign Out</button>
            </div>
          </div>
        </header>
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
  logoLink: { display: "flex", alignItems: "center", gap: "8px", textDecoration: "none" },
  logoImage: { height: "32px", width: "32px", objectFit: "contain" },
  logoText: { fontSize: "16px", fontWeight: 700, color: "#0a1929", letterSpacing: "1px" },
  navLinks: { display: "flex", gap: "6px", flexWrap: "wrap" },
  navLink: { color: "#475569", textDecoration: "none", fontSize: "13px", fontWeight: 600, padding: "6px 10px", borderRadius: "6px", transition: "all 0.2s", cursor: "pointer" },
  navLinkActive: { background: "#0a1929", color: "white" },
  navRight: { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" },
  userRole: { fontSize: "12px", padding: "4px 10px", background: "#e2e8f0", borderRadius: "16px", color: "#475569", fontWeight: 600 },
  logoutButton: { padding: "6px 14px", background: "#f44336", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontSize: "12px", fontWeight: 600 },
  loadingCard: { background: "white", padding: "30px", borderRadius: "12px", textAlign: "center", boxShadow: "0 4px 12px rgba(0,0,0,0.1)" },
  spinner: { width: "40px", height: "40px", border: "4px solid #e2e8f0", borderTop: "4px solid #0a1929", borderRadius: "50%", animation: "spin 1s linear infinite", margin: "0 auto 16px" },
  loadingText: { color: "#334155", fontWeight: 600 }
};

const stylesSidebar = {
  overlay: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.4)', zIndex: 999 },
  sidebar: { position: 'fixed', top: 0, left: 0, width: '280px', height: '100vh', background: '#0F2747', color: 'white', zIndex: 1000, transition: 'transform 0.3s ease', display: 'flex', flexDirection: 'column', overflowY: 'auto', boxShadow: '4px 0 20px rgba(0,0,0,0.2)' },
  sidebarHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.1)', flexShrink: 0 },
  logoArea: { display: 'flex', alignItems: 'center', gap: '12px' },
  logoIcon: { width: '36px', height: '36px', background: '#2563EB', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', fontWeight: 700 },
  logoText: { fontSize: '18px', fontWeight: 700, letterSpacing: '-0.5px' },
  closeButton: { background: 'none', border: 'none', color: 'rgba(255,255,255,0.6)', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center' },
  nav: { flex: 1, padding: '12px 12px 12px 0', display: 'flex', flexDirection: 'column', gap: '2px', overflowY: 'auto' },
  navItem: { display: 'flex', alignItems: 'center', gap: '14px', padding: '10px 16px 10px 20px', borderRadius: '8px 0 0 8px', textDecoration: 'none', color: 'rgba(255,255,255,0.7)', cursor: 'pointer', fontSize: '14px', fontWeight: 500, transition: 'all 0.2s' },
  navIcon: { display: 'flex', alignItems: 'center', justifyContent: 'center', width: '20px', flexShrink: 0 },
  navLabel: { flex: 1, textAlign: 'left' },
  sectionContainer: { display: 'flex', flexDirection: 'column' },
  sectionHeader: { display: 'flex', alignItems: 'center', gap: '14px', padding: '10px 16px 10px 20px', borderRadius: '8px 0 0 8px', background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.7)', cursor: 'pointer', fontSize: '13px', fontWeight: 600, transition: 'all 0.2s', width: '100%', textAlign: 'left' },
  sectionLabel: { flex: 1, textAlign: 'left', textTransform: 'uppercase', fontSize: '11px', letterSpacing: '0.5px', opacity: 0.7 },
  sectionChevron: { display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.4)' },
  subNav: { display: 'flex', flexDirection: 'column', gap: '2px', paddingLeft: '8px' },
  subNavItem: { display: 'flex', alignItems: 'center', gap: '14px', padding: '8px 16px 8px 44px', borderRadius: '8px 0 0 8px', textDecoration: 'none', color: 'rgba(255,255,255,0.6)', cursor: 'pointer', fontSize: '13px', fontWeight: 400, transition: 'all 0.2s' },
  subNavIcon: { display: 'flex', alignItems: 'center', justifyContent: 'center', width: '18px', flexShrink: 0, opacity: 0.6 },
  subNavLabel: { flex: 1, textAlign: 'left' },
  sidebarFooter: { padding: '16px 20px', borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', gap: '12px', flexShrink: 0 },
  userInfo: { display: 'flex', alignItems: 'center', gap: '10px' },
  userAvatar: { width: '32px', height: '32px', borderRadius: '50%', background: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', fontWeight: 600 },
  userName: { fontSize: '14px', fontWeight: 500 },
  logoutBtn: { display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 16px', background: 'rgba(255,255,255,0.05)', border: 'none', borderRadius: '8px', color: 'rgba(255,255,255,0.7)', cursor: 'pointer', fontSize: '13px', fontWeight: 500, transition: 'all 0.2s' },
};
