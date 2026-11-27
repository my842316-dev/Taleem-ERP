import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Menu } from 'lucide-react';
import { AttendanceView } from './components/AttendanceView';
import { AuthScreen } from './components/AuthScreen';
import { CertificatesView } from './components/CertificatesView';
import { CloudErrorToast, type CloudToastState } from './components/CloudErrorToast';
import { DashboardView } from './components/DashboardView';
import { FeesView } from './components/FeesView';
import { GmailConfirmModal } from './components/GmailConfirmModal';
import { PeriodicMarksView } from './components/PeriodicMarksView';
import { ResultsView } from './components/ResultsView';
import { SalariesView } from './components/SalariesView';
import { SchoolLogo } from './components/SchoolLogo';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { StudentPortalView } from './components/StudentPortalView';
import { StudentsView } from './components/StudentsView';
import { TeachersView } from './components/TeachersView';
import { DEMO_SCHOOL_ID } from './data/seedData';
import {
  clearCachedGmailAccessToken,
  connectGmailAccount,
  firebaseAuth,
  getCachedGmailAccessToken,
  googleProvider,
  onGmailTokenChange,
} from './firebase';
import {
  propagateAllowedEmails,
  subscribeCloudInstitutes,
  subscribeStudentPortals,
  syncSchoolDiffToFirestore,
  uploadSchoolToFirestore,
} from './services/firestoreSync';
import { GmailApiError, sendGmailConfirmation } from './services/gmailService';
import type {
  AuthSession,
  ErpDatabase,
  NavSection,
  SchoolData,
  StudentPortalSyncRecord,
} from './types/erp';
import {
  buildSchoolViewFromStudentPortal,
  ensureDefaultSessions,
  normRoll,
  prepareSchoolForCloudUpload,
} from './utils/erpLogic';
import { classifyCloudError, type ClassifiedCloudError } from './utils/cloudError';
import type { GmailDraft } from './utils/gmailMime';
import {
  loadAuthSession,
  loadDatabase,
  loadLastSchoolId,
  saveAuthSession,
  saveDatabase,
} from './utils/storage';

const SECTION_LABELS: Record<NavSection, string> = {
  dashboard: 'Overview',
  students: 'Students',
  teachers: 'Faculty',
  attendance: 'Attendance',
  'periodic-marks': 'Periodic Marks',
  results: 'Results & Cards',
  fees: 'Fee Ledger',
  salaries: 'Payroll',
  certificates: 'Certificates',
  settings: 'Sessions & Settings',
};

const STUDENT_SECTION_LABELS: Partial<Record<NavSection, string>> = {
  dashboard: 'Student Overview',
  attendance: 'My Attendance',
  'periodic-marks': 'Periodic Marks',
  results: 'Report Card',
  fees: 'Fee History',
  certificates: 'Certificates',
};

