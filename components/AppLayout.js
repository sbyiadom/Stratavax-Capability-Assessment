// components/AppLayout.js
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { supabase } from "../supabase/client";
import AdminSidebar from "./AdminSidebar";

const Icons = {
  Menu: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
  ),
};

function getStoredRole() {
  if (typeof window === "undefined") return null;
  try {
    const stored = localStorage.getItem("userSession");
    if (!stored) return null;
    return JSON.parse(stored)?.role || null;
  } catch (error) {
    return null;
  }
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
  if (href.startsWith("/supervisor/") && pathname.startsWith(href)) return true;
  if (href.startsWith("/admin/") && pathname.startsWith(href)) return true;
  if (href.includes("?tab=")) {
    const basePath = href.split("?")[0];
    if (pathname === basePath) {
      const currentTab = new URLSearchParams(window.location.search).get('tab');
      const targetTab = href.split("=")[1];
      if (currentTab === targetTab) return true;
    }
  }
  return pathname === href || pathname.startsWith(href + "/");
}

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

        if (mounted) {
          setUserRole(sessionRole);
          setLoading(false);
        }
      } catch (error) {
        if (mounted) {
          setUserRole(getStoredRole());
          setLoading(false);
        }
      }
    }

    if (!showNavigation) {
      setLoading(false);
      return () => { mounted = false; };
    }
    resolveRole();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "SIGNED_OUT") setUserRole(null);
      if (session?.user) setUserRole(session.user.user_metadata?.role || getStoredRole());
    });

    return () => {
      mounted = false;
      if (authListener?.subscription) authListener.subscription.unsubscribe();
    };
  }, [showNavigation]);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      // Only auto-open on desktop. On mobile, we start closed and let the user open it.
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
    if (userRole === "admin") {
      return [
        { href: "/admin", label: "Dashboard" },
        { href: "/admin/add-candidate", label: "Add Candidate" }
      ];
    }

    if (userRole === "supervisor") {
      return [
        { href: "/supervisor", label: "Dashboard" },
        { href: "/supervisor/batch-manage", label: "Batch Manage" },
        { href: "/supervisor/add-candidate", label: "Add Candidate" }
      ];
    }

    if (userRole === "candidate") {
      return [
        { href: "/candidate/dashboard", label: "Dashboard" },
        { href: "/candidate/profile", label: "Profile" }
      ];
    }

    return [];
  }

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen);
  const wrapperStyle = { minHeight: "100vh", background: normalizeBackground(background) };

  if (!showNavigation) return <div style={wrapperStyle}>{children}</div>;

  if (loading) {
    return (
      <div style={{ ...wrapperStyle, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={styles.loadingCard}>
          <div style={styles.spinner} />
          <div style={styles.loadingText}>Loading...</div>
        </div>
      </div>
    );
  }

  const showSidebar = userRole === "admin" || userRole === "supervisor";
  const sidebarWidth = userRole === "admin" ? 250 : 280;
  const homeHref = getDashboardHref(userRole);
  const navLinks = getNavLinks();

  // On mobile, the sidebar should overlay the screen rather than push it.
  const mainMarginLeft = !isMobile && showSidebar && sidebarOpen ? `${sidebarWidth}px` : '0';

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#F1F5F9', position: 'relative' }}>
      
      <style jsx global>{`
        html, body {
          overflow-x: hidden;
          max-width: 100vw;
        }
        @media (max-width: 768px) {
          main {
            padding: 10px !important;
          }
        }
      `}</style>

      {/* Mobile Overlay Backdrop */}
      {isMobile && sidebarOpen && (
        <div 
          onClick={toggleSidebar} 
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 999 }} 
        />
      )}

      {/* Sidebar (Fixed position on mobile) */}
      {userRole === "admin" && (
        <div style={{ 
          position: isMobile ? 'fixed' : 'relative', 
          zIndex: 1000,
          height: '100vh',
          top: 0,
          left: 0
        }}>
          <AdminSidebar 
            isOpen={sidebarOpen} 
            toggleSidebar={toggleSidebar} 
            handleLogout={handleLogout} 
            userRole={userRole} 
          />
        </div>
      )}

      <div style={{ 
        flex: 1, 
        marginLeft: mainMarginLeft,
        transition: 'margin-left 0.3s ease',
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        maxWidth: '100%',
        overflowX: 'hidden'
      }}>
        
        <header style={styles.navBar}>
          <div style={styles.navContainer}>
            <div style={styles.navLeft}>
              {showSidebar && (
                <button onClick={toggleSidebar} style={styles.menuButton}>
                  <Icons.Menu />
                </button>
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
                    return (
                      <Link key={link.href} href={link.href} legacyBehavior>
                        <a style={{ ...styles.navLink, ...(active ? styles.navLinkActive : {}) }}>
                          {link.label}
                        </a>
                      </Link>
                    );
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

        <main style={{ flex: 1, position: 'relative' }}>
          {children}
        </main>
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
