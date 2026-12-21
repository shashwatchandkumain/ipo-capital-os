import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCheck,
  Info,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatDate } from '../utils/format';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/rotation', label: 'Capital Rotation', icon: ArrowLeftRight },
  { to: '/applications', label: 'Applications', icon: Wallet, countKey: 'apps' as const },
  { to: '/accounts', label: 'Demat Accounts', icon: Building2, countKey: 'accs' as const },
  { to: '/ipos', label: 'Live IPOs', icon: Radio },
  { to: '/calendar', label: 'IPO Calendar', icon: CalendarDays },
  { to: '/analytics', label: 'Analytics', icon: ChartNoAxesCombined },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/rotation': 'Capital Rotation Planner',
  '/applications': 'Applications (Record Only)',
  '/accounts': 'Demat Accounts',
  '/ipos': 'Live IPO Tracker',
  '/calendar': 'IPO Calendar',
  '/analytics': 'Analytics & Reports',
  '/settings': 'Settings',
};

export function AppLayout() {
  const {
    settings,
    applications,
    profiles,
    notifications,
    globalQuery,
    setGlobalQuery,
    updateSettings,
    openModal,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    authUser,
    toasts,
    removeToast,
  } = useAppStore();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const unreadCount = notifications.filter((n) => !n.read).length;
  const pageTitle = ROUTE_TITLES[location.pathname] || 'Dashboard';

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        notifOpen &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [notifOpen]);

  const toggleTheme = () => {
    updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };

  const toggleSidebar = () => {
    updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed });
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${mobileOpen ? 'show' : ''}`}
        onClick={() => setMobileOpen(false)}
      />

      <aside
        className={`sidebar ${settings.sidebarCollapsed ? 'collapsed' : ''} ${
          mobileOpen ? 'mobile-open' : ''
        }`}
      >
        <div className="brand-row">
          <div className="brand-mark">₹</div>
          {!settings.sidebarCollapsed && (
            <div className="brand-text">
              <strong>IPO CAPITAL OS</strong>
              <small>PERSONAL TERMINAL</small>
            </div>
          )}
          <button
            type="button"
            className="icon-btn mobile-close-btn"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        {!settings.sidebarCollapsed && (
          <div className="nav-section-label">Workspace</div>
        )}

        <nav className="nav-list" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end, countKey }) => {
            const count =
              countKey === 'apps'
                ? applications.length
                : countKey === 'accs'
                ? profiles.length
                : 0;
            return (
              <NavLink
                key={to}
                to={to}
                end={end}
                title={settings.sidebarCollapsed ? label : undefined}
                className={({ isActive }) =>
                  `nav-link ${isActive ? 'active' : ''}`
                }
              >
                <Icon size={17} />
                {!settings.sidebarCollapsed && <span>{label}</span>}
                {!settings.sidebarCollapsed && count > 0 && (
                  <span className="nav-badge">{count}</span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {!settings.sidebarCollapsed && (
            <NavLink to="/settings" className="privacy-pill" style={{ textDecoration: 'none' }}>
              <ShieldCheck size={16} />
              <span>
                <strong>{authUser ? 'Cloud sync ready' : 'Local-first & private'}</strong>
                <small>{authUser ? authUser.email : 'Record-only · IndexedDB'}</small>
              </span>
            </NavLink>
          )}
          <button
            type="button"
            className="collapse-toggle"
            onClick={toggleSidebar}
            title={
              settings.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'
            }
          >
            {settings.sidebarCollapsed ? (
              <PanelLeftOpen size={15} />
            ) : (
              <>
                <PanelLeftClose size={15} />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={19} />
            </button>
            <div className="breadcrumb">
              <span>Workspace</span>
              <span>/</span>
              <strong>{pageTitle}</strong>
            </div>
          </div>

          <div className="topbar-right">
            <label className="global-search" aria-label="Search records">
              <Search size={14} color="var(--text-muted)" />
              <input
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search IPOs, accounts..."
              />
              {globalQuery && (
                <button
                  type="button"
                  onClick={() => setGlobalQuery('')}
                  style={{
                    background: 'none',
                    border: 0,
                    padding: 0,
                    cursor: 'pointer',
                    color: 'var(--text-muted)',
                    display: 'grid',
                  }}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </label>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openModal({ kind: 'application' })}
            >
              <Plus size={14} />
              <span>Record Application</span>
            </button>

            <div className="popover-anchor" ref={popoverRef}>
              <button
                type="button"
                className="icon-btn bordered"
                aria-label="Notifications"
                onClick={() => setNotifOpen((v) => !v)}
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="dot-badge">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="popover-panel">
                  <div className="popover-head">
                    <strong style={{ fontSize: 13 }}>
                      Reminders ({notifications.length})
                    </strong>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={markAllNotificationsRead}
                      >
                        <CheckCheck size={13} /> Mark all read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <div
                      style={{
                        padding: 24,
                        textAlign: 'center',
                        color: 'var(--text-muted)',
                        fontSize: 12,
                      }}
                    >
                      You’re all caught up. No pending reminders.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`notif-item ${!n.read ? 'unread' : ''}`}
                      >
                        <div
                          className={`row-icon ${
                            n.severity === 'danger'
                              ? 'red'
                              : n.severity === 'warning'
                              ? 'amber'
                              : n.severity === 'success'
                              ? 'green'
                              : 'blue'
                          }`}
                        >
                          {n.severity === 'danger' || n.severity === 'warning' ? (
                            <AlertTriangle size={14} />
                          ) : (
                            <Info size={14} />
                          )}
                        </div>
                        <div
                          style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                          onClick={() => {
                            markNotificationRead(n.dedupeKey);
                            setNotifOpen(false);
                            if (n.relatedType === 'ipo') navigate('/ipos');
                            else if (n.relatedType === 'application')
                              navigate('/applications');
                            else if (n.relatedType === 'settings')
                              navigate('/settings');
                          }}
                        >
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              color: 'var(--text-primary)',
                            }}
                          >
                            {n.title}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: 'var(--text-secondary)',
                              marginTop: 2,
                            }}
                          >
                            {n.message}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 24, height: 24 }}
                          aria-label="Dismiss reminder"
                          onClick={() => dismissNotification(n.dedupeKey)}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className="icon-btn bordered"
              onClick={toggleTheme}
              title={`Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-label="Toggle theme"
            >
              {settings.theme === 'dark' ? (
                <Sun size={16} />
              ) : (
                <Moon size={16} />
              )}
            </button>

            <span className="topbar-date">
              {formatDate(new Date().toISOString().slice(0, 10), settings.dateFormat)}
            </span>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>

      {toasts.length > 0 && (
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.tone}`}>
              <span style={{ flex: 1 }}>{t.message}</span>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 22, height: 22 }}
                onClick={() => removeToast(t.id)}
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
