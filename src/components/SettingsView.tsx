import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  Link2,
  LogOut,
  Mail,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import type { ErpDatabase, InstituteType, SchoolData, SessionRecord } from '../types/erp';
import {
  applyInstitutePreset,
  copyTextToClipboard,
  DEFAULT_MONTHLY_FEE,
  DEFAULT_SECTIONS,
  DEFAULT_SUBJECTS,
  DEFAULT_TERMS,
  getSchoolCurrency,
  getShareablePortalUrl,
  INSTITUTE_PRESET_LIST,
  INSTITUTE_PRESETS,
  removeSchoolClass,
  renameSchoolClass,
  reorderSchoolClass,
  sanitizeMediaUrl,
  SUPPORTED_CURRENCIES,
} from '../utils/erpLogic';
import {
  buildStaffAccessConfirmationDraft,
  type GmailDraft,
} from '../utils/gmailMime';
import { importBackupPayload } from '../utils/storage';
import { GoogleSignInButton } from './GoogleSignInButton';
import { SchoolLogo } from './SchoolLogo';

interface SettingsViewProps {
  db: ErpDatabase;
  school: SchoolData;
  cloudUser: User | null;
  cloudLoading: boolean;
  cloudError: string;
  gmailConnected?: boolean;
  gmailSenderEmail?: string | null;
  gmailConnecting?: boolean;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onConnectGmail?: () => Promise<boolean>;
  onRequestGmailConfirm?: (draft: GmailDraft) => void;
  onUploadSchoolToCloud: (schoolId: string) => Promise<string | null>;
  onUpdateAllowedEmails: (emails: string[]) => Promise<void>;
  onUpdateSchool: (updater: (prev: SchoolData) => SchoolData) => void;
  onImportDatabase: (nextDb: ErpDatabase, nextSchoolId: string) => void;
  onSwitchSchool?: (schoolId: string) => void;
}

