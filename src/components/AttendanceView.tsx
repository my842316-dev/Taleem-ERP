import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import type { AttendanceStatus, AuthSession, SchoolData } from '../types/erp';
import { getLatestDateOrToday, normRoll } from '../utils/erpLogic';

interface AttendanceViewProps {
  school: SchoolData;
  auth: AuthSession;
  onUpdateSchool: (updater: (prev: SchoolData) => SchoolData) => void;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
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

  const [activeTab, setActiveTab] = useState<'students' | 'teachers'>('students');
  const [selectedDate, setSelectedDate] = useState(() =>
    getLatestDateOrToday(school.studentAttendance.map((a) => a.date))
  );
  const [selectedClass, setSelectedClass] = useState(
    allowedClasses.includes('Class 9') ? 'Class 9' : allowedClasses[0] || 'Class 1'
  );
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    if (allowedClasses.length > 0 && !allowedClasses.includes(selectedClass)) {
      setSelectedClass(
        allowedClasses.includes('Class 9') ? 'Class 9' : allowedClasses[0]
      );
    }
  }, [allowedClasses, selectedClass]);

  // Draft attendance states for live summary updates before clicking Save
  const classStudents = useMemo(
    () =>
      school.students.filter(
        (s) => s.status !== 'Graduated' && s.className === selectedClass
      ),
    [school.students, selectedClass]
  );

  const [studentDraft, setStudentDraft] = useState<Record<string, AttendanceStatus>>({});
  const [teacherDraft, setTeacherDraft] = useState<Record<string, AttendanceStatus>>({});

  // Sync student draft when date, class, or saved attendance changes
  useEffect(() => {
    const next: Record<string, AttendanceStatus> = {};
    for (const s of classStudents) {
      const existing = school.studentAttendance.find(
        (a) => a.date === selectedDate && normRoll(a.roll) === normRoll(s.roll)
      );
      next[normRoll(s.roll)] = existing ? existing.status : 'Present';
    }
    setStudentDraft(next);
  }, [classStudents, school.studentAttendance, selectedDate]);

  // Sync teacher draft when date or saved teacher attendance changes
  useEffect(() => {
    const next: Record<string, AttendanceStatus> = {};
    for (const t of school.teachers) {
      const existing = school.teacherAttendance.find(
        (a) => a.date === selectedDate && a.teacherId === t.id
      );
      next[t.id] = existing ? existing.status : 'Present';
    }
    setTeacherDraft(next);
  }, [school.teachers, school.teacherAttendance, selectedDate]);

  const studentSummary = useMemo(() => {
    const values = Object.values(studentDraft);
    return {
      total: classStudents.length,
      present: values.filter((v) => v === 'Present').length,
      absent: values.filter((v) => v === 'Absent').length,
      leave: values.filter((v) => v === 'Leave').length,
    };
  }, [studentDraft, classStudents.length]);

  const teacherSummary = useMemo(() => {
    const values = Object.values(teacherDraft);
    return {
      total: school.teachers.length,
      present: values.filter((v) => v === 'Present').length,
      absent: values.filter((v) => v === 'Absent').length,
      leave: values.filter((v) => v === 'Leave').length,
    };
  }, [teacherDraft, school.teachers.length]);

  const handleSaveStudentAttendance = () => {
    onUpdateSchool((prev) => {
      const rollSet = new Set(classStudents.map((s) => normRoll(s.roll)));
      const retained = prev.studentAttendance.filter(
        (a) => !(a.date === selectedDate && rollSet.has(normRoll(a.roll)))
      );
      const added = classStudents.map((s) => ({
        id: `sa-${selectedDate}-${s.roll}`,
        date: selectedDate,
        className: s.className,
        roll: s.roll,
        status: studentDraft[normRoll(s.roll)] || 'Present',
      }));
      return {
        ...prev,
        studentAttendance: [...retained, ...added],
      };
    });
    setSavedNotice(`Student attendance saved for ${selectedClass} (${selectedDate}).`);
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const handleSaveTeacherAttendance = () => {
    onUpdateSchool((prev) => {
      const retained = prev.teacherAttendance.filter(
        (a) => a.date !== selectedDate
      );
      const added = prev.teachers.map((t) => ({
        id: `ta-${selectedDate}-${t.id}`,
        date: selectedDate,
        teacherId: t.id,
        status: teacherDraft[t.id] || 'Present',
      }));
      return {
        ...prev,
        teacherAttendance: [...retained, ...added],
      };
    });
    setSavedNotice(`Faculty attendance saved for ${selectedDate}.`);
    setTimeout(() => setSavedNotice(''), 3000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Daily Attendance
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live counters update immediately as statuses change; click Save to commit.
          </p>
        </div>

        {auth.role === 'principal' && (
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setActiveTab('students')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activeTab === 'students'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Student Attendance
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('teachers')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activeTab === 'teachers'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Faculty Attendance
            </button>
          </div>
        )}
      </div>

      {savedNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          {savedNotice}
        </div>
      )}

      {activeTab === 'students' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <label htmlFor="attDate" className="block text-xs font-medium text-slate-700 mb-1">
                  Date
                </label>
                <input
                  id="attDate"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="attClass" className="block text-xs font-medium text-slate-700 mb-1">
                  Class
                </label>
                <select
                  id="attClass"
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
                >
                  {allowedClasses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div
                id="attSummary"
                data-testid="student-att-summary"
                className="text-xs font-mono text-slate-700 tabular-nums"
              >
                <span className="text-emerald-700 font-semibold">
                  Present: {studentSummary.present}
                </span>{' '}
                ·{' '}
                <span className="text-red-700 font-semibold">
                  Absent: {studentSummary.absent}
                </span>{' '}
                ·{' '}
                <span className="text-amber-700 font-semibold">
                  Leave: {studentSummary.leave}
                </span>{' '}
                · <span>Total: {studentSummary.total}</span>
              </div>
              <button
                type="button"
                onClick={handleSaveStudentAttendance}
                disabled={classStudents.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Save className="h-3.5 w-3.5" />
                Save Attendance
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {classStudents.length === 0 ? (
              <div className="py-12 px-6 text-center text-sm text-slate-500">
                No active students enrolled in {selectedClass}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600">
                      <th className="px-4 py-3 font-medium">Roll No</th>
                      <th className="px-4 py-3 font-medium">Student Name</th>
                      <th className="px-4 py-3 font-medium">Father Name</th>
                      <th className="px-4 py-3 font-medium text-right">Attendance Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classStudents.map((s) => {
                      const key = normRoll(s.roll);
                      const status = studentDraft[key] || 'Present';
                      return (
                        <tr key={s.roll} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900 tabular-nums">
                          {s.roll}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                        <td className="px-4 py-3 text-slate-500">{s.fatherName}</td>
                        <td className="px-4 py-3 text-right">
                          <select
                            aria-label={`Attendance status for ${s.name}`}
                            className="att-status rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                            value={status}
                            onChange={(e) =>
                              setStudentDraft((prev) => ({
                                ...prev,
                                [key]: e.target.value as AttendanceStatus,
                              }))
                            }
                          >
                            <option value="Present">Present</option>
                            <option value="Absent">Absent</option>
                            <option value="Leave">Leave</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
            <div>
              <label htmlFor="tAttDate" className="block text-xs font-medium text-slate-700 mb-1">
                Date
              </label>
              <input
                id="tAttDate"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div
                id="teacherAttSummary"
                data-testid="teacher-att-summary"
                className="text-xs font-mono text-slate-700 tabular-nums"
              >
                <span className="text-emerald-700 font-semibold">
                  Present: {teacherSummary.present}
                </span>{' '}
                ·{' '}
                <span className="text-red-700 font-semibold">
                  Absent: {teacherSummary.absent}
                </span>{' '}
                ·{' '}
                <span className="text-amber-700 font-semibold">
                  Leave: {teacherSummary.leave}
                </span>{' '}
                · <span>Total: {teacherSummary.total}</span>
              </div>
              <button
                type="button"
                onClick={handleSaveTeacherAttendance}
                disabled={school.teachers.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Save className="h-3.5 w-3.5" />
                Save Faculty Attendance
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {school.teachers.length === 0 ? (
              <div className="py-12 px-6 text-center text-sm text-slate-500">
                No faculty members registered yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600">
                      <th className="px-4 py-3 font-medium">Faculty Member</th>
                      <th className="px-4 py-3 font-medium">Subject</th>
                      <th className="px-4 py-3 font-medium text-right">Attendance Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {school.teachers.map((t) => {
                      const status = teacherDraft[t.id] || 'Present';
                      return (
                        <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 font-medium text-slate-900">{t.name}</td>
                        <td className="px-4 py-3 text-slate-600">{t.subject}</td>
                        <td className="px-4 py-3 text-right">
                          <select
                            aria-label={`Attendance status for ${t.name}`}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                            value={status}
                            onChange={(e) =>
                              setTeacherDraft((prev) => ({
                                ...prev,
                                [t.id]: e.target.value as AttendanceStatus,
                              }))
                            }
                          >
                            <option value="Present">Present</option>
                            <option value="Absent">Absent</option>
                            <option value="Leave">Leave</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
