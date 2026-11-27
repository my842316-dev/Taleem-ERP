import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Building2, Cloud, Eye, EyeOff, GraduationCap, KeyRound, Lock, LogOut, UploadCloud, User as UserIcon } from 'lucide-react';
import type {
  AuthSession,
  ErpDatabase,
  InstituteType,
  SchoolData,
  StudentPortalSyncRecord,
} from '../types/erp';
import {
  authenticateStudentPortal,
  buildInstituteFromPreset,
  formatMoney,
  INSTITUTE_PRESET_LIST,
  INSTITUTE_PRESETS,
  SUPPORTED_CURRENCIES,
} from '../utils/erpLogic';
import { SchoolLogo } from './SchoolLogo';

interface AuthScreenProps {
  db: ErpDatabase;
  defaultSchoolId: string;
  cloudUser: User | null;
  cloudLoading: boolean;
  cloudError: string;
  cloudStudentPortals?: StudentPortalSyncRecord[];
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onUploadSchoolToCloud: (schoolId: string) => Promise<string | null>;
  onLoginSuccess: (session: AuthSession) => void;
  onCreateSchool: (school: SchoolData, session: AuthSession) => void;
  onRecoverPassword: (schoolId: string, newPassword: string) => void;
}

type AuthTab = 'login' | 'signup' | 'recover';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  db,
  defaultSchoolId,
  cloudUser,
  cloudLoading,
  cloudError,
  cloudStudentPortals = [],
  onGoogleSignIn,
  onGoogleSignOut,
  onUploadSchoolToCloud,
  onLoginSuccess,
  onCreateSchool,
  onRecoverPassword,
}) => {
  const schoolList = Object.values(db.schools);
  const querySchoolId =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('school') || ''
      : '';

  const [tab, setTab] = useState<AuthTab>('login');
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(() => {
    if (querySchoolId && db.schools[querySchoolId]) return querySchoolId;
    return db.schools[defaultSchoolId] ? defaultSchoolId : schoolList[0]?.id || '';
  });

  // Login state (do NOT trim password!)
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [showSignupPass, setShowSignupPass] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Signup state
  const [newInstituteType, setNewInstituteType] = useState<InstituteType>('k10');
  const [newCurrency, setNewCurrency] = useState<string>('PKR');
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newPrincipalName, setNewPrincipalName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRecoveryCode, setNewRecoveryCode] = useState('');

  // Recovery state
  const [recSchoolId, setRecSchoolId] = useState(selectedSchoolId);
  const [recEmail, setRecEmail] = useState('');
  const [recCode, setRecCode] = useState('');
  const [recNewPass, setRecNewPass] = useState('');

  useEffect(() => {
    if (querySchoolId && db.schools[querySchoolId] && selectedSchoolId !== querySchoolId) {
      setSelectedSchoolId(querySchoolId);
      return;
    }
    if (!db.schools[selectedSchoolId]) {
      setSelectedSchoolId(schoolList[0]?.id || '');
    }
  }, [db.schools, selectedSchoolId, schoolList, querySchoolId]);

  useEffect(() => {
    if (!db.schools[recSchoolId]) {
      setRecSchoolId(selectedSchoolId || schoolList[0]?.id || '');
    }
  }, [db.schools, recSchoolId, selectedSchoolId, schoolList]);

  const handleLoginSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const school = db.schools[selectedSchoolId];
    if (!school) {
      setErrorMsg('Please select a valid institute.');
      return;
    }

    const uname = loginUser.trim();
    if (!uname || !loginPass) {
      setErrorMsg('Enter both username and password.');
      return;
    }

    // Check Principal (exact password comparison without trimming)
    if (
      uname.toLowerCase() === school.principal.username.toLowerCase() &&
      loginPass === school.principal.password
    ) {
      onLoginSuccess({
        schoolId: school.id,
        role: 'principal',
        username: school.principal.username,
      });
      return;
    }

    // Check Teachers
    const matchedTeacher = school.teachers.find(
      (t) =>
        t.username.toLowerCase() === uname.toLowerCase() &&
        t.password === loginPass
    );
    if (matchedTeacher) {
      onLoginSuccess({
        schoolId: school.id,
        role: 'teacher',
        username: matchedTeacher.name,
        teacherId: matchedTeacher.id,
      });
      return;
    }

    // Check Students (Roll Number + Portal Password)
    const matchedStudent = authenticateStudentPortal(school.students, uname, loginPass);
    if (matchedStudent) {
      onLoginSuccess({
        schoolId: school.id,
        role: 'student',
        username: matchedStudent.name,
        studentRoll: matchedStudent.roll,
      });
      return;
    }

    setErrorMsg('Invalid username / roll number or password for the selected institute.');
  };

  const handleDemoLogin = (role: 'principal' | 'teacher' | 'student') => {
    setErrorMsg('');
    setSuccessMsg('');
    const school = db.schools[selectedSchoolId] || schoolList[0];
    if (!school) return;
    if (role === 'principal') {
      onLoginSuccess({
        schoolId: school.id,
        role: 'principal',
        username: school.principal.username,
      });
    } else if (role === 'teacher') {
      const teacher = school.teachers[0];
      if (!teacher) {
        setErrorMsg('No teacher accounts exist yet in this school.');
        return;
      }
      onLoginSuccess({
        schoolId: school.id,
        role: 'teacher',
        username: teacher.name,
        teacherId: teacher.id,
      });
    } else {
      const student =
        school.students.find((s) => Boolean(s.portalPassword)) || school.students[0];
      if (!student) {
        setErrorMsg('No student records exist yet in this school.');
        return;
      }
      onLoginSuccess({
        schoolId: school.id,
        role: 'student',
        username: student.name,
        studentRoll: student.roll,
      });
    }
  };

  const handleSignupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const sName = newSchoolName.trim();
    const uName = newUsername.trim();
    if (!sName || !uName || !newPassword || !newEmail.trim()) {
      setErrorMsg('School name, email, username, and password are required.');
      return;
    }

    const baseSlug = sName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const id = db.schools[baseSlug] ? `${baseSlug}-${Date.now()}` : baseSlug || `school-${Date.now()}`;

    const newSchool = buildInstituteFromPreset({
      id,
      name: sName,
      principalName: newPrincipalName,
      email: newEmail,
      phone: newPhone,
      address: newAddress,
      username: uName,
      password: newPassword, // Preserved verbatim without .trim()
      recoveryCode: newRecoveryCode,
      presetKey: newInstituteType,
      currency: newCurrency,
    });

    onCreateSchool(newSchool, {
      schoolId: newSchool.id,
      role: 'principal',
      username: uName,
    });
  };

  const handleRecoverSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const school = db.schools[recSchoolId];
    if (!school) {
      setErrorMsg('Select a valid institute.');
      return;
    }
    if (
      recEmail.trim().toLowerCase() !== school.principal.email.toLowerCase() ||
      recCode.trim() !== school.principal.recoveryCode
    ) {
      setErrorMsg('Principal email or recovery code does not match.');
      return;
    }
    if (!recNewPass) {
      setErrorMsg('Enter a new password.');
      return;
    }
    onRecoverPassword(school.id, recNewPass);
    setSuccessMsg('Password updated. You can now sign in with your new password.');
    setRecNewPass('');
    setTab('login');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-8 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 items-stretch rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
        {/* Left Context Panel */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <SchoolLogo
                logoDataUrl={db.schools[selectedSchoolId]?.profile.logoDataUrl}
                schoolName={db.schools[selectedSchoolId]?.profile.name || 'TaleemCore ERP'}
                sizeClass="h-9 w-9"
              />
              <span className="font-display text-lg font-bold tracking-tight">
                TaleemCore ERP
              </span>
            </div>
            <h1 className="mt-8 font-display text-2xl font-bold leading-snug text-white">
              Unified Academic &amp; Financial Administration
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Manage student admissions, faculty assignments, daily attendance, periodic test marks, report cards, fee ledgers, payroll, and official certificates from one workspace.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-800 space-y-2 text-xs text-slate-300">
            <p className="font-semibold text-white">Demo Credentials (Al-Noor Grammar Academy)</p>
            <p className="flex items-center gap-1.5">
              <span className="text-slate-400">Principal:</span>
              <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-100">principal</code>
              <span className="text-slate-500">/</span>
              <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-100">admin123</code>
            </p>
            <p className="flex items-center gap-1.5">
              <span className="text-slate-400">Faculty:</span>
              <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-100">nadia</code>
              <span className="text-slate-500">/</span>
              <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-100">teach123</code>
            </p>
            <p className="flex items-center gap-1.5">
              <span className="text-slate-400">Student:</span>
              <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-100">1001</code>
              <span className="text-slate-500">/</span>
              <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-100">student123</code>
            </p>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 p-6 sm:p-8">
          {/* Cloud Multi-Device Sync Bar */}
          <div
            id="auth-cloud-security"
            className="mb-5 rounded-lg bg-slate-50 px-4 py-3.5"
          >
            {!cloudUser ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <Cloud className="h-3.5 w-3.5 text-slate-700 shrink-0" />
                    Multi-Device Cloud Sync
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Sign in with Google to access your institute (staff) or your synced Student Portal across devices.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  disabled={cloudLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 hover:bg-slate-100 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <svg viewBox="0 0 48 48" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                  {cloudLoading ? 'Connecting...' : 'Sign in with Google'}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                      <Cloud className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      Cloud Sync Active · <span className="font-mono truncate">{cloudUser.email}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onGoogleSignOut()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    <LogOut className="h-3 w-3" />
                    Disconnect
                  </button>
                </div>
                {cloudStudentPortals.length > 0 && (
                  <div className="pt-2.5 border-t border-slate-200/80 space-y-2">
                    <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <GraduationCap className="h-3.5 w-3.5 text-slate-700" />
                      Synced Student Portals ({cloudStudentPortals.length})
                    </p>
                    <div className="divide-y divide-slate-200/70 rounded-md bg-white">
                      {cloudStudentPortals.map((portal) => (
                        <div
                          key={portal.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {portal.student.name}{' '}
                              <span className="font-mono font-normal text-slate-500">
                                (Roll {portal.student.roll})
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {portal.instituteProfile.name} · {portal.student.className} (
                              {portal.student.section})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMsg('');
                              setSuccessMsg('');
                              onLoginSuccess({
                                schoolId: portal.schoolId,
                                role: 'student',
                                username: portal.student.name,
                                studentRoll: portal.student.roll,
                                isCloudStudent: true,
                              });
                            }}
                            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                          >
                            Open Student Portal
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {db.schools[selectedSchoolId] && !db.schools[selectedSchoolId].ownerUid && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                    <span className="text-xs text-slate-600">
                      This local institute is not uploaded to your cloud account yet.
                    </span>
                    <button
                      type="button"
                      disabled={cloudLoading}
                      onClick={async () => {
                        const newId = await onUploadSchoolToCloud(selectedSchoolId);
                        if (newId) setSelectedSchoolId(newId);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <UploadCloud className="h-3.5 w-3.5" />
                      Upload to Cloud
                    </button>
                  </div>
                )}
              </div>
            )}
            {cloudError && (
              <p className="mt-2 text-xs text-red-700">{cloudError}</p>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`flex-1 py-2 px-2 sm:px-3 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'login'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('signup');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`flex-1 py-2 px-2 sm:px-3 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'signup'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register Institute
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('recover');
                setRecSchoolId(selectedSchoolId);
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`flex-1 py-2 px-2 sm:px-3 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'recover'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Reset Password
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
            >
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700"
            >
              {successMsg}
            </div>
          )}

          {tab === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="loginSchool" className="block text-xs font-medium text-slate-700">
                    Institute
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('signup');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="text-xs font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4 transition-colors"
                  >
                    + Register New Institute
                  </button>
                </div>
                <div className="relative">
                  <Building2 className="h-4 w-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <select
                    id="loginSchool"
                    value={selectedSchoolId}
                    onChange={(e) => {
                      setSelectedSchoolId(e.target.value);
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none transition-colors"
                  >
                    {schoolList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.profile.name}
                        {s.ownerUid ? ' (Cloud)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                {db.schools[selectedSchoolId] && (
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    {db.schools[selectedSchoolId].instituteType
                      ? INSTITUTE_PRESETS[db.schools[selectedSchoolId].instituteType!]?.label
                      : 'Educational Institute'}
                    {' · '}
                    <span className="tabular-nums">{db.schools[selectedSchoolId].classes.length}</span> classes ·{' '}
                    <span className="tabular-nums">{db.schools[selectedSchoolId].students.length}</span> students
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="loginUser" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Username or Student Roll No
                </label>
                <div className="relative">
                  <UserIcon className="h-4 w-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    id="loginUser"
                    type="text"
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    placeholder="e.g. principal, nadia, or Roll 1001"
                    className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="loginPass" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    id="loginPass"
                    type={showLoginPass ? 'text' : 'password'}
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-9 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass((v) => !v)}
                    aria-label={showLoginPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2 rounded p-1 text-slate-400 hover:text-slate-700 transition-colors"
                  >
                    {showLoginPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
              >
                Sign In to Workspace
              </button>

              <div className="pt-4 border-t border-slate-200">
                <p className="text-xs font-medium text-slate-500 mb-2">Quick Demo Access</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDemoLogin('principal')}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:border-slate-400 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    Principal (Demo)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDemoLogin('teacher')}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:border-slate-400 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    Faculty (Demo)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDemoLogin('student')}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:border-slate-400 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    Student (Demo)
                  </button>
                </div>
              </div>
            </form>
          )}

          {tab === 'signup' && (
            <form onSubmit={handleSignupSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="signupType" className="block text-xs font-medium text-slate-700 mb-1">
                    Institute Template
                  </label>
                  <select
                    id="signupType"
                    value={newInstituteType}
                    onChange={(e) => setNewInstituteType(e.target.value as InstituteType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    {INSTITUTE_PRESET_LIST.map((preset) => (
                      <option key={preset.key} value={preset.key}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="signupCurrency" className="block text-xs font-medium text-slate-700 mb-1">
                    Currency
                  </label>
                  <select
                    id="signupCurrency"
                    value={newCurrency}
                    onChange={(e) => setNewCurrency(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-slate-900 focus:outline-none"
                  >
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
                <span className="font-medium text-slate-800">
                  Preset classes ({INSTITUTE_PRESETS[newInstituteType].classes.length}):
                </span>{' '}
                {INSTITUTE_PRESETS[newInstituteType].classes.slice(0, 6).join(', ')}
                {INSTITUTE_PRESETS[newInstituteType].classes.length > 6 ? ', ...' : ''}
                {' · '}
                Default fee:{' '}
                <span className="font-mono font-semibold text-slate-800">
                  {formatMoney(INSTITUTE_PRESETS[newInstituteType].defaultMonthlyFee, newCurrency)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="signupSchoolName" className="block text-xs font-medium text-slate-700 mb-1">
                    Institute Name *
                  </label>
                  <input
                    id="signupSchoolName"
                    type="text"
                    required
                    value={newSchoolName}
                    onChange={(e) => setNewSchoolName(e.target.value)}
                    placeholder="Crescent Model High"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="signupPrincipal" className="block text-xs font-medium text-slate-700 mb-1">
                    Principal / Director Name
                  </label>
                  <input
                    id="signupPrincipal"
                    type="text"
                    value={newPrincipalName}
                    onChange={(e) => setNewPrincipalName(e.target.value)}
                    placeholder="Mr. Salman Aziz"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="signupEmail" className="block text-xs font-medium text-slate-700 mb-1">
                    Official Email *
                  </label>
                  <input
                    id="signupEmail"
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="principal@institute.edu"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="signupPhone" className="block text-xs font-medium text-slate-700 mb-1">
                    Contact Phone
                  </label>
                  <input
                    id="signupPhone"
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+92 300 0000000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="signupAddress" className="block text-xs font-medium text-slate-700 mb-1">
                  Campus Address
                </label>
                <input
                  id="signupAddress"
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Street, Sector, City"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="signupUsername" className="block text-xs font-medium text-slate-700 mb-1">
                    Username *
                  </label>
                  <input
                    id="signupUsername"
                    type="text"
                    required
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="admin"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="signupPassword" className="block text-xs font-medium text-slate-700 mb-1">
                    Password *
                  </label>
                  <div className="relative">
                    <input
                      id="signupPassword"
                      type={showSignupPass ? 'text' : 'password'}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Password"
                      className="w-full rounded-lg border border-slate-300 pl-3 pr-8 py-2 text-sm focus:border-slate-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPass((v) => !v)}
                      aria-label={showSignupPass ? 'Hide registration password' : 'Show registration password'}
                      className="absolute right-2 top-2 rounded p-1 text-slate-400 hover:text-slate-700 transition-colors"
                    >
                      {showSignupPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="signupRecovery" className="block text-xs font-medium text-slate-700 mb-1">
                    Recovery Code
                  </label>
                  <input
                    id="signupRecovery"
                    type="text"
                    value={newRecoveryCode}
                    onChange={(e) => setNewRecoveryCode(e.target.value)}
                    placeholder="RECOVER-2026"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
              >
                Create Institute &amp; Sign In
              </button>
            </form>
          )}

          {tab === 'recover' && (
            <form onSubmit={handleRecoverSubmit} className="space-y-4">
              <div>
                <label htmlFor="recSchool" className="block text-xs font-medium text-slate-700 mb-1">
                  Institute
                </label>
                <select
                  id="recSchool"
                  value={recSchoolId}
                  onChange={(e) => setRecSchoolId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  {schoolList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.profile.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="recEmail" className="block text-xs font-medium text-slate-700 mb-1">
                  Registered Principal Email
                </label>
                <input
                  id="recEmail"
                  type="email"
                  required
                  value={recEmail}
                  onChange={(e) => setRecEmail(e.target.value)}
                  placeholder="principal@alnoorgrammar.edu.pk"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="recCode" className="block text-xs font-medium text-slate-700 mb-1">
                    Recovery Code
                  </label>
                  <div className="relative">
                    <KeyRound className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      id="recCode"
                      type="text"
                      required
                      value={recCode}
                      onChange={(e) => setRecCode(e.target.value)}
                      placeholder="ALNOOR-2026"
                      className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="recNewPass" className="block text-xs font-medium text-slate-700 mb-1">
                    New Password
                  </label>
                  <input
                    id="recNewPass"
                    type="password"
                    required
                    value={recNewPass}
                    onChange={(e) => setRecNewPass(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
              >
                Reset Principal Password
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
