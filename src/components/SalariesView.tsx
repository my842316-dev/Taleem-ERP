import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Printer, Trash2, Wallet } from 'lucide-react';
import type { SalaryRecord, SchoolData } from '../types/erp';
import {
  calcTeacherSalary,
  formatMoney,
  generateNextSlipNo,
  getLatestMonthOrCurrent,
  getSchoolCurrency,
  hasDuplicateSalary,
} from '../utils/erpLogic';
import { PrintModal } from './PrintModal';
import { SchoolLogo, SchoolWatermark } from './SchoolLogo';

interface SalariesViewProps {
  school: SchoolData;
  onUpdateSchool: (updater: (prev: SchoolData) => SchoolData) => void;
}

export const SalariesView: React.FC<SalariesViewProps> = ({
  school,
  onUpdateSchool,
}) => {
  const [teacherId, setTeacherId] = useState(school.teachers[0]?.id || '');
  const [month, setMonth] = useState(() =>
    getLatestMonthOrCurrent(school.salaries.map((s) => s.month))
  );
  const [amount, setAmount] = useState('');
  const [bonus, setBonus] = useState('0');
  const [remarks, setRemarks] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [slipModalRecord, setSlipModalRecord] = useState<SalaryRecord | null>(null);

  useEffect(() => {
    if (school.teachers.length === 0) {
      if (teacherId !== '') setTeacherId('');
      return;
    }
    if (!school.teachers.some((t) => t.id === teacherId)) {
      setTeacherId(school.teachers[0].id);
    }
  }, [school.teachers, teacherId]);

  const selectedTeacher = useMemo(
    () => school.teachers.find((t) => t.id === teacherId),
    [school.teachers, teacherId]
  );

  const salaryBreakdown = useMemo(
    () => calcTeacherSalary(selectedTeacher, school.teacherAttendance, month),
    [selectedTeacher, school.teacherAttendance, month]
  );

  // ALWAYS recalculate and update amount whenever teacher or month changes
  useEffect(() => {
    setConfirmDuplicate(false);
    setErrorMsg('');
    if (selectedTeacher) {
      setAmount(String(salaryBreakdown.suggestedNet));
    } else {
      setAmount('');
    }
  }, [teacherId, month, selectedTeacher, salaryBreakdown.suggestedNet]);

  const duplicateExists = useMemo(
    () => (teacherId ? hasDuplicateSalary(school.salaries, teacherId, month) : false),
    [school.salaries, teacherId, month]
  );

  const commitSalaryPayment = () => {
    if (!selectedTeacher) return;
    const netBase = Number(amount);
    const bonusNum = Math.max(0, Number(bonus) || 0);
    const netPaid = Math.max(0, netBase + bonusNum);

    const record: SalaryRecord = {
      id: `sal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slipNo: generateNextSlipNo(school.salaries),
      teacherId: selectedTeacher.id,
      teacherName: selectedTeacher.name,
      month,
      baseSalary: salaryBreakdown.baseSalary,
      deductions: Math.max(0, salaryBreakdown.baseSalary - netBase),
      bonus: bonusNum,
      netPaid,
      date: new Date().toISOString().slice(0, 10),
      remarks: remarks.trim(),
    };

    onUpdateSchool((prev) => ({
      ...prev,
      salaries: [...prev.salaries, record],
    }));

    // Clear form fields cleanly after payout
    setAmount('');
    setBonus('0');
    setRemarks('');
    setConfirmDuplicate(false);
    setSuccessMsg(
      `Paid ${formatMoney(netPaid, school.currency)} to ${selectedTeacher.name} for ${month}.`
    );
    setSlipModalRecord(record);
  };

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!selectedTeacher) {
      setErrorMsg('Please select a faculty member.');
      return;
    }
    const amtNum = Number(amount);
    const bonusNum = Math.max(0, Number(bonus) || 0);
    if (!Number.isFinite(amtNum) || amtNum <= 0 || amtNum + bonusNum > 50000000) {
      setErrorMsg('Total salary disbursement must be between 1 and 50,000,000.');
      return;
    }

    if (duplicateExists && !confirmDuplicate) {
      setConfirmDuplicate(true);
      return;
    }

    commitSalaryPayment();
  };

  const handleDeleteSalary = (id: string) => {
    onUpdateSchool((prev) => ({
      ...prev,
      salaries: prev.salaries.filter((s) => s.id !== id),
    }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Faculty Payroll &amp; Salary Slips
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Automatically calculates base pay and attendance deductions when switching faculty or month.
        </p>
      </div>

      <form
        onSubmit={handlePaySubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Process Monthly Salary</h2>
          {selectedTeacher && (
            <span className="font-mono text-xs text-slate-600 tabular-nums">
              Base: {formatMoney(salaryBreakdown.baseSalary, school.currency)} · Absences ({month}):{' '}
              {salaryBreakdown.absentDays} · Suggested Deduction:{' '}
              {formatMoney(salaryBreakdown.suggestedDeduction, school.currency)}
            </span>
          )}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
          >
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            {successMsg}
          </div>
        )}

        {confirmDuplicate && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                A salary payment for <strong>{selectedTeacher?.name}</strong> in{' '}
                <strong className="font-mono">{month}</strong> already exists. Confirm duplicate payout?
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDuplicate(false)}
                className="rounded-md border border-amber-300 bg-white px-3 py-1.5 font-medium text-amber-900 hover:bg-amber-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={commitSalaryPayment}
                className="rounded-md bg-amber-700 px-3 py-1.5 font-medium text-white hover:bg-amber-800"
              >
                Confirm Duplicate Pay
              </button>
            </div>
          </div>
        )}

        {school.teachers.length === 0 ? (
          <p className="text-xs text-slate-500">
            Add faculty members first to process payroll.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="lg:col-span-2">
              <label htmlFor="salTeacher" className="block text-xs font-medium text-slate-700 mb-1">
                Faculty Member
              </label>
              <select
                id="salTeacher"
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                {school.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.subject})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="salMonth" className="block text-xs font-medium text-slate-700 mb-1">
                Payroll Month
              </label>
              <input
                id="salMonth"
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="salAmount" className="block text-xs font-medium text-slate-700 mb-1">
                Payable Amount ({getSchoolCurrency(school.currency)})
              </label>
              <input
                id="salAmount"
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="salBonus" className="block text-xs font-medium text-slate-700 mb-1">
                Bonus / Allowance
              </label>
              <input
                id="salBonus"
                type="number"
                min={0}
                value={bonus}
                onChange={(e) => setBonus(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Wallet className="h-3.5 w-3.5" />
                Pay Salary
              </button>
            </div>
            <div className="lg:col-span-6">
              <label htmlFor="salRemarks" className="block text-xs font-medium text-slate-700 mb-1">
                Payroll Notes (Optional)
              </label>
              <input
                id="salRemarks"
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Direct bank transfer"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>
        )}
      </form>

      {/* Payroll Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {school.salaries.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500">
            No salary disbursements recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600">
                  <th className="px-4 py-3 font-medium">Slip No</th>
                  <th className="px-4 py-3 font-medium">Faculty Member</th>
                  <th className="px-4 py-3 font-medium">Month</th>
                  <th className="px-4 py-3 font-medium text-right">Base</th>
                  <th className="px-4 py-3 font-medium text-right">Deductions</th>
                  <th className="px-4 py-3 font-medium text-right">Bonus</th>
                  <th className="px-4 py-3 font-medium text-right">Net Paid</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...school.salaries].reverse().map((sal) => (
                  <tr key={sal.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {sal.slipNo}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {sal.teacherName}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">{sal.month}</td>
                    <td className="px-4 py-3 font-mono text-right text-slate-600 tabular-nums">
                      {sal.baseSalary.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-mono text-right text-red-700 tabular-nums">
                      {sal.deductions > 0 ? `-${sal.deductions.toLocaleString()}` : '0'}
                    </td>
                    <td className="px-4 py-3 font-mono text-right text-emerald-700 tabular-nums">
                      {sal.bonus > 0 ? `+${sal.bonus.toLocaleString()}` : '0'}
                    </td>
                    <td className="px-4 py-3 font-mono text-right font-semibold text-slate-900 tabular-nums">
                      {formatMoney(sal.netPaid, school.currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setSlipModalRecord(sal)}
                          aria-label={`Print salary slip ${sal.slipNo}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                        >
                          <Printer className="h-3 w-3" />
                          Slip
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSalary(sal.id)}
                          aria-label={`Delete salary record ${sal.slipNo}`}
                          className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Printable Salary Slip */}
      {slipModalRecord && (
        <PrintModal
          title={`Salary Slip — ${slipModalRecord.slipNo}`}
          onClose={() => setSlipModalRecord(null)}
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
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold uppercase tracking-wider">Salary Slip</p>
                  <p className="font-mono text-xs font-semibold">
                    {slipModalRecord.slipNo}
                  </p>
                  <p className="font-mono text-xs text-slate-500">
                    Paid: {slipModalRecord.date}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs mb-6">
                <div>
                  <span className="text-slate-500 block">Employee Name</span>
                  <span className="font-semibold text-sm">{slipModalRecord.teacherName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Payroll Month</span>
                  <span className="font-mono font-semibold">{slipModalRecord.month}</span>
                </div>
              </div>

              <table className="w-full text-xs border border-slate-300 mb-6">
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="px-4 py-2.5">Base Monthly Salary</td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                      {formatMoney(slipModalRecord.baseSalary, school.currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Attendance / Other Deductions</td>
                    <td className="px-4 py-2.5 font-mono text-right text-red-700 tabular-nums">
                      -{formatMoney(slipModalRecord.deductions, school.currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">Allowances / Bonus</td>
                    <td className="px-4 py-2.5 font-mono text-right text-emerald-700 tabular-nums">
                      +{formatMoney(slipModalRecord.bonus, school.currency)}
                    </td>
                  </tr>
                  <tr className="bg-slate-50/75 font-bold">
                    <td className="px-4 py-3">Net Salary Disbursed</td>
                    <td className="px-4 py-3 font-mono text-right text-base tabular-nums">
                      {formatMoney(slipModalRecord.netPaid, school.currency)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {slipModalRecord.remarks && (
                <p className="text-xs text-slate-600 mb-8">
                  Notes: {slipModalRecord.remarks}
                </p>
              )}

              <div className="mt-10 flex justify-between text-xs text-slate-600">
                <div>Employee Signature: ___________________</div>
                <div>Principal ({school.profile.principalName}): ___________________</div>
              </div>
            </div>
          </div>
        </PrintModal>
      )}
    </div>
  );
};
