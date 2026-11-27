import React, { useMemo, useState } from 'react';
import { Award, BookOpenCheck, CalendarCheck, CreditCard, Eye, Printer, X } from 'lucide-react';
import type { CertificateRecord, FeeRecord, NavSection, SchoolData } from '../types/erp';
import {
  computeReportCardSummary,
  formatMoney,
  getStudentPortalSummary,
  gradeFromPercent,
  sanitizeMediaUrl,
} from '../utils/erpLogic';
import { PrintModal } from './PrintModal';
import { SchoolLogo, SchoolWatermark } from './SchoolLogo';

interface StudentPortalViewProps {
  school: SchoolData;
  studentRoll: string;
  section: NavSection;
  onNavigate: (section: NavSection) => void;
}

export const StudentPortalView: React.FC<StudentPortalViewProps> = ({
  school,
  studentRoll,
  section,
  onNavigate,
}) => {
  const summary = useMemo(
    () => getStudentPortalSummary(school, studentRoll),
    [school, studentRoll]
  );
  const student = summary.student;
  const activeSession =
    school.sessions.find((s) => s.active) || school.sessions[0];

  const [attFilter, setAttFilter] = useState<'All' | 'Present' | 'Absent' | 'Leave'>('All');
  const [periodicTypeFilter, setPeriodicTypeFilter] = useState<
    'All' | 'Daily' | 'Weekly' | 'Monthly'
  >('All');
  const [selectedTerm, setSelectedTerm] = useState<string>(
    summary.latestTerm || ''
  );

  React.useEffect(() => {
    setSelectedTerm(summary.latestTerm || '');
  }, [studentRoll, summary.latestTerm]);

  const [printReportOpen, setPrintReportOpen] = useState(false);
  const [receiptModalFee, setReceiptModalFee] = useState<FeeRecord | null>(null);
  const [previewCert, setPreviewCert] = useState<CertificateRecord | null>(null);
  const [bFormModalOpen, setBFormModalOpen] = useState(false);

  const activeTermResults = useMemo(() => {
    if (!selectedTerm) return summary.results;
    return summary.results.filter((r) => r.term === selectedTerm);
  }, [summary.results, selectedTerm]);

  const activeTermSummary = useMemo(
    () => computeReportCardSummary(activeTermResults),
    [activeTermResults]
  );

  if (!student) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <h1 className="font-display text-lg font-bold text-slate-900">
          Student Record Unavailable
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Your student profile could not be found in this institute. Contact the school office for assistance.
        </p>
      </div>
    );
  }

  const filteredAttendance = summary.attendance.records.filter(
    (a) => attFilter === 'All' || a.status === attFilter
  );

  const filteredPeriodic = summary.periodicRows.filter(
    (r) => periodicTypeFilter === 'All' || r.type === periodicTypeFilter
  );

  const safeBFormUrl = sanitizeMediaUrl(student.bFormDataUrl);

  return (
    <div className="space-y-6">
      {section === 'dashboard' && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Welcome, {student.name}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Roll <span className="font-mono font-medium text-slate-800">{student.roll}</span>
                {' · '}
                {student.className} ({student.section})
                {' · '}
                Session {activeSession?.name || '2026-2027'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {safeBFormUrl && (
                <button
                  type="button"
                  onClick={() => setBFormModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View B-Form
                </button>
              )}
              <button
                type="button"
                onClick={() => setPrintReportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                Report Card
              </button>
            </div>
          </div>

          {/* 4-column KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 truncate">Attendance Rate</p>
              <p className="mt-2 font-mono text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
                {summary.attendance.total > 0 ? `${summary.attendance.rate}%` : '—'}
              </p>
              <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums truncate">
                {summary.attendance.present} Present · {summary.attendance.absent} Absent · {summary.attendance.leave} Leave
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 truncate">
                {summary.latestTerm ? summary.latestTerm : 'Term Standing'}
              </p>
              <p className="mt-2 font-mono text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
                {summary.results.length > 0 ? `${summary.latestTermSummary.percentage}%` : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500 truncate">
                {summary.results.length > 0
                  ? `Grade ${summary.latestTermSummary.grade} · ${summary.latestTermSummary.status}`
                  : 'No term marks published'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 truncate">Tuition Fees Paid</p>
              <p className="mt-2 font-mono text-lg sm:text-2xl font-bold text-slate-900 tabular-nums truncate">
                {formatMoney(summary.totalFeesPaid, school.currency)}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums truncate">
                {summary.fees.length} receipt{summary.fees.length === 1 ? '' : 's'} · Rate {formatMoney(student.monthlyFee, school.currency)}/mo
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 truncate">Issued Certificates</p>
              <p className="mt-2 font-mono text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
                {summary.certificates.length}
              </p>
              <p className="mt-1 text-xs text-slate-500 truncate">
                {summary.periodicRows.length} periodic test score{summary.periodicRows.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {/* Profile Details & Quick Previews */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">Student Profile</h2>
                <span
                  className={`text-xs font-medium ${
                    student.status === 'Active' ? 'text-emerald-700' : 'text-slate-600'
                  }`}
                >
                  {student.status}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <dt className="text-slate-500">Father / Guardian</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">{student.fatherName || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Class &amp; Section</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {student.className} ({student.section})
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Date of Birth</dt>
                  <dd className="mt-0.5 font-mono text-slate-800">{student.dob || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Admission Date</dt>
                  <dd className="mt-0.5 font-mono text-slate-800">{student.admissionDate || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">B-Form / CNIC</dt>
                  <dd className="mt-0.5 font-mono text-slate-800">{student.cnic || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Guardian Phone</dt>
                  <dd className="mt-0.5 font-mono text-slate-800">{student.phone || '—'}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-500">Residential Address</dt>
                  <dd className="mt-0.5 text-slate-800">{student.address || '—'}</dd>
                </div>
              </dl>
            </section>

            <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Recent Term Marks {summary.latestTerm ? `(${summary.latestTerm})` : ''}
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('results')}
                  className="text-xs font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4"
                >
                  Open Report Card
                </button>
              </div>
              {summary.results.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No term examination results published for your roll number yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4 font-medium">Subject</th>
                        <th className="py-2 pr-4 font-medium">Term</th>
                        <th className="py-2 pr-4 font-medium text-right">Score</th>
                        <th className="py-2 font-medium text-right">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {summary.results.slice(0, 5).map((r) => {
                        const pct = r.total > 0 ? (r.obtained / r.total) * 100 : 0;
                        return (
                          <tr key={r.id}>
                            <td className="py-2.5 pr-4 font-medium text-slate-900">{r.subject}</td>
                            <td className="py-2.5 pr-4 text-slate-600">{r.term}</td>
                            <td className="py-2.5 pr-4 font-mono text-right text-slate-900 tabular-nums">
                              {r.obtained} / {r.total}
                            </td>
                            <td className="py-2.5 font-mono text-right font-semibold text-slate-800">
                              {gradeFromPercent(pct)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onNavigate('attendance')}
                  className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <CalendarCheck className="h-3.5 w-3.5 text-slate-500" />
                  My Attendance
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('fees')}
                  className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <CreditCard className="h-3.5 w-3.5 text-slate-500" />
                  Fee Receipts
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('certificates')}
                  className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Award className="h-3.5 w-3.5 text-slate-500" />
                  Certificates
                </button>
              </div>
            </section>
          </div>
        </>
      )}

      {section === 'attendance' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                My Attendance Record
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {student.name} (Roll {student.roll}) · {summary.attendance.present} Present · {summary.attendance.absent} Absent · {summary.attendance.leave} Leave
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              {(['All', 'Present', 'Absent', 'Leave'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setAttFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    attFilter === st
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {filteredAttendance.length === 0 ? (
              <div className="py-12 px-6 text-center text-sm text-slate-500">
                No attendance entries found for the selected filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-4 py-3 font-medium">Class</th>
                      <th className="px-4 py-3 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAttendance.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-slate-900">{rec.date}</td>
                        <td className="px-4 py-3 text-slate-700">{rec.className}</td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={`font-medium ${
                              rec.status === 'Present'
                                ? 'text-emerald-700'
                                : rec.status === 'Absent'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'periodic-marks' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Periodic Assessment Marks
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Daily, weekly, and monthly classroom test scores for Roll {student.roll}.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              {(['All', 'Daily', 'Weekly', 'Monthly'] as const).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setPeriodicTypeFilter(tp)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    periodicTypeFilter === tp
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tp}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {filteredPeriodic.length === 0 ? (
              <div className="py-12 px-6 text-center text-sm text-slate-500">
                No periodic assessment marks recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-4 py-3 font-medium">Assessment</th>
                      <th className="px-4 py-3 font-medium">Subject</th>
                      <th className="px-4 py-3 font-medium">Class</th>
                      <th className="px-4 py-3 font-medium text-right">Marks</th>
                      <th className="px-4 py-3 font-medium text-right">Percentage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPeriodic.map((row) => (
                      <tr key={row.recordId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-slate-700">{row.date}</td>
                        <td className="px-4 py-3 text-slate-700">{row.type}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{row.subject}</td>
                        <td className="px-4 py-3 text-slate-600">{row.className}</td>
                        <td className="px-4 py-3 font-mono text-right font-semibold text-slate-900 tabular-nums">
                          {row.marks} / {row.totalMarks}
                        </td>
                        <td className="px-4 py-3 font-mono text-right text-slate-700 tabular-nums">
                          {row.percentage}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'results' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                My Term Results &amp; Report Card
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Official examination scores for {student.name} (Roll {student.roll}).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter results by term"
                value={selectedTerm}
                onChange={(e) => setSelectedTerm(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
              >
                <option value="">All Terms</option>
                {summary.terms.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setPrintReportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Report Card
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {activeTermResults.length === 0 ? (
              <div className="py-12 px-6 text-center text-sm text-slate-500">
                <BookOpenCheck className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                No term examination marks recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-4 py-3 font-medium">Term</th>
                      <th className="px-4 py-3 font-medium">Subject</th>
                      <th className="px-4 py-3 font-medium text-right">Total</th>
                      <th className="px-4 py-3 font-medium text-right">Obtained</th>
                      <th className="px-4 py-3 font-medium text-right">Percentage</th>
                      <th className="px-4 py-3 font-medium text-right">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeTermResults.map((r) => {
                      const pct =
                        r.total > 0 ? Math.round((r.obtained / r.total) * 1000) / 10 : 0;
                      return (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 text-slate-600">{r.term}</td>
                          <td className="px-4 py-3 font-medium text-slate-900">{r.subject}</td>
                          <td className="px-4 py-3 font-mono text-right text-slate-700 tabular-nums">
                            {r.total}
                          </td>
                          <td className="px-4 py-3 font-mono text-right font-semibold text-slate-900 tabular-nums">
                            {r.obtained}
                          </td>
                          <td className="px-4 py-3 font-mono text-right text-slate-700 tabular-nums">
                            {pct}%
                          </td>
                          <td className="px-4 py-3 font-mono text-right font-semibold text-slate-900">
                            {gradeFromPercent(pct)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                      <td className="px-4 py-3" colSpan={2}>
                        Aggregate Summary
                      </td>
                      <td className="px-4 py-3 font-mono text-right tabular-nums">
                        {activeTermSummary.totalMax}
                      </td>
                      <td className="px-4 py-3 font-mono text-right tabular-nums">
                        {activeTermSummary.totalObtained}
                      </td>
                      <td className="px-4 py-3 font-mono text-right tabular-nums">
                        {activeTermSummary.percentage}%
                      </td>
                      <td className="px-4 py-3 font-mono text-right">
                        {activeTermSummary.grade} ({activeTermSummary.status})
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'fees' && (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              My Fee History &amp; Receipts
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Monthly tuition rate:{' '}
              <span className="font-mono font-semibold text-slate-800">
                {formatMoney(student.monthlyFee, school.currency)}
              </span>
              {' · '}Total recorded payments:{' '}
              <span className="font-mono font-semibold text-slate-800">
                {formatMoney(summary.totalFeesPaid, school.currency)}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {summary.fees.length === 0 ? (
              <div className="py-12 px-6 text-center text-sm text-slate-500">
                No fee receipts recorded under Roll {student.roll} yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-4 py-3 font-medium">Receipt No</th>
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-4 py-3 font-medium">Billing Month</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Remarks</th>
                      <th className="px-4 py-3 font-medium text-right">Amount</th>
                      <th className="px-4 py-3 font-medium text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.fees.map((f) => (
                      <tr key={f.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                          {f.receiptNo}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600">{f.date}</td>
                        <td className="px-4 py-3 font-mono text-slate-700">{f.month}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-medium ${
                              f.status === 'Paid' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {f.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                          {f.remarks || '—'}
                        </td>
                        <td className="px-4 py-3 font-mono text-right font-semibold text-slate-900 tabular-nums">
                          {formatMoney(f.amount, school.currency)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setReceiptModalFee(f)}
                            aria-label={`Print receipt ${f.receiptNo}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
                          >
                            <Printer className="h-3 w-3" />
                            Print Receipt
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'certificates' && (
        <div className="space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              My Issued Certificates
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Official school certificates issued to {student.name} (Roll {student.roll}).
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {summary.certificates.length === 0 ? (
              <div className="py-12 px-6 text-center text-sm text-slate-500">
                No certificates have been issued for your roll number yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-4 py-3 font-medium">Certificate No</th>
                      <th className="px-4 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium">Issue Date</th>
                      <th className="px-4 py-3 font-medium">Remarks</th>
                      <th className="px-4 py-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.certificates.map((cert) => (
                      <tr key={cert.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                          {cert.certNo}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">{cert.type}</td>
                        <td className="px-4 py-3 font-mono text-slate-600">{cert.issueDate}</td>
                        <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                          {cert.remarks || '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setPreviewCert(cert)}
                            aria-label={`View and print certificate ${cert.certNo}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3 w-3" />
                            View / Print
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Printable Report Card */}
      {printReportOpen && (
        <PrintModal
          title={`Report Card — ${student.name}`}
          onClose={() => setPrintReportOpen(false)}
        >
          <div className="report-card-print relative overflow-hidden border-2 border-slate-800 rounded-lg p-8 bg-white text-slate-900">
            <SchoolWatermark logoDataUrl={school.profile.logoDataUrl} />
            <div className="relative z-10">
              <div className="flex items-start justify-between gap-4 border-b-2 border-slate-800 pb-4 mb-6">
                <div className="flex items-center gap-4">
                  <SchoolLogo
                    logoDataUrl={school.profile.logoDataUrl}
                    schoolName={school.profile.name}
                    sizeClass="h-14 w-14"
                  />
                  <div>
                    <h1 className="font-display text-2xl font-bold">{school.profile.name}</h1>
                    <p className="text-xs text-slate-600">{school.profile.address}</p>
                    <p className="text-xs text-slate-600">{school.profile.tagline}</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold uppercase tracking-wider">
                    Academic Report Card
                  </p>
                  <p className="text-xs text-slate-600">{selectedTerm || 'Cumulative'}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6 text-xs bg-slate-50/75 border border-slate-200 rounded-lg p-4">
                <div>
                  <span className="text-slate-500 block">Student Name</span>
                  <span className="font-semibold text-sm">{student.name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Father Name</span>
                  <span className="font-semibold">{student.fatherName || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Roll Number</span>
                  <span className="font-mono font-semibold">{student.roll}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Class &amp; Section</span>
                  <span className="font-semibold">
                    {student.className} ({student.section})
                  </span>
                </div>
              </div>

              <table className="w-full text-left text-xs border border-slate-300 mb-6">
                <thead>
                  <tr className="bg-slate-100/80 border-b border-slate-300">
                    <th className="px-4 py-2.5 font-semibold">Subject</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Total Marks</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Obtained Marks</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Percentage</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeTermResults.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                        No term marks recorded for this filter.
                      </td>
                    </tr>
                  ) : (
                    activeTermResults.map((r) => {
                      const pct =
                        r.total > 0 ? Math.round((r.obtained / r.total) * 1000) / 10 : 0;
                      return (
                        <tr key={r.id}>
                          <td className="px-4 py-2.5 font-medium">{r.subject}</td>
                          <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                            {r.total}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-right font-semibold tabular-nums">
                            {r.obtained}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                            {pct}%
                          </td>
                          <td className="px-4 py-2.5 font-mono text-right font-semibold">
                            {gradeFromPercent(pct)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50/75 border-t-2 border-slate-400 font-semibold">
                    <td className="px-4 py-2.5">Aggregate Total</td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                      {activeTermSummary.totalMax}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                      {activeTermSummary.totalObtained}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                      {activeTermSummary.percentage}%
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right">
                      {activeTermResults.length > 0
                        ? `${activeTermSummary.grade} (${activeTermSummary.status})`
                        : '—'}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <div className="mt-12 flex justify-between text-xs text-slate-600">
                <div>Class Teacher Signature: ____________________</div>
                <div>Principal ({school.profile.principalName}): ____________________</div>
              </div>
            </div>
          </div>
        </PrintModal>
      )}

      {/* Printable Fee Receipt */}
      {receiptModalFee && (
        <PrintModal
          title={`Fee Receipt — ${receiptModalFee.receiptNo}`}
          onClose={() => setReceiptModalFee(null)}
        >
          <div className="report-card-print relative overflow-hidden border-2 border-slate-900 rounded-lg p-8 bg-white text-slate-900 max-w-2xl mx-auto">
            <SchoolWatermark
              logoDataUrl={school.profile.logoDataUrl}
              sizeClass="h-56 w-56"
            />
            <div className="relative z-10">
              <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-4 mb-6">
                <div className="flex items-center gap-4">
                  <SchoolLogo
                    logoDataUrl={school.profile.logoDataUrl}
                    schoolName={school.profile.name}
                    sizeClass="h-14 w-14"
                  />
                  <div>
                    <h1 className="font-display text-xl font-bold">{school.profile.name}</h1>
                    <p className="text-xs text-slate-600">{school.profile.address}</p>
                    <p className="text-xs text-slate-600">{school.profile.phone}</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold uppercase tracking-wider">Fee Receipt</p>
                  <p className="font-mono text-xs font-semibold">
                    {receiptModalFee.receiptNo}
                  </p>
                  <p className="font-mono text-xs text-slate-500">
                    Date: {receiptModalFee.date}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs mb-6">
                <div>
                  <span className="text-slate-500 block">Received From</span>
                  <span className="font-semibold text-sm">{student.name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Roll No &amp; Class</span>
                  <span className="font-mono">
                    {student.roll} · {student.className} ({student.section})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Billing Month</span>
                  <span className="font-mono font-semibold">{receiptModalFee.month}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Payment Status</span>
                  <span className="font-semibold">{receiptModalFee.status}</span>
                </div>
              </div>

              <div className="border-t border-b border-slate-300 py-4 flex items-center justify-between">
                <span className="text-sm font-medium">Tuition Fee Amount Paid</span>
                <span className="font-mono text-xl font-bold tabular-nums">
                  {formatMoney(receiptModalFee.amount, school.currency)}
                </span>
              </div>

              {receiptModalFee.remarks && (
                <p className="mt-4 text-xs text-slate-600">
                  Remarks: {receiptModalFee.remarks}
                </p>
              )}

              <div className="mt-12 flex justify-between text-xs text-slate-600">
                <div>Accounts Officer: _____________________</div>
                <div>Authorized Stamp</div>
              </div>
            </div>
          </div>
        </PrintModal>
      )}

      {/* Printable Certificate */}
      {previewCert && (
        <PrintModal
          title={`${previewCert.type} — ${previewCert.certNo}`}
          onClose={() => setPreviewCert(null)}
        >
          <div className="report-card-print relative overflow-hidden border-4 border-double border-slate-900 rounded-lg p-10 bg-white text-slate-900">
            <SchoolWatermark logoDataUrl={school.profile.logoDataUrl} />
            <div className="relative z-10">
              <div className="text-center border-b border-slate-300 pb-6 mb-8">
                <SchoolLogo
                  logoDataUrl={school.profile.logoDataUrl}
                  schoolName={school.profile.name}
                  sizeClass="h-16 w-16"
                  className="mx-auto mb-3"
                />
                <h1 className="font-display text-2xl font-bold tracking-tight uppercase">
                  {school.profile.name}
                </h1>
                <p className="text-xs text-slate-600 mt-1">{school.profile.address}</p>
                <p className="mt-4 font-display text-lg font-bold tracking-wide uppercase text-slate-900">
                  {previewCert.type}
                </p>
              </div>

              <div className="flex items-center justify-between text-xs font-mono text-slate-600 mb-6">
                <span>Certificate No: {previewCert.certNo}</span>
                <span>Date of Issue: {previewCert.issueDate}</span>
              </div>

              <div className="space-y-4 text-sm leading-relaxed text-slate-800">
                <p>{previewCert.bodyText}</p>
                {previewCert.remarks && (
                  <p className="font-medium text-slate-900">
                    Special Citation: {previewCert.remarks}
                  </p>
                )}
              </div>

              <div className="mt-16 pt-6 flex items-end justify-between text-xs text-slate-600">
                <div>
                  <p className="font-mono">Roll No: {previewCert.roll}</p>
                  <p>Class: {previewCert.className}</p>
                </div>
                <div className="text-center">
                  <div className="w-48 border-b border-slate-900 mb-1" />
                  <p className="font-semibold text-slate-900">
                    {school.profile.principalName}
                  </p>
                  <p>Principal</p>
                </div>
              </div>
            </div>
          </div>
        </PrintModal>
      )}

      {/* Student B-Form Preview Modal */}
      {bFormModalOpen && safeBFormUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Student B-Form Viewer"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                B-Form Document — {student.name} (Roll {student.roll})
              </h2>
              <button
                type="button"
                onClick={() => setBFormModalOpen(false)}
                aria-label="Close B-Form preview"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6">
              {safeBFormUrl.startsWith('data:application/pdf') ? (
                <iframe
                  src={safeBFormUrl}
                  title="Student B-Form PDF"
                  className="w-full h-[500px] rounded-lg border border-slate-200"
                />
              ) : (
                <img
                  src={safeBFormUrl}
                  alt={`B-Form for ${student.name}`}
                  referrerPolicy="no-referrer"
                  className="max-h-[500px] mx-auto rounded-lg border border-slate-200 object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
