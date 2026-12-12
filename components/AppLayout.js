// components/AppLayout.js
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { supabase } from "../supabase/client";
import AdminSidebar from "./AdminSidebar";
import CandidateSidebar, { MobileMenuButton } from "./CandidateSidebar";

const Icons = {
  Menu: () => (<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>),
  Close: () => (<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>),
  Dashboard: () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>),
  // Add other necessary icons here...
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

function isActiveRoute(pathname, href) {
  if (!pathname || !href) return false;
  return pathname === href || pathname.startsWith(href + "/");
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

  function getNavLinks() {
    if (userRole === "admin") return [{ href: "/admin", label: "Dashboard" }, { href: "/admin/add-candidate", label: "Add Candidate" }];
    if (userRole === "supervisor") return [{ href: "/supervisor", label: "Dashboard" }, { href: "/supervisor/batch-manage", label: "Batch Manage" }, { href: "/supervisor/add-candidate", label: "Add Candidate" }];
    if (userRole === "candidate") return [{ href: "/candidate/dashboard", label: "Dashboard" }, { href: "/candidate/profile", label: "Profile" }];
    return [];
  }

  const toggleSidebar = () => setSidebarOpen(prev => !prev);
  const closeSidebar = () => setSidebarOpen(false);

  if (!showNavigation) return <div style={{ minHeight: "100vh", background: background || "#F1F5F9" }}>{children}</div>;
  if (loading) return <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>Loading...</div>;

  const showSidebar = userRole === "admin" || userRole === "supervisor" || userRole === "candidate";
  const sidebarWidth = userRole === "admin" ? 250 : 260; // Admin uses 250, Candidate/Supervisor use 260
  const homeHref = getDashboardHref(userRole);
  const navLinks = getNavLinks();

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#F1F5F9' }}>
      
      {/* 1. Mobile Backdrop */}
      {isMobile && sidebarOpen && (
        <div onClick={closeSidebar} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 998 }} />
      )}

      {/* 2. Sidebar Wrapper (This controls the sliding animation for ALL roles) */}
      {showSidebar && (
        <div style={{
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
          {/* Supervisor sidebar would go here */}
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

      {/* 3. Main Content Area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflowX: 'hidden' }}>
        <header style={styles.navBar}>
          <div style={styles.navContainer}>
            <div style={styles.navLeft}>
              {showSidebar && isMobile && (
                <button onClick={toggleSidebar} style={styles.menuButton}><Icons.Menu /></button>
              )}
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
};
