import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Plus, Printer, Trash2 } from 'lucide-react';
import type { AuthSession, ResultRecord, SchoolData } from '../types/erp';
import {
  computeReportCardSummary,
  DEFAULT_SUBJECTS,
  DEFAULT_TERMS,
  gradeFromPercent,
  normRoll,
} from '../utils/erpLogic';
import { PrintModal } from './PrintModal';
import { SchoolLogo, SchoolWatermark } from './SchoolLogo';

interface ResultsViewProps {
  school: SchoolData;
  auth: AuthSession;
  onUpdateSchool: (updater: (prev: SchoolData) => SchoolData) => void;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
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

  const selectableStudents = useMemo(
    () =>
      school.students.filter(
        (s) =>
          s.status !== 'Graduated' &&
          (auth.role === 'principal' || allowedClasses.includes(s.className))
      ),
    [school.students, auth.role, allowedClasses]
  );

  const [selectedRoll, setSelectedRoll] = useState(
    selectableStudents[0]?.roll || ''
  );
  const [term, setTerm] = useState('Mid Term 2026');
  const [subject, setSubject] = useState('');
  const [obtained, setObtained] = useState('');
  const [total, setTotal] = useState('100');
  const [formError, setFormError] = useState('');

  // Filters & Printable Views
  const [filterTerm, setFilterTerm] = useState('Mid Term 2026');
  const [classReportClass, setClassReportClass] = useState(
    allowedClasses.includes('Class 9') ? 'Class 9' : allowedClasses[0] || 'Class 1'
  );
  const [reportCardStudentRoll, setReportCardStudentRoll] = useState<string | null>(null);
  const [classReportOpen, setClassReportOpen] = useState(false);

  useEffect(() => {
    if (selectableStudents.length === 0) {
      if (selectedRoll !== '') setSelectedRoll('');
    } else if (!selectableStudents.some((s) => normRoll(s.roll) === normRoll(selectedRoll))) {
      setSelectedRoll(selectableStudents[0].roll);
    }
  }, [selectableStudents, selectedRoll]);

  useEffect(() => {
    if (allowedClasses.length > 0 && !allowedClasses.includes(classReportClass)) {
      setClassReportClass(allowedClasses[0]);
    }
  }, [allowedClasses, classReportClass]);

  const studentByRoll = useMemo(
    () => new Map(school.students.map((s) => [normRoll(s.roll), s])),
    [school.students]
  );

  const configuredTerms =
    school.terms && school.terms.length > 0 ? school.terms : DEFAULT_TERMS;
  const configuredSubjects =
    school.subjects && school.subjects.length > 0 ? school.subjects : DEFAULT_SUBJECTS;

  const availableTerms = useMemo(() => {
    const set = new Set<string>(configuredTerms);
    for (const r of school.results) {
      if (r.term) set.add(r.term);
    }
    return Array.from(set);
  }, [configuredTerms, school.results]);

