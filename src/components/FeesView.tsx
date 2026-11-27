import React, { useEffect, useMemo, useState } from 'react';
import { Mail, Plus, Printer, Trash2 } from 'lucide-react';
import type { FeeRecord, SchoolData } from '../types/erp';
import {
  formatMoney,
  generateNextReceiptNo,
  getLatestMonthOrCurrent,
  getSchoolCurrency,
  normRoll,
} from '../utils/erpLogic';
import {
  buildFeeReceiptConfirmationDraft,
  type GmailDraft,
} from '../utils/gmailMime';
import { PrintModal } from './PrintModal';
import { SchoolLogo, SchoolWatermark } from './SchoolLogo';

interface FeesViewProps {
  school: SchoolData;
  onUpdateSchool: (updater: (prev: SchoolData) => SchoolData) => void;
  onRequestGmailConfirm?: (draft: GmailDraft) => void;
}

export const FeesView: React.FC<FeesViewProps> = ({
  school,
  onUpdateSchool,
  onRequestGmailConfirm,
}) => {
  const activeStudents = useMemo(
    () => school.students.filter((s) => s.status !== 'Graduated'),
    [school.students]
  );
  const [selectedRoll, setSelectedRoll] = useState(activeStudents[0]?.roll || '');
  const [month, setMonth] = useState(() =>
    getLatestMonthOrCurrent(school.fees.map((f) => f.month))
  );
  const [amount, setAmount] = useState(
    activeStudents[0] ? String(activeStudents[0].monthlyFee) : ''
  );
  const [status, setStatus] = useState<'Paid' | 'Partial'>('Paid');
  const [remarks, setRemarks] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [receiptModalFee, setReceiptModalFee] = useState<FeeRecord | null>(null);

  // Keep selectedRoll valid if activeStudents changes
  useEffect(() => {
    if (activeStudents.length === 0) {
      if (selectedRoll !== '') setSelectedRoll('');
      return;
    }
    const stillExists = activeStudents.some(
      (s) => normRoll(s.roll) === normRoll(selectedRoll)
    );
    if (!stillExists) {
      setSelectedRoll(activeStudents[0].roll);
    }
  }, [activeStudents, selectedRoll]);

  // Sync monthly fee whenever selected student changes
  useEffect(() => {
    const st = activeStudents.find((s) => normRoll(s.roll) === normRoll(selectedRoll));
    if (st) {
      setAmount(String(st.monthlyFee));
    } else {
      setAmount('');
    }
  }, [selectedRoll, activeStudents]);

  const handleCollectFee = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!selectedRoll) {
      setErrorMsg('Please select a student.');
      return;
    }
    const amtNum = Number(amount);
    if (!Number.isFinite(amtNum) || amtNum <= 0 || amtNum > 10000000) {
      setErrorMsg('Fee amount must be between 1 and 10,000,000.');
      return;
    }

    const record: FeeRecord = {
      id: `fee-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      receiptNo: generateNextReceiptNo(school.fees),
      roll: selectedRoll,
      month,
      amount: amtNum,
      status,
      date: new Date().toISOString().slice(0, 10),
      remarks: remarks.trim(),
    };

    onUpdateSchool((prev) => ({
      ...prev,
      fees: [...prev.fees, record],
    }));

    setRemarks('');
    setReceiptModalFee(record);
  };

  const handleDeleteFee = (feeId: string) => {
    onUpdateSchool((prev) => ({
      ...prev,
      fees: prev.fees.filter((f) => f.id !== feeId),
    }));
  };

  const studentByRoll = new Map(
    school.students.map((s) => [normRoll(s.roll), s])
  );

  const totalCollected = school.fees.reduce((sum, f) => sum + f.amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Fee Collection &amp; Receipts
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Total recorded collections: <span className="font-mono font-semibold text-slate-800">{formatMoney(totalCollected, school.currency)}</span>
          </p>
        </div>
      </div>

      {/* Collect Fee Form */}
      <form
        onSubmit={handleCollectFee}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900">Record Fee Payment</h2>
        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
          >
            {errorMsg}
          </div>
        )}
        {activeStudents.length === 0 ? (
          <p className="text-xs text-slate-500">
            Add at least one active student in the Student Directory before collecting tuition fees.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="lg:col-span-2">
              <label htmlFor="feeStudent" className="block text-xs font-medium text-slate-700 mb-1">
                Student
              </label>
              <select
                id="feeStudent"
                value={selectedRoll}
                onChange={(e) => setSelectedRoll(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                {activeStudents.map((s) => (
                  <option key={s.roll} value={s.roll}>
                    {s.roll} — {s.name} ({s.className})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="feeMonth" className="block text-xs font-medium text-slate-700 mb-1">
                Billing Month
              </label>
              <input
                id="feeMonth"
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="feeAmount" className="block text-xs font-medium text-slate-700 mb-1">
                Amount ({getSchoolCurrency(school.currency)})
              </label>
              <input
                id="feeAmount"
                type="number"
                min={1}
                max={10000000}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="feeStatus" className="block text-xs font-medium text-slate-700 mb-1">
                Status
              </label>
              <select
                id="feeStatus"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Paid' | 'Partial')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
              </select>
            </div>
            <div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Collect Fee
              </button>
            </div>
            <div className="lg:col-span-6">
              <label htmlFor="feeRemarks" className="block text-xs font-medium text-slate-700 mb-1">
                Remarks / Challan Reference (Optional)
              </label>
              <input
                id="feeRemarks"
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Cash paid at accounts desk"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>
        )}
      </form>

      {/* Fee Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {school.fees.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500">
            No fee receipts recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600">
                  <th className="px-4 py-3 font-medium">Receipt No</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Month</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...school.fees].reverse().map((f) => {
                  const st = studentByRoll.get(normRoll(f.roll));
                  return (
                    <tr key={f.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        {f.receiptNo}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-500">{f.date}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {st ? st.name : `Roll ${f.roll}`}
                        </p>
                        <p className="font-mono text-slate-500">
                          Roll {f.roll} {st ? `· ${st.className}` : ''}
                        </p>
                      </td>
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
                      <td className="px-4 py-3 font-mono text-right font-semibold text-slate-900 tabular-nums">
                        {formatMoney(f.amount, school.currency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {onRequestGmailConfirm && (
                            <button
                              type="button"
                              onClick={() =>
                                onRequestGmailConfirm(
                                  buildFeeReceiptConfirmationDraft(school, f, st)
                                )
                              }
                              aria-label={`Send Gmail confirmation for receipt ${f.receiptNo}`}
                              title="Send Gmail Fee Confirmation"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                            >
                              <Mail className="h-3 w-3" />
                              Gmail
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReceiptModalFee(f)}
                            aria-label={`Print receipt ${f.receiptNo}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                          >
                            <Printer className="h-3 w-3" />
                            Receipt
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFee(f.id)}
                            aria-label={`Delete fee receipt ${f.receiptNo}`}
                            className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Printable Fee Receipt */}
      {receiptModalFee && (
        <PrintModal
          title={`Fee Receipt — ${receiptModalFee.receiptNo}`}
          onClose={() => setReceiptModalFee(null)}
        >
          {(() => {
            const st = studentByRoll.get(normRoll(receiptModalFee.roll));
            return (
              <div className="space-y-4 max-w-2xl mx-auto">
                {onRequestGmailConfirm && (
                  <div className="no-print flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5">
                    <span className="text-xs text-slate-600">
                      Need to confirm this payment via email?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const draft = buildFeeReceiptConfirmationDraft(
                          school,
                          receiptModalFee,
                          st
                        );
                        setReceiptModalFee(null);
                        onRequestGmailConfirm(draft);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 shrink-0"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Send Confirmation via Gmail
                    </button>
                  </div>
                )}
                <div className="report-card-print relative overflow-hidden border-2 border-slate-900 rounded-lg p-8 bg-white text-slate-900">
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
                      <span className="font-semibold text-sm">
                        {st ? st.name : `Roll ${receiptModalFee.roll}`}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Roll No &amp; Class</span>
                      <span className="font-mono">
                        {receiptModalFee.roll} {st ? `· ${st.className} (${st.section})` : ''}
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
              </div>
            );
          })()}
        </PrintModal>
      )}
    </div>
  );
};
