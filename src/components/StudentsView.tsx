import React, { useMemo, useState } from 'react';
import { Eye, FileSpreadsheet, FileText, Mail, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import type { SchoolData, Student } from '../types/erp';
import {
  DEFAULT_MONTHLY_FEE,
  DEFAULT_SECTIONS,
  formatCnic,
  formatMoney,
  getSchoolCurrency,
  isRollUnique,
  migrateStudentRoll,
  normalizeEmail,
  normRoll,
  parseStudentsCsv,
  SAMPLE_STUDENTS_CSV,
  sanitizeMediaUrl,
  suggestNextRoll,
  validateCnic,
} from '../utils/erpLogic';
import {
  buildStudentPortalConfirmationDraft,
  type GmailDraft,
} from '../utils/gmailMime';
import { PrintModal } from './PrintModal';
import { SchoolLogo, SchoolWatermark } from './SchoolLogo';

interface StudentsViewProps {
  school: SchoolData;
  onUpdateSchool: (updater: (prev: SchoolData) => SchoolData) => void;
  onRequestGmailConfirm?: (draft: GmailDraft) => void;
}

const emptyStudentForm = (
  defaultClass: string,
  defaultSection: string,
  defaultFee: number,
  nextRoll: string
): Student => ({
  roll: nextRoll,
  name: '',
  fatherName: '',
  className: defaultClass,
  section: defaultSection,
  gender: 'Male',
  dob: '',
  phone: '',
  address: '',
  cnic: '',
  monthlyFee: defaultFee,
  admissionDate: new Date().toISOString().slice(0, 10),
  status: 'Active',
  portalPassword: '',
  portalEmail: '',
});

export const StudentsView: React.FC<StudentsViewProps> = ({
  school,
  onUpdateSchool,
  onRequestGmailConfirm,
}) => {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'Active' | 'Graduated' | 'All'>('Active');

  const configuredSections =
    school.sections && school.sections.length > 0 ? school.sections : DEFAULT_SECTIONS;
  const configuredFee = school.defaultMonthlyFee ?? DEFAULT_MONTHLY_FEE;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingOriginalRoll, setEditingOriginalRoll] = useState<string | null>(null);
  const [form, setForm] = useState<Student>(() =>
    emptyStudentForm(
      school.classes[0] || 'Class 1',
      configuredSections[0] || 'A',
      configuredFee,
      suggestNextRoll(school.students)
    )
  );
  const [formError, setFormError] = useState('');

  const [bFormPreviewStudent, setBFormPreviewStudent] = useState<Student | null>(null);
  const [printStudent, setPrintStudent] = useState<Student | null>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importNotice, setImportNotice] = useState('');

  const currencyCode = getSchoolCurrency(school.currency);

  const csvPreview = useMemo(() => {
    if (!csvText.trim()) return null;
    return parseStudentsCsv(csvText, {
      className: school.classes[0] || 'Class 1',
      section: configuredSections[0] || 'A',
      monthlyFee: configuredFee,
      existingStudents: school.students,
    });
  }, [csvText, school.classes, configuredSections, configuredFee, school.students]);

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCommitCsvImport = () => {
    if (!csvPreview || csvPreview.students.length === 0) return;
    const imported = csvPreview.students;
    onUpdateSchool((prev) => {
      const existingClassesLower = new Set(prev.classes.map((c) => c.trim().toLowerCase()));
      const extraClasses: string[] = [];
      for (const st of imported) {
        const cls = st.className.trim();
        if (cls && !existingClassesLower.has(cls.toLowerCase())) {
          existingClassesLower.add(cls.toLowerCase());
          extraClasses.push(cls);
        }
      }
      return {
        ...prev,
        classes: extraClasses.length > 0 ? [...prev.classes, ...extraClasses] : prev.classes,
        students: [...prev.students, ...imported],
      };
    });
    setCsvModalOpen(false);
    setCsvText('');
    setImportNotice(`Imported ${imported.length} student${imported.length === 1 ? '' : 's'} from CSV.`);
    setTimeout(() => setImportNotice(''), 4000);
  };

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return school.students.filter((s) => {
      if (statusFilter !== 'All' && s.status !== statusFilter) return false;
      if (classFilter !== 'All' && s.className !== classFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.roll.toLowerCase().includes(q) ||
        s.fatherName.toLowerCase().includes(q) ||
        s.cnic.toLowerCase().includes(q)
      );
    });
  }, [school.students, search, classFilter, statusFilter]);

  const openAddModal = () => {
    setEditingOriginalRoll(null);
    setForm(
      emptyStudentForm(
        school.classes[0] || 'Class 1',
        configuredSections[0] || 'A',
        configuredFee,
        suggestNextRoll(school.students)
      )
    );
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (student: Student) => {
    setEditingOriginalRoll(student.roll);
    setForm({ ...student });
    setFormError('');
    setModalOpen(true);
  };

  const handleBFormUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setFormError('B-Form attachment must be smaller than 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const safe = sanitizeMediaUrl(result);
      if (!safe) {
        setFormError('Unsupported file format. Upload a PNG, JPG, WebP, or PDF file.');
        return;
      }
      setForm((prev) => ({
        ...prev,
        bFormDataUrl: safe,
        bFormFileName: file.name,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveStudent = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedRoll = form.roll.trim();
    if (!trimmedRoll) {
      setFormError('Roll number is required.');
      return;
    }
    if (!form.name.trim()) {
      setFormError('Student full name is required.');
      return;
    }
    if (!isRollUnique(school.students, trimmedRoll, editingOriginalRoll)) {
      setFormError(`Roll number "${trimmedRoll}" is already assigned to another student.`);
      return;
    }
    if (form.cnic && !validateCnic(form.cnic)) {
      setFormError('CNIC / B-Form must be 13 digits (e.g. 35202-1234567-1).');
      return;
    }
    const cleanPortalEmail = normalizeEmail(form.portalEmail);
    if (cleanPortalEmail && !cleanPortalEmail.includes('@')) {
      setFormError('Enter a valid Google email address for student cloud sync.');
      return;
    }

    const cleanedStudent: Student = {
      ...form,
      roll: trimmedRoll,
      name: form.name.trim(),
      fatherName: form.fatherName.trim(),
      monthlyFee: Math.max(0, Number(form.monthlyFee) || 0),
      portalPassword: form.portalPassword || undefined,
      portalEmail: cleanPortalEmail || undefined,
    };

    onUpdateSchool((prev) => {
      let updated = prev;
      if (editingOriginalRoll) {
        if (normRoll(editingOriginalRoll) !== normRoll(trimmedRoll)) {
          updated = migrateStudentRoll(updated, editingOriginalRoll, trimmedRoll);
        }
        updated = {
          ...updated,
          students: updated.students.map((s) =>
            normRoll(s.roll) === normRoll(editingOriginalRoll) ? cleanedStudent : s
          ),
        };
      } else {
        updated = {
          ...updated,
          students: [...updated.students, cleanedStudent],
        };
      }
      return updated;
    });

    setModalOpen(false);
  };

  const handleDeleteStudent = (student: Student) => {
    onUpdateSchool((prev) => ({
      ...prev,
      students: prev.students.filter((s) => normRoll(s.roll) !== normRoll(student.roll)),
    }));
  };

  const safeBFormUrl = bFormPreviewStudent
    ? sanitizeMediaUrl(bFormPreviewStudent.bFormDataUrl)
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Student Directory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {school.students.filter((s) => s.status === 'Active').length} active ·{' '}
            {school.students.filter((s) => s.status === 'Graduated').length} graduated
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setCsvModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Bulk Import CSV
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Admit Student
          </button>
        </div>
      </div>

      {importNotice && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800"
        >
          {importNotice}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            aria-label="Search students"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by roll no, name, father name, or B-Form..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="All">All Classes</option>
            {school.classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['Active', 'Graduated', 'All'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              {school.students.length === 0
                ? 'No students enrolled yet.'
                : 'No students match the current filters.'}
            </p>
            <p className="text-xs text-slate-500">
              {school.students.length === 0
                ? 'Admit your first student or bulk import a roster via CSV.'
                : 'Try clearing your search or admit a new student to this class.'}
            </p>
            <div>
              {school.students.length === 0 ? (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Admit First Student
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setClassFilter('All');
                    setStatusFilter('All');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600">
                  <th className="px-4 py-3 font-medium">Roll No</th>
                  <th className="px-4 py-3 font-medium">Student &amp; Guardian</th>
                  <th className="px-4 py-3 font-medium">Class</th>
                  <th className="px-4 py-3 font-medium">B-Form / CNIC</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Monthly Fee</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((s) => (
                  <tr key={s.roll} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900 tabular-nums">
                      <p>{s.roll}</p>
                      {(s.portalPassword || s.portalEmail) && (
                        <p className="font-sans text-[11px] font-normal text-slate-500">
                          {s.portalEmail ? `Cloud: ${s.portalEmail}` : 'Portal enabled'}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{s.name}</p>
                      <p className="text-slate-500">S/O or D/O {s.fatherName || '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {s.className} ({s.section})
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600 tabular-nums">
                      {s.cnic || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-medium ${
                          s.status === 'Active' ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-right text-slate-900 tabular-nums">
                      {formatMoney(s.monthlyFee, school.currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        {s.bFormDataUrl && (
                          <button
                            type="button"
                            onClick={() => setBFormPreviewStudent(s)}
                            aria-label={`View B-Form for ${s.name}`}
                            title="View B-Form"
                            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {onRequestGmailConfirm && (
                          <button
                            type="button"
                            onClick={() => {
                              const origin =
                                typeof window !== 'undefined' ? window.location.origin : '';
                              onRequestGmailConfirm(
                                buildStudentPortalConfirmationDraft(school, s, origin)
                              );
                            }}
                            aria-label={`Send Gmail portal confirmation for ${s.name}`}
                            title="Send Gmail Portal Confirmation"
                            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Mail className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPrintStudent(s)}
                          aria-label={`Print admission form for ${s.name}`}
                          title="Admission Form"
                          className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <FileText className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          aria-label={`Edit ${s.name}`}
                          title="Edit"
                          className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStudent(s)}
                          aria-label={`Delete ${s.name}`}
                          title="Delete"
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

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={editingOriginalRoll ? 'Edit Student' : 'Admit New Student'}
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden my-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingOriginalRoll
                  ? `Edit Student (Roll ${editingOriginalRoll})`
                  : 'Admit New Student'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close student form"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="stRoll" className="block text-xs font-medium text-slate-700 mb-1">
                    Roll Number *
                  </label>
                  <input
                    id="stRoll"
                    type="text"
                    required
                    value={form.roll}
                    onChange={(e) => setForm({ ...form, roll: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="stName" className="block text-xs font-medium text-slate-700 mb-1">
                    Student Full Name *
                  </label>
                  <input
                    id="stName"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="stFather" className="block text-xs font-medium text-slate-700 mb-1">
                    Father / Guardian Name
                  </label>
                  <input
                    id="stFather"
                    type="text"
                    value={form.fatherName}
                    onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="stClass" className="block text-xs font-medium text-slate-700 mb-1">
                    Class
                  </label>
                  <select
                    id="stClass"
                    value={form.className}
                    onChange={(e) => setForm({ ...form, className: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    {school.classes.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stSection" className="block text-xs font-medium text-slate-700 mb-1">
                    Section
                  </label>
                  <input
                    id="stSection"
                    type="text"
                    list="school-section-options"
                    value={form.section}
                    onChange={(e) => setForm({ ...form, section: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                  <datalist id="school-section-options">
                    {configuredSections.map((sec) => (
                      <option key={sec} value={sec} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="stCnic" className="block text-xs font-medium text-slate-700 mb-1">
                    B-Form / CNIC
                  </label>
                  <input
                    id="stCnic"
                    type="text"
                    value={form.cnic}
                    onChange={(e) => setForm({ ...form, cnic: formatCnic(e.target.value) })}
                    placeholder="35202-1234567-1"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="stPhone" className="block text-xs font-medium text-slate-700 mb-1">
                    Guardian Phone
                  </label>
                  <input
                    id="stPhone"
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="stFee" className="block text-xs font-medium text-slate-700 mb-1">
                    Monthly Tuition ({currencyCode})
                  </label>
                  <input
                    id="stFee"
                    type="number"
                    min={0}
                    value={form.monthlyFee}
                    onChange={(e) =>
                      setForm({ ...form, monthlyFee: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="stGender" className="block text-xs font-medium text-slate-700 mb-1">
                    Gender
                  </label>
                  <select
                    id="stGender"
                    value={form.gender}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        gender: e.target.value as Student['gender'],
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="stDob" className="block text-xs font-medium text-slate-700 mb-1">
                    Date of Birth
                  </label>
                  <input
                    id="stDob"
                    type="date"
                    value={form.dob}
                    onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="stStatus" className="block text-xs font-medium text-slate-700 mb-1">
                    Enrollment Status
                  </label>
                  <select
                    id="stStatus"
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status: e.target.value as Student['status'],
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    <option value="Active">Active</option>
                    <option value="Graduated">Graduated</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="stAddress" className="block text-xs font-medium text-slate-700 mb-1">
                  Residential Address
                </label>
                <input
                  id="stAddress"
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="stPortalEmail" className="block text-xs font-medium text-slate-700 mb-1">
                    Student / Parent Google Email (Cloud Sync)
                  </label>
                  <input
                    id="stPortalEmail"
                    type="email"
                    value={form.portalEmail || ''}
                    onChange={(e) => setForm({ ...form, portalEmail: e.target.value })}
                    placeholder="student@gmail.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Syncs only this student&apos;s attendance, marks, fees &amp; certificates to their Google account.
                  </p>
                </div>
                <div>
                  <label htmlFor="stPortalPw" className="block text-xs font-medium text-slate-700 mb-1">
                    Local Portal Password (Optional)
                  </label>
                  <input
                    id="stPortalPw"
                    type="text"
                    value={form.portalPassword || ''}
                    onChange={(e) => setForm({ ...form, portalPassword: e.target.value })}
                    placeholder="Used with Roll No on shared devices"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  B-Form / Identity Document (Image or PDF)
                </label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Document</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleBFormUpload}
                      className="sr-only"
                    />
                  </label>
                  {form.bFormFileName && (
                    <span className="text-xs text-slate-600 truncate">
                      {form.bFormFileName}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Save Student Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* B-Form Safe Preview Modal */}
      {bFormPreviewStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Student B-Form Viewer"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                B-Form Document — {bFormPreviewStudent.name} (Roll {bFormPreviewStudent.roll})
              </h2>
              <button
                type="button"
                onClick={() => setBFormPreviewStudent(null)}
                aria-label="Close B-Form preview"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6">
              {!safeBFormUrl ? (
                <p className="text-sm text-red-600">
                  Document URL failed security validation and was blocked.
                </p>
              ) : safeBFormUrl.startsWith('data:application/pdf') ? (
                <iframe
                  src={safeBFormUrl}
                  title="Student B-Form PDF"
                  className="w-full h-[500px] rounded-lg border border-slate-200"
                />
              ) : (
                <img
                  src={safeBFormUrl}
                  alt={`B-Form for ${bFormPreviewStudent.name}`}
                  referrerPolicy="no-referrer"
                  className="max-h-[500px] mx-auto rounded-lg border border-slate-200 object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Printable Admission Form */}
      {printStudent && (
        <PrintModal
          title={`Admission Form — ${printStudent.name}`}
          onClose={() => setPrintStudent(null)}
        >
          <div className="report-card-print relative overflow-hidden border border-slate-300 rounded-lg p-8 bg-white text-slate-900">
            <SchoolWatermark logoDataUrl={school.profile.logoDataUrl} />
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
                  <p className="text-sm font-bold uppercase tracking-wide">
                    Student Admission Form
                  </p>
                  <p className="font-mono text-xs text-slate-600">
                    Roll No: {printStudent.roll}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-y-4 gap-x-8 text-sm">
                <div>
                  <span className="text-xs text-slate-500 block">Student Name</span>
                  <span className="font-semibold">{printStudent.name}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Father / Guardian</span>
                  <span className="font-semibold">{printStudent.fatherName || '—'}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Class &amp; Section</span>
                  <span>
                    {printStudent.className} ({printStudent.section})
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">B-Form / CNIC</span>
                  <span className="font-mono">{printStudent.cnic || '—'}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Date of Birth</span>
                  <span className="font-mono">{printStudent.dob || '—'}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Admission Date</span>
                  <span className="font-mono">{printStudent.admissionDate}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Guardian Phone</span>
                  <span className="font-mono">{printStudent.phone || '—'}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Monthly Tuition Fee</span>
                  <span className="font-mono font-semibold">
                    {formatMoney(printStudent.monthlyFee, school.currency)}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-xs text-slate-500 block">Residential Address</span>
                  <span>{printStudent.address || '—'}</span>
                </div>
              </div>

              <div className="mt-16 pt-6 border-t border-slate-300 flex justify-between text-xs text-slate-600">
                <div>Guardian Signature: ______________________</div>
                <div>Principal ({school.profile.principalName}): ______________________</div>
              </div>
            </div>
          </div>
        </PrintModal>
      )}

      {/* Bulk CSV Import Modal */}
      {csvModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Bulk Import Students via CSV"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden my-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Bulk Import Students (CSV)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Paste spreadsheet rows or upload a CSV file to admit multiple students at once.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                aria-label="Close CSV import"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload CSV File</span>
                  <input
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    onChange={handleCsvFileUpload}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setCsvText(SAMPLE_STUDENTS_CSV)}
                  className="text-xs font-medium text-indigo-700 hover:text-indigo-900"
                >
                  Load Sample CSV Template
                </button>
              </div>

              <div>
                <label htmlFor="studentsCsvInput" className="block text-xs font-medium text-slate-700 mb-1">
                  Columns: roll, name, fatherName, className, section, monthlyFee, phone, portalPassword, portalEmail
                </label>
                <textarea
                  id="studentsCsvInput"
                  rows={6}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={SAMPLE_STUDENTS_CSV}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-slate-900 focus:outline-none"
                />
              </div>

              {csvPreview && (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      Ready to import: {csvPreview.students.length} student{csvPreview.students.length === 1 ? '' : 's'}
                    </span>
                    {csvPreview.errors.length > 0 && (
                      <span className="text-amber-700 font-medium">
                        {csvPreview.errors.length} row issue{csvPreview.errors.length === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                  {csvPreview.students.length > 0 && (
                    <div className="max-h-36 overflow-y-auto border border-slate-200 rounded bg-white">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                            <th className="px-2.5 py-1.5">Roll</th>
                            <th className="px-2.5 py-1.5">Name</th>
                            <th className="px-2.5 py-1.5">Class</th>
                            <th className="px-2.5 py-1.5 text-right">Fee</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {csvPreview.students.slice(0, 10).map((st) => (
                            <tr key={st.roll}>
                              <td className="px-2.5 py-1.5 font-mono">{st.roll}</td>
                              <td className="px-2.5 py-1.5 font-medium text-slate-900">{st.name}</td>
                              <td className="px-2.5 py-1.5 text-slate-600">
                                {st.className} ({st.section})
                              </td>
                              <td className="px-2.5 py-1.5 font-mono text-right tabular-nums">
                                {formatMoney(st.monthlyFee, school.currency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {csvPreview.errors.length > 0 && (
                    <ul className="list-disc pl-4 text-red-700 space-y-0.5 max-h-24 overflow-y-auto">
                      {csvPreview.errors.map((err, idx) => (
                        <li key={idx}>{err}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCsvModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!csvPreview || csvPreview.students.length === 0}
                  onClick={handleCommitCsvImport}
                  className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Import {csvPreview?.students.length || 0} Students
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