export default function App() {
  const [db, setDb] = useState<ErpDatabase>(() => loadDatabase());
  const dbRef = useRef(db);
  dbRef.current = db;

  const [auth, setAuth] = useState<AuthSession | null>(() => {
    const initialDb = loadDatabase();
    const existing = loadAuthSession(initialDb);
    if (existing) return existing;

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        const demo = initialDb.schools[DEMO_SCHOOL_ID] || Object.values(initialDb.schools)[0];
        if (demo) {
          const autoSession: AuthSession = {
            schoolId: demo.id,
            role: 'principal',
            username: demo.principal.username,
          };
          saveAuthSession(autoSession);
          return autoSession;
        }
      }
    }
    return null;
  });

  const [lastSchoolId, setLastSchoolId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const paramSchool = new URLSearchParams(window.location.search).get('school');
      if (paramSchool && db.schools[paramSchool]) {
        return paramSchool;
      }
    }
    return loadLastSchoolId(db);
  });
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firebase Cloud Auth & Multi-Device Sync
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudAuthReady, setCloudAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState('');
  const [cloudToast, setCloudToast] = useState<CloudToastState | null>(null);
  const [cloudStudentPortals, setCloudStudentPortals] = useState<StudentPortalSyncRecord[]>([]);
  const [gmailAccessToken, setGmailAccessToken] = useState<string | null>(() =>
    getCachedGmailAccessToken()
  );
  const [gmailSenderEmail, setGmailSenderEmail] = useState<string | null>(null);
  const [gmailConnecting, setGmailConnecting] = useState(false);
  const [pendingGmailDraft, setPendingGmailDraft] = useState<GmailDraft | null>(null);
  const pendingUploadIdsRef = useRef<Set<string>>(new Set());

  const clearCloudError = useCallback(() => {
    setCloudError('');
    setCloudToast(null);
  }, []);

  const reportCloudError = useCallback(
    (err: unknown, fallbackContext?: string): ClassifiedCloudError => {
      const errCode =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      const errMsg =
        err instanceof Error
          ? err.message
          : typeof err === 'string'
            ? err
            : JSON.stringify(err ?? '');
      const hasPermissionDenied =
        `${errCode} ${errMsg}`.toLowerCase().includes('permission-denied');

      const classified = classifyCloudError(err, fallbackContext);
      const isPermissionDenied =
        hasPermissionDenied || classified.category === 'permission-denied';
      const normalizedClassified: ClassifiedCloudError = isPermissionDenied
        ? { ...classified, category: 'permission-denied' }
        : classified;

      setCloudError(
        isPermissionDenied && normalizedClassified.instructions[0]
          ? `${normalizedClassified.title}: ${normalizedClassified.message} ${normalizedClassified.instructions[0]}`
          : normalizedClassified.message
      );
      setCloudToast({
        ...normalizedClassified,
        id: Date.now(),
        isPermissionDenied,
        showSecuritySettingsAction: isPermissionDenied,
      });
      return normalizedClassified;
    },
    []
  );

  useEffect(() => {
    if (!cloudToast) return;
    const timeoutMs = cloudToast.category === 'permission-denied' ? 14000 : 8000;
    const timer = window.setTimeout(() => {
      setCloudToast((prev) => (prev?.id === cloudToast.id ? null : prev));
    }, timeoutMs);
    return () => window.clearTimeout(timer);
  }, [cloudToast]);

  useEffect(() => {
    saveDatabase(db);
  }, [db]);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, (user) => {
      setCloudUser(user);
      setCloudAuthReady(true);
      if (!user) {
        setCloudLoading(false);
        setCloudStudentPortals([]);
        setGmailSenderEmail(null);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    return onGmailTokenChange((token) => {
      setGmailAccessToken(token);
      if (!token) {
        setGmailSenderEmail(null);
      }
    });
  }, []);

  useEffect(() => {
    if (!cloudUser) return;
    if (!cloudUser.emailVerified || !cloudUser.email) {
      reportCloudError(
        new Error('Your Google account email must be verified to use cloud sync.')
      );
      return;
    }

    setCloudLoading(true);
    clearCloudError();
    const unsubInst = subscribeCloudInstitutes(
      cloudUser,
      (cloudSchools) => {
        setCloudLoading(false);
        setDb((prevDb) => {
          const nextSchools: Record<string, SchoolData> = {};
          // Keep non-cloud local schools, schools currently uploading,
          // and replace/add all live cloud schools owned or shared with this user.
          for (const [id, school] of Object.entries(prevDb.schools)) {
            if (pendingUploadIdsRef.current.has(id)) {
              nextSchools[id] = school;
            } else if (!school.ownerUid || cloudSchools[id]) {
              nextSchools[id] = cloudSchools[id] || school;
            }
          }
          for (const [id, cloudSchool] of Object.entries(cloudSchools)) {
            if (!pendingUploadIdsRef.current.has(id)) {
              nextSchools[id] = cloudSchool;
            }
          }
          const nextDb = { schools: nextSchools };
          dbRef.current = nextDb;
          return nextDb;
        });
      },
      (err) => {
        setCloudLoading(false);
        reportCloudError(err, 'Failed to sync institute records from cloud.');
      }
    );

    const unsubStudent = subscribeStudentPortals(
      cloudUser,
      (portals) => {
        setCloudStudentPortals(portals);
      },
      (err) => {
        reportCloudError(err, 'Failed to sync student portal records from cloud.');
      }
    );

    return () => {
      unsubInst();
      unsubStudent();
    };
  }, [cloudUser, clearCloudError, reportCloudError]);

  const matchedCloudStudentPortal =
    auth?.role === 'student' && auth.isCloudStudent
      ? cloudStudentPortals.find(
          (p) =>
            p.schoolId === auth.schoolId &&
            normRoll(p.student.roll) === normRoll(auth.studentRoll)
        )
      : undefined;

  const currentSchool = auth
    ? matchedCloudStudentPortal
      ? buildSchoolViewFromStudentPortal(matchedCloudStudentPortal)
      : db.schools[auth.schoolId]
    : undefined;

  const handleGoogleSignIn = async () => {
    clearCloudError();
    setCloudLoading(true);
    try {
      await signInWithPopup(firebaseAuth, googleProvider);
    } catch (err) {
      setCloudLoading(false);
      reportCloudError(err, 'Google sign-in failed.');
    }
  };

  const handleGoogleSignOut = async () => {
    clearCloudError();
    clearCachedGmailAccessToken();
    setGmailSenderEmail(null);
    setPendingGmailDraft(null);
    try {
      await signOut(firebaseAuth);
      setCloudStudentPortals([]);
      if (auth?.isCloudStudent) {
        saveAuthSession(null);
        setAuth(null);
        setActiveSection('dashboard');
      }
    } catch (err) {
      reportCloudError(err, 'Failed to sign out of Google.');
    }
  };

  const handleConnectGmail = useCallback(async (): Promise<boolean> => {
    setGmailConnecting(true);
    clearCloudError();
    try {
      const { user, accessToken } = await connectGmailAccount(cloudUser?.email);
      setGmailAccessToken(accessToken);
      setGmailSenderEmail(user.email || cloudUser?.email || null);
      return true;
    } catch (err) {
      reportCloudError(err, 'Failed to connect Google account for Gmail sending.');
      return false;
    } finally {
      setGmailConnecting(false);
    }
  }, [cloudUser?.email, clearCloudError, reportCloudError]);

  const handleSendGmailDraft = useCallback(async (finalDraft: GmailDraft) => {
    const token = getCachedGmailAccessToken();
    if (!token) {
      setGmailAccessToken(null);
      throw new Error('Connect your Google account for Gmail sending first.');
    }
    try {
      await sendGmailConfirmation(token, finalDraft);
    } catch (err) {
      if (err instanceof GmailApiError && err.needsReauth) {
        setGmailAccessToken(null);
        setGmailSenderEmail(null);
      }
      throw err;
    }
  }, []);

  const handleUploadSchoolToCloud = async (schoolId: string): Promise<string | null> => {
    if (!cloudUser || !cloudUser.email) {
      reportCloudError(new Error('Sign in with Google first to sync to the cloud.'));
      return null;
    }
    const source = dbRef.current.schools[schoolId];
    if (!source) return null;

    const prepared = prepareSchoolForCloudUpload(source, cloudUser.uid, cloudUser.email);
    pendingUploadIdsRef.current.add(prepared.id);
    setCloudLoading(true);
    clearCloudError();
    try {
      const uploaded = await uploadSchoolToFirestore(prepared, cloudUser);

      setDb((prev) => {
        const nextSchools = { ...prev.schools, [uploaded.id]: uploaded };
        if (uploaded.id !== schoolId && !source.ownerUid) {
          delete nextSchools[schoolId];
        }
        const nextDb = { schools: nextSchools };
        dbRef.current = nextDb;
        return nextDb;
      });

      if (auth && auth.schoolId === schoolId && uploaded.id !== schoolId) {
        const nextAuth = { ...auth, schoolId: uploaded.id };
        saveAuthSession(nextAuth);
        setAuth(nextAuth);
      }
      setLastSchoolId(uploaded.id);
      setCloudLoading(false);
      return uploaded.id;
    } catch (err) {
      setCloudLoading(false);
      reportCloudError(err, 'Failed to upload institute to cloud.');
      return null;
    } finally {
      pendingUploadIdsRef.current.delete(prepared.id);
    }
  };

  const handleUpdateAllowedEmails = async (nextEmails: string[]) => {
    if (!cloudUser || !currentSchool) return;
    clearCloudError();
    try {
      const updatedList = await propagateAllowedEmails(currentSchool, nextEmails, cloudUser);
      setDb((prevDb) => {
        const target = prevDb.schools[currentSchool.id];
        if (!target) return prevDb;
        const nextDb = {
          ...prevDb,
          schools: {
            ...prevDb.schools,
            [currentSchool.id]: {
              ...target,
              allowedEmails: updatedList,
            },
          },
        };
        dbRef.current = nextDb;
        return nextDb;
      });
    } catch (err) {
      const classified = reportCloudError(err, 'Failed to update authorized emails.');
      throw new Error(classified.message);
    }
  };

  const updateCurrentSchool = useCallback(
    (updater: (prev: SchoolData) => SchoolData) => {
      if (!auth) return;
      const prevTarget = dbRef.current.schools[auth.schoolId];
      if (!prevTarget) return;

      const updatedRaw = updater(prevTarget);
      const nextSchool: SchoolData = {
        ...updatedRaw,
        sessions: ensureDefaultSessions(updatedRaw.sessions),
      };

      const nextDb: ErpDatabase = {
        ...dbRef.current,
        schools: {
          ...dbRef.current.schools,
          [auth.schoolId]: nextSchool,
        },
      };
      dbRef.current = nextDb;
      setDb(nextDb);

      if (cloudUser && nextSchool.ownerUid) {
        void syncSchoolDiffToFirestore(prevTarget, nextSchool, cloudUser).catch((err) => {
          reportCloudError(err, 'Cloud sync error.');
        });
      }
    },
    [auth, cloudUser, reportCloudError]
  );

  const handleLoginSuccess = (session: AuthSession) => {
    saveAuthSession(session);
    setAuth(session);
    setLastSchoolId(session.schoolId);
    setActiveSection('dashboard');
  };

  const handleCreateSchool = (school: SchoolData, session: AuthSession) => {
    const schoolWithCloud =
      cloudUser && cloudUser.email
        ? prepareSchoolForCloudUpload(school, cloudUser.uid, cloudUser.email)
        : school;

    const finalSession: AuthSession = {
      ...session,
      schoolId: schoolWithCloud.id,
    };

    if (cloudUser && cloudUser.email) {
      pendingUploadIdsRef.current.add(schoolWithCloud.id);
    }

    const nextDb: ErpDatabase = {
      ...dbRef.current,
      schools: {
        ...dbRef.current.schools,
        [schoolWithCloud.id]: schoolWithCloud,
      },
    };
    dbRef.current = nextDb;
    setDb(nextDb);
    saveAuthSession(finalSession);
    setAuth(finalSession);
    setLastSchoolId(schoolWithCloud.id);
    setActiveSection('dashboard');

    if (cloudUser && cloudUser.email) {
      clearCloudError();
      void uploadSchoolToFirestore(schoolWithCloud, cloudUser, { isNew: true })
        .catch((err) => {
          setDb((prevDb) => {
            const target = prevDb.schools[schoolWithCloud.id];
            if (!target) return prevDb;
            const { ownerUid: _uid, ownerEmail: _em, allowedEmails: _ae, ...localOnly } = target;
            const revertedDb: ErpDatabase = {
              ...prevDb,
              schools: { ...prevDb.schools, [schoolWithCloud.id]: localOnly },
            };
            dbRef.current = revertedDb;
            return revertedDb;
          });
          reportCloudError(err, 'Failed to save new institute to cloud.');
        })
        .finally(() => {
          pendingUploadIdsRef.current.delete(schoolWithCloud.id);
        });
    }
  };

  const handleRecoverPassword = (schoolId: string, newPassword: string) => {
    const target = dbRef.current.schools[schoolId];
    if (!target) return;
    const updated: SchoolData = {
      ...target,
      principal: {
        ...target.principal,
        password: newPassword,
      },
    };
    const nextDb: ErpDatabase = {
      ...dbRef.current,
      schools: {
        ...dbRef.current.schools,
        [schoolId]: updated,
      },
    };
    dbRef.current = nextDb;
    setDb(nextDb);
    if (cloudUser && updated.ownerUid) {
      void syncSchoolDiffToFirestore(target, updated, cloudUser).catch((err) => {
        reportCloudError(err, 'Cloud password sync error.');
      });
    }
  };

  const handleLogout = () => {
    saveAuthSession(null);
    setAuth(null);
    setActiveSection('dashboard');
  };

  const handleSwitchSchool = (targetSchoolId: string) => {
    const target = dbRef.current.schools[targetSchoolId];
    if (!target) return;
    const nextAuth: AuthSession = {
      schoolId: target.id,
      role: 'principal',
      username: target.principal.username,
    };
    saveAuthSession(nextAuth);
    setAuth(nextAuth);
    setLastSchoolId(target.id);
    setActiveSection('dashboard');
  };

  const handleImportDatabase = (nextDb: ErpDatabase, nextSchoolId: string) => {
    const rawTarget = nextDb.schools[nextSchoolId];
    if (!rawTarget) {
      dbRef.current = nextDb;
      setDb(nextDb);
      return;
    }

    if (cloudUser && cloudUser.email) {
      const prepared = prepareSchoolForCloudUpload(
        rawTarget,
        cloudUser.uid,
        cloudUser.email,
        { forceRebindOwnership: true }
      );
      const nextSchools = { ...nextDb.schools, [prepared.id]: prepared };
      if (prepared.id !== nextSchoolId && !rawTarget.ownerUid) {
        delete nextSchools[nextSchoolId];
      }
      const adjustedDb: ErpDatabase = { schools: nextSchools };
      pendingUploadIdsRef.current.add(prepared.id);
      dbRef.current = adjustedDb;
      setDb(adjustedDb);

      const nextSession: AuthSession = {
        schoolId: prepared.id,
        role: 'principal',
        username: prepared.principal.username,
      };
      saveAuthSession(nextSession);
      setAuth(nextSession);
      setLastSchoolId(prepared.id);

      clearCloudError();
      void uploadSchoolToFirestore(prepared, cloudUser, { forceRebindOwnership: true })
        .then((uploaded) => {
          setDb((prev) => {
            const updatedDb = {
              ...prev,
              schools: { ...prev.schools, [uploaded.id]: uploaded },
            };
            dbRef.current = updatedDb;
            return updatedDb;
          });
        })
        .catch((err) => {
          reportCloudError(err, 'Cloud backup upload failed.');
        })
        .finally(() => {
          pendingUploadIdsRef.current.delete(prepared.id);
        });
      return;
    }

    dbRef.current = nextDb;
    setDb(nextDb);
    const nextSession: AuthSession = {
      schoolId: rawTarget.id,
      role: 'principal',
      username: rawTarget.principal.username,
    };
    saveAuthSession(nextSession);
    setAuth(nextSession);
    setLastSchoolId(rawTarget.id);
  };

  if (auth && auth.role === 'student' && auth.isCloudStudent && !currentSchool && (!cloudAuthReady || cloudLoading)) {
    return (
      <>
        <CloudErrorToast toast={cloudToast} onDismiss={() => setCloudToast(null)} />
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-xl border border-slate-200 bg-white p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900">
              Syncing Student Portal...
            </p>
            <p className="text-xs text-slate-500">
              Loading your live attendance, marks, fee receipts, and certificates from cloud sync.
            </p>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Back to Sign In
            </button>
          </div>
        </div>
      </>
    );
  }

  if (!auth || !currentSchool) {
    return (
      <>
        <CloudErrorToast
          toast={cloudToast}
          onViewSecuritySettings={() => {
            document
              .getElementById('auth-cloud-security')
              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }}
          onDismiss={() => setCloudToast(null)}
        />
        <AuthScreen
          db={db}
          defaultSchoolId={lastSchoolId}
          cloudUser={cloudUser}
          cloudLoading={cloudLoading}
          cloudError={cloudError}
          cloudStudentPortals={cloudStudentPortals}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleSignOut={handleGoogleSignOut}
          onUploadSchoolToCloud={handleUploadSchoolToCloud}
          onLoginSuccess={handleLoginSuccess}
          onCreateSchool={handleCreateSchool}
          onRecoverPassword={handleRecoverPassword}
        />
      </>
    );
  }

  const activeSession =
    currentSchool.sessions.find((s) => s.active) || currentSchool.sessions[0];

  // Ensure teachers and students cannot access unauthorized routes
  const effectiveSection: NavSection =
    (auth.role === 'teacher' &&
      ['students', 'teachers', 'fees', 'salaries', 'certificates', 'settings'].includes(
        activeSection
      )) ||
    (auth.role === 'student' &&
      ['students', 'teachers', 'salaries', 'settings'].includes(activeSection))
      ? 'dashboard'
      : activeSection;

  const activeSectionTitle =
    auth.role === 'student'
      ? STUDENT_SECTION_LABELS[effectiveSection] || SECTION_LABELS[effectiveSection]
      : SECTION_LABELS[effectiveSection];

  return (
    <div id="app-shell" className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeSection={effectiveSection}
        onSelectSection={setActiveSection}
        auth={auth}
        profile={currentSchool.profile}
        activeSession={activeSession}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-8 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors shrink-0"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <SchoolLogo
                logoDataUrl={currentSchool.profile.logoDataUrl}
                schoolName={currentSchool.profile.name}
                sizeClass="h-6 w-6 shrink-0"
              />
              <span className="font-medium text-slate-500 truncate">
                {currentSchool.profile.name}
              </span>
              <span className="text-slate-300 shrink-0" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 whitespace-nowrap shrink-0">
                {activeSectionTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 text-xs text-slate-600">
            <span className="hidden sm:inline whitespace-nowrap">
              Session <strong className="font-mono font-semibold text-slate-900">{activeSession?.name || '2026-2027'}</strong>
            </span>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-8 py-6 max-w-7xl w-full mx-auto">
          {auth.role === 'student' ? (
            <StudentPortalView
              school={currentSchool}
              studentRoll={auth.studentRoll || ''}
              section={effectiveSection}
              onNavigate={setActiveSection}
            />
          ) : (
            <>
              {effectiveSection === 'dashboard' && (
                <DashboardView
                  school={currentSchool}
                  auth={auth}
                  onNavigate={setActiveSection}
                />
              )}
              {effectiveSection === 'students' && (
                <StudentsView
                  school={currentSchool}
                  onUpdateSchool={updateCurrentSchool}
                  onRequestGmailConfirm={setPendingGmailDraft}
                />
              )}
              {effectiveSection === 'teachers' && (
                <TeachersView
                  school={currentSchool}
                  onUpdateSchool={updateCurrentSchool}
                />
              )}
              {effectiveSection === 'attendance' && (
                <AttendanceView
                  school={currentSchool}
                  auth={auth}
                  onUpdateSchool={updateCurrentSchool}
                />
              )}
              {effectiveSection === 'periodic-marks' && (
                <PeriodicMarksView
                  school={currentSchool}
                  auth={auth}
                  onUpdateSchool={updateCurrentSchool}
                />
              )}
              {effectiveSection === 'results' && (
                <ResultsView
                  school={currentSchool}
                  auth={auth}
                  onUpdateSchool={updateCurrentSchool}
                />
              )}
              {effectiveSection === 'fees' && (
                <FeesView
                  school={currentSchool}
                  onUpdateSchool={updateCurrentSchool}
                  onRequestGmailConfirm={setPendingGmailDraft}
                />
              )}
              {effectiveSection === 'salaries' && (
                <SalariesView
                  school={currentSchool}
                  onUpdateSchool={updateCurrentSchool}
                />
              )}
              {effectiveSection === 'certificates' && (
                <CertificatesView
                  school={currentSchool}
                  onUpdateSchool={updateCurrentSchool}
                />
              )}
              {effectiveSection === 'settings' && (
                <SettingsView
                  db={db}
                  school={currentSchool}
                  cloudUser={cloudUser}
                  cloudLoading={cloudLoading}
                  cloudError={cloudError}
                  gmailConnected={Boolean(gmailAccessToken)}
                  gmailSenderEmail={gmailSenderEmail || cloudUser?.email || null}
                  gmailConnecting={gmailConnecting}
                  onGoogleSignIn={handleGoogleSignIn}
                  onGoogleSignOut={handleGoogleSignOut}
                  onConnectGmail={handleConnectGmail}
                  onRequestGmailConfirm={setPendingGmailDraft}
                  onUploadSchoolToCloud={handleUploadSchoolToCloud}
                  onUpdateAllowedEmails={handleUpdateAllowedEmails}
                  onUpdateSchool={updateCurrentSchool}
                  onImportDatabase={handleImportDatabase}
                  onSwitchSchool={handleSwitchSchool}
                />
              )}
            </>
          )}
        </main>
      </div>
      <GmailConfirmModal
        draft={pendingGmailDraft}
        gmailConnected={Boolean(gmailAccessToken)}
        gmailSenderEmail={gmailSenderEmail || cloudUser?.email || null}
        connectingGmail={gmailConnecting}
        onConnectGmail={handleConnectGmail}
        onSend={handleSendGmailDraft}
        onClose={() => setPendingGmailDraft(null)}
      />
      <CloudErrorToast
        toast={cloudToast}
        onViewSecuritySettings={
          auth.role === 'principal'
            ? () => {
                setActiveSection('settings');
                window.setTimeout(() => {
                  document
                    .getElementById('cloud-security-settings')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 60);
              }
            : undefined
        }
        onDismiss={() => setCloudToast(null)}
      />
    </div>
  );
}
