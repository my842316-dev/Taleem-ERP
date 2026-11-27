import React from 'react';
import {
  Award,
  BookOpenCheck,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Settings,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { AuthSession, NavSection, SchoolProfile, SessionRecord, UserRole } from '../types/erp';
import { SchoolLogo } from './SchoolLogo';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  auth: AuthSession;
  profile: SchoolProfile;
  activeSession?: SessionRecord;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  id: NavSection;
  label: string;
  studentLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard, roles: ['principal', 'teacher', 'student'] },
  { id: 'students', label: 'Students', icon: GraduationCap, roles: ['principal'] },
  { id: 'teachers', label: 'Faculty', icon: Users, roles: ['principal'] },
  { id: 'attendance', label: 'Attendance', studentLabel: 'My Attendance', icon: CalendarCheck, roles: ['principal', 'teacher', 'student'] },
  { id: 'periodic-marks', label: 'Periodic Marks', icon: ClipboardList, roles: ['principal', 'teacher', 'student'] },
  { id: 'results', label: 'Results & Cards', studentLabel: 'Report Card', icon: BookOpenCheck, roles: ['principal', 'teacher', 'student'] },
  { id: 'fees', label: 'Fee Ledger', studentLabel: 'Fee History', icon: CreditCard, roles: ['principal', 'student'] },
  { id: 'salaries', label: 'Payroll', icon: Wallet, roles: ['principal'] },
  { id: 'certificates', label: 'Certificates', icon: Award, roles: ['principal', 'student'] },
  { id: 'settings', label: 'Sessions & Settings', icon: Settings, roles: ['principal'] },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  auth,
  profile,
  activeSession,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) => {
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(auth.role));

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200 w-[264px]">
      <div>
        <div className="flex items-start justify-between gap-2 px-5 py-4 border-b border-slate-200">
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2.5">
              <SchoolLogo
                logoDataUrl={profile.logoDataUrl}
                schoolName={profile.name}
                sizeClass="h-8 w-8 mt-0.5"
              />
              <div className="min-w-0 flex-1">
                <span className="block font-display text-[15px] font-bold leading-snug tracking-tight text-slate-900 line-clamp-2">
                  {profile.name}
                </span>
                <p className="mt-0.5 text-xs text-slate-500 truncate">
                  Session <span className="font-mono">{activeSession?.name || '2026-2027'}</span>
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="px-3 py-4 space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  onCloseMobile();
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 transition-colors ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span className="truncate">
                  {auth.role === 'student' && item.studentLabel ? item.studentLabel : item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4 bg-slate-50/50">
        <div className="mb-3 px-1">
          <p className="text-sm font-medium text-slate-900 truncate">{auth.username}</p>
          <p className="text-xs text-slate-500 capitalize">
            {auth.role === 'student' && auth.studentRoll
              ? `Student Portal · Roll ${auth.studentRoll}`
              : `${auth.role} Account`}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:block shrink-0 no-print">{navContent}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full shadow-xl">{navContent}</div>
        </div>
      )}
    </>
  );
};
