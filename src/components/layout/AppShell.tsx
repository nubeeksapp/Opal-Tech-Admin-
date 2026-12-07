import React, { useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  X,
  LayoutGrid,
  Smartphone,
  Plus,
  RotateCcw,
  LogOut,
  LogIn,
  ShieldCheck,
  Eye,
  AlertCircle,
} from 'lucide-react';
import { APP_NAME, APP_INITIALS, PANEL_LABEL } from '../../config/appConfig';
import { LogoTile } from '../ui/LogoTile';
import { Button } from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { user, isAdmin, hasLiveSession, signOut, authorizeAsAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  // Admin authorization modal state
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminEmailInput, setAdminEmailInput] = useState('nbekele79@gmail.com');
  const [adminModalError, setAdminModalError] = useState<string | null>(null);

  const handleRoleToggle = () => {
    if (isAdmin) {
      showToast('Switched to Viewer Mode (Read-Only)', 'info');
    } else {
      setAdminModalError(null);
      setShowAdminModal(true);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
    showToast('Signed out of admin panel.', 'info');
  };

  const closeDrawer = () => setDrawerOpen(false);

  // User avatar first letter
  const userEmail = isAdmin ? (user?.email || 'nbekele79@gmail.com') : 'Guest Viewer';
  const initialLetter = isAdmin ? userEmail.charAt(0).toUpperCase() : 'G';

  // Navigation Items
  const navSections = [
    {
      label: 'OVERVIEW',
      items: [
        {
          label: 'Dashboard',
          to: '/',
          icon: LayoutGrid,
          exact: true,
        },
      ],
    },
    {
      label: 'APPS',
      items: [
        {
          label: 'Manage Apps',
          to: '/apps',
          icon: Smartphone,
          isActiveCheck: (pathname: string) =>
            pathname === '/apps' || (pathname.startsWith('/apps/') && pathname !== '/apps/new'),
        },
        {
          label: 'Add App',
          to: '/apps/new',
          icon: Plus,
          exact: true,
        },
        {
          label: 'Migrate Rich Text',
          to: '/migrate',
          icon: RotateCcw,
          exact: true,
        },
      ],
    },
  ];

  // Helper for active item styling:
  // "The active item is a full-width yellow rounded pill (radius 12px) with dark indigo text and icon. Inactive items have muted text and icons."
  const renderNavLinks = () => (
    <div className="space-y-6 flex-1 py-4">
      {navSections.map((section) => (
        <div key={section.label} className="space-y-2">
          <div className="text-[#8A93A8] text-[12px] font-semibold tracking-[0.12em] uppercase px-3">
            {section.label}
          </div>
          <div className="space-y-1">
            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = item.isActiveCheck
                ? item.isActiveCheck(location.pathname)
                : item.exact
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to);

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={closeDrawer}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[12px] text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-[#FFD60A] text-[#1A1F71] font-semibold shadow-sm'
                      : 'text-[#8A93A8] hover:text-white hover:bg-[#111726]'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      isActive ? 'text-[#1A1F71] stroke-[2.2]' : 'text-[#8A93A8]'
                    }`}
                  />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  // Bottom user block:
  // Shows active role (Admin nbekele79@gmail.com vs Guest Viewer) and allows quick switching
  const renderUserBlock = () => (
    <div className="border-t border-[#1E2638] pt-4 mt-auto">
      <div className="flex items-center gap-3 mb-3 px-1">
        <div
          className={`w-10 h-10 rounded-full font-bold text-lg flex items-center justify-center shrink-0 shadow-sm ${
            isAdmin
              ? 'bg-[#1A2BC7] text-[#FFD60A]'
              : 'bg-[#1E2638] text-white border border-[#252D42]'
          }`}
        >
          {initialLetter}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-white text-sm font-semibold leading-tight">
              {isAdmin ? 'Admin' : 'Guest Viewer'}
            </span>
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full uppercase tracking-wider ${
                isAdmin
                  ? 'bg-[#3DDC84]/20 text-[#3DDC84] border border-[#3DDC84]/30'
                  : 'bg-[#FFD60A]/20 text-[#FFD60A] border border-[#FFD60A]/30'
              }`}
            >
              {isAdmin ? 'Full' : 'Read-Only'}
            </span>
          </div>
          <div className="text-[#8A93A8] text-xs font-mono truncate mt-0.5" title={userEmail}>
            {userEmail}
          </div>
          {isAdmin && (
            <div className="mt-1.5">
              {hasLiveSession ? (
                <span className="inline-flex items-center gap-1 text-[10px] text-[#3DDC84] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#3DDC84] animate-pulse" />
                  Supabase Session Active
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1 text-[10px] text-[#FFD60A] font-medium"
                  title="No Supabase Auth token found. Enable Email provider in Supabase to write data."
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FFD60A]" />
                  Offline Session (Read-Only)
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {isAdmin && !hasLiveSession ? (
        <div className="flex flex-col gap-2">
          <Link
            to="/login"
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-[10px] text-xs font-bold bg-[#FFD60A] text-[#1A1F71] hover:bg-[#FFE047] transition-all shadow-sm"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In to Live Backend</span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRoleToggle}
              className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-[8px] text-[11px] font-semibold text-[#8A93A8] hover:text-white bg-[#111726] border border-[#1E2638] cursor-pointer"
            >
              <Eye className="w-3 h-3 text-[#8A93A8]" />
              <span>Viewer</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="p-1.5 rounded-[8px] text-[#8A93A8] hover:text-[#FF6B6B] bg-[#111726] border border-[#1E2638] cursor-pointer"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRoleToggle}
            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-[10px] text-xs font-semibold transition-colors cursor-pointer ${
              isAdmin
                ? 'text-[#8A93A8] hover:text-white bg-[#111726] hover:bg-[#161D30] border border-[#1E2638]'
                : 'text-[#1A1F71] bg-[#FFD60A] hover:bg-[#FFE047]'
            }`}
          >
            {isAdmin ? (
              <>
                <Eye className="w-3.5 h-3.5 text-[#8A93A8]" />
                <span>Viewer Mode</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5 text-[#1A1F71]" />
                <span>Admin Mode</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="p-2 rounded-[10px] text-[#8A93A8] hover:text-[#FF6B6B] bg-[#111726] hover:bg-[#2A1118] border border-[#1E2638] hover:border-[#4A1D26] transition-colors cursor-pointer"
            title="Sign out of Admin Panel"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0A0E1A] text-white flex flex-col">
      {/* Small screens header */}
      <header className="lg:hidden h-16 bg-[#0D1322] border-b border-[#1E2638] px-4 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <LogoTile size="sm" />
          <span className="text-white text-[18px] font-semibold tracking-tight">
            {APP_NAME}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleSignOut}
            className="p-2 text-[#8A93A8] hover:text-[#FF6B6B] rounded-lg hover:bg-[#111726] transition-colors cursor-pointer"
            title="Sign out"
          >
            <LogOut className="w-5 h-5" />
          </button>
          <button
            onClick={() => setDrawerOpen(true)}
            className="p-2 text-[#8A93A8] hover:text-white rounded-lg hover:bg-[#111726] transition-colors focus-ring-accent cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu className="w-6 h-6" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer (small screens):
          Opens left drawer 66% of the screen width, background #0F1525, with a dark scrim over the rest
          and a square rounded close (X) button at the top right on the scrim side. */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          {/* Drawer content */}
          <div className="w-[66%] min-w-[250px] max-w-[320px] h-full bg-[#0F1525] flex flex-col justify-between p-5 overflow-y-auto shadow-2xl border-r border-[#1E2638]">
            {/* Top block:
                logo tile 52x52px with a soft shadow, APP_NAME in white 18px bold, and PANEL_LABEL under it in muted uppercase 12px. */}
            <div>
              <div className="mb-4">
                <LogoTile size="lg" />
                <div className="text-white text-[18px] font-bold mt-3 leading-snug">
                  {APP_NAME}
                </div>
                <div className="text-[#8A93A8] text-[12px] uppercase font-semibold tracking-[0.12em] mt-0.5">
                  {PANEL_LABEL}
                </div>
              </div>

              {renderNavLinks()}
            </div>

            {renderUserBlock()}
          </div>

          {/* Scrim area on the right */}
          <div
            className="flex-1 h-full bg-black/65 backdrop-blur-xs relative"
            onClick={closeDrawer}
          >
            {/* Square rounded close (X) button at top right on the scrim side */}
            <button
              onClick={closeDrawer}
              className="absolute top-4 right-4 w-10 h-10 rounded-[10px] bg-[#111726] border border-[#1E2638] text-white flex items-center justify-center hover:bg-[#1E2638] transition-colors shadow-md focus-ring-accent cursor-pointer"
              aria-label="Close navigation drawer"
            >
              <X className="w-5 h-5 text-white" />
            </button>
          </div>
        </div>
      )}

      {/* Permanent Sidebar on 1024px and wider (lg:)
          On screens 1024px and wider, the drawer becomes a permanent 260px sidebar and the top header is hidden. */}
      <aside className="hidden lg:flex lg:flex-col lg:justify-between w-[260px] h-screen fixed top-0 left-0 bg-[#0F1525] border-r border-[#1E2638] p-5 z-40 overflow-y-auto">
        <div>
          {/* Top block */}
          <div className="mb-4">
            <LogoTile size="lg" />
            <div className="text-white text-[18px] font-bold mt-3 leading-snug">
              {APP_NAME}
            </div>
            <div className="text-[#8A93A8] text-[12px] uppercase font-semibold tracking-[0.12em] mt-0.5">
              {PANEL_LABEL}
            </div>
          </div>

          {renderNavLinks()}
        </div>

        {renderUserBlock()}
      </aside>

      {/* Page Content:
          On screens 1024px and wider: left padding 260px.
          Page content is centered with max width 1200px and 24px padding.
          On phones: page padding is 16px. */}
      <div className="lg:pl-[260px] flex-1 flex flex-col min-h-0">
        <main className="w-full max-w-[1200px] mx-auto p-4 lg:p-6 flex-1">
          {children}
        </main>
      </div>

      {/* Admin Authorization Modal */}
      {showAdminModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="app-card w-full max-w-[420px] p-6 shadow-2xl border-[#252D42] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#111A5E] border border-[#1E2A80] flex items-center justify-center text-[#FFD60A]">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="text-white text-lg font-bold">Admin Authorization</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                className="text-[#8A93A8] hover:text-white p-1 rounded-md transition-colors"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-[#8A93A8] text-sm leading-relaxed">
              Anyone can enter and browse this admin panel directly, but only{' '}
              <strong className="text-white font-semibold">nbekele79@gmail.com</strong> has permission to upload, edit, or remove content and thumbnails.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = authorizeAsAdmin(adminEmailInput);
                if (res.success) {
                  setShowAdminModal(false);
                  showToast('Admin access activated for ' + adminEmailInput, 'success');
                } else {
                  setAdminModalError(res.error || 'Unauthorized email');
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-xs font-semibold text-[#8A93A8] uppercase tracking-wider block mb-1">
                  Admin Email
                </label>
                <input
                  type="email"
                  value={adminEmailInput}
                  onChange={(e) => {
                    setAdminEmailInput(e.target.value);
                    setAdminModalError(null);
                  }}
                  placeholder="nbekele79@gmail.com"
                  className="custom-input w-full"
                  required
                />
              </div>

              {adminModalError && (
                <div className="text-xs text-[#FF6B6B] bg-[#2A1118] border border-[#4A1D26] p-2.5 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{adminModalError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowAdminModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Confirm Admin
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