  const handleAddResult = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!selectedRoll) {
      setFormError('Select a student first.');
      return;
    }
    const subj = subject.trim();
    const tName = term.trim();
    const obtNum = Number(obtained);
    const totNum = Number(total);

    if (!subj || !tName) {
      setFormError('Term and Subject are required.');
      return;
    }
    if (!Number.isFinite(totNum) || totNum <= 0) {
      setFormError('Total marks must be greater than zero.');
      return;
    }
    if (!Number.isFinite(obtNum) || obtNum < 0 || obtNum > totNum) {
      setFormError(`Obtained marks must be between 0 and ${totNum}.`);
      return;
    }

    const record: ResultRecord = {
      id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      roll: selectedRoll,
      term: tName,
      subject: subj,
      obtained: obtNum,
      total: totNum,
      date: new Date().toISOString().slice(0, 10),
    };

    onUpdateSchool((prev) => ({
      ...prev,
      results: [...prev.results, record],
    }));
    setSubject('');
    setObtained('');
    setFilterTerm(tName);
  };

  const handleDeleteResult = (id: string) => {
    onUpdateSchool((prev) => ({
      ...prev,
      results: prev.results.filter((r) => r.id !== id),
    }));
  };

  const visibleResults = useMemo(() => {
    return school.results.filter((r) => {
      if (filterTerm && r.term !== filterTerm) return false;
      const st = studentByRoll.get(normRoll(r.roll));
      if (auth.role === 'teacher' && st && !allowedClasses.includes(st.className)) {
        return false;
      }
      return true;
    });
  }, [school.results, filterTerm, studentByRoll, auth.role, allowedClasses]);

  const reportCardStudent = reportCardStudentRoll
    ? studentByRoll.get(normRoll(reportCardStudentRoll))
    : undefined;

  const reportCardResults = useMemo(() => {
    if (!reportCardStudent) return [];
    return school.results.filter(
      (r) =>
        normRoll(r.roll) === normRoll(reportCardStudent.roll) &&
        (!filterTerm || r.term === filterTerm)
    );
  }, [school.results, reportCardStudent, filterTerm]);

  const reportCardSummary = computeReportCardSummary(reportCardResults);

  const classReportStudents = useMemo(() => {
    return school.students
      .filter((s) => s.status !== 'Graduated' && s.className === classReportClass)
      .map((s) => {
        const res = school.results.filter(
          (r) =>
            normRoll(r.roll) === normRoll(s.roll) &&
            (!filterTerm || r.term === filterTerm)
        );
        return {
          student: s,
          results: res,
          summary: computeReportCardSummary(res),
        };
      });
  }, [school.students, school.results, classReportClass, filterTerm]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Term Results &amp; Report Cards
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Record subject marks and generate individual or class-wide printable report cards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select class for class report"
            value={classReportClass}
            onChange={(e) => setClassReportClass(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
          >
            {allowedClasses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setClassReportOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Class Report Sheet
          </button>
        </div>
      </div>

      {/* Add Result Form */}
      <form
        onSubmit={handleAddResult}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900">Record Subject Marks</h2>
        {formError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
          >
            {formError}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div className="lg:col-span-2">
            <label htmlFor="resStudent" className="block text-xs font-medium text-slate-700 mb-1">
              Student
            </label>
            <select
              id="resStudent"
              value={selectedRoll}
              onChange={(e) => setSelectedRoll(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              {selectableStudents.length === 0 ? (
                <option value="">No students available</option>
              ) : (
                selectableStudents.map((s) => (
                  <option key={s.roll} value={s.roll}>
                    {s.roll} — {s.name} ({s.className})
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label htmlFor="resTerm" className="block text-xs font-medium text-slate-700 mb-1">
              Term
            </label>
            <input
              id="resTerm"
              type="text"
              list="result-term-options"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <datalist id="result-term-options">
              {availableTerms.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor="resSubj" className="block text-xs font-medium text-slate-700 mb-1">
              Subject
            </label>
            <input
              id="resSubj"
              type="text"
              list="result-subject-options"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Chemistry"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <datalist id="result-subject-options">
              {configuredSubjects.map((subj) => (
                <option key={subj} value={subj} />
              ))}
            </datalist>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="resObt" className="block text-xs font-medium text-slate-700 mb-1">
                Obtained
              </label>
              <input
                id="resObt"
                type="number"
                step="any"
                value={obtained}
                onChange={(e) => setObtained(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="resTot" className="block text-xs font-medium text-slate-700 mb-1">
                Total
              </label>
              <input
                id="resTot"
                type="number"
                value={total}
                onChange={(e) => setTotal(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-xs"
              />
            </div>
          </div>
          <div>
            <button
              type="submit"
              disabled={selectableStudents.length === 0}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Result
            </button>
          </div>
        </div>
      </form>

      {/* Filter & Results Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3 bg-slate-50">
          <div className="flex items-center gap-3">
            <label htmlFor="filterResTerm" className="text-xs font-medium text-slate-700">
              Filter Term:
            </label>
            <select
              id="filterResTerm"
              value={filterTerm}
              onChange={(e) => setFilterTerm(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              <option value="">All Terms</option>
              {availableTerms.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {visibleResults.length} records
          </span>
        </div>

        {visibleResults.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500">
            No exam results recorded for this term yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-3 font-medium">Roll No</th>
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Term</th>
                  <th className="px-4 py-3 font-medium">Subject</th>
                  <th className="px-4 py-3 font-medium text-right">Marks</th>
                  <th className="px-4 py-3 font-medium text-right">Grade</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleResults.map((r) => {
                  const st = studentByRoll.get(normRoll(r.roll));
                  const pct = r.total > 0 ? (r.obtained / r.total) * 100 : 0;
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        {r.roll}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {st ? st.name : `Roll ${r.roll}`}
                        </p>
                        {st && <p className="text-slate-500">{st.className}</p>}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{r.term}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{r.subject}</td>
                      <td className="px-4 py-3 font-mono text-right text-slate-900 tabular-nums">
                        {r.obtained} / {r.total}
                      </td>
                      <td className="px-4 py-3 font-mono text-right font-semibold text-slate-800">
                        {gradeFromPercent(pct)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {st && (
                            <button
                              type="button"
                              onClick={() => setReportCardStudentRoll(st.roll)}
                              aria-label={`Open report card for ${st.name}`}
                              title="Report Card"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                            >
                              <Printer className="h-3 w-3" />
                              Card
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteResult(r.id)}
                            aria-label={`Delete ${r.subject} result for Roll ${r.roll}`}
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

      {/* Individual Report Card Print Modal */}
      {reportCardStudent && (
        <PrintModal
          title={`Report Card — ${reportCardStudent.name}`}
          onClose={() => setReportCardStudentRoll(null)}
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
                  <p className="text-xs text-slate-600">{filterTerm || 'Cumulative'}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6 text-xs bg-slate-50/75 border border-slate-200 rounded-lg p-4">
                <div>
                  <span className="text-slate-500 block">Student Name</span>
                  <span className="font-semibold text-sm">{reportCardStudent.name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Father Name</span>
                  <span className="font-semibold">{reportCardStudent.fatherName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Roll Number</span>
                  <span className="font-mono font-semibold">{reportCardStudent.roll}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Class &amp; Section</span>
                  <span className="font-semibold">
                    {reportCardStudent.className} ({reportCardStudent.section})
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
                  {reportCardResults.map((r) => {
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
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50/75 border-t-2 border-slate-400 font-semibold">
                    <td className="px-4 py-2.5">Aggregate Total</td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                      {reportCardSummary.totalMax}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                      {reportCardSummary.totalObtained}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right tabular-nums">
                      {reportCardSummary.percentage}%
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right">
                      {reportCardResults.length > 0
                        ? `${reportCardSummary.grade} (${reportCardSummary.status})`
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

      {/* Class-Wide Printable Reports */}
      {classReportOpen && (
        <PrintModal
          title={`Class Result Sheet — ${classReportClass}`}
          onClose={() => setClassReportOpen(false)}
        >
          <div className="report-card-print relative overflow-hidden border border-slate-300 rounded-lg p-6 bg-white text-slate-900">
            <SchoolWatermark logoDataUrl={school.profile.logoDataUrl} />
            <div className="relative z-10">
              <div className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-3 mb-5">
                <div className="flex items-center gap-3.5">
                  <SchoolLogo
                    logoDataUrl={school.profile.logoDataUrl}
                    schoolName={school.profile.name}
                    sizeClass="h-12 w-12"
                  />
                  <div>
                    <h1 className="font-display text-xl font-bold">{school.profile.name}</h1>
                    <p className="text-xs text-slate-600">
                      Class Summary Sheet · {classReportClass} · {filterTerm || 'All Terms'}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs text-slate-600 shrink-0">
                  {classReportStudents.length} Students
                </span>
              </div>

              {classReportStudents.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No active students found in {classReportClass}.
                </p>
              ) : (
                <table className="w-full text-left text-xs border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100/80 border-b border-slate-300">
                      <th className="px-3 py-2 font-semibold">Roll No</th>
                      <th className="px-3 py-2 font-semibold">Student Name</th>
                      <th className="px-3 py-2 font-semibold text-right">Subjects</th>
                      <th className="px-3 py-2 font-semibold text-right">Obtained / Total</th>
                      <th className="px-3 py-2 font-semibold text-right">Percentage</th>
                      <th className="px-3 py-2 font-semibold text-right">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {classReportStudents.map(({ student, results, summary }) => (
                      <tr key={student.roll}>
                        <td className="px-3 py-2 font-mono">{student.roll}</td>
                        <td className="px-3 py-2 font-medium">{student.name}</td>
                        <td className="px-3 py-2 font-mono text-right tabular-nums">
                          {results.length}
                        </td>
                        <td className="px-3 py-2 font-mono text-right tabular-nums">
                          {summary.totalObtained} / {summary.totalMax}
                        </td>
                        <td className="px-3 py-2 font-mono text-right font-semibold tabular-nums">
                          {summary.percentage}%
                        </td>
                        <td className="px-3 py-2 font-mono text-right font-semibold">
                          {results.length > 0 ? summary.grade : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </PrintModal>
      )}
    </div>
  );
};
