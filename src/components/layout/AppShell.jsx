import { useState } from 'react';
import {
  LayoutDashboard,
  UserPlus,
  Users,
  CalendarClock,
  UserCog,
  ClipboardCheck,
  FileSpreadsheet,
  HeartHandshake,
  FileText,
  CreditCard,
  CalendarCheck,
  UsersRound,
  FolderLock,
  BarChart3,
  Settings,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  KeyRound,
  Building2,
  ArrowLeftRight,
} from 'lucide-react';
import { hasModuleAccess, isAdminRole } from '../../firebase/collections.js';

export const ADMIN_NAV_GROUPS = [
  {
    heading: 'Admin Console',
    items: [
      { key: 'dashboard', label: 'Admin Dashboard', icon: LayoutDashboard },
      { key: 'staff', label: 'Staff Management', icon: UserCog },
      { key: 'userAccess', label: 'User Access & Roles', icon: KeyRound },
      { key: 'auditLogs', label: 'Audit Logs', icon: ShieldCheck },
      { key: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
      { key: 'settings', label: 'Department Settings', icon: Settings },
    ],
  },
  {
    heading: 'Department Oversight',
    items: [
      { key: 'registration', label: 'Registration Counter', icon: UserPlus },
      { key: 'patients', label: 'Patients', icon: Users },
      { key: 'appointments', label: 'Appointments', icon: CalendarClock },
      { key: 'followUps', label: 'Follow-ups', icon: CalendarCheck },
      { key: 'assessments', label: 'Assessments', icon: ClipboardCheck },
      { key: 'treatmentPlans', label: 'Treatment Plans', icon: FileSpreadsheet },
      { key: 'therapySessions', label: 'Therapy Sessions', icon: HeartHandshake },
      { key: 'clinicalNotes', label: 'Clinical Notes', icon: FileText },
      { key: 'groupTherapy', label: 'Group Therapy', icon: UsersRound },
      { key: 'billing', label: 'Billing & Payments', icon: CreditCard },
      { key: 'documents', label: 'Documents', icon: FolderLock },
    ],
  },
];

export const STAFF_NAV_GROUPS = [
  {
    heading: 'Main Operations',
    items: [
      { key: 'registration', label: 'Main Registration Counter', icon: UserPlus },
      { key: 'dashboard', label: 'Staff Dashboard', icon: LayoutDashboard },
      { key: 'patients', label: 'Patients', icon: Users },
      { key: 'appointments', label: 'Appointments', icon: CalendarClock },
      { key: 'followUps', label: 'Follow-ups', icon: CalendarCheck },
      { key: 'staff', label: 'Therapist Directory', icon: UserCog },
    ],
  },
  {
    heading: 'Clinical & Billing',
    items: [
      { key: 'assessments', label: 'Assessments', icon: ClipboardCheck },
      { key: 'treatmentPlans', label: 'Treatment Plans', icon: FileSpreadsheet },
      { key: 'therapySessions', label: 'Therapy Sessions', icon: HeartHandshake },
      { key: 'clinicalNotes', label: 'Clinical Notes', icon: FileText },
      { key: 'groupTherapy', label: 'Group Therapy', icon: UsersRound },
      { key: 'billing', label: 'Billing & Payments', icon: CreditCard },
      { key: 'documents', label: 'Documents', icon: FolderLock },
      { key: 'reports', label: 'Department Reports', icon: BarChart3 },
    ],
  },
];

export default function AppShell({
  portalMode = 'staff',
  onSwitchPortal,
  activeRoute,
  onNavigate,
  userProfile,
  departmentSettings,
  onOpenProfileModal,
  onSignOut,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isUserAdmin = isAdminRole(userProfile?.role);
  const rawGroups = portalMode === 'admin' && isUserAdmin ? ADMIN_NAV_GROUPS : STAFF_NAV_GROUPS;

  const visibleGroups = rawGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        item.key === 'userAccess' || item.key === 'settings'
          ? isUserAdmin && portalMode === 'admin'
          : hasModuleAccess(userProfile?.role, item.key)
      ),
    }))
    .filter((group) => group.items.length > 0);

  const flatItems = visibleGroups.flatMap((g) => g.items);
  const currentNav = flatItems.find((n) => n.key === activeRoute) || flatItems[0];

  const handleNavClick = (key) => {
    onNavigate(key);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0f172a] text-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 ${
                portalMode === 'admin' ? 'bg-slate-700 border border-slate-600' : 'bg-teal-600'
              }`}
            >
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="font-display font-bold text-base text-white tracking-tight whitespace-nowrap block leading-tight">
                PsychoCare
              </span>
              <span className="text-[10px] font-medium text-teal-300 uppercase tracking-wider block">
                {portalMode === 'admin' ? 'Admin Portal' : 'Staff Portal'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Department Navigation">
          {visibleGroups.map((group) => (
            <div key={group.heading} className="space-y-0.5">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.heading}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeRoute === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNavClick(item.key)}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors text-left whitespace-nowrap ${
                      isActive
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-800 shrink-0 space-y-2">
          {isUserAdmin && onSwitchPortal && (
            <button
              type="button"
              onClick={() => {
                onSwitchPortal(portalMode === 'admin' ? 'staff' : 'admin');
                setMobileOpen(false);
              }}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-teal-300 bg-slate-800/50 hover:bg-slate-800 rounded-lg transition-colors"
            >
              <span>{portalMode === 'admin' ? 'Open Staff Main Portal' : 'Open Admin Portal'}</span>
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenProfileModal}
            className="w-full px-3 py-2 rounded-lg bg-slate-800/60 hover:bg-slate-800 text-left transition-colors"
          >
            <p className="text-xs font-semibold text-white truncate">{userProfile?.displayName}</p>
            <p className="text-[11px] text-teal-300 truncate">{userProfile?.role}</p>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline truncate max-w-[240px]">
                {departmentSettings?.departmentName || 'Psychotherapy Department'}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="text-xs font-medium text-slate-500 hidden md:inline whitespace-nowrap">
                {portalMode === 'admin' ? 'Admin Console' : 'Staff Portal'}
              </span>
              <span className="text-slate-300 hidden md:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {currentNav?.label || 'Workspace'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isUserAdmin && onSwitchPortal && (
              <button
                type="button"
                onClick={() => onSwitchPortal(portalMode === 'admin' ? 'staff' : 'admin')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{portalMode === 'admin' ? 'Staff Portal' : 'Admin Portal'}</span>
              </button>
            )}
            {hasModuleAccess(userProfile?.role, 'registration') && activeRoute !== 'registration' && (
              <button
                type="button"
                onClick={() => onNavigate('registration')}
                className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Main Counter
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