function compressLogoDataUrl(rawDataUrl: string): Promise<string> {
  if (rawDataUrl.length <= 220000) {
    return Promise.resolve(rawDataUrl);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 320;
      const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.width || maxDim) * scale));
      canvas.height = Math.max(1, Math.round((img.height || maxDim) * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL('image/webp', 0.85);
      resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  db,
  school,
  cloudUser,
  cloudLoading,
  cloudError,
  gmailConnected = false,
  gmailSenderEmail = null,
  gmailConnecting = false,
  onGoogleSignIn,
  onGoogleSignOut,
  onConnectGmail,
  onRequestGmailConfirm,
  onUploadSchoolToCloud,
  onUpdateAllowedEmails,
  onUpdateSchool,
  onImportDatabase,
  onSwitchSchool,
}) => {
  // School Profile & Defaults
  const [name, setName] = useState(school.profile.name);
  const [tagline, setTagline] = useState(school.profile.tagline);
  const [address, setAddress] = useState(school.profile.address);
  const [phone, setPhone] = useState(school.profile.phone);
  const [email, setEmail] = useState(school.profile.email);
  const [principalName, setPrincipalName] = useState(school.profile.principalName);
  const [currency, setCurrency] = useState(getSchoolCurrency(school.currency));
  const [defaultFee, setDefaultFee] = useState(
    String(school.defaultMonthlyFee ?? DEFAULT_MONTHLY_FEE)
  );
  const [presetKey, setPresetKey] = useState<InstituteType>(school.instituteType || 'k10');
  const [linkCopied, setLinkCopied] = useState(false);

  // Classes management
  const [newClassName, setNewClassName] = useState('');
  const [editingClass, setEditingClass] = useState<string | null>(null);
  const [editingClassVal, setEditingClassVal] = useState('');

  // Academic Catalogs (Sections, Subjects, Exam Terms)
  const [newSection, setNewSection] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newTerm, setNewTerm] = useState('');

  // New Session
  const [sessName, setSessName] = useState('');
  const [sessStart, setSessStart] = useState('');
  const [sessEnd, setSessEnd] = useState('');

  // Cloud authorized emails
  const [newAllowedEmail, setNewAllowedEmail] = useState('');

  // Change Password (no .trim() on passwords!)
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');

  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setName(school.profile.name);
    setTagline(school.profile.tagline);
    setAddress(school.profile.address);
    setPhone(school.profile.phone);
    setEmail(school.profile.email);
    setPrincipalName(school.profile.principalName);
    setCurrency(getSchoolCurrency(school.currency));
    setPresetKey(school.instituteType || 'k10');
    setDefaultFee(String(school.defaultMonthlyFee ?? DEFAULT_MONTHLY_FEE));
    setEditingClass(null);
    setEditingClassVal('');
  }, [
    school.id,
    school.profile.name,
    school.profile.tagline,
    school.profile.address,
    school.profile.phone,
    school.profile.email,
    school.profile.principalName,
    school.currency,
    school.instituteType,
    school.defaultMonthlyFee,
  ]);

  const sections = school.sections && school.sections.length > 0 ? school.sections : DEFAULT_SECTIONS;
  const subjects = school.subjects && school.subjects.length > 0 ? school.subjects : DEFAULT_SUBJECTS;
  const terms = school.terms && school.terms.length > 0 ? school.terms : DEFAULT_TERMS;

  const portalShareUrl = getShareablePortalUrl(
    typeof window !== 'undefined' ? window.location.origin : '',
    school.id
  );

  const showNotice = (msg: string) => {
    setErrorMsg('');
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  };

  const handleCopyPortalUrl = async () => {
    const copied = await copyTextToClipboard(portalShareUrl);
    if (copied) {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2500);
    } else {
      setErrorMsg('Unable to copy link automatically. Please select and copy the URL manually.');
    }
  };

  const handleApplyPreset = () => {
    onUpdateSchool((prev) => applyInstitutePreset(prev, presetKey));
    const preset = INSTITUTE_PRESETS[presetKey];
    showNotice(`Applied "${preset.label}" classes, sections, subjects, and terms.`);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Institute name is required.');
      return;
    }
    const feeNum = Math.max(0, Number(defaultFee) || 0);
    onUpdateSchool((prev) => ({
      ...prev,
      currency: getSchoolCurrency(currency),
      defaultMonthlyFee: feeNum,
      profile: {
        ...prev.profile,
        name: name.trim(),
        tagline: tagline.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        principalName: principalName.trim() || 'Principal',
      },
    }));
    showNotice('Institute profile and defaults saved.');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const compressed = await compressLogoDataUrl(res);
      const safe = sanitizeMediaUrl(compressed);
      if (!safe || !safe.startsWith('data:image/')) {
        setErrorMsg('Logo must be a valid PNG, JPG, or WebP image.');
        return;
      }
      onUpdateSchool((prev) => ({
        ...prev,
        profile: { ...prev.profile, logoDataUrl: safe },
      }));
      showNotice('Institute logo updated.');
    };
    reader.readAsDataURL(file);
  };

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const trimmed = newClassName.trim();
    if (!trimmed) {
      setErrorMsg('Enter a class name to add.');
      return;
    }
    if (school.classes.length >= 50) {
      setErrorMsg('Maximum of 50 classes reached per institute.');
      return;
    }
    if (school.classes.some((c) => c.trim().toLowerCase() === trimmed.toLowerCase())) {
      setErrorMsg(`Class "${trimmed}" already exists.`);
      return;
    }
    onUpdateSchool((prev) => ({
      ...prev,
      classes: [...prev.classes, trimmed],
    }));
    setNewClassName('');
    showNotice(`Added class "${trimmed}".`);
  };

  const handleSaveClassRename = (oldName: string) => {
    setErrorMsg('');
    const res = renameSchoolClass(school, oldName, editingClassVal);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to rename class.');
      return;
    }
    const trimmed = editingClassVal.trim();
    if (trimmed !== oldName) {
      onUpdateSchool((prev) => renameSchoolClass(prev, oldName, trimmed).school);
      showNotice(`Renamed "${oldName}" to "${trimmed}" across all records.`);
    }
    setEditingClass(null);
    setEditingClassVal('');
  };

  const handleRemoveClass = (cls: string) => {
    setErrorMsg('');
    const res = removeSchoolClass(school, cls);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to remove class.');
      return;
    }
    onUpdateSchool((prev) => {
      const next = removeSchoolClass(prev, cls);
      return next.ok ? next.school : prev;
    });
    showNotice(`Removed class "${cls}".`);
  };

  const handleMoveClass = (index: number, direction: 'up' | 'down') => {
    onUpdateSchool((prev) => ({
      ...prev,
      classes: reorderSchoolClass(prev.classes, index, direction),
    }));
  };

  const addCatalogItem = (
    field: 'sections' | 'subjects' | 'terms',
    currentList: string[],
    rawValue: string,
    clearFn: (v: string) => void,
    label: string
  ) => {
    setErrorMsg('');
    const maxLimit = field === 'subjects' ? 50 : 30;
    const trimmed = rawValue.trim();
    if (!trimmed) {
      setErrorMsg(`Enter a ${label.toLowerCase()} name to add.`);
      return;
    }
    if (currentList.length >= maxLimit) {
      setErrorMsg(`Maximum of ${maxLimit} ${label.toLowerCase()}s reached.`);
      return;
    }
    if (currentList.some((item) => item.trim().toLowerCase() === trimmed.toLowerCase())) {
      setErrorMsg(`${label} "${trimmed}" is already in the list.`);
      return;
    }
    onUpdateSchool((prev) => {
      const base =
        prev[field] && prev[field]!.length > 0 ? prev[field]! : currentList;
      return {
        ...prev,
        [field]: [...base, trimmed],
      };
    });
    clearFn('');
    showNotice(`Added ${label.toLowerCase()} "${trimmed}".`);
  };

  const removeCatalogItem = (
    field: 'sections' | 'subjects' | 'terms',
    currentList: string[],
    target: string,
    label: string
  ) => {
    setErrorMsg('');
    if (currentList.length <= 1) {
      setErrorMsg(`At least one ${label.toLowerCase()} must remain.`);
      return;
    }
    onUpdateSchool((prev) => {
      const base =
        prev[field] && prev[field]!.length > 0 ? prev[field]! : currentList;
      return {
        ...prev,
        [field]: base.filter(
          (item) => item.trim().toLowerCase() !== target.trim().toLowerCase()
        ),
      };
    });
    showNotice(`Removed ${label.toLowerCase()} "${target}".`);
  };

  const handleAddSession = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (school.sessions.length >= 20) {
      setErrorMsg('Maximum of 20 academic sessions reached.');
      return;
    }
    if (!sessName.trim()) {
      setErrorMsg('Session name (e.g. 2027-2028) is required.');
      return;
    }
    if (sessStart && sessEnd && sessEnd < sessStart) {
      setErrorMsg('Session end date cannot be earlier than start date.');
      return;
    }
    const newSess: SessionRecord = {
      id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: sessName.trim(),
      start: sessStart,
      end: sessEnd,
      active: false,
    };
    onUpdateSchool((prev) => ({
      ...prev,
      sessions: [...prev.sessions, newSess],
    }));
    setSessName('');
    setSessStart('');
    setSessEnd('');
    showNotice(`Added session ${newSess.name}.`);
  };

  const handleActivateSession = (id: string) => {
    onUpdateSchool((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => ({ ...s, active: s.id === id })),
    }));
    showNotice('Active academic session updated.');
  };

  const handleDeleteSession = (id: string) => {
    const target = school.sessions.find((s) => s.id === id);
    if (!target) return;
    if (target.active) {
      setErrorMsg('Cannot delete the currently active academic session.');
      return;
    }
    onUpdateSchool((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== id),
    }));
    showNotice(`Removed session ${target.name}.`);
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (currPass !== school.principal.password) {
      setErrorMsg('Current password is incorrect.');
      return;
    }
    if (!newPass) {
      setErrorMsg('New password cannot be empty.');
      return;
    }
    if (newPass !== confirmPass) {
      setErrorMsg('New passwords do not match.');
      return;
    }
    onUpdateSchool((prev) => ({
      ...prev,
      principal: {
        ...prev.principal,
        password: newPass, // Preserved verbatim without .trim()
      },
    }));
    setCurrPass('');
    setNewPass('');
    setConfirmPass('');
    showNotice('Principal password updated.');
  };

  const downloadJson = (data: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const res = importBackupPayload(text, db);
        onImportDatabase(res.db, res.activeSchoolId);
        showNotice(`Imported ${res.importedCount} institute record(s) cleanly.`);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Failed to parse backup JSON.'
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Sessions &amp; Institute Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure school details, classes, sections, subjects, exam terms, academic sessions, security, and JSON backups.
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          {notice}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
        >
          {errorMsg}
        </div>
      )}

      {cloudError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
        >
          {cloudError}
        </div>
      )}

      {/* Multi-Device Cloud Login & Access */}
      <div
        id="cloud-security-settings"
        className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Cloud className="h-4 w-4 text-slate-700" />
              Multi-Device Cloud Login &amp; Sync
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {cloudUser
                ? `Connected to Google account ${cloudUser.email}. ${
                    school.ownerUid
                      ? 'Changes sync automatically across all devices signed in with an authorized email.'
                      : 'Upload this local institute to start syncing across phones and computers.'
                  }`
                : 'Sign in with Google to sync this institute to the cloud so you and your staff can log in from any device.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!cloudUser ? (
              <button
                type="button"
                disabled={cloudLoading}
                onClick={() => void onGoogleSignIn()}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <svg viewBox="0 0 48 48" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                {cloudLoading ? 'Connecting...' : 'Sign in with Google'}
              </button>
            ) : (
              <>
                {!school.ownerUid && (
                  <button
                    type="button"
                    disabled={cloudLoading}
                    onClick={async () => {
                      const uploadedId = await onUploadSchoolToCloud(school.id);
                      if (uploadedId) showNotice('Institute uploaded and synced to Cloud.');
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <UploadCloud className="h-3.5 w-3.5" />
                    Upload Institute to Cloud
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onGoogleSignOut()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Disconnect Google
                </button>
              </>
            )}
          </div>
        </div>

        {cloudUser && school.ownerUid && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <p className="text-xs text-slate-600">
              <strong className="text-slate-900">Staff devices:</strong> Add staff Google emails below
              to grant full ERP access. <strong className="text-slate-900">Student &amp; parent devices:</strong>{' '}
              Add a student&apos;s Google email inside{' '}
              <strong className="text-slate-900">Students → Edit Student</strong> so they can sign in
              with Google on any device and view only their own attendance, marks, fees, and certificates.
            </p>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700">
                Authorized Google Accounts ({(school.allowedEmails || []).length}/30)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(school.allowedEmails || (school.ownerEmail ? [school.ownerEmail] : [])).map(
                  (em) => {
                    const isOwner =
                      em.toLowerCase() === (school.ownerEmail || '').toLowerCase();
                    return (
                      <span
                        key={em}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-800"
                      >
                        {em}
                        {onRequestGmailConfirm && (
                          <button
                            type="button"
                            onClick={() => {
                              const origin =
                                typeof window !== 'undefined' ? window.location.origin : '';
                              onRequestGmailConfirm(
                                buildStaffAccessConfirmationDraft(school, em, origin)
                              );
                            }}
                            aria-label={`Send Gmail confirmation to ${em}`}
                            title="Send Gmail Confirmation"
                            className="text-slate-500 hover:text-slate-900"
                          >
                            <Mail className="h-3 w-3" />
                          </button>
                        )}
                        {isOwner ? (
                          <span className="font-sans text-[11px] font-medium text-slate-500">
                            (Owner)
                          </span>
                        ) : (
                          cloudUser.uid === school.ownerUid && (
                            <button
                              type="button"
                              disabled={cloudLoading}
                              onClick={() => {
                                setErrorMsg('');
                                const next = (school.allowedEmails || []).filter(
                                  (item) => item.toLowerCase() !== em.toLowerCase()
                                );
                                void onUpdateAllowedEmails(next)
                                  .then(() =>
                                    showNotice(`Removed ${em} from authorized devices.`)
                                  )
                                  .catch((err: unknown) =>
                                    setErrorMsg(
                                      err instanceof Error
                                        ? err.message
                                        : 'Failed to update authorized accounts.'
                                    )
                                  );
                              }}
                              aria-label={`Remove authorized email ${em}`}
                              className="text-slate-400 hover:text-red-600 disabled:opacity-40"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )
                        )}
                      </span>
                    );
                  }
                )}
              </div>

              {cloudUser.uid === school.ownerUid && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setErrorMsg('');
                    const clean = newAllowedEmail.trim().toLowerCase();
                    if (!clean || !clean.includes('@')) {
                      setErrorMsg('Enter a valid Google email address.');
                      return;
                    }
                    const existing = school.allowedEmails || [];
                    if (existing.some((em) => em.toLowerCase() === clean)) {
                      setErrorMsg(`${clean} is already authorized.`);
                      return;
                    }
                    if (existing.length >= 30) {
                      setErrorMsg('Maximum of 30 authorized Google accounts reached.');
                      return;
                    }
                    try {
                      await onUpdateAllowedEmails([...existing, clean]);
                      setNewAllowedEmail('');
                      showNotice(`Authorized ${clean} for multi-device login.`);
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error
                          ? err.message
                          : 'Failed to update authorized accounts.'
                      );
                    }
                  }}
                  className="flex flex-col sm:flex-row gap-2 max-w-lg pt-1"
                >
                  <input
                    id="newAllowedEmail"
                    type="email"
                    value={newAllowedEmail}
                    onChange={(e) => setNewAllowedEmail(e.target.value)}
                    disabled={cloudLoading}
                    placeholder="Add staff or second-device Google email (e.g. teacher@gmail.com)"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={cloudLoading}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Authorize Email
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Gmail Confirmation Connection */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Mail className="h-4 w-4 text-slate-700 shrink-0" />
              Gmail Confirmation Delivery
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {gmailConnected
                ? `Connected to ${gmailSenderEmail || 'your Gmail account'}. You can review and confirm emails for staff invitations, student portals, and fee receipts.`
                : 'Connect your Google account with Gmail sending permission to deliver confirmation emails directly after review.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {gmailConnected ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Gmail Connected
                </span>
                {onRequestGmailConfirm && (
                  <button
                    type="button"
                    onClick={() => {
                      const origin =
                        typeof window !== 'undefined' ? window.location.origin : '';
                      const targetEmail =
                        gmailSenderEmail || cloudUser?.email || school.profile.email || '';
                      onRequestGmailConfirm(
                        buildStaffAccessConfirmationDraft(school, targetEmail, origin)
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Send Confirmation Email
                  </button>
                )}
              </>
            ) : (
              onConnectGmail && (
                <GoogleSignInButton
                  onClick={() => void onConnectGmail()}
                  disabled={gmailConnecting}
                  label={gmailConnecting ? 'Connecting...' : 'Sign in with Google'}
                />
              )
            )}
          </div>
        </div>
      </div>

      {/* Shareable Portal Link & Multi-Institute Switcher */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Link2 className="h-4 w-4 text-slate-700" />
              Direct Institute Portal Link
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Share this public link with teachers, students, and parents so they can sign in on their own phones or computers.
            </p>
            {!school.ownerUid && (
              <p className="mt-1.5 text-xs font-medium text-amber-700">
                Upload this institute to Cloud above first so staff and students can open it on other devices.
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <code className="hidden md:inline-block max-w-xs truncate rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-700">
              {portalShareUrl}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyPortalUrl()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              {linkCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Login Link
                </>
              )}
            </button>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
          <div>
            <p className="font-semibold text-slate-900">1. Upload to Cloud</p>
            <p className="mt-1 leading-relaxed">
              Sign in with Google above and upload your institute so data leaves your device securely.
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-900">2. Add Their Gmail</p>
            <p className="mt-1 leading-relaxed">
              Add staff under <strong>Authorized Google Accounts</strong>, or student/parent emails inside{' '}
              <strong>Students → Edit Student</strong>.
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-900">3. Open on Any Device</p>
            <p className="mt-1 leading-relaxed">
              Send them the shared portal link above. Each user signs in with Google on their own device.
            </p>
          </div>
        </div>

        {onSwitchSchool && Object.keys(db.schools).length > 1 && (
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-800">
                Manage Another Institute ({Object.keys(db.schools).length} available)
              </p>
              <p className="text-xs text-slate-500">
                Switch workspaces directly between your registered or synced institutes.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Switch active institute"
                value={school.id}
                onChange={(e) => {
                  if (e.target.value !== school.id) {
                    onSwitchSchool(e.target.value);
                  }
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
              >
                {Object.values(db.schools).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.profile.name}
                    {s.ownerUid ? ' (Cloud)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. School Profile & Defaults */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">Institute Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="setSchoolName" className="block text-xs font-medium text-slate-700 mb-1">
                School Name
              </label>
              <input
                id="setSchoolName"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="setPrincipal" className="block text-xs font-medium text-slate-700 mb-1">
                Principal Name
              </label>
              <input
                id="setPrincipal"
                type="text"
                value={principalName}
                onChange={(e) => setPrincipalName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="setPhone" className="block text-xs font-medium text-slate-700 mb-1">
                Phone
              </label>
              <input
                id="setPhone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="setEmail" className="block text-xs font-medium text-slate-700 mb-1">
                Official Email
              </label>
              <input
                id="setEmail"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="setTagline" className="block text-xs font-medium text-slate-700 mb-1">
                Tagline / Motto
              </label>
              <input
                id="setTagline"
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="setCurrency" className="block text-xs font-medium text-slate-700 mb-1">
                Currency
              </label>
              <select
                id="setCurrency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="setDefaultFee" className="block text-xs font-medium text-slate-700 mb-1 whitespace-nowrap">
                Default Fee ({currency})
              </label>
              <input
                id="setDefaultFee"
                type="number"
                min={0}
                value={defaultFee}
                onChange={(e) => setDefaultFee(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
          </div>
          <div>
            <label htmlFor="setAddress" className="block text-xs font-medium text-slate-700 mb-1">
              Campus Address
            </label>
            <input
              id="setAddress"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-3">
              <SchoolLogo
                logoDataUrl={school.profile.logoDataUrl}
                schoolName={school.profile.name}
                sizeClass="h-12 w-12"
              />
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Logo</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="sr-only"
                  />
                </label>
                {school.profile.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSchool((prev) => ({
                        ...prev,
                        profile: { ...prev.profile, logoDataUrl: undefined },
                      }));
                      showNotice('Reverted to default school logo.');
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Use Default Logo
                  </button>
                )}
              </div>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Save Profile
            </button>
          </div>
        </form>

        {/* 2. Classes & Grade Levels */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Classes &amp; Grade Levels</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Renaming a class updates all students, faculty assignments, and records automatically.
              </p>
            </div>
            <span className="font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap shrink-0">
              {school.classes.length} classes
            </span>
          </div>

          <div className="rounded-lg bg-slate-50 p-3.5 space-y-2">
            <label htmlFor="settingsPresetSelect" className="block text-xs font-medium text-slate-700">
              Quick-Apply Institute Template
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                id="settingsPresetSelect"
                value={presetKey}
                onChange={(e) => setPresetKey(e.target.value as InstituteType)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
              >
                {INSTITUTE_PRESET_LIST.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleApplyPreset}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                Apply Template
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Updates classes, sections, subjects, and terms for this institute type while keeping any class with enrolled students.
            </p>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {school.classes.map((cls, idx) => {
              const studentCount = school.students.filter(
                (s) => s.className.trim().toLowerCase() === cls.trim().toLowerCase()
              ).length;
              const teacherCount = school.teachers.filter((t) =>
                t.classes.some((c) => c.trim().toLowerCase() === cls.trim().toLowerCase())
              ).length;
              const isEditing = editingClass === cls;

              return (
                <div
                  key={cls}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                >
                  {isEditing ? (
                    <div className="flex items-center gap-2 flex-1">
                      <input
                        type="text"
                        aria-label={`Rename ${cls}`}
                        value={editingClassVal}
                        onChange={(e) => setEditingClassVal(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveClassRename(cls);
                          } else if (e.key === 'Escape') {
                            setEditingClass(null);
                          }
                        }}
                        className="flex-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs focus:border-slate-900 focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveClassRename(cls)}
                        aria-label={`Save rename for ${cls}`}
                        className="rounded-md bg-slate-900 p-1.5 text-white hover:bg-slate-800"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingClass(null)}
                        aria-label={`Cancel rename for ${cls}`}
                        className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-50"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-900">{cls}</span>
                        <span className="ml-2 font-mono text-slate-500 tabular-nums">
                          {studentCount} {studentCount === 1 ? 'student' : 'students'} ·{' '}
                          {teacherCount} {teacherCount === 1 ? 'teacher' : 'teachers'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveClass(idx, 'up')}
                          disabled={idx === 0}
                          aria-label={`Move ${cls} up`}
                          className="rounded-md p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveClass(idx, 'down')}
                          disabled={idx === school.classes.length - 1}
                          aria-label={`Move ${cls} down`}
                          className="rounded-md p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingClass(cls);
                            setEditingClassVal(cls);
                          }}
                          aria-label={`Edit class ${cls}`}
                          className="rounded-md p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveClass(cls)}
                          aria-label={`Delete class ${cls}`}
                          className="rounded-md p-1 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddClass} className="flex items-center gap-2 pt-1">
            <input
              id="newClassInput"
              type="text"
              aria-label="New class name"
              value={newClassName}
              onChange={(e) => setNewClassName(e.target.value)}
              placeholder="e.g. Nursery, Prep, Class 11"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Class
            </button>
          </form>
        </div>

        {/* 3. Sections, Subjects & Exam Terms */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Sections, Subjects &amp; Exam Terms
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Used as quick suggestions across Student Admissions, Periodic Marks, and Term Results.
            </p>
          </div>

          {/* Sections */}
          <div className="space-y-2">
            <label htmlFor="newSectionInput" className="block text-xs font-medium text-slate-700">
              Class Sections
            </label>
            <div className="flex flex-wrap gap-1.5">
              {sections.map((sec) => (
                <span
                  key={sec}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
                >
                  {sec}
                  <button
                    type="button"
                    onClick={() => removeCatalogItem('sections', sections, sec, 'Section')}
                    aria-label={`Remove section ${sec}`}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCatalogItem('sections', sections, newSection, setNewSection, 'Section');
              }}
              className="flex gap-2"
            >
              <input
                id="newSectionInput"
                type="text"
                value={newSection}
                onChange={(e) => setNewSection(e.target.value)}
                placeholder="e.g. D, Green, Iqbal"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Add Section
              </button>
            </form>
          </div>

          {/* Subjects */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label htmlFor="newSubjectInput" className="block text-xs font-medium text-slate-700">
              Academic Subjects
            </label>
            <div className="flex flex-wrap gap-1.5">
              {subjects.map((subj) => (
                <span
                  key={subj}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
                >
                  {subj}
                  <button
                    type="button"
                    onClick={() => removeCatalogItem('subjects', subjects, subj, 'Subject')}
                    aria-label={`Remove subject ${subj}`}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCatalogItem('subjects', subjects, newSubject, setNewSubject, 'Subject');
              }}
              className="flex gap-2"
            >
              <input
                id="newSubjectInput"
                type="text"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="e.g. Biology, Pakistan Studies"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Add Subject
              </button>
            </form>
          </div>

          {/* Exam Terms */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label htmlFor="newTermInput" className="block text-xs font-medium text-slate-700">
              Examination Terms
            </label>
            <div className="flex flex-wrap gap-1.5">
              {terms.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
                >
                  {t}
                  <button
                    type="button"
                    onClick={() => removeCatalogItem('terms', terms, t, 'Term')}
                    aria-label={`Remove term ${t}`}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCatalogItem('terms', terms, newTerm, setNewTerm, 'Term');
              }}
              className="flex gap-2"
            >
              <input
                id="newTermInput"
                type="text"
                value={newTerm}
                onChange={(e) => setNewTerm(e.target.value)}
                placeholder="e.g. First Term 2027"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Add Term
              </button>
            </form>
          </div>
        </div>

        {/* 4. Academic Sessions */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Academic Sessions</h2>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {school.sessions.map((sess) => (
              <div
                key={sess.id}
                className="flex items-center justify-between px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">{sess.name}</p>
                  <p className="font-mono text-slate-500">
                    {sess.start || 'Open Start'} to {sess.end || 'Open End'}
                  </p>
                </div>
                {sess.active ? (
                  <span className="font-medium text-emerald-700">Active Session</span>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleActivateSession(sess.id)}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Set Active
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSession(sess.id)}
                      aria-label={`Delete session ${sess.name}`}
                      className="rounded-md p-1 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleAddSession} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2">
            <input
              type="text"
              aria-label="New session name"
              value={sessName}
              onChange={(e) => setSessName(e.target.value)}
              placeholder="2027-2028"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              type="date"
              aria-label="Session start date"
              value={sessStart}
              onChange={(e) => setSessStart(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-xs"
            />
            <input
              type="date"
              aria-label="Session end date"
              value={sessEnd}
              onChange={(e) => setSessEnd(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
        </div>

        {/* 5. Security / Change Password */}
        <form
          onSubmit={handleChangePassword}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-slate-700" />
              <h2 className="text-base font-semibold text-slate-900">
                Principal Password Security
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Username:{' '}
              <strong className="font-mono text-slate-800">{school.principal.username}</strong>
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="currPw" className="block text-xs font-medium text-slate-700 mb-1">
                Current Password
              </label>
              <input
                id="currPw"
                type="password"
                value={currPass}
                onChange={(e) => setCurrPass(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="newPw" className="block text-xs font-medium text-slate-700 mb-1">
                New Password
              </label>
              <input
                id="newPw"
                type="password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="confPw" className="block text-xs font-medium text-slate-700 mb-1">
                Confirm New Password
              </label>
              <input
                id="confPw"
                type="password"
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Recovery Code:{' '}
              <strong className="font-mono text-slate-800">
                {school.principal.recoveryCode}
              </strong>
            </span>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Update Password
            </button>
          </div>
        </form>

        {/* 6. Backup Export / Import */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Data Backup &amp; Restore (JSON)
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Export either the current institute or the complete multi-school database as JSON. Importing restores single-school or multi-school backups while guaranteeing principal account access.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() =>
                downloadJson(school, `${school.id}-backup-${new Date().toISOString().slice(0, 10)}.json`)
              }
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export Current School
            </button>
            <button
              type="button"
              onClick={() =>
                downloadJson(db, `taleemcore-all-schools-${new Date().toISOString().slice(0, 10)}.json`)
              }
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export All Schools
            </button>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800">
              <Upload className="h-3.5 w-3.5" />
              <span>Import JSON Backup</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportJson}
                className="sr-only"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
