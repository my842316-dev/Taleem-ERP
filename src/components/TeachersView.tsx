import React, { useState } from 'react';
import { Eye, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import type { SchoolData, Teacher } from '../types/erp';
import {
  formatCnic,
  formatMoney,
  getSchoolCurrency,
  parseClassesFromText,
  sanitizeMediaUrl,
  syncClassesFromCheckboxes,
  validateCnic,
} from '../utils/erpLogic';

interface TeachersViewProps {
  school: SchoolData;
  onUpdateSchool: (updater: (prev: SchoolData) => SchoolData) => void;
}

const createEmptyTeacher = (): Teacher => ({
  id: `t-${Date.now()}`,
  name: '',
  subject: '',
  classes: [],
  salary: 50000,
  phone: '',
  cnic: '',
  joiningDate: new Date().toISOString().slice(0, 10),
  username: '',
  password: '',
});

export const TeachersView: React.FC<TeachersViewProps> = ({
  school,
  onUpdateSchool,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Teacher>(() => createEmptyTeacher());
  const [classesText, setClassesText] = useState('');
  const [formError, setFormError] = useState('');
  const [cvPreviewTeacher, setCvPreviewTeacher] = useState<Teacher | null>(null);

  const openAddModal = () => {
    setEditingId(null);
    const fresh = createEmptyTeacher();
    setForm(fresh);
    setClassesText('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (teacher: Teacher) => {
    setEditingId(teacher.id);
    setForm({ ...teacher });
    setClassesText(teacher.classes.join(', '));
    setFormError('');
    setModalOpen(true);
  };

  const handleCheckboxToggle = (cls: string, checked: boolean) => {
    const nextText = syncClassesFromCheckboxes(
      classesText,
      cls,
      checked,
      school.classes
    );
    setClassesText(nextText);
    setForm((prev) => ({ ...prev, classes: parseClassesFromText(nextText) }));
  };

  const handleClassesTextChange = (val: string) => {
    setClassesText(val);
    setForm((prev) => ({ ...prev, classes: parseClassesFromText(val) }));
  };

  const handleCvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setFormError('CV attachment must be smaller than 3 MB.');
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
        cvDataUrl: safe,
        cvFileName: file.name,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!form.name.trim() || !form.subject.trim()) {
      setFormError('Teacher name and primary subject are required.');
      return;
    }
    if (form.cnic && !validateCnic(form.cnic)) {
      setFormError('CNIC must be 13 digits (e.g. 35202-1234567-1).');
      return;
    }

    const uname = form.username.trim();
    if (uname) {
      const unameLower = uname.toLowerCase();
      if (unameLower === school.principal.username.trim().toLowerCase()) {
        setFormError('Portal username cannot match the Principal username.');
        return;
      }
      const duplicateUsername = school.teachers.some(
        (t) => t.id !== editingId && t.username.trim().toLowerCase() === unameLower
      );
      if (duplicateUsername) {
        setFormError(
          `Portal username "${uname}" is already assigned to another faculty member.`
        );
        return;
      }
    }

    const parsedClasses = parseClassesFromText(classesText);
    const cleaned: Teacher = {
      ...form,
      name: form.name.trim(),
      subject: form.subject.trim(),
      classes: parsedClasses,
      salary: Math.max(0, Number(form.salary) || 0),
      username: uname,
    };

    onUpdateSchool((prev) => ({
      ...prev,
      teachers: editingId
        ? prev.teachers.map((t) => (t.id === editingId ? cleaned : t))
        : [...prev.teachers, cleaned],
    }));

    setModalOpen(false);
  };

  const handleDeleteTeacher = (teacherId: string) => {
    onUpdateSchool((prev) => ({
      ...prev,
      teachers: prev.teachers.filter((t) => t.id !== teacherId),
    }));
  };

  const selectedLower = new Set(
    parseClassesFromText(classesText).map((c) => c.toLowerCase())
  );
  const safeCvUrl = cvPreviewTeacher
    ? sanitizeMediaUrl(cvPreviewTeacher.cvDataUrl)
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Faculty Directory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {school.teachers.length} teaching staff · Manage class assignments, base salary, and portal credentials
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Faculty Member
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {school.teachers.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-3">
            <div>
              <p className="text-sm font-medium text-slate-700">No faculty members added yet.</p>
              <p className="mt-1 text-xs text-slate-500">
                Add your first teacher to assign classes and process monthly payroll.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Faculty Member
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600">
                  <th className="px-4 py-3 font-medium">Teacher</th>
                  <th className="px-4 py-3 font-medium">Subject</th>
                  <th className="px-4 py-3 font-medium">Assigned Classes</th>
                  <th className="px-4 py-3 font-medium">Portal Login</th>
                  <th className="px-4 py-3 font-medium text-right">Base Salary</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {school.teachers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{t.name}</p>
                      <p className="font-mono text-slate-500">{t.phone || t.cnic || '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{t.subject}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {t.classes.length > 0 ? t.classes.join(', ') : 'Unassigned'}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {t.username || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-right font-medium text-slate-900 tabular-nums">
                      {formatMoney(t.salary, school.currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        {t.cvDataUrl && (
                          <button
                            type="button"
                            onClick={() => setCvPreviewTeacher(t)}
                            aria-label={`View CV for ${t.name}`}
                            title="View CV"
                            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(t)}
                          aria-label={`Edit ${t.name}`}
                          className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTeacher(t.id)}
                          aria-label={`Delete ${t.name}`}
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

      {/* Add / Edit Teacher Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? 'Edit Faculty Member' : 'Add Faculty Member'}
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden my-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingId ? `Edit Faculty — ${form.name}` : 'Add Faculty Member'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close teacher form"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="tName" className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    id="tName"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="tSubject" className="block text-xs font-medium text-slate-700 mb-1">
                    Primary Subject(s) *
                  </label>
                  <input
                    id="tSubject"
                    type="text"
                    required
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="tSalary" className="block text-xs font-medium text-slate-700 mb-1">
                    Base Monthly Salary ({getSchoolCurrency(school.currency)})
                  </label>
                  <input
                    id="tSalary"
                    type="number"
                    min={0}
                    value={form.salary}
                    onChange={(e) => setForm({ ...form, salary: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="tPhone" className="block text-xs font-medium text-slate-700 mb-1">
                    Phone
                  </label>
                  <input
                    id="tPhone"
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="tCnic" className="block text-xs font-medium text-slate-700 mb-1">
                    CNIC
                  </label>
                  <input
                    id="tCnic"
                    type="text"
                    value={form.cnic}
                    onChange={(e) => setForm({ ...form, cnic: formatCnic(e.target.value) })}
                    placeholder="35202-1234567-1"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="tClasses" className="block text-xs font-medium text-slate-700 mb-1">
                  Assigned Classes (comma-separated or select checkboxes below)
                </label>
                <input
                  id="tClasses"
                  type="text"
                  value={classesText}
                  onChange={(e) => handleClassesTextChange(e.target.value)}
                  placeholder="Class 8, Class 9, Class 10"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none mb-2"
                />
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  {school.classes.map((cls) => {
                    const checked = selectedLower.has(cls.toLowerCase());
                    return (
                      <label
                        key={cls}
                        className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          className="t-cls rounded border-slate-300 text-slate-900"
                          checked={checked}
                          onChange={(e) => handleCheckboxToggle(cls, e.target.checked)}
                        />
                        <span>{cls}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="tUsername" className="block text-xs font-medium text-slate-700 mb-1">
                    Portal Username
                  </label>
                  <input
                    id="tUsername"
                    type="text"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="tPassword" className="block text-xs font-medium text-slate-700 mb-1">
                    Portal Password
                  </label>
                  <input
                    id="tPassword"
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="tJoin" className="block text-xs font-medium text-slate-700 mb-1">
                    Joining Date
                  </label>
                  <input
                    id="tJoin"
                    type="date"
                    value={form.joiningDate}
                    onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 -mt-2">
                To let this teacher sign in from their own phone or computer, authorize their Gmail under{' '}
                <strong className="text-slate-700">Sessions &amp; Settings → Authorized Google Accounts</strong>{' '}
                after uploading your institute to Cloud.
              </p>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Faculty CV / Credentials (Image or PDF)
                </label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload CV</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleCvUpload}
                      className="sr-only"
                    />
                  </label>
                  {form.cvFileName && (
                    <span className="text-xs text-slate-600 truncate">
                      {form.cvFileName}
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
                  Save Faculty Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Safe CV Preview Modal */}
      {cvPreviewTeacher && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Faculty CV Viewer"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Faculty CV — {cvPreviewTeacher.name}
              </h2>
              <button
                type="button"
                onClick={() => setCvPreviewTeacher(null)}
                aria-label="Close CV preview"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6">
              {!safeCvUrl ? (
                <p className="text-sm text-red-600">
                  CV URL failed security validation and was blocked.
                </p>
              ) : safeCvUrl.startsWith('data:application/pdf') ? (
                <iframe
                  src={safeCvUrl}
                  title="Faculty CV PDF"
                  className="w-full h-[500px] rounded-lg border border-slate-200"
                />
              ) : (
                <img
                  src={safeCvUrl}
                  alt={`CV for ${cvPreviewTeacher.name}`}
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
