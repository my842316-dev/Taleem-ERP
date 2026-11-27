import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Printer, Save, Upload } from 'lucide-react';
import type {
  AuthSession,
  PeriodicMarkEntry,
  PeriodicMarkRecord,
  PeriodicTestType,
  SchoolData,
} from '../types/erp';
import {
  DEFAULT_SUBJECTS,
  filterPeriodicReports,
  getLatestDateOrToday,
  normRoll,
  parseMarksCsv,
  validateMarkEntry,
} from '../utils/erpLogic';
import { PrintModal } from './PrintModal';
import { SchoolLogo, SchoolWatermark } from './SchoolLogo';

interface PeriodicMarksViewProps {
  school: SchoolData;
  auth: AuthSession;
  onUpdateSchool: (updater: (prev: SchoolData) => SchoolData) => void;
}

export const PeriodicMarksView: React.FC<PeriodicMarksViewProps> = ({
  school,
  auth,
  onUpdateSchool,
}) => {
  const currentTeacher =
    auth.role === 'teacher'
      ? school.teachers.find((t) => t.id === auth.teacherId)
      : undefined;

  const allowedClasses = useMemo(() => {
    if (auth.role === 'teacher' && currentTeacher && currentTeacher.classes.length > 0) {
      return currentTeacher.classes;
    }
    return school.classes;
  }, [auth.role, currentTeacher, school.classes]);

  const [tab, setTab] = useState<'entry' | 'reports'>('entry');

  // Entry state
  const [testDate, setTestDate] = useState(() =>
    getLatestDateOrToday(school.periodicMarks.map((p) => p.date))
  );
  const [testType, setTestType] = useState<PeriodicTestType>('Weekly');
  const [testClass, setTestClass] = useState(
    allowedClasses.includes('Class 9') ? 'Class 9' : allowedClasses[0] || 'Class 1'
  );
  const [subject, setSubject] = useState('Mathematics');
  const [totalMarks, setTotalMarks] = useState(50);
  const [marksDraft, setMarksDraft] = useState<Record<string, string>>({});
  const [csvText, setCsvText] = useState('');
  const [showCsvPaste, setShowCsvPaste] = useState(false);
  const [entryError, setEntryError] = useState('');
  const [entrySuccess, setEntrySuccess] = useState('');

  // Report state
  const [repPeriod, setRepPeriod] = useState<PeriodicTestType>('Weekly');
  const [repDate, setRepDate] = useState(() =>
    getLatestDateOrToday(school.periodicMarks.map((p) => p.date))
  );
  const [repClass, setRepClass] = useState(
    allowedClasses.includes('Class 9') ? 'Class 9' : allowedClasses[0] || 'Class 1'
  );
  const [repSubject, setRepSubject] = useState('');
  const [printReportOpen, setPrintReportOpen] = useState(false);

  const classStudents = useMemo(
    () =>
      school.students.filter(
        (s) => s.status !== 'Graduated' && s.className === testClass
      ),
    [school.students, testClass]
  );

  const skipNextPrefillRef = useRef(false);

  // Sync class selectors if allowedClasses changes
  useEffect(() => {
    if (allowedClasses.length > 0 && !allowedClasses.includes(testClass)) {
      setTestClass(allowedClasses[0]);
    }
    if (allowedClasses.length > 0 && !allowedClasses.includes(repClass)) {
      setRepClass(allowedClasses[0]);
    }
  }, [allowedClasses, testClass, repClass]);

  // Prefill existing marks if a matching periodic record exists
  useEffect(() => {
    if (skipNextPrefillRef.current) {
      skipNextPrefillRef.current = false;
      return;
    }
    const existing = school.periodicMarks.find(
      (pm) =>
        pm.date === testDate &&
        pm.type === testType &&
        pm.className === testClass &&
        pm.subject.toLowerCase() === subject.trim().toLowerCase()
    );
    const draft: Record<string, string> = {};
    if (existing) {
      setTotalMarks(existing.totalMarks);
      for (const e of existing.entries) {
        draft[normRoll(e.roll)] = String(e.marks);
      }
    }
    setMarksDraft(draft);
    setEntryError('');
  }, [testDate, testType, testClass, subject, school.periodicMarks]);

  const applyParsedCsv = (rawCsv: string) => {
    setEntryError('');
    setEntrySuccess('');
    const parsed = parseMarksCsv(rawCsv, totalMarks > 0 ? totalMarks : 100);
    const nextSubject = parsed.detectedSubject || subject;
    const subjectChanged =
      Boolean(parsed.detectedSubject) &&
      parsed.detectedSubject!.trim().toLowerCase() !== subject.trim().toLowerCase();

    if (parsed.detectedSubject) {
      skipNextPrefillRef.current = subjectChanged;
      setSubject(parsed.detectedSubject);
    }
    if (parsed.detectedTotal) {
      setTotalMarks(parsed.detectedTotal);
    }

    // Start from existing saved marks for the target subject if subject switched, otherwise merge into current draft
    let updatedDraft: Record<string, string> = { ...marksDraft };
    if (subjectChanged) {
      const existingForDetected = school.periodicMarks.find(
        (pm) =>
          pm.date === testDate &&
          pm.type === testType &&
          pm.className === testClass &&
          pm.subject.toLowerCase() === nextSubject.trim().toLowerCase()
      );
      updatedDraft = {};
      if (existingForDetected) {
        for (const e of existingForDetected.entries) {
          updatedDraft[normRoll(e.roll)] = String(e.marks);
        }
      }
    }

    let matchedCount = 0;
    const unmatchedRolls: string[] = [];

    for (const row of parsed.rows) {
      const targetStudent = classStudents.find(
        (s) => normRoll(s.roll) === normRoll(row.roll)
      );
      if (targetStudent) {
        updatedDraft[normRoll(targetStudent.roll)] = String(row.marks);
        matchedCount++;
      } else {
        unmatchedRolls.push(row.roll);
      }
    }

    setMarksDraft(updatedDraft);

    const warnings: string[] = [...parsed.errors];
    if (unmatchedRolls.length > 0) {
      warnings.push(
        `Rolls not found in ${testClass}: ${unmatchedRolls.join(', ')}`
      );
    }
    if (warnings.length > 0) {
      setEntryError(warnings.join(' | '));
    }
    if (matchedCount > 0) {
      setEntrySuccess(`Imported marks for ${matchedCount} student(s) from CSV.`);
      setShowCsvPaste(false);
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      applyParsedCsv(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveMarks = (e: React.FormEvent) => {
    e.preventDefault();
    setEntryError('');
    setEntrySuccess('');

    const trimmedSubj = subject.trim();
    if (!trimmedSubj) {
      setEntryError('Subject name is required.');
      return;
    }
    if (!Number.isFinite(totalMarks) || totalMarks <= 0 || totalMarks > 10000) {
      setEntryError('Total marks must be between 1 and 10,000.');
      return;
    }

    const entries: PeriodicMarkEntry[] = [];
    const errors: string[] = [];

    for (const s of classStudents) {
      const rawVal = marksDraft[normRoll(s.roll)] ?? '';
      if (rawVal.trim() === '') continue;
      const check = validateMarkEntry(rawVal, totalMarks);
      if (!check.valid || check.value === undefined) {
        errors.push(`Roll ${s.roll} (${s.name}): ${check.error}`);
      } else {
        entries.push({ roll: s.roll, marks: check.value });
      }
    }

    if (errors.length > 0) {
      setEntryError(errors.join(' | '));
      return;
    }
    if (entries.length === 0) {
      setEntryError('Enter marks for at least one student before saving.');
      return;
    }

    onUpdateSchool((prev) => {
      const matchIdx = prev.periodicMarks.findIndex(
        (pm) =>
          pm.date === testDate &&
          pm.type === testType &&
          pm.className === testClass &&
          pm.subject.toLowerCase() === trimmedSubj.toLowerCase()
      );
      const record: PeriodicMarkRecord = {
        id:
          matchIdx >= 0
            ? prev.periodicMarks[matchIdx].id
            : `pm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: testDate,
        type: testType,
        className: testClass,
        subject: trimmedSubj,
        totalMarks,
        entries,
      };
      const nextList = [...prev.periodicMarks];
      if (matchIdx >= 0) {
        nextList[matchIdx] = record;
      } else {
        nextList.push(record);
      }
      return { ...prev, periodicMarks: nextList };
    });

    setEntrySuccess(
      `Saved ${entries.length} mark entries for ${testClass} ${trimmedSubj} (${testType}, ${testDate}).`
    );
  };

  const reportRows = useMemo(
    () =>
      filterPeriodicReports(school.periodicMarks, school.students, {
        period: repPeriod,
        date: repDate,
        className: repClass,
        subject: repSubject.trim(),
      }),
    [school.periodicMarks, school.students, repPeriod, repDate, repClass, repSubject]
  );

  const reportContent = (
    <div className="report-card-print relative rounded-xl border border-slate-200 bg-white overflow-hidden">
      <SchoolWatermark logoDataUrl={school.profile.logoDataUrl} />
      <div className="relative z-10">
        <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <SchoolLogo
              logoDataUrl={school.profile.logoDataUrl}
              schoolName={school.profile.name}
              sizeClass="h-11 w-11"
            />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {school.profile.name} — {repPeriod} Assessment Report
              </h2>
              <p className="text-xs text-slate-500">
                {repClass} · Anchor Date {repDate}
                {repSubject.trim() ? ` · Subject: ${repSubject.trim()}` : ' · All Subjects'}
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-slate-600 tabular-nums shrink-0">
            {reportRows.length} entries
          </span>
        </div>

        {reportRows.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500">
            No periodic test marks match the selected period, date, and class.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/75 text-slate-600">
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Subject</th>
                  <th className="px-4 py-3 font-medium">Roll No</th>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium text-right">Marks</th>
                  <th className="px-4 py-3 font-medium text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportRows.map((row, idx) => (
                  <tr key={`${row.recordId}-${row.roll}-${idx}`}>
                    <td className="px-4 py-2.5 font-mono text-slate-600">{row.date}</td>
                    <td className="px-4 py-2.5 text-slate-700">{row.type}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{row.subject}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">{row.roll}</td>
                    <td className="px-4 py-2.5 text-slate-900">{row.studentName}</td>
                    <td className="px-4 py-2.5 font-mono text-right text-slate-900 tabular-nums">
                      {row.marks} / {row.totalMarks}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right font-semibold text-slate-900 tabular-nums">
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
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Periodic Assessments &amp; Reports
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Upload daily, weekly, or monthly test scores manually or via 2-column / 4-column CSV.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('entry')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'entry'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Marks Upload
          </button>
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'reports'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Periodic Reports
          </button>
        </div>
      </div>

      {tab === 'entry' ? (
        <form onSubmit={handleSaveMarks} className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label htmlFor="muDate" className="block text-xs font-medium text-slate-700 mb-1">
                  Test Date
                </label>
                <input
                  id="muDate"
                  type="date"
                  value={testDate}
                  onChange={(e) => setTestDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="muType" className="block text-xs font-medium text-slate-700 mb-1">
                  Test Frequency
                </label>
                <select
                  id="muType"
                  value={testType}
                  onChange={(e) => setTestType(e.target.value as PeriodicTestType)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
                >
                  <option value="Daily">Daily</option>
                  <option value="Weekly">Weekly</option>
                  <option value="Monthly">Monthly</option>
                </select>
              </div>
              <div>
                <label htmlFor="muClass" className="block text-xs font-medium text-slate-700 mb-1">
                  Class
                </label>
                <select
                  id="muClass"
                  value={testClass}
                  onChange={(e) => setTestClass(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
                >
                  {allowedClasses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="muSubject" className="block text-xs font-medium text-slate-700 mb-1">
                  Subject
                </label>
                <input
                  id="muSubject"
                  type="text"
                  list="periodic-subject-options"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Mathematics"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
                />
                <datalist id="periodic-subject-options">
                  {(school.subjects && school.subjects.length > 0
                    ? school.subjects
                    : DEFAULT_SUBJECTS
                  ).map((subj) => (
                    <option key={subj} value={subj} />
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor="muTotal" className="block text-xs font-medium text-slate-700 mb-1">
                  Total Marks
                </label>
                <input
                  id="muTotal"
                  type="number"
                  min={1}
                  max={10000}
                  value={totalMarks > 0 ? totalMarks : ''}
                  onChange={(e) =>
                    setTotalMarks(e.target.value === '' ? 0 : Number(e.target.value))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Import CSV File</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvFileUpload}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setShowCsvPaste((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Paste CSV Data
                </button>
              </div>

              <button
                type="submit"
                disabled={classStudents.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Save className="h-3.5 w-3.5" />
                Save Periodic Marks
              </button>
            </div>

            {showCsvPaste && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                <p className="text-xs text-slate-600">
                  Paste rows in <span className="font-mono">roll,marks</span> or{' '}
                  <span className="font-mono">roll,subject,marks,total</span> format (headers auto-detected).
                </p>
                <textarea
                  aria-label="Paste CSV marks"
                  rows={4}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={`roll,subject,marks,total\n1001,Mathematics,47,50\n1002,Mathematics,41,50`}
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs focus:border-slate-900 focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCsvPaste(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => applyParsedCsv(csvText)}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Apply CSV to Grid
                  </button>
                </div>
              </div>
            )}

            {entryError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
              >
                {entryError}
              </div>
            )}
            {entrySuccess && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                {entrySuccess}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {classStudents.length === 0 ? (
              <div className="py-12 px-6 text-center text-sm text-slate-500">
                No active students enrolled in {testClass}.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-3 font-medium">Roll No</th>
                    <th className="px-4 py-3 font-medium">Student Name</th>
                    <th className="px-4 py-3 font-medium">Father Name</th>
                    <th className="px-4 py-3 font-medium text-right">
                      Marks Obtained (out of {totalMarks})
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classStudents.map((s) => {
                    const key = normRoll(s.roll);
                    const val = marksDraft[key] ?? '';
                    return (
                      <tr key={s.roll} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                          {s.roll}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                        <td className="px-4 py-3 text-slate-500">{s.fatherName}</td>
                        <td className="px-4 py-3 text-right">
                          <input
                            type="number"
                            step="any"
                            aria-label={`Marks for ${s.name} (Roll ${s.roll})`}
                            value={val}
                            onChange={(e) =>
                              setMarksDraft((prev) => ({
                                ...prev,
                                [key]: e.target.value,
                              }))
                            }
                            placeholder="—"
                            className="w-28 rounded-lg border border-slate-300 px-3 py-1.5 text-right font-mono text-xs focus:border-slate-900 focus:outline-none"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 flex-1">
              <div>
                <label htmlFor="repPeriod" className="block text-xs font-medium text-slate-700 mb-1">
                  Report Period
                </label>
                <select
                  id="repPeriod"
                  value={repPeriod}
                  onChange={(e) => setRepPeriod(e.target.value as PeriodicTestType)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="Daily">Daily</option>
                  <option value="Weekly">Weekly (7-Day Window)</option>
                  <option value="Monthly">Monthly</option>
                </select>
              </div>
              <div>
                <label htmlFor="repDate" className="block text-xs font-medium text-slate-700 mb-1">
                  Anchor Date
                </label>
                <input
                  id="repDate"
                  type="date"
                  value={repDate}
                  onChange={(e) => setRepDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label htmlFor="repClass" className="block text-xs font-medium text-slate-700 mb-1">
                  Class
                </label>
                <select
                  id="repClass"
                  value={repClass}
                  onChange={(e) => setRepClass(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  {allowedClasses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="repSubject" className="block text-xs font-medium text-slate-700 mb-1">
                  Subject (Optional)
                </label>
                <input
                  id="repSubject"
                  type="text"
                  list="periodic-subject-options"
                  value={repSubject}
                  onChange={(e) => setRepSubject(e.target.value)}
                  placeholder="All subjects"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPrintReportOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Report
            </button>
          </div>

          {reportContent}

          {printReportOpen && (
            <PrintModal
              title={`${repPeriod} Periodic Report — ${repClass}`}
              onClose={() => setPrintReportOpen(false)}
            >
              {reportContent}
            </PrintModal>
          )}
        </div>
      )}
    </div>
  );
};
