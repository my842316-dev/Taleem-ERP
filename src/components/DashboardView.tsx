import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CalendarCheck,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  GraduationCap,
  Users,
} from 'lucide-react';
import type { AuthSession, NavSection, SchoolData } from '../types/erp';
import { copyTextToClipboard, formatMoney, getSchoolCurrency, getShareablePortalUrl, normRoll } from '../utils/erpLogic';

interface DashboardViewProps {
  school: SchoolData;
  auth: AuthSession;
  onNavigate: (section: NavSection) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  school,
  auth,
  onNavigate,
}) => {
  const [linkCopied, setLinkCopied] = useState(false);
  const [hideSetupGuide, setHideSetupGuide] = useState(false);

  const portalShareUrl = getShareablePortalUrl(
    typeof window !== 'undefined' ? window.location.origin : '',
    school.id
  );

  const handleCopyPortalLink = async () => {
    const copied = await copyTextToClipboard(portalShareUrl);
    if (copied) {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2500);
    }
  };
  const currentTeacher =
    auth.role === 'teacher'
      ? school.teachers.find((t) => t.id === auth.teacherId)
      : undefined;

  const activeStudents = school.students.filter((s) => s.status !== 'Graduated');
  const graduatedCount = school.students.length - activeStudents.length;

  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  const studentByRoll = new Map(
    school.students.map((s) => [normRoll(s.roll), s])
  );

  // Use today if recorded, otherwise chronological latest recorded date
  const latestAttDate = school.studentAttendance.some((a) => a.date === today)
    ? today
    : school.studentAttendance.reduce(
        (max, a) => (a.date > max ? a.date : max),
        ''
      ) || today;

  const dayAtt = school.studentAttendance.filter((a) => {
    if (a.date !== latestAttDate) return false;
    const st = studentByRoll.get(normRoll(a.roll));
    if (!st || st.status === 'Graduated') return false;
    if (
      auth.role === 'teacher' &&
      currentTeacher &&
      currentTeacher.classes.length > 0
    ) {
      return currentTeacher.classes.includes(st.className);
    }
    return true;
  });
  const presentCount = dayAtt.filter((a) => a.status === 'Present').length;
  const attRate =
    dayAtt.length > 0 ? Math.round((presentCount / dayAtt.length) * 100) : 0;

  const monthFees = school.fees
    .filter((f) => f.month === currentMonth)
    .reduce((sum, f) => sum + f.amount, 0);

  // Class distribution counts ONLY active students (graduated excluded)
  const classCounts = new Map<string, number>();
  for (const s of activeStudents) {
    classCounts.set(s.className, (classCounts.get(s.className) || 0) + 1);
  }
  const classRows = Array.from(classCounts.entries()).sort((a, b) =>
    a[0].localeCompare(b[0], undefined, { numeric: true })
  );

  const recentFees = [...school.fees].slice(-5).reverse();
  const visiblePeriodic =
    auth.role === 'teacher' && currentTeacher && currentTeacher.classes.length > 0
      ? school.periodicMarks.filter((pm) =>
          currentTeacher.classes.includes(pm.className)
        )
      : school.periodicMarks;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {auth.role === 'teacher'
              ? `Welcome, ${currentTeacher?.name || auth.username}`
              : 'Institute Overview'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {school.profile.name} · {school.profile.tagline}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {auth.role === 'principal' ? (
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Manage Students
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('periodic-marks')}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Upload Periodic Marks
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 text-slate-500">
            <span className="text-[11px] sm:text-xs font-medium">Active Students</span>
            <GraduationCap className="h-4 w-4 text-slate-400 shrink-0" />
          </div>
          <p className="mt-2.5 font-mono text-lg sm:text-2xl font-semibold text-slate-900 tabular-nums">
            {activeStudents.length}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 leading-snug">
            {graduatedCount} graduated alumni archived
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 text-slate-500">
            <span className="text-[11px] sm:text-xs font-medium">Faculty Members</span>
            <Users className="h-4 w-4 text-slate-400 shrink-0" />
          </div>
          <p className="mt-2.5 font-mono text-lg sm:text-2xl font-semibold text-slate-900 tabular-nums">
            {school.teachers.length}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 leading-snug">
            Across {school.classes.length} academic classes
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 text-slate-500">
            <span className="text-[11px] sm:text-xs font-medium">
              Attendance <span className="hidden sm:inline">({latestAttDate})</span>
            </span>
            <CalendarCheck className="h-4 w-4 text-slate-400 shrink-0" />
          </div>
          <p className="mt-2.5 font-mono text-lg sm:text-2xl font-semibold text-slate-900 tabular-nums">
            {attRate}%
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 leading-snug">
            {presentCount} of {dayAtt.length} marked present
          </p>
        </div>

        {auth.role === 'principal' ? (
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 text-slate-500">
              <span className="text-[11px] sm:text-xs font-medium">
                Fee Collected <span className="hidden sm:inline">({currentMonth})</span>
              </span>
              <CreditCard className="h-4 w-4 text-slate-400 shrink-0" />
            </div>
            <p className="mt-2.5 font-mono text-lg sm:text-2xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(monthFees, school.currency)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 leading-snug">
              {(() => {
                const c = school.fees.filter((f) => f.month === currentMonth).length;
                return `${c} ${c === 1 ? 'receipt' : 'receipts'} issued`;
              })()}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 text-slate-500">
              <span className="text-[11px] sm:text-xs font-medium">Assigned Classes</span>
              <BookOpenCheck className="h-4 w-4 text-slate-400 shrink-0" />
            </div>
            <p className="mt-2.5 font-mono text-lg sm:text-2xl font-semibold text-slate-900 tabular-nums">
              {currentTeacher?.classes.length || 0}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 leading-snug">
              {currentTeacher?.classes.join(', ') || 'No classes assigned'}
            </p>
          </div>
        )}
      </div>

      {/* Onboarding Quick-Start Guide for newly set up or local institutes */}
      {auth.role === 'principal' &&
        !hideSetupGuide &&
        (school.students.length === 0 || school.teachers.length === 0 || !school.ownerUid) && (
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Quick Institute Setup Checklist
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Customize classes &amp; currency, add faculty, import students via CSV, and share your direct portal link.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyPortalLink()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {linkCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Link Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Portal Link
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setHideSetupGuide(true)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  Dismiss
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-slate-100 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-left px-5 py-4 hover:bg-slate-50/80 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">1. Classes &amp; Currency</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {school.classes.length} classes · {getSchoolCurrency(school.currency)}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('teachers')}
                className="text-left px-5 py-4 hover:bg-slate-50/80 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">2. Add Faculty</span>
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      school.teachers.length > 0 ? 'text-emerald-600' : 'text-slate-300'
                    }`}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {school.teachers.length > 0
                    ? `${school.teachers.length} faculty configured`
                    : 'Assign classes & teacher logins'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="text-left px-5 py-4 hover:bg-slate-50/80 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">3. Admit / CSV Import</span>
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      school.students.length > 0 ? 'text-emerald-600' : 'text-slate-300'
                    }`}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {school.students.length > 0
                    ? `${school.students.length} students enrolled`
                    : 'Add single or bulk CSV students'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-left px-5 py-4 hover:bg-slate-50/80 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">4. Multi-Device Cloud</span>
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      school.ownerUid ? 'text-emerald-600' : 'text-slate-300'
                    }`}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {school.ownerUid
                    ? 'Synced to cloud across devices'
                    : 'Connect Google to sync devices'}
                </p>
              </button>
            </div>
          </section>
        )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active Class Distribution */}
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Active Class Distribution
            </h2>
            <span className="text-xs text-slate-500 whitespace-nowrap">Excludes graduated</span>
          </div>
          {classRows.length === 0 ? (
            <div className="py-8 text-center space-y-2.5">
              <p className="text-sm text-slate-500">No active students enrolled yet.</p>
              {auth.role === 'principal' && (
                <button
                  type="button"
                  onClick={() => onNavigate('students')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors"
                >
                  Admit First Student
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              {classRows.map(([cls, count]) => {
                const pct =
                  activeStudents.length > 0
                    ? Math.round((count / activeStudents.length) * 100)
                    : 0;
                return (
                  <div key={cls}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-800">{cls}</span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {count} {count === 1 ? 'student' : 'students'} · {pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-slate-900 rounded-full transition-all duration-300"
                        style={{ width: `${Math.max(pct, 6)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Fee Collections / Periodic Tests */}
        {auth.role === 'principal' ? (
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Recent Fee Receipts
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('fees')}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                View Ledger
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            {recentFees.length === 0 ? (
              <div className="py-8 text-center space-y-2.5">
                <p className="text-sm text-slate-500">No fee transactions recorded yet.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('fees')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors"
                >
                  Open Fee Ledger
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="pb-2.5 font-medium">Receipt</th>
                      <th className="pb-2.5 font-medium">Student</th>
                      <th className="pb-2.5 font-medium">Month</th>
                      <th className="pb-2.5 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentFees.map((fee) => {
                      const st = studentByRoll.get(normRoll(fee.roll));
                      return (
                        <tr key={fee.id} className="h-11 hover:bg-slate-50/70 transition-colors">
                          <td className="font-mono text-slate-700 pr-3">{fee.receiptNo}</td>
                          <td className="text-slate-900 font-medium pr-3">
                            {st ? st.name : `Roll ${fee.roll}`}
                          </td>
                          <td className="font-mono text-slate-500 pr-3">{fee.month}</td>
                          <td className="font-mono text-right font-medium text-slate-900 tabular-nums">
                            {formatMoney(fee.amount, school.currency)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Recent Periodic Assessments
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('periodic-marks')}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Open Marks
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            {visiblePeriodic.length === 0 ? (
              <div className="py-8 text-center space-y-2.5">
                <p className="text-sm text-slate-500">No periodic assessments uploaded yet.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('periodic-marks')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors"
                >
                  Enter Periodic Marks
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {[...visiblePeriodic]
                  .slice(-5)
                  .reverse()
                  .map((pm) => (
                    <div key={pm.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          {pm.subject} · {pm.className}
                        </p>
                        <p className="text-xs text-slate-500">
                          {pm.type} Test · {pm.date} · {pm.entries.length} students graded
                        </p>
                      </div>
                      <span className="font-mono text-xs text-slate-700 tabular-nums shrink-0">
                        Max {pm.totalMarks}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
